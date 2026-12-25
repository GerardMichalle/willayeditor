// Notas adhesivas: pegar, escribir, cambiar color y tamaño, no estorbar al texto, borrador, deshacer y exportar.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  for (const movil of [false, true]) {
    const context = await browser.newContext(
      movil
        ? { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }
        : { viewport: { width: 1366, height: 800 } },
    )
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await page.locator('.paper').waitFor()
    await page.waitForTimeout(600)
    if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')

    const nota = page.locator('.object.note').first()
    const texto = page.getByLabel('Editar contenido del texto')
    const medida = () =>
      nota.evaluate((e) => ['left', 'top', 'width', 'height'].map((k) => Math.round(parseFloat(e.style[k]))))
    const papel = () => nota.locator('.papel').evaluate((e) => getComputedStyle(e).backgroundColor)
    const tocar = (donde) => (movil ? donde.tap() : donde.click())

    // Un texto normal debajo: la nota lo puede tapar sin avisar que se cruzan
    await page.getByTitle('Añadir texto (T)').click()
    await page.locator('.paper').click({ position: { x: 90, y: 120 } })
    await texto.fill('Texto de abajo')
    await page.keyboard.press('Escape')

    await page.getByTitle('Añadir nota (N)').click()
    await page.locator('.paper').click({ position: { x: 80, y: 110 } })
    assert.equal(await texto.getAttribute('placeholder'), 'Escribe tu nota')
    await texto.fill('Llamar al papá de Luis')
    assert.equal(await papel(), 'rgb(255, 241, 163)')
    await tocar(page.getByTitle('Nota color rosado'))
    assert.equal(await papel(), 'rgb(255, 211, 222)')
    assert.equal(await page.locator('.warn').count(), 0)

    // Crece con el texto y vuelve al alto elegido
    const [, , ancho, alto] = await medida()
    await texto.fill(Array(14).fill('Otra línea').join('\n'))
    assert.ok((await medida())[3] > alto + 50)
    await texto.fill('Llamar al papá de Luis')
    assert.deepEqual((await medida()).slice(2), [ancho, alto])
    await page.keyboard.press('Escape')

    // En el celular el primer toque elige la nota y el segundo escribe
    await page.locator('.surface').click({ position: { x: 4, y: 4 } })
    await tocar(nota)
    assert.equal(await texto.count(), movil ? 0 : 1)
    if (movil) {
      await page.waitForTimeout(350)
      await tocar(nota)
      assert.equal(await texto.count(), 1)
    }
    await page.keyboard.press('Escape')

    // La esquina agranda el papel sin tocar el tamaño de la letra
    const esquina = await nota.locator('.handle.se').boundingBox()
    const letra = () => nota.locator('.mirror').evaluate((e) => e.style.fontSize)
    const antes = await letra()
    await page.mouse.move(esquina.x + 4, esquina.y + 4)
    await page.mouse.down()
    await page.mouse.move(esquina.x + 44, esquina.y + 34, { steps: 6 })
    await page.mouse.up()
    const grande = await medida()
    assert.ok(grande[2] > ancho + 20 && grande[3] > alto + 15)
    assert.equal(await letra(), antes)

    // Deshacer y rehacer
    await page.getByTitle('Deshacer (Ctrl+Z)').click()
    assert.deepEqual((await medida()).slice(2), [ancho, alto])
    await page.getByTitle('Rehacer (Ctrl+Y)').click()
    assert.deepEqual(await medida(), grande)

    // El borrador conserva color, tamaño y texto
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.abrirBorrador').first().click()
    await nota.waitFor()
    assert.deepEqual(await medida(), grande)
    assert.equal(await papel(), 'rgb(255, 211, 222)')
    assert.equal(await nota.getAttribute('aria-label'), 'Nota Llamar al papá de Luis')

    const [archivo] = await Promise.all([
      page.waitForEvent('download', { timeout: 40000 }),
      page.getByTitle('Exportar PDF (Ctrl+S)').click(),
    ])
    assert.ok(archivo.suggestedFilename().endsWith('.pdf'))
    if (process.env.SALIDA) await archivo.saveAs(process.env.SALIDA + (movil ? '-cel' : '-pc') + '.pdf')
    assert.deepEqual(errores, [])
    await context.close()
  }
  console.log('notas ok')
} finally {
  await browser.close()
}
