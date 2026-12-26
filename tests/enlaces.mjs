// El índice y las direcciones se pueden tocar en el PDF y en Word, también después de editar el PDF.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { build } from 'esbuild'
import * as mupdf from 'mupdf'

// ---------- Qué es una dirección y qué es de la oración ----------
const { outputFiles } = await build({
  stdin: { contents: "export * from './direcciones'", resolveDir: 'src/escribir', loader: 'ts' },
  bundle: true,
  format: 'esm',
  write: false,
})
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const leer = (s) => m.direcciones(s).map((x) => x.url)
for (const [frase, esperado] of [
  ['Mira https://willayedu.com.', ['https://willayedu.com/']],
  ['(ver www.gob.pe/salud).', ['https://www.gob.pe/salud']],
  ['Está en “https://a.pe/x”, sin más', ['https://a.pe/x']],
  ['https://doi.org/10.1016/S0140-6736(05)67483-1', ['https://doi.org/10.1016/S0140-6736(05)67483-1']],
  ['(https://es.wikipedia.org/wiki/Lima_(Perú))', ['https://es.wikipedia.org/wiki/Lima_(Per%C3%BA)']],
  ['<https://a.pe/b?c=1&d=2>', ['https://a.pe/b?c=1&d=2']],
  ['https://a.pe y http://b.pe/uno, dos', ['https://a.pe/', 'http://b.pe/uno']],
  ['Se escribe https:// al comienzo, y www. también', []],
])
  assert.deepEqual(leer(frase), esperado, frase)

const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  await page.goto((process.env.PLIEGO_URL || 'http://127.0.0.1:5186/') + '?inicio')
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page
    .getByRole('dialog', { name: 'Documento en blanco' })
    .locator('.elegirFormatos button')
    .nth(0)
    .click()
  await page.waitForFunction(() => window.escribir?.hasFocus())

  // Títulos en varias hojas, una dirección que ocupa dos renglones y otra dentro de una tabla
  const LARGA = 'https://www.willayedu.com/noticias/una-direccion-bastante-larga-que-no-entra-en-lo-que-queda'
  await page.evaluate((larga) => {
    const v = window.escribir
    const s = v.state.schema
    const p = (estilo, t = '', x = {}) => s.node('parrafo', { estilo, ...x }, t ? [s.text(t)] : [])
    const relleno = Array.from({ length: 24 }, () => p('normal', 'Un párrafo corto de relleno'))
    const doc = [
      p('titulo', 'Prueba de enlaces'),
      s.node('indice'),
      p('t1', 'Primero'),
      p('normal', `Este párrafo empieza con bastante texto para que la dirección se parta: ${larga} (fin).`),
      p('t2', 'Dentro del primero'),
      ...relleno,
      p('t1', 'Segundo'),
      p('t3', 'Un tercer nivel suelto'),
      s.node('table', null, [
        s.node('table_row', null, [s.node('table_cell', null, [p('normal', 'Ver www.gob.pe')])]),
      ]),
      p('normal', 'Última línea'),
    ]
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc))
  }, LARGA)
  await page.waitForFunction(() => document.querySelectorAll('.escIndice .entrada:not(.vacia)').length === 4)
  await page.waitForTimeout(500)

  const abrir = (datos) => mupdf.Document.openDocument(datos, 'application/pdf')
  /** Cada enlace con el texto que tiene debajo y a dónde va. */
  const enlacesDe = (doc) => {
    const todos = []
    for (let n = 0; n < doc.countPages(); n++) {
      const hoja = doc.loadPage(n)
      const letras = []
      hoja.toStructuredText().walk({
        onChar: (c, _o, _f, _t, q) => letras.push([c, (q[0] + q[2]) / 2, (q[1] + q[5]) / 2]),
      })
      for (const e of hoja.getLinks()) {
        const [x0, y0, x1, y1] = e.getBounds()
        const uri = e.getURI()
        todos.push({
          hoja: n,
          debajo: letras
            .filter(([, x, y]) => x > x0 && x < x1 && y > y0 && y < y1)
            // Lo editado se escribe al final del PDF: se lee de izquierda a derecha
            .sort((p, q) => p[1] - q[1])
            .map(([c]) => c)
            .join(''),
          ...(e.isExternal() ? { url: uri } : { a: doc.resolveLinkDestination(e) }),
        })
      }
    }
    return todos
  }
  /** Altura del título en su hoja, para comprobar que el salto cae justo encima. */
  const alturaDe = (doc, n, texto) => {
    let y
    for (const b of JSON.parse(doc.loadPage(n).toStructuredText().asJSON()).blocks)
      for (const l of b.lines ?? []) if (l.text.trim() === texto) y = l.bbox.y
    return y
  }
  const TITULOS = ['Primero', 'Dentro del primero', 'Segundo', 'Un tercer nivel suelto']
  const revisar = (datos, indice = TITULOS) => {
    const doc = abrir(datos)
    const todos = enlacesDe(doc)
    const internos = todos.filter((e) => e.a)
    assert.equal(internos.length, 4)
    internos.forEach((e, i) => {
      assert.ok(e.debajo.startsWith(indice[i]), `El enlace ${i} está sobre “${e.debajo.slice(0, 30)}”`)
      const falta = alturaDe(doc, e.a.page, TITULOS[i]) - e.a.y
      assert.ok(falta > 0 && falta < 20, `“${TITULOS[i]}” queda a ${falta} puntos del salto`)
    })
    const larga = todos.filter((e) => e.url === LARGA)
    assert.ok(larga.length >= 2, 'La dirección partida se puede tocar en cada renglón')
    assert.equal(larga.map((e) => e.debajo.trim()).join(''), LARGA, 'Cubre la dirección y nada más')
    assert.equal(todos.find((e) => e.url === 'https://www.gob.pe/')?.debajo, 'www.gob.pe')
    assert.equal(todos.length, 4 + larga.length + 1)
    return doc
  }

  // ---------- PDF ----------
  const bajar = async (hacer) => {
    const [d] = await Promise.all([page.waitForEvent('download'), hacer()])
    return readFileSync(await d.path())
  }
  const pdf = revisar(await bajar(() => page.keyboard.press('Control+s')))
  assert.equal(pdf.getMetaData('info:Title'), 'Prueba de enlaces')
  const rama = (l) => l?.map((x) => [x.title, ...(x.down?.length ? [rama(x.down)] : [])])
  assert.deepEqual(rama(pdf.loadOutline()), [
    ['Primero', [['Dentro del primero']]],
    ['Segundo', [['Un tercer nivel suelto']]],
  ])

  // ---------- Word ----------
  const zip = await bajar(() => page.keyboard.press('Control+Shift+s'))
  let xml = ''
  for (let p = zip.readUInt32LE(zip.length - 6); zip.readUInt32LE(p) === 0x02014b50; ) {
    const [metodo, largo, nombre, extra, nota, inicio] = [
      zip.readUInt16LE(p + 10),
      zip.readUInt32LE(p + 20),
      zip.readUInt16LE(p + 28),
      zip.readUInt16LE(p + 30),
      zip.readUInt16LE(p + 32),
      zip.readUInt32LE(p + 42),
    ]
    const datos = inicio + 30 + zip.readUInt16LE(inicio + 26) + zip.readUInt16LE(inicio + 28)
    const crudo = zip.subarray(datos, datos + largo)
    if (zip.toString('utf8', p + 46, p + 46 + nombre) === 'word/document.xml')
      xml = (metodo ? inflateRawSync(crudo) : crudo).toString('utf8')
    p += 46 + nombre + extra + nota
  }
  const anclas = [...xml.matchAll(/w:anchor="(\w+)"/g)].map((x) => x[1])
  assert.equal(anclas.length, 4)
  for (const [i, a] of anclas.entries())
    assert.match(
      xml,
      new RegExp(`w:name="${a}"/>(?:(?!</w:p>).)*${TITULOS[i]}`),
      'El índice lleva a su título',
    )
  assert.ok(xml.includes(`HYPERLINK "${LARGA}"`))
  assert.ok(xml.includes('HYPERLINK "https://www.gob.pe/"'))

  // ---------- Se edita como PDF y los enlaces siguen ----------
  await page.getByRole('button', { name: 'Firmar o editar como PDF' }).click()
  await page.locator('.paper .raster img').waitFor()
  const entrada = page.locator('.paper .object.text[aria-label="Primero"]').first()
  await entrada.dblclick()
  await page.locator('.paper textarea').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('Capítulo')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const editado = await bajar(() => page.keyboard.press('Control+s'))
  revisar(editado, ['Capítulo', ...TITULOS.slice(1)])

  assert.deepEqual(errores, [])
  console.log('enlaces: OK')
} finally {
  await browser.close()
}
