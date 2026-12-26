// Citas y referencias: se citan desde la ventana, la lista se escribe y se ordena sola, y sale igual en PDF y Word.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as mupdf from 'mupdf'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
const paso = (t) => process.env.VER && console.log('·', t)
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  // Internet, imitado: así la prueba no depende de la conexión ni molesta a los catálogos
  let red = true
  const pedidos = []
  await page.route(/api\.crossref\.org|api\.datacite\.org|openlibrary\.org|www\.youtube\.com/, (r) => {
    const url = decodeURIComponent(r.request().url())
    pedidos.push(url)
    if (!red) return r.abort()
    const json = (x, status = 200) =>
      r.fulfill({ status, json: x, headers: { 'access-control-allow-origin': '*' } })
    if (url.includes('10.1000/prueba'))
      return json({
        type: 'article-journal',
        title: 'La lectura en casa',
        author: [
          { family: 'Quispe', given: 'Rosa' },
          { family: 'Mamani', given: 'Luis' },
          { family: 'Flores', given: 'Ana' },
        ],
        'container-title': 'Revista Peruana de Educación',
        issued: { 'date-parts': [[2021, 3]] },
        volume: '12',
        issue: '2',
        page: '15-30',
        DOI: '10.1000/prueba',
      })
    if (url.includes('api.crossref.org/works?'))
      return json({
        message: {
          items: [
            {
              type: 'journal-article',
              title: ['Lectura y escuela rural'],
              author: [{ family: 'Huamán', given: 'Pedro' }],
              issued: { 'date-parts': [[2018]] },
              'container-title': ['Educación'],
              DOI: '10.1000/rural',
            },
          ],
        },
      })
    if (url.includes('search.json')) return json({ docs: [] })
    if (url.includes('oembed')) return json({ title: 'Cómo leer mejor', author_name: 'Canal Aprende' })
    return json({}, 404)
  })

  const escribir = (t) => page.keyboard.type(t)
  const teclas = async (...ts) => {
    for (const t of ts) await page.keyboard.press(t)
  }
  const quieto = () => page.waitForTimeout(120)
  const abrir = async (formato = 'Hoja en blanco') => {
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    const elegir = page.getByRole('dialog', { name: 'Documento en blanco' })
    await elegir.getByText(formato, { exact: true }).click()
    await page.waitForFunction(() => window.escribir?.hasFocus())
  }
  const parrafos = () =>
    page.evaluate(() =>
      window.escribir.state.doc.content.content
        .filter((n) => n.type.name === 'parrafo')
        .map((n) => n.textContent.replaceAll('\u00a0', ' ')),
    )
  const lista = () =>
    page.evaluate(() =>
      window.escribir.state.doc.content.content
        .filter((n) => n.attrs.estilo === 'referencia' && n.content.size)
        .map((n) => n.textContent.replaceAll('\u00a0', ' ')),
    )
  const citas = () =>
    page.evaluate(() => {
      const s = []
      window.escribir.state.doc.descendants(
        (n) => void (n.type.name === 'cita' && s.push(n.attrs.trozos.map((t) => t.t).join(''))),
      )
      return s.map((t) => t.replaceAll('\u00a0', ' '))
    })
  const ventana = page.locator('.citar')
  const cerrada = () => ventana.waitFor({ state: 'detached' })
  /** Cita pegando una referencia ya escrita, como quien la trae de otro trabajo. */
  const citarPegando = async (referencia, { modo, pagina } = {}) => {
    await teclas('Control+Alt+c')
    await ventana.getByLabel('Buscar una fuente').fill(referencia)
    await teclas('Enter')
    await ventana.getByText('Así irá en tu lista').waitFor()
    if (pagina) await ventana.getByLabel('Página', { exact: true }).fill(pagina)
    if (modo) await ventana.getByRole('radio', { name: modo }).click()
    await ventana.getByRole('button', { name: 'Guardar y citar' }).click()
    await cerrada()
    await quieto()
  }
  const elegirCita = async (n = 0) => {
    await page.locator('.escCita').nth(n).click()
    await page.getByRole('toolbar', { name: 'Cita' }).waitFor()
  }
  const barraCita = page.getByRole('toolbar', { name: 'Cita' })

  // ---------- Fuente nueva, llenando la ficha ----------
  paso('ficha')
  await abrir()
  await escribir('La lectura diaria mejora las notas.')
  await page.getByRole('button', { name: 'Citar una fuente' }).first().click()
  await ventana.waitFor()
  assert.equal(await ventana.locator('.citarTipos button').count(), 10)
  await ventana.getByRole('button', { name: 'Libro', exact: true }).click()
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Apellidos')
  await escribir('Pérez Soto')
  await teclas('Tab')
  await escribir('María Luisa')
  // Sin título no se guarda, y avisa
  await ventana.getByRole('button', { name: 'Guardar y citar' }).click()
  await ventana.getByRole('alert').waitFor()
  await ventana.getByLabel('Título del libro').fill('Leer en familia')
  await ventana.getByLabel('Año').fill('2020')
  await ventana.getByLabel('Editorial').fill('Norma')
  assert.match(
    (await ventana.locator('.citarVista p').innerText()).replaceAll('\u00a0', ' '),
    /^Pérez Soto, M\. L\. \(2020\)\. Leer en familia\. Norma\.$/,
  )
  await teclas('Enter')
  await cerrada()
  // Entra antes del punto final, con su espacio, y la lista aparece sola
  assert.deepEqual(await parrafos(), [
    'La lectura diaria mejora las notas (Pérez Soto, 2020).',
    'Referencias',
    'Pérez Soto, M. L. (2020). Leer en familia. Norma.',
  ])
  await escribir(' Sigo')
  assert.equal((await parrafos())[0], 'La lectura diaria mejora las notas (Pérez Soto, 2020). Sigo')

  // ---------- Orden, letras del año y menciones siguientes ----------
  paso('orden')
  await escribir(' escribiendo')
  await citarPegando('Ayala, J. (2019). El hábito de leer. Paidós.', { modo: /Dentro/ })
  await citarPegando('Pérez Soto, M. L. (2020). Aprender a leer. Norma.', { pagina: '15' })
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020b)', 'Ayala (2019)', '(Pérez Soto, 2020a, p. 15)'])
  assert.deepEqual(await lista(), [
    'Ayala, J. (2019). El hábito de leer. Paidós.',
    'Pérez Soto, M. L. (2020a). Aprender a leer. Norma.',
    'Pérez Soto, M. L. (2020b). Leer en familia. Norma.',
  ])

  // ---------- Borrar, deshacer y rehacer ----------
  paso('borrar')
  await elegirCita(2)
  await barraCita.getByRole('button', { name: 'Borrar la cita' }).click()
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020)', 'Ayala (2019)'], 'Sin su par, la letra sobra')
  assert.equal((await lista()).length, 2)
  await teclas('Control+z')
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020b)', 'Ayala (2019)', '(Pérez Soto, 2020a, p. 15)'])
  assert.equal((await lista()).length, 3)
  await teclas('Control+y')
  assert.equal((await lista()).length, 2)
  // Con Retroceso y con Suprimir se va entera
  await elegirCita(1)
  await teclas('ArrowRight', 'Backspace')
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020)'])
  await teclas('Control+z')
  await elegirCita(1)
  await teclas('ArrowLeft', 'Delete')
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020)'])
  await teclas('Control+z')
  assert.deepEqual(await citas(), ['(Pérez Soto, 2020)', 'Ayala (2019)'])

  // ---------- Junto a la cita elegida ----------
  paso('barra')
  await elegirCita(0)
  await barraCita.getByRole('button', { name: 'Dentro de la oración' }).click()
  assert.equal((await citas())[0], 'Pérez Soto (2020)')
  await barraCita.getByRole('button', { name: 'Entre paréntesis' }).click()
  await barraCita.getByLabel('Página').fill('20-25')
  await teclas('Enter')
  assert.equal((await citas())[0], '(Pérez Soto, 2020, pp. 20-25)')
  // Lo que se escribe con la cita elegida va después de ella: no la reemplaza
  await elegirCita(0)
  await escribir('!')
  assert.match((await parrafos())[0], /notas \(Pérez Soto, 2020, pp\. 20-25\)!\. Sigo/)
  await teclas('Backspace')
  // Enter la abre, y se le puede sumar otra fuente
  await elegirCita(0)
  await teclas('Enter')
  await page.getByRole('dialog', { name: 'Cambiar cita' }).waitFor()
  await ventana
    .locator('.citarFila')
    .filter({ hasText: 'El hábito de leer' })
    .locator('button')
    .first()
    .click()
  await ventana.getByRole('button', { name: 'Guardar cambio' }).click()
  await cerrada()
  assert.equal((await citas())[0], '(Ayala, 2019; Pérez Soto, 2020, pp. 20-25)')

  // ---------- Corregir una fuente ----------
  paso('panel')
  await page.getByRole('tab', { name: 'Fuentes' }).click()
  const panel = page.locator('.escFuentes')
  assert.equal(await panel.locator('li').count(), 3, 'La que ya no se cita sigue a mano')
  const fila = (t) => panel.locator('li').filter({ hasText: t })
  await fila('El hábito de leer').getByTitle('Cambiar sus datos').click()
  await ventana.getByLabel('Año').fill('2021')
  await ventana.getByRole('button', { name: 'Guardar' }).click()
  await cerrada()
  assert.deepEqual(await citas(), ['(Ayala, 2021; Pérez Soto, 2020, pp. 20-25)', 'Ayala (2021)'])
  assert.equal((await lista())[0], 'Ayala, J. (2021). El hábito de leer. Paidós.')
  // Una fuente leída pero no citada se puede mostrar igual
  // (el panel se pone al día en el cuadro siguiente: se espera a la casilla en vez de mirarla al instante)
  const igual = fila('Aprender a leer').getByLabel('Mostrarla en la lista igual')
  const marcada = async (si) =>
    page.waitForFunction(([casilla, vale]) => casilla.checked === vale, [await igual.elementHandle(), si])
  await igual.click()
  await marcada(true)
  assert.equal((await lista()).length, 3)
  await igual.click()
  await marcada(false)
  assert.equal((await lista()).length, 2)

  // ---------- Lo corregido a mano se respeta ----------
  paso('a mano')
  await page.evaluate(() => {
    const v = window.escribir
    let p = -1
    v.state.doc.forEach((n, pos) => n.textContent.startsWith('Ayala') && (p = pos + 1 + n.content.size))
    v.dispatch(v.state.tr.insertText(' Segunda edición.', p))
  })
  await page.getByRole('tab', { name: 'Guía' }).click()
  await page.locator('.escTexto p').first().click()
  await teclas('End')
  await citarPegando('Zapata, R. (2015). Las bibliotecas. Peisa.')
  assert.ok((await lista()).includes('Ayala, J. (2021). El hábito de leer. Paidós. Segunda edición.'))
  assert.equal((await lista()).at(-1), 'Zapata, R. (2015). Las bibliotecas. Peisa.')

  // ---------- “&” o “y”, tres autores e instituciones ----------
  paso('autores')
  await abrir()
  await escribir('Uno')
  await citarPegando('Gómez, A., & Ruiz, B. (2018). Dos autores. Norma.')
  assert.equal((await citas())[0], '(Gómez & Ruiz, 2018)')
  await page.getByRole('tab', { name: 'Fuentes' }).click()
  await page.getByLabel('Entre dos autores').selectOption('y')
  assert.equal((await citas())[0], '(Gómez y Ruiz, 2018)')
  assert.equal((await lista())[0], 'Gómez, A. y Ruiz, B. (2018). Dos autores. Norma.')
  await page.getByLabel('Entre dos autores').selectOption('&')
  await page.locator('.escTexto p').first().click()
  await teclas('End')
  await teclas('Control+Alt+c')
  await ventana.getByRole('button', { name: 'Fuente nueva' }).click()
  await ventana.getByLabel('Tipo').selectOption('informe')
  await ventana.getByLabel('Nombre de la institución').fill('minedu')
  await teclas('Tab')
  assert.equal(await ventana.getByLabel('Sigla').inputValue(), 'Minedu')
  await ventana.locator('.citarTitulo input').fill('Evaluación nacional')
  await ventana.getByLabel('Año').fill('2023')
  await ventana.getByRole('button', { name: 'Guardar y citar' }).click()
  await cerrada()
  assert.equal((await citas())[1], '(Ministerio de Educación [Minedu], 2023)')
  await teclas('Control+Alt+c')
  await ventana
    .locator('.citarFila')
    .filter({ hasText: 'Evaluación nacional' })
    .locator('button')
    .first()
    .click()
  await teclas('Enter')
  await cerrada()
  assert.equal((await citas())[2], '(Minedu, 2023)', 'Desde la segunda vez basta la sigla')
  // La primera mención se borra: el nombre completo pasa a la que queda
  await elegirCita(1)
  await teclas('Delete')
  assert.equal((await citas())[1], '(Ministerio de Educación [Minedu], 2023)')

  // ---------- Buscar por DOI, título, enlace y archivo ----------
  paso('internet')
  await page.locator('.escTexto p').first().click()
  await teclas('End', 'Control+Alt+c')
  await escribir('https://doi.org/10.1000/prueba')
  await teclas('Enter')
  await ventana.getByText('Así irá en tu lista').waitFor()
  await ventana.getByRole('button', { name: 'Guardar y citar' }).click()
  await cerrada()
  assert.equal((await citas()).at(-1), '(Quispe et al., 2021)')
  assert.equal(
    (await lista()).at(-1),
    'Quispe, R., Mamani, L., & Flores, A. (2021). La lectura en casa. Revista Peruana de Educación, 12(2), 15-30. https://doi.org/10.1000/prueba',
  )
  await teclas('Control+Alt+c')
  await escribir('lectura rural')
  assert.ok(!pedidos.some((p) => p.includes('rural')), 'Escribir no manda nada: solo al pedirlo')
  await ventana.getByRole('button', { name: /Buscar “lectura rural” en internet/ }).click()
  await ventana.getByText('Lectura y escuela rural').waitFor()
  await teclas('Escape')
  await cerrada()
  await teclas('Control+Alt+c')
  await escribir('https://www.youtube.com/watch?v=abc')
  await teclas('Enter')
  await ventana.locator('.citarTitulo input').waitFor()
  assert.equal(await ventana.locator('.citarTitulo input').inputValue(), 'Cómo leer mejor')
  await ventana.getByTitle('Cerrar').click()
  await cerrada()
  red = false
  await teclas('Control+Alt+c')
  await escribir('10.1000/otra')
  await teclas('Enter')
  const alerta = ventana.getByRole('alert')
  await alerta.waitFor()
  assert.match(await alerta.innerText(), /catálogo no responde/)
  red = true
  await ventana.getByLabel('Buscar una fuente').fill('')
  await page.evaluate(() => {
    const d = new DataTransfer()
    d.setData(
      'text',
      '@book{a,\n author={Vargas, Lucía},\n title={Uno},\n year={2010},\n publisher={X}\n}\n@book{b,\n author={Vega, Iván},\n title={Dos},\n year={2011},\n publisher={Y}\n}',
    )
    document
      .querySelector('.citarBuscar input')
      .dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })
  await ventana.getByText('2 fuentes agregadas').waitFor()
  await ventana.locator('.citarFila').filter({ hasText: 'Vargas' }).waitFor()
  await teclas('Escape')
  await cerrada()

  // ---------- Entrevista: solo en el texto ----------
  paso('entrevista')
  const antes = await lista()
  await teclas('Control+Alt+c')
  await ventana.getByRole('button', { name: 'Fuente nueva' }).click()
  await ventana.getByLabel('Tipo').selectOption('entrevista')
  await ventana.getByLabel('Apellidos').fill('Rojas')
  await ventana.getByLabel('Nombres').fill('Elena')
  await ventana.getByLabel('Año').fill('2026')
  await ventana.getByLabel('Mes').selectOption('05')
  await ventana.getByLabel('Día').fill('4')
  await ventana.getByRole('button', { name: 'Guardar y citar' }).click()
  await cerrada()
  assert.equal((await citas()).at(-1), '(E. Rojas, comunicación personal, 4 de mayo de 2026)')
  assert.deepEqual(await lista(), antes)

  // ---------- Copiar a otro trabajo, guardar y volver ----------
  paso('copiar')
  await abrir()
  await escribir('Texto')
  await citarPegando('Castro, F. (2012). El aula abierta. Santillana.')
  await page.locator('.escTexto p').first().click()
  for (const k of ['Home', 'Shift+End', 'Control+c']) {
    await quieto()
    await teclas(k)
  }
  await quieto()
  await abrir('APA 7')
  await page.evaluate(() => {
    const v = window.escribir
    let p = -1
    v.state.doc.forEach((n, pos) => p < 0 && n.attrs.estilo === 'normal' && (p = pos + 1))
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(p))))
  })
  await teclas('Control+v')
  await quieto()
  assert.deepEqual(await citas(), ['(Castro, 2012)'])
  assert.deepEqual(await lista(), ['Castro, F. (2012). El aula abierta. Santillana.'], 'Llega con su fuente')
  assert.ok((await parrafos()).filter((t) => t === 'Referencias').length === 1, 'Usa la lista que ya tenía')
  await escribir(' y sigue')
  await page.getByRole('button', { name: 'Guardado en este equipo' }).waitFor()
  await page.getByLabel('Nombre del documento').fill('Trabajo con citas')
  await teclas('Enter')
  await page.getByRole('button', { name: 'Inicio' }).click()
  const seguir = page.getByTitle('Seguir escribiendo Trabajo con citas')
  await seguir.waitFor()
  await page.reload()
  await seguir.click()
  await page.waitForFunction(() => window.escribir?.hasFocus())
  assert.deepEqual(await citas(), ['(Castro, 2012)'])
  await elegirCita(0)
  await barraCita.getByLabel('Página').fill('8')
  await teclas('Enter')
  assert.deepEqual(await citas(), ['(Castro, 2012, p. 8)'], 'Al volver sigue siendo una cita')

  // ---------- Guía: lo escrito a mano se completa ----------
  paso('guía')
  await abrir('APA 7')
  await page.evaluate(() => {
    const v = window.escribir
    let p = -1
    v.state.doc.forEach((n, pos) => p < 0 && n.attrs.estilo === 'normal' && (p = pos + 1))
    v.dispatch(v.state.tr.insertText('Leer ayuda (Torres, 2017, p. 9) en casa.', p))
  })
  await page.getByRole('button', { name: 'Completar' }).click()
  await ventana.waitFor()
  assert.equal(await ventana.getByLabel('Apellidos').inputValue(), 'Torres')
  await ventana.locator('.citarTitulo input').fill('Casa y escuela')
  await ventana.getByLabel('Editorial').fill('Peisa')
  await ventana.getByRole('button', { name: /^Guardar/ }).click()
  await cerrada()
  assert.deepEqual(await citas(), ['(Torres, 2017, p. 9)'])
  assert.ok((await parrafos()).includes('Leer ayuda (Torres, 2017, p. 9) en casa.'))
  assert.deepEqual(await lista(), ['Torres. (2017). Casa y escuela. Peisa.'])

  // ---------- PDF y Word ----------
  paso('descargar')
  const bajar = async (t) => {
    const [d] = await Promise.all([page.waitForEvent('download'), teclas(t)])
    return readFileSync(await d.path())
  }
  const pdf = mupdf.Document.openDocument(await bajar('Control+s'), 'application/pdf')
  const texto = Array.from({ length: pdf.countPages() }, (_, i) =>
    pdf.loadPage(i).toStructuredText().asText(),
  )
    .join(' ')
    .replace(/\s+/g, ' ')
  assert.match(texto, /Leer ayuda \(Torres, 2017, p\. 9\) en casa\./)
  assert.match(texto, /Torres\. \(2017\)\. Casa y escuela\. Peisa\./)
  const zip = await bajar('Control+Shift+s')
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
  const plano = xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replaceAll('\u00a0', ' ')
  assert.match(plano, /Leer ayuda \(Torres, 2017, p\. 9\) en casa\./)
  assert.match(plano, /Torres\. \(2017\)\. Casa y escuela\. Peisa\./)
  assert.match(xml, /<w:i\/>(?:(?!<\/w:r>).)*Casa y escuela/, 'El título va en cursiva')

  assert.deepEqual(errores, [])
  console.log('citas: OK')
} finally {
  await browser.close()
}
