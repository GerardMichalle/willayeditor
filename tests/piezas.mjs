// Lo que se pone en la hoja se tiene que poder quitar, y una imagen o una tabla no se separa de su título.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  const abrir = async (formato = 'Hoja en blanco') => {
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    const elegir = page.getByRole('dialog', { name: 'Documento en blanco' })
    await elegir.getByText(formato, { exact: true }).click()
    await page.waitForFunction(() => window.escribir?.hasFocus())
  }
  const escribir = (t) => page.keyboard.type(t)
  const teclas = async (...ts) => {
    for (const t of ts) await page.keyboard.press(t)
  }
  /** La hoja en pocas letras: F imagen, T tabla, I índice, L y N título y nota vacíos, · renglón vacío. */
  const hoja = () =>
    page.evaluate(() =>
      window.escribir.state.doc.content.content
        .map((n) => {
          const pieza = { figura: 'F', table: 'T', indice: 'I' }[n.type.name]
          if (pieza) return pieza
          const e = n.attrs.estilo
          if (n.content.size) return e === 'leyenda' ? `L(${n.textContent})` : n.textContent
          return e === 'leyenda' ? 'L' : e === 'nota' ? 'N' : e === 'normal' ? '·' : e
        })
        .join(' '),
    )
  const elegido = () => page.evaluate(() => window.escribir.state.selection.node?.type.name)
  const donde = () => page.evaluate(() => window.escribir.state.selection.$from.index(0))
  const cuantas = () =>
    page.evaluate(
      () => (JSON.stringify(window.escribir.state.doc).match(/"figura","attrs":{"src/g) ?? []).length,
    )
  const imagen = async () => {
    const n = await cuantas()
    await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 90
      c.height = 60
      c.getContext('2d').fillRect(0, 0, 90, 60)
      c.toBlob((x) => {
        const d = new DataTransfer()
        d.items.add(new File([x], 'foto.png', { type: 'image/png' }))
        const pegar = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })
        window.escribir.dom.dispatchEvent(pegar)
      })
    })
    for (let i = 0; i < 100 && (await cuantas()) === n; i++) await page.waitForTimeout(20)
    assert.equal(await cuantas(), n + 1)
  }
  const barra = page.getByRole('navigation', { name: 'Herramientas de escritura' })
  const tabla = async () => {
    await barra.getByTitle(/tabla/i).first().click()
    await page.locator('.elegirTabla button').nth(1).click()
    await page.waitForFunction(() => window.escribir.hasFocus())
  }
  const tocar = (n = 0) => page.locator('.escFigura img').nth(n).click()

  // ---------- Al borrar una imagen, su título vacío se va con ella ----------
  await abrir()
  await escribir('Uno')
  await teclas('Enter')
  await imagen()
  assert.equal(await hoja(), 'Uno F L ·')
  await tocar()
  await teclas('Delete')
  assert.equal(await hoja(), 'Uno ·')
  await teclas('Control+z')
  assert.equal(await hoja(), 'Uno F L ·', 'Deshacer devuelve la imagen con su título')
  await tocar()
  await page.getByRole('toolbar', { name: 'Imagen' }).getByTitle('Borrar la imagen').click()
  assert.equal(await hoja(), 'Uno ·')

  // ---------- Lo que ya se escribió no se pierde ----------
  await imagen()
  await escribir('Mi foto')
  await tocar()
  await teclas('Backspace')
  assert.equal(await hoja(), 'Uno L(Mi foto) ·')
  await page.locator('[data-clase=leyenda]').click()
  await teclas('End', ...Array(7).fill('Backspace'))
  assert.equal(await hoja(), 'Uno L ·')
  await teclas('Backspace')
  assert.equal(await hoja(), 'Uno ·')

  // ---------- El título vacío se quita desde cualquier sitio ----------
  await imagen()
  await teclas('Backspace')
  assert.equal(await hoja(), 'Uno F ·')
  assert.equal(await elegido(), 'figura', 'La imagen queda elegida')
  await teclas('Backspace')
  assert.equal(await hoja(), 'Uno ·')
  await imagen()
  await page.locator('[data-clase=leyenda]').click({ clickCount: 3 })
  await teclas('Delete')
  assert.equal(await hoja(), 'Uno F ·')
  await abrir()
  await tabla()
  assert.equal(await hoja(), 'L T ·')
  await teclas('Control+Home', 'Backspace')
  assert.equal(await hoja(), 'T ·', 'También cuando es lo primero de la hoja')

  // ---------- Dos imágenes seguidas, copiar, cortar y pegar ----------
  await abrir()
  await escribir('Uno')
  await teclas('Enter')
  await imagen()
  await imagen()
  assert.equal(await hoja(), 'Uno F L F L ·', 'La segunda no se mete entre la primera y su título')
  await abrir()
  await escribir('Uno')
  await teclas('Enter')
  await imagen()
  await escribir('Mi foto')
  await teclas('Enter')
  await escribir('Dos')
  await tocar()
  await teclas('Control+c', 'Control+v')
  assert.equal(await hoja(), 'Uno F L(Mi foto) F L(Mi foto) Dos')
  assert.deepEqual(
    await page.locator('[data-clase=leyenda]').evaluateAll((l) => l.map((e) => e.dataset.marca)),
    ['Figura 1', 'Figura 2'],
  )
  await tocar(1)
  await teclas('Control+x')
  assert.equal(await hoja(), 'Uno F L(Mi foto) Dos')
  await teclas('Control+Home', 'Control+v')
  assert.ok((await hoja()).includes('F L(Mi foto) '), 'Cortar se lleva el título')
  assert.equal((await hoja()).match(/L\(Mi foto\)/g).length, 2)

  // ---------- Tablas e índice ----------
  await abrir()
  await escribir('Uno')
  await teclas('Enter')
  await tabla()
  await page.getByRole('toolbar', { name: 'Tabla' }).getByTitle('Borrar la tabla').click()
  assert.equal(await hoja(), 'Uno ·')
  await tabla()
  await escribir('dato')
  await teclas('Control+End', 'Backspace')
  assert.equal(await hoja(), 'Uno L T ·', 'Primero queda elegida')
  await teclas('Delete')
  assert.equal(
    await page
      .locator('.escTexto table')
      .innerText()
      .then((t) => t.trim()),
    '',
    'Suprimir vacía',
  )
  await teclas('Control+End', 'Backspace', 'Backspace')
  assert.equal(await hoja(), 'Uno ·', 'Retroceso la quita')
  await teclas('Control+Home', 'Control+Alt+1')
  await teclas('Control+End')
  await barra.getByTitle('Insertar índice').click()
  assert.match(await hoja(), /Índice I/)
  await page.locator('.escIndice').click()
  await teclas('Delete')
  assert.doesNotMatch(await hoja(), /Índice|I /)

  // ---------- Enter y viñetas en el título ----------
  await abrir()
  await tabla()
  await teclas('Control+Home')
  await escribir('Faltas')
  await teclas('Enter')
  assert.equal(await hoja(), 'L(Faltas) T ·', 'Enter no mete nada entre el título y su tabla')
  assert.equal(await donde(), 1)
  await teclas('Control+Home', 'Control+Shift+8')
  assert.equal(await page.locator('[data-clase=leyenda]').getAttribute('data-marca'), 'Tabla 1')
  await abrir('APA 7')
  await teclas('Control+End')
  await imagen()
  await escribir('Mapa')
  const antes = await hoja()
  await teclas('Enter')
  assert.equal(await hoja(), antes)
  assert.ok(antes.endsWith('L(Mapa) F N ·'))
  assert.equal(await page.evaluate(() => window.escribir.state.selection.$from.parent.attrs.estilo), 'nota')

  // ---------- Siempre se puede escribir arriba y abajo ----------
  await abrir()
  await imagen()
  await teclas('Control+Home')
  await escribir('Arriba')
  await teclas('Control+End')
  await escribir('Abajo')
  assert.equal(await hoja(), 'Arriba F L Abajo')
  await abrir()
  await teclas('Control+Alt+1')
  await escribir('a')
  await teclas('Backspace', 'Backspace')
  assert.equal(await hoja(), '·', 'Un título vacío vuelve a ser un renglón normal')

  // ---------- Un tabulador suelto no rompe la descarga ----------
  await abrir()
  await imagen()
  await teclas('Tab')
  const [pdf] = await Promise.all([page.waitForEvent('download'), teclas('Control+s')])
  assert.ok(pdf.suggestedFilename().endsWith('.pdf'))

  // ---------- Cualquier formato se vacía entero, por arriba y por abajo ----------
  await page.goto(base + '?inicio')
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  const formatos = await page.locator('.elegirFormatos strong').allTextContents()
  assert.equal(formatos.length, 12)
  for (const f of formatos)
    for (const [ir, tecla] of [
      ['Control+End', 'Backspace'],
      ['Control+Home', 'Delete'],
    ]) {
      await abrir(f)
      await imagen()
      await teclas(ir)
      for (let i = 0; i < 1500 && (await hoja()) !== '·'; i++) await teclas(tecla)
      assert.equal(await hoja(), '·', `Formato ${f}: ${tecla} lo borra todo`)
    }

  assert.deepEqual(errores, [])
  console.log('piezas: OK')
} finally {
  await browser.close()
}
