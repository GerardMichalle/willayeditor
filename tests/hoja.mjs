// Ayudas compartidas por las pruebas que trabajan sobre la hoja (fotos.mjs y dibujo.mjs): abrir el editor, arrastrar,
// medir y comparar lo que se edita con lo que dibuja el motor del PDF.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5193/'
export const browser = await chromium.launch({
  channel: process.env.PLIEGO_CHANNEL || 'msedge',
  headless: true,
})
export const errores = []
// Página aparte para comparar fotos: la del editor no deja leerlas
const mesa = await browser.newPage()

export async function abrir(opciones, inicio = '?inicio') {
  const context = await browser.newContext(opciones)
  const page = await context.newPage()
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errores.push(e.message))
  // Vigilar el selector de archivos desde el principio: si se empieza junto con la tecla, a veces llega tarde
  page.on('filechooser', () => {})
  await page.goto(base + inicio)
  if (inicio === '?inicio') await page.getByRole('button', { name: 'Documento en blanco' }).click()
  if (inicio === '?inicio') await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
  await page.locator('.paper').waitFor()
  await page.waitForTimeout(900)
  if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
  return page
}
/** Parte de los puntos de la hoja que cambian entre lo que se edita y lo que dibuja el motor. */
export async function diferencia(page, nombre) {
  await page.keyboard.press('Escape')
  await page.mouse.move(2, 2)
  await page.waitForTimeout(350)
  const editar = await page.locator('.paper').screenshot()
  await page.keyboard.press('p')
  await page.getByText('Volver a editar').waitFor()
  await page.waitForTimeout(300)
  await page.waitForFunction(() => {
    const i = document.querySelector('.paper .raster img')
    return i?.complete && i.naturalWidth && !document.querySelector('.paper .spin')
  })
  await page.waitForTimeout(500)
  const pdf = await page.locator('.paper').screenshot()
  await page.keyboard.press('p')
  await page.getByText('Volver a editar').waitFor({ state: 'detached' })
  await page.waitForTimeout(350)
  const cambio = await mesa.evaluate(
    async (fotos) => {
      const [a, b] = await Promise.all(
        fotos.map(async (f) => {
          const m = await createImageBitmap(await (await fetch('data:image/png;base64,' + f)).blob())
          const c = new OffscreenCanvas(m.width, m.height),
            x = c.getContext('2d')
          x.drawImage(m, 0, 0)
          return x.getImageData(0, 0, m.width, m.height)
        }),
      )
      if (a.width !== b.width || a.height !== b.height) return 1
      let n = 0
      for (let i = 0; i < a.data.length; i += 4)
        if (Math.max(...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - b.data[i + k]))) > 48) n++
      return n / (a.data.length / 4)
    },
    [editar, pdf].map((b) => b.toString('base64')),
  )
  if (process.env.FOTOS)
    await Promise.all(
      [editar, pdf].map(async (f, k) =>
        (await import('node:fs/promises')).writeFile(
          `${process.env.FOTOS}/${nombre}-${k ? 'pdf' : 'editar'}.png`,
          f,
        ),
      ),
    )
  assert.ok(cambio < 0.006, `${nombre}: ${(cambio * 100).toFixed(2)} % distinto`)
}
export const caja = (page) =>
  page.locator('.marco').evaluate((e) => {
    const s = e.style
    return {
      x: parseFloat(s.left),
      y: parseFloat(s.top),
      w: parseFloat(s.width),
      h: parseFloat(s.height),
      giro: parseFloat(/rotate\((.+)deg/.exec(s.transform)?.[1] || 0),
    }
  })
export async function arrastrar(page, donde, dx, dy, teclas = []) {
  const r = await page.locator(donde).boundingBox()
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await page.mouse.down()
  for (const t of teclas) await page.keyboard.down(t)
  await page.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy, { steps: 6 })
  await page.mouse.up()
  for (const t of teclas) await page.keyboard.up(t)
}
export const cerca = (a, b, margen = 0.6) => assert.ok(Math.abs(a - b) <= margen, `${a} no es ${b}`)
