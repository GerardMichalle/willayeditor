// Max trabaja con su cursor en la hoja que se está escribiendo: entiende párrafos, tablas y hojas, deja formato de verdad, no
// pierde la letra de lo que cambia, se deshace de una vez y las pruebas se descuentan solo si hubo un cambio.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as mupdf from 'mupdf'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
const errores = []
const paso = (t) => process.env.VER && console.log('·', t)

/** Abre una hoja con esos bloques: texto suelto, [atributos, ...trozos] o { tabla }. Un trozo puede llevar marcas. */
async function abrir(bloques, opciones = {}, formato = 'Hoja en blanco') {
  const context = await browser.newContext({ viewport: { width: 1366, height: 820 }, ...opciones })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errores.push(e.message))
  page.pedidos = []
  page.on('request', (r) => page.pedidos.push(r.url()))
  await page.goto(base + '?inicio')
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page
    .getByRole('dialog', { name: 'Documento en blanco' })
    .getByRole('button', { name: formato })
    .click()
  await page.locator('.escTexto').waitFor()
  await page.waitForFunction(() => window.escribir)
  if (bloques) {
    await page.evaluate((bloques) => {
      const v = window.escribir
      const { nodes: N, marks: M, text } = v.state.schema
      const trozo = (t) =>
        typeof t === 'string'
          ? v.state.schema.text(t)
          : t.cita
            ? N.cita.create({ items: [{ id: 'f1' }] })
            : t.salto
              ? N.renglon.create()
              : v.state.schema.text(
                  t.t,
                  Object.entries(t.m).map(([k, x]) => M[k].create(x)),
                )
      const parrafo = (b) =>
        Array.isArray(b)
          ? N.parrafo.create(b[0], b.slice(1).map(trozo))
          : N.parrafo.create({}, b ? trozo(b) : null)
      const nodo = (b) =>
        b.tabla
          ? N.table.create(
              {},
              b.tabla.map((f) =>
                N.table_row.create(
                  {},
                  f.map((c) => N.table_cell.create({}, parrafo(c))),
                ),
              ),
            )
          : parrafo(b)
      const tr = v.state.tr.replaceWith(0, v.state.doc.content.size, bloques.map(nodo))
      if (JSON.stringify(bloques).includes('"cita"'))
        tr.setDocAttribute('fuentes', [
          {
            ...Object.fromEntries(
              'en edicion volumen numero paginas lugar grado url consulta'.split(' ').map((k) => [k, '']),
            ),
            ...{ id: 'f1', tipo: 'libro', fecha: '2020', titulo: 'El aula abierta', editorial: 'Horizonte' },
            autores: [{ apellidos: 'García', nombres: 'Rosa' }],
            editores: [],
          },
        ])
      v.dispatch(tr)
    }, bloques)
    await page.waitForTimeout(350)
  }
  return page
}
const probar = async (page) => {
  await page.locator('.aiLaunch').click()
  await page.getByRole('button', { name: 'Pruébalo en tu documento' }).click()
  await page.locator('.maxPrueba .responde').waitFor()
  return page
}
const conMax = async (...x) => probar(await abrir(...x))
const pedir = async (page, texto) => {
  await page.locator('.maxPide input').fill(texto)
  await page.locator('.maxPide button').click()
}
const acabar = async (page) => {
  await page.locator('.maxManos').waitFor()
  await page.locator('.maxManos').waitFor({ state: 'detached', timeout: 60000 })
  await page.waitForTimeout(150)
}
const hacer = async (page, texto) => {
  await pedir(page, texto)
  await acabar(page)
}
const dice = (page) => page.locator('.maxCharla .responde > span').innerText()
const quedan = (page) => page.locator('.maxPie').innerText()
const doc = (page) => page.evaluate(() => window.escribir.state.doc.toString())
const json = (page) => page.evaluate(() => JSON.stringify(window.escribir.state.doc))
const parrafos = (page) =>
  page.evaluate(() => {
    const l = []
    window.escribir.state.doc.descendants((n) => void (n.isTextblock && l.push(n.textContent)))
    return l
  })
const deshacer = (page) => page.locator('.maxDeshacer').click()
const caja = (page, sel) => page.locator(sel).first().boundingBox()
const QUIETA = { reducedMotion: 'reduce' }
const largo = 'La lectura abre puertas que ninguna otra actividad abre, porque obliga a detenerse y a dudar. '

try {
  paso('hoja vacía')
  {
    const page = await abrir()
    assert.ok(
      !page.pedidos.some((u) => /MaxAlEscribir|MaxManos|ordenes/.test(u)),
      'sin abrirlo no se descarga',
    )
    await probar(page)
    assert.match(await dice(page), /Escribe algo en tu hoja/)
    assert.equal(await page.locator('.maxIdeas button').count(), 0)
    await pedir(page, 'resalta las fechas')
    assert.match(await dice(page), /Tu hoja está vacía/)
    assert.match(await quedan(page), /Te quedan 2 pruebas/)
    // Lo que se escribe después ya cuenta, y las ideas aparecen solas
    await page.locator('.escTexto').click()
    await page.keyboard.type('Nos vemos el 5 de mayo de 2026 en Lima')
    await page.getByRole('button', { name: 'Resalta las fechas' }).click()
    await acabar(page)
    assert.match(await doc(page), /"Nos vemos el ", resaltado\("5 de mayo de 2026"\), " en Lima"/)
    // El botón y el atajo abren y cierran; al volver sigue la conversación
    await page.getByRole('button', { name: 'Cerrar asistente' }).click()
    assert.ok(await page.locator('.assistant').isHidden())
    assert.ok(await page.locator('.escDerecha').isVisible())
    await page.keyboard.press('Control+Shift+A')
    assert.equal(await dice(page), 'Listo, 1 cambio')
    await page.keyboard.press('Control+Shift+A')
    assert.ok(await page.locator('.assistant').isHidden())
    await page.context().close()
  }

  paso('cambia, resalta y deshace')
  {
    const page = await conMax([
      [{ estilo: 'titulo' }, 'Informe de visita'],
      [
        {},
        'El plazo vence el 30 de junio de 2026 y lo firma ',
        { t: 'Juan Pérez', m: { negrita: {}, color: { valor: '#c22f2f' } } },
        '.',
      ],
      'Juan Pérez vive en Lima.',
    ])
    const antes = await json(page)
    await pedir(page, 'cuéntame un chiste')
    assert.match(await dice(page), /No entendí bien/)
    await pedir(page, 'cambia Pedro por Ana')
    assert.match(await dice(page), /No encuentro “Pedro” en tu documento/)
    assert.equal(await json(page), antes)

    await pedir(page, 'cambia el plazo al 31 de julio y resáltalo')
    await page.locator('.maxManos .maxCursor.esta svg').waitFor()
    // Mientras Max trabaja nadie más escribe, y descargar espera
    const lugares = new Set()
    for (let n = 0; n < 12; n++) {
      const c = await caja(page, '.maxManos .maxCursor svg')
      if (c) lugares.add(Math.round(c.x) + ',' + Math.round(c.y))
      if (n === 3) await page.keyboard.type('xyz')
      if (n === 5) await page.keyboard.press('Delete')
      if (n === 7) await page.keyboard.press('Control+s')
      await page.waitForTimeout(140)
    }
    assert.ok(lugares.size > 6, [...lugares].join(' '))
    await acabar(page).catch(() => {})
    assert.equal(await dice(page), 'Listo, 2 cambios')
    assert.match(await doc(page), /vence el ", resaltado\("31 de julio de 2026"\), " y lo firma "/)
    assert.match(await quedan(page), /Te queda 1 prueba/)
    await deshacer(page)
    assert.equal(await json(page), antes)
    assert.equal(await dice(page), 'Quedó como estaba')

    // El texto nuevo lleva la letra del que reemplaza, y Ctrl+Z desde el chat lo deshace entero
    await hacer(page, 'cambia Juan Pérez por Ana Díaz')
    assert.match(await doc(page), /color\(negrita\("Ana Díaz"\)\)|negrita\(color\("Ana Díaz"\)\)/)
    assert.deepEqual((await parrafos(page)).slice(1), [
      'El plazo vence el 30 de junio de 2026 y lo firma Ana Díaz.',
      'Ana Díaz vive en Lima.',
    ])
    assert.match(await page.locator('.maxFin').innerText(), /Esas eran tus 2 pruebas/)
    await page.locator('.escBarra').getByRole('button', { name: 'Deshacer' }).click()
    assert.equal(await json(page), antes)
    // Al rehacer vuelve todo junto
    await page.locator('.escBarra').getByRole('button', { name: 'Rehacer' }).click()
    assert.equal((await parrafos(page))[2], 'Ana Díaz vive en Lima.')
    await page.context().close()
  }

  paso('lo que se escribe antes y después se deshace aparte')
  {
    const page = await abrir(['Hola '], QUIETA)
    await page.locator('.escTexto').click()
    await page.keyboard.press('Control+End')
    await page.keyboard.type('Rosa')
    await probar(page)
    await hacer(page, 'cambia Rosa por María')
    assert.deepEqual(await parrafos(page), ['Hola María'])
    await page.locator('.escTexto').click()
    await page.keyboard.press('Control+End')
    await page.keyboard.type(' y Luis')
    // Ya se tocó otra cosa: desde el chat no se puede deshacer lo de Max
    assert.equal(await page.locator('.maxDeshacer').count(), 0)
    await page.keyboard.press('Control+z')
    assert.deepEqual(await parrafos(page), ['Hola María'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await parrafos(page), ['Hola Rosa'])
    await page.context().close()
  }

  paso('borrar')
  for (const [bloques, pide, queda] of [
    [['Uno muy grande, dos.'], 'borra muy', ['Uno grande, dos.']],
    [['Uno grande, dos.'], 'borra grande', ['Uno, dos.']],
    [['Hola a todos', 'Chau'], 'borra hola', ['a todos', 'Chau']],
    [['Primero', 'Sobra', 'Último'], 'borra sobra', ['Primero', 'Último']],
    [['Sobra'], 'borra sobra', ['']],
    [
      [[{ estilo: 'titulo', guia: 'Título del trabajo' }, 'Mi título'], 'Texto'],
      'borra el título',
      ['', 'Texto'],
    ],
    [[[{}, 'Uno', { salto: 1 }, 'dos', { salto: 1 }, 'tres']], 'borra dos', ['Uno\ntres']],
    [[[{}, 'Uno', { salto: 1 }, 'dos']], 'borra dos', ['Uno']],
    [
      [
        {
          tabla: [
            ['Pan', 'Sal'],
            ['Uva', 'Ají'],
          ],
        },
        'Fin',
      ],
      'borra sal',
      ['Pan', '', 'Uva', 'Ají', 'Fin'],
    ],
    [['Va a a a casa', 'a'], 'borra a', ['Va casa']],
  ]) {
    const page = await conMax(bloques, QUIETA)
    const antes = await json(page)
    await hacer(page, pide)
    assert.deepEqual(await parrafos(page), queda, pide)
    await deshacer(page)
    assert.equal(await json(page), antes, pide)
    await page.context().close()
  }

  paso('el título')
  {
    // Con la plantilla sin llenar no hay título: no toma otro por él
    const page = await conMax(undefined, QUIETA, 'APA')
    assert.equal(await page.locator('.maxIdeas button').count(), 0)
    await pedir(page, 'subraya el título')
    assert.match(await dice(page), /No encuentro “el título”/)
    await page.context().close()
    // El de la portada y el del texto son el mismo
    const dos = await conMax(
      [
        [{ estilo: 'portadaTitulo' }, 'La escuela'],
        'Ana Díaz',
        [{ estilo: 'titulo' }, 'La escuela'],
        'Texto',
      ],
      QUIETA,
    )
    await hacer(dos, 'cambia el título por La casa')
    assert.deepEqual(await parrafos(dos), ['La casa', 'Ana Díaz', 'La casa', 'Texto'])
    await dos.context().close()
  }

  paso('tabla, citas y hojas')
  {
    const page = await conMax([
      [{ estilo: 'titulo' }, 'Notas del curso'],
      [{}, 'Según el estudio ', { cita: 1 }, ' en 2021 hubo 40 casos y ', { cita: 1 }, ' Rosa contó 12.'],
      {
        tabla: [
          ['Alumno', 'Nota'],
          ['Luis Rojas', '15'],
          ['Carla Vega', '17'],
        ],
      },
      ...Array(9).fill(largo.repeat(6)),
      'El cierre es el 9 de octubre de 2026.',
    ])
    await pedir(page, 'cambia García por López')
    assert.match(await dice(page), /“García” viene de una fuente que citas/)
    await hacer(page, 'cambia Carla Vega por Inés Soto y tacha 15 y subraya Rosa contó')
    const d = await doc(page)
    assert.match(d, /table_cell\(parrafo\("Inés Soto"\)\)/)
    assert.match(d, /table_cell\(parrafo\(tachado\("15"\)\)\)/)
    assert.match(d, /cita, " ", subrayado\("Rosa contó"\), " 12\."/)
    // Va hasta la otra hoja y lo encontrado queda señalado, sin gastar una prueba ni cambiar nada
    const antes = await json(page)
    await hacer(page, '¿dónde dice 9 de octubre?')
    assert.match(await dice(page), /^Está en la página [23]$/)
    assert.equal(await json(page), antes)
    assert.match(await quedan(page), /Te queda 1 prueba/)
    assert.equal(await page.locator('.maxDeshacer').count(), 0)
    const [h, s] = [await caja(page, '.escHallado'), await caja(page, '.escSuperficie')]
    assert.ok(h.y > s.y && h.y + h.height < s.y + s.height, 'lo encontrado está a la vista')
    await page.locator('.escHallado').click()
    assert.equal(await page.locator('.escHallado').count(), 0)
    await page.context().close()
  }

  paso('una sola hoja')
  {
    // Un párrafo largo empieza en la primera y sigue en la segunda: solo cuenta lo que se ve en cada una
    const page = await conMax([...Array(6).fill(largo.repeat(6)), largo.repeat(12)], QUIETA)
    const veces = () =>
      page.evaluate(() => {
        const n = { si: 0, no: 0 }
        window.escribir.state.doc.descendants((x) => {
          if (x.isText) n[x.marks.length ? 'si' : 'no'] += x.text.match(/puertas/g)?.length ?? 0
        })
        return n
      })
    await pedir(page, 'resalta puertas en la página 9')
    assert.match(await dice(page), /Tu documento tiene 2 páginas/)
    await hacer(page, 'resalta puertas en la página 2')
    const dos = await veces()
    assert.ok(dos.si > 2 && dos.no > 30, JSON.stringify(dos))
    await hacer(page, 'resalta puertas en la página 1')
    assert.deepEqual(await veces(), { si: dos.si + dos.no, no: 0 })
    await page.context().close()
  }

  paso('detener')
  {
    const page = await conMax(['Juan come. Juan bebe. Juan duerme el 3 de mayo de 2026.', 'Juan sale.'])
    await pedir(page, 'cambia Juan por Ana y resalta las fechas')
    await page.waitForFunction(() => document.querySelector('.maxAviso')?.textContent.includes('(2 de 5)'))
    await page.keyboard.press('Escape')
    await acabar(page).catch(() => {})
    assert.match(await dice(page), /^Me detuve\. Alcancé a hacer \d de 5 cambios$/)
    const [p] = await parrafos(page)
    assert.ok(/^Ana come\. (Ana|Juan) bebe\. Juan duerme/.test(p), p)
    assert.ok(await page.locator('.assistant').isVisible(), 'Esc detiene a Max, no cierra su panel')
    await deshacer(page)
    assert.match((await parrafos(page))[0], /^Juan come\. Juan bebe/)
    await page.context().close()
  }

  paso('si no cambia nada, no gasta ni ofrece deshacer')
  {
    const page = await conMax(
      [[{ estilo: 'titulo' }, { t: 'Mi título', m: { subrayado: {} } }], 'Texto'],
      QUIETA,
    )
    await hacer(page, 'subraya el título')
    assert.equal(await page.locator('.maxDeshacer').count(), 0)
    assert.match(await quedan(page), /Te quedan 2 pruebas/)
    // Con lo elegido en la hoja, igual trabaja sobre lo que se le pide
    await page.keyboard.press('Escape')
    await page.locator('.escTexto').click()
    await page.keyboard.press('Control+a')
    await page.locator('.aiLaunch').click()
    await hacer(page, 'cambia Texto por Prosa')
    assert.deepEqual(await parrafos(page), ['Mi título', 'Prosa'])
    await page.context().close()
  }

  paso('muchos cambios')
  {
    const page = await conMax(Array(40).fill('Juan y Juan van con Juan.'))
    const t = Date.now()
    await hacer(page, 'cambia Juan por Ana')
    assert.equal(await dice(page), 'Listo, 120 cambios')
    assert.ok((await parrafos(page)).every((x) => x === 'Ana y Ana van con Ana.'))
    assert.ok(Date.now() - t < 22000, 'no hace esperar')
    await deshacer(page)
    assert.ok((await parrafos(page)).every((x) => x === 'Juan y Juan van con Juan.'))
    await page.context().close()
  }

  paso('celular')
  {
    const page = await conMax(
      ['Reunión el 4 de abril de 2026.', ...Array(7).fill(largo.repeat(4)), 'Firma: Luis Rojas'],
      { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    )
    const p = await caja(page, '.assistant')
    assert.ok(p.x + p.width <= 391 && p.width > 340)
    const lado = await page.evaluate(() => document.querySelector('.escSuperficie').scrollLeft)
    await pedir(page, 'cambia Luis Rojas por Inés Soto')
    await page.locator('.maxManos').waitFor()
    assert.ok(await page.locator('.assistant').isHidden())
    await acabar(page).catch(() => {})
    assert.match(await page.locator('.toast').innerText(), /Listo, 1 cambio/)
    assert.equal((await parrafos(page)).at(-1), 'Firma: Inés Soto')
    await page.locator('.aiLaunch').click()
    assert.match(await quedan(page), /Te queda 1 prueba/)
    await deshacer(page)
    assert.equal((await parrafos(page)).at(-1), 'Firma: Luis Rojas')
    // Hay palabras al borde de la pantalla: la hoja no se mueve de lado por ellas
    await hacer(page, 'resalta actividad')
    assert.equal(await page.evaluate(() => document.querySelector('.escSuperficie').scrollLeft), lado)
    await page.context().close()
  }

  paso('se guarda y se descarga')
  {
    const page = await conMax(['Pago de S/ 1,500.00 el 7 de junio de 2026 en Lima.'], {
      ...QUIETA,
      acceptDownloads: true,
    })
    await hacer(page, 'resalta los montos y subraya las fechas y tacha Lima')
    const bajar = async (atajo) => {
      const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press(atajo)])
      return readFileSync(await d.path())
    }
    const pdf = mupdf.Document.openDocument(await bajar('Control+s'), 'application/pdf').loadPage(0)
    assert.match(pdf.toStructuredText().asText(), /Pago de S\/ 1,500\.00 el 7 de junio de 2026 en Lima\./)
    const px = pdf.toPixmap([2, 0, 0, 2, 0, 0], mupdf.ColorSpace.DeviceRGB, false)
    const puntos = px.getPixels()
    let amarillos = 0
    for (let i = 0; i < puntos.length; i += 3)
      if (puntos[i] > 250 && puntos[i + 1] > 235 && puntos[i + 2] < 180) amarillos++
    assert.ok(amarillos > 1500, 'el resaltado sale en el PDF: ' + amarillos)
    const zip = await bajar('Control+Shift+S')
    let xml = ''
    for (let p = zip.readUInt32LE(zip.length - 6); zip.readUInt32LE(p) === 0x02014b50; ) {
      const [metodo, tam, nombre, extra, nota, ini] = [
        zip.readUInt16LE(p + 10),
        zip.readUInt32LE(p + 20),
        zip.readUInt16LE(p + 28),
        zip.readUInt16LE(p + 30),
        zip.readUInt16LE(p + 32),
        zip.readUInt32LE(p + 42),
      ]
      const datos = ini + 30 + zip.readUInt16LE(ini + 26) + zip.readUInt16LE(ini + 28)
      const crudo = zip.subarray(datos, datos + tam)
      if (zip.toString('utf8', p + 46, p + 46 + nombre) === 'word/document.xml')
        xml = (metodo ? inflateRawSync(crudo) : crudo).toString()
      p += 46 + nombre + extra + nota
    }
    assert.match(xml, /<w:u w:val="single"\/>[^]*7 de junio de 2026/)
    assert.match(xml, /<w:strike\/>[^]*Lima/)
    // Al recargar sigue como lo dejó Max
    await page.waitForTimeout(1800)
    await page.reload()
    await page.waitForFunction(() => window.escribir)
    assert.match(
      await doc(page),
      /resaltado\("S\/ 1,500\.00"\)[^]*subrayado\("7 de junio de 2026"\)[^]*tachado\("Lima"\)/,
    )
    await page.context().close()
  }

  assert.deepEqual(errores, [])
  console.log('manosEscribir: bien')
} finally {
  await browser.close()
}
