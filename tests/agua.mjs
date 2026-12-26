// El agua de Max AI: si la PC va lenta un momento o se reinicia la tarjeta gráfica, descansa y vuelve sola.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({
  channel: process.env.PLIEGO_CHANNEL || 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark' })
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  await page.addInitScript(() => {
    window.cuadros = 0
    const pintar = WebGL2RenderingContext.prototype.drawArrays
    WebGL2RenderingContext.prototype.drawArrays = function (...x) {
      window.gl = this
      window.cuadros++
      return pintar.apply(this, x)
    }
  })
  await page.goto(url + '?ejemplo')
  await page
    .getByRole('button', { name: /Max AI/ })
    .first()
    .click()
  const panel = page.locator('.maxPronto')
  await panel.waitFor()
  await page.waitForTimeout(2500)
  const conAgua = () => page.locator('.maxPronto.conAgua').count()
  const caja = await panel.boundingBox()
  const mover = async () => {
    for (let i = 0; i < 25; i++) {
      await page.mouse.move(caja.x + 60 + i * 7, caja.y + 80 + (i % 5) * 20)
      await page.waitForTimeout(16)
    }
  }
  /** ¿Se está moviendo? */
  const porSegundo = async () => {
    const antes = await page.evaluate(() => window.cuadros)
    await page.waitForTimeout(1000)
    return (await page.evaluate(() => window.cuadros)) - antes
  }
  if (!(await conAgua())) console.log('agua: este equipo no tiene tarjeta gráfica para probarla')
  else {
    // La PC se pone lenta: puede quedarse quieta, pero sin perder su imagen
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 })
    await mover()
    await page.waitForTimeout(6000)
    assert.equal(await conAgua(), 1, 'No se cambia por el fondo liso')
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await page.waitForTimeout(4300)
    await mover()
    assert.ok((await porSegundo()) > 20, 'Con la PC libre, el cursor la vuelve a mover')

    // La tarjeta gráfica se reinicia
    await page.evaluate(() => (window.fuera = window.gl.getExtension('WEBGL_lose_context')).loseContext())
    await page.waitForFunction(() => !document.querySelector('.conAgua'))
    await page.evaluate(() => window.fuera.restoreContext())
    await page.waitForFunction(() => document.querySelector('.conAgua'))
    await mover()
    assert.ok((await porSegundo()) > 20, 'Al volver la tarjeta, vuelve el agua')
    assert.deepEqual(errores, [])
    console.log('agua: OK')
  }
} finally {
  await browser.close()
}
