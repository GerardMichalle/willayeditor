// IEEE, Vancouver, tesis, entrevista: números que se corrigen solos, índices de tablas y figuras, y su guía.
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
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  const escribir = (t) => page.keyboard.type(t)
  const teclas = async (...ts) => {
    for (const t of ts) await page.keyboard.press(t)
  }
  const quieto = () => page.waitForTimeout(140)
  const abrir = async (formato) => {
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    const elegir = page.getByRole('dialog', { name: 'Documento en blanco' })
    await elegir.getByText(formato, { exact: true }).click()
    await page.waitForFunction(() => window.escribir?.hasFocus())
  }
  const llano = (s) => s.replaceAll('\u00a0', ' ')
  const parrafos = () =>
    page
      .evaluate(() =>
        window.escribir.state.doc.content.content
          .filter((n) => n.type.name === 'parrafo')
          .map((n) => [n.attrs.estilo, n.textContent]),
      )
      .then((l) => l.map(([e, t]) => [e, llano(t)]))
  const lista = async () => (await parrafos()).filter(([e, t]) => e === 'referencia' && t).map(([, t]) => t)
  const citas = () =>
    page
      .evaluate(() => {
        const s = []
        window.escribir.state.doc.descendants(
          (n) => void (n.type.name === 'cita' && s.push(n.attrs.trozos.map((t) => t.t).join(''))),
        )
        return s
      })
      .then((l) => l.map(llano))
  /** Los números que se ven delante de cada referencia. */
  const numeros = () =>
    page.locator('.escTexto [data-clase=referencia]').evaluateAll((l) => l.map((x) => x.dataset.marca))
  /** Pone el cursor al final del primer párrafo que cumple. */
  const irA = async (que) => {
    await page.evaluate((que) => {
      const v = window.escribir
      let p = -1
      v.state.doc.forEach((n, pos) => {
        if (p < 0 && (n.attrs.guia?.startsWith(que) || n.textContent.startsWith(que)))
          p = pos + n.nodeSize - 1
      })
      if (p < 0) throw Error('No está: ' + que)
      v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(p), -1)))
      v.focus()
    }, que)
    await quieto()
  }
  const ventana = page.locator('.citar')
  const cerrada = () => ventana.waitFor({ state: 'detached' })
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
  const barraCita = page.getByRole('toolbar', { name: 'Cita' })
  const elegirCita = async (n = 0) => {
    await page.locator('.escCita').nth(n).click()
    await barraCita.waitFor()
  }
  const pestana = (n) => page.getByRole('tab', { name: n }).click()
  const estilo = async (n) => {
    await page.getByLabel('Estilo de las citas').selectOption(n)
    await quieto()
  }
  const guia = page.locator('.escRevision')

  // ---------- IEEE: el número sigue el orden en que se cita ----------
  paso('ieee')
  await abrir('IEEE')
  assert.deepEqual(
    await page
      .locator('.escTexto [data-clase=titulo]')
      .evaluateAll((l) => l.map((x) => x.dataset.marca + ' ' + x.textContent)),
    ['I. Introducción', 'II. Metodología', 'III. Resultados', 'IV. Conclusiones'],
    'Los capítulos llevan romanos y las referencias no llevan número',
  )
  await irA('El problema, lo que ya')
  await escribir('Las redes neuronales aprenden de los datos')
  await citarPegando('Zapata, L. (2019). Redes neuronales. Alfaomega.')
  await escribir(' y se usan en salud')
  await citarPegando('Alva, R. (2021). Visión por computadora. Revista de Ingeniería, 8(2), 11-20.', {
    pagina: '15',
  })
  assert.deepEqual(await citas(), ['[1]', '[2, p. 15]'])
  assert.deepEqual(await lista(), [
    'L. Zapata, Redes neuronales. Alfaomega, 2019.',
    'R. Alva, “Visión por computadora”, Revista de Ingeniería, vol. 8, n.º 2, pp. 11–20, 2021.',
  ])
  assert.deepEqual(await numeros(), ['[1]', '[2]'])

  // Una cita nueva más arriba pasa a ser la 1 y las demás se corren
  await irA('Resumen')
  await escribir('Se mide el error')
  await citarPegando('Castro, F. (2012). El error. Santillana.')
  assert.deepEqual(await citas(), ['[1]', '[2]', '[3, p. 15]'])
  assert.deepEqual(
    (await lista()).map((t) => t.split(',')[0]),
    ['F. Castro', 'L. Zapata', 'R. Alva'],
  )
  await teclas('Control+z')
  await quieto()
  assert.deepEqual(await citas(), ['[1]', '[2, p. 15]'], 'Deshacer devuelve los números')
  await teclas('Control+y')
  await quieto()
  assert.deepEqual(await citas(), ['[1]', '[2]', '[3, p. 15]'])
  // Con su botón, borrar la primera también corre a las otras
  await elegirCita(0)
  await barraCita.getByTitle(/^(Borrar|Quitar)/).click()
  await quieto()
  assert.deepEqual(await citas(), ['[1]', '[2, p. 15]'])
  assert.equal((await lista()).length, 2)

  // Con el autor en la oración, y varias a la vez
  await elegirCita(0)
  await barraCita.getByTitle('Con el autor').click()
  await quieto()
  assert.equal((await citas())[0], 'Zapata [1]')
  await barraCita.getByTitle('Solo el número').click()
  await quieto()
  assert.equal((await citas())[0], '[1]')

  // ---------- Un mismo trabajo, en los tres estilos ----------
  paso('estilos')
  await pestana('Fuentes')
  await estilo('vancouver')
  assert.deepEqual(await citas(), ['(1)', '(2, p. 15)'])
  assert.deepEqual(await lista(), [
    'Zapata L. Redes neuronales. Alfaomega; 2019.',
    'Alva R. Visión por computadora. Revista de Ingeniería. 2021;8(2):11-20.',
  ])
  assert.deepEqual(await numeros(), ['1.', '2.'])
  await estilo('apa')
  assert.deepEqual(await citas(), ['(Zapata, 2019)', '(Alva, 2021, p. 15)'])
  assert.deepEqual(await lista(), [
    'Alva, R. (2021). Visión por computadora. Revista de Ingeniería, 8(2), 11-20.',
    'Zapata, L. (2019). Redes neuronales. Alfaomega.',
  ])
  assert.deepEqual(await numeros(), [], 'APA no lleva números')
  await page.locator('.escTexto').click({ position: { x: 5, y: 5 } })
  await teclas('Control+z')
  await quieto()
  assert.deepEqual(await citas(), ['(1)', '(2, p. 15)'], 'Un cambio de estilo se deshace de una vez')
  await estilo('ieee')
  assert.deepEqual(await citas(), ['[1]', '[2, p. 15]'])

  // ---------- La guía de los estilos con número ----------
  paso('guía')
  await pestana('Guía')
  await guia.getByText('Falta la ciudad de un libro').waitFor()
  await guia.getByRole('button', { name: 'Completar' }).click()
  await ventana.getByLabel('Ciudad').fill('México')
  await ventana.getByRole('button', { name: /^Guardar/ }).click()
  await cerrada()
  await quieto()
  assert.equal((await lista())[0], 'L. Zapata, Redes neuronales. México: Alfaomega, 2019.')
  await irA('Cómo lo hiciste')
  await escribir('Se siguió el método conocido (Torres, 2017, p. 9) y otro [7].')
  await guia.getByText('Una cita con autor y año').waitFor()
  await guia.getByRole('button', { name: 'Cambiar' }).click()
  await ventana.locator('.citarTitulo input').fill('Métodos')
  await ventana.getByRole('button', { name: /^Guardar/ }).click()
  await cerrada()
  assert.deepEqual(await citas(), ['[1]', '[2, p. 15]', '[3, p. 9]'])
  await guia.getByText('Falta la referencia 7').waitFor()

  // ---------- Rótulos e índices ----------
  paso('índices')
  await irA('Lo que obtuviste')
  await escribir('Van los datos.')
  await page
    .getByRole('navigation', { name: 'Herramientas de escritura' })
    .getByTitle(/tabla/i)
    .first()
    .click()
  await page.locator('.elegirTabla button').nth(1).click()
  await irA('Título de la tabla')
  await escribir('Errores por prueba')
  await quieto()
  assert.equal(
    await page.locator('.escTexto [data-clase=leyenda]').first().getAttribute('data-marca'),
    'TABLA I',
  )

  // ---------- PDF y Word ----------
  paso('descargar')
  const bajar = async (t) => {
    const [d] = await Promise.all([page.waitForEvent('download'), teclas(t)])
    return readFileSync(await d.path())
  }
  const leerPdf = async () => {
    const pdf = mupdf.Document.openDocument(await bajar('Control+s'), 'application/pdf')
    const hojas = Array.from({ length: pdf.countPages() }, (_, i) =>
      llano(pdf.loadPage(i).toStructuredText().asText()).replace(/\s+/g, ' '),
    )
    return { hojas, todo: hojas.join(' ') }
  }
  const leerWord = async () => {
    const zip = await bajar('Control+Shift+s')
    const partes = {}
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
      const cual = zip.toString('utf8', p + 46, p + 46 + nombre)
      if (cual.endsWith('.xml')) partes[cual] = (metodo ? inflateRawSync(crudo) : crudo).toString('utf8')
      p += 46 + nombre + extra + nota
    }
    return partes
  }
  const { todo } = await leerPdf()
  assert.match(todo, /I\. Introducción/)
  assert.match(todo, /datos \[1\] y se usan en salud \[2, p\. 15\]/)
  assert.match(todo, /TABLA I Errores por prueba/)
  assert.match(todo, /\[1\] L\. Zapata, Redes neuronales\. México: Alfaomega, 2019\./)
  const word = await leerWord()
  const xml = word['word/document.xml']
  assert.match(word['word/numbering.xml'], /w:lvlText w:val="\[%1\]"/, 'Word numera las referencias solo')
  assert.match(xml, /SEQ Tabla \\\* ROMAN/)

  // ---------- Tesis: capítulos, tres índices y lo que sobra ----------
  paso('tesis')
  await abrir('Tesis')
  const indices = () =>
    page.evaluate(() =>
      window.escribir.state.doc.content.content
        .filter((n) => n.type.name === 'indice')
        .map((n) => n.attrs.de),
    )
  assert.deepEqual(await indices(), ['titulos', 'tablas', 'figuras'])
  const marcas = await page
    .locator('.escTexto [data-clase=titulo]')
    .evaluateAll((l) => l.map((x) => x.dataset.marca))
  assert.deepEqual(marcas.slice(0, 5), ['Capítulo I.', '1.1', '1.2', '1.3', '1.3.1'])
  assert.ok(marcas.includes('Capítulo IV.'))
  await irA('Lo que encontraste')
  await escribir('Los resultados muestran una mejora clara en la comprensión lectora de los estudiantes. ')
  await page
    .getByRole('navigation', { name: 'Herramientas de escritura' })
    .getByTitle(/tabla/i)
    .first()
    .click()
  await page.locator('.elegirTabla button').nth(1).click()
  await irA('Título de la tabla')
  await escribir('Notas por sección')
  await quieto()
  const deTablas = page.locator('.escIndice').nth(1)
  await deTablas.getByText('Notas por sección').waitFor()
  assert.match(llano(await deTablas.innerText()).replace(/\s+/g, ' '), /Tabla 1\.? ?Notas por sección.*\d+/)
  // El índice de figuras se vuelve de tablas y otra vez de figuras con su barra
  await page.locator('.escIndice').nth(2).click()
  const barraIndice = page.getByRole('toolbar', { name: 'Índice' })
  await barraIndice.waitFor()
  await barraIndice.getByRole('combobox').selectOption({ label: 'De tablas' })
  await quieto()
  assert.deepEqual(await indices(), ['titulos', 'tablas', 'tablas'])
  assert.equal((await parrafos()).filter(([, t]) => t === 'Índice de tablas').length, 2)
  await teclas('Control+z')
  await quieto()
  assert.deepEqual(await indices(), ['titulos', 'tablas', 'figuras'])
  // Con la tesis casi lista, la guía ofrece quitar el índice de figuras, que quedó vacío
  const largo = 'Texto de prueba para llenar esta parte de la tesis con más de diez palabras.'
  for (const que of [
    'De qué trata',
    'El problema con datos',
    'Estudios parecidos',
    'Enfoque, alcance',
    'Compara tus',
    'Una por cada',
    'Qué se debería',
  ]) {
    await irA(que)
    await escribir(largo)
  }
  await guia.getByText('Índice de figuras vacío').waitFor()
  await guia
    .locator('li', { hasText: 'Índice de figuras vacío' })
    .getByRole('button', { name: 'Quitar' })
    .click()
  await quieto()
  assert.deepEqual(await indices(), ['titulos', 'tablas'])
  assert.ok(!(await parrafos()).some(([, t]) => t === 'Índice de figuras'), 'Se va con su título')
  await guia.getByText('Todas tienen texto').waitFor()
  // Un índice se borra con su botón y se vuelve a insertar
  await page.locator('.escIndice').nth(1).click()
  await barraIndice.getByTitle('Borrar el índice').click()
  await quieto()
  assert.deepEqual(await indices(), ['titulos'])
  await teclas('Control+z')
  await quieto()
  assert.deepEqual(await indices(), ['titulos', 'tablas'])
  const tesis = await leerPdf()
  assert.match(tesis.todo, /Capítulo I\. Planteamiento del problema/)
  const enWord = (await leerWord())['word/document.xml']
  assert.match(enWord, /TOC [^<]*\\c "?(&quot;)?Tabla/)

  // ---------- Al cambiar de formato se respeta la manera de citar ----------
  paso('cambiar')
  await abrir('IEEE')
  await pestana('Hoja')
  await page.getByLabel('Formato').selectOption('informe')
  await quieto()
  assert.equal(await page.evaluate(() => window.escribir.state.doc.attrs.citas), 'ieee')
  await page.getByLabel('Formato').selectOption('apa7')
  await quieto()
  assert.equal(await page.evaluate(() => window.escribir.state.doc.attrs.citas), 'apa')

  // ---------- Entrevista ----------
  paso('entrevista')
  await abrir('Entrevista')
  await irA('Su respuesta')
  await escribir('Nací en Puno.')
  await teclas('Enter')
  await escribir('¿Y cuándo llegó a Lima?')
  await teclas('Enter')
  await escribir('¿Llegar? Llegué dos veces.')
  const p = await parrafos()
  assert.deepEqual(
    p.filter(([, t]) => t).map(([e, t]) => e + ': ' + t),
    ['normal: Nací en Puno.', 'pregunta: ¿Y cuándo llegó a Lima?', 'normal: ¿Llegar? Llegué dos veces.'],
  )
  // Usó la segunda pregunta de la plantilla, sin dejar otra vacía en medio
  assert.deepEqual(
    p.slice(4, 9).map(([e]) => e),
    ['pregunta', 'normal', 'pregunta', 'normal', 'destacado'],
  )
  await teclas('Enter')
  await escribir('¿')
  assert.equal((await parrafos()).filter(([e, t]) => e === 'pregunta' && t === '¿').length, 1)
  await teclas('Backspace')
  assert.equal(
    (await parrafos()).filter(([e, t]) => e === 'normal' && t === '¿').length,
    1,
    'Retroceso lo deja como estaba',
  )

  // ---------- Renglones por hoja ----------
  // Medidos en Word: el aire del último renglón puede pasar del margen, pero la letra no
  await abrir('Hoja en blanco')
  for (const [letra, tam, inter, papel, debe] of [
    ['Times New Roman', 12, 2, 'carta', 23],
    ['Times New Roman', 12, 2, 'a4', 25],
    ['Times New Roman', 12, 1.5, 'a4', 34],
    ['Times New Roman', 12, 1, 'carta', 46],
    ['Arial', 11, 1.4, 'a4', 39],
    ['Arial', 11, 2, 'a4', 28],
    ['Calibri', 11, 1.5, 'a4', 34],
  ]) {
    await page.evaluate(
      ([letra, tam, inter, papel]) => {
        const v = window.escribir
        const tr = v.state.tr.insertText(
          Array.from({ length: 900 }, (_, n) => 'palabra' + n).join(' '),
          1,
          v.state.doc.content.size - 1,
        )
        for (const [k, x] of Object.entries({ letra, tam, inter, papel })) tr.setDocAttribute(k, x)
        v.dispatch(tr)
      },
      [letra, tam, inter, papel],
    )
    await page.waitForTimeout(500)
    const van = await page.evaluate(() => {
      const p = document.querySelector('.escTexto > p')
      const alto = parseFloat(getComputedStyle(p).lineHeight)
      return Math.round(
        (p.querySelector('.escCorte').getBoundingClientRect().top - p.getBoundingClientRect().top) / alto,
      )
    })
    assert.equal(van, debe, `${letra} ${tam} a ${inter} en ${papel}`)
  }

  assert.deepEqual(errores, [])
  console.log('formatos: OK')
} finally {
  await browser.close()
}
