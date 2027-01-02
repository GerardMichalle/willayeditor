// Todas las páginas seguidas: se recorren con la rueda o el dedo, se edita la que está a la vista y tocar otra basta
// para trabajar en ella. Lo que queda lejos no ocupa nada.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrir, browser, errores } from './hoja.mjs'

const carpeta = await mkdtemp(join(tmpdir(), 'willay-recorrer-'))
const pdf = join(carpeta, 'veinte.pdf')
execFileSync('.venv/Scripts/python.exe', [
  '-c',
  `
import sys, pymupdf
d = pymupdf.open()
for n in range(20):
    ancha = n in (3, 4)
    p = d.new_page(width=900 if ancha else 595, height=600 if ancha else 842)
    p.insert_text((60, 80), f"Hoja {n + 1} arriba", fontsize=16)
    p.insert_text((60, p.rect.height - 60), f"Hoja {n + 1} abajo", fontsize=16)
d.save(sys.argv[1])
`,
  pdf,
])
async function conPdf(opciones) {
  const page = await abrir(opciones)
  await page.getByRole('button', { name: 'Inicio' }).first().click()
  await page.locator('input[type=file]').first().setInputFiles(pdf)
  await page.getByLabel('Hoja 1 arriba').waitFor()
  await page.waitForTimeout(700)
  return page
}
const numero = (page) => page.evaluate(() => +document.querySelector('[aria-label="Número de página"]').value)
const deLaHoja = (page) => page.locator('.paper .object.text').first().getAttribute('aria-label')
const centro = async (page) => {
  const c = await page.locator('.surface').boundingBox()
  return [c.x + c.width / 2, c.y + c.height / 2]
}
const rueda = async (page, total) => {
  const [x, y] = await centro(page)
  await page.mouse.move(x, y)
  for (let n = 0; n < Math.abs(total); n += 200) {
    await page.mouse.wheel(0, Math.sign(total) * 200)
    await page.waitForTimeout(25)
  }
  await page.waitForTimeout(450)
}
/** Dónde se ve en pantalla el borde de arriba de una página. */
const borde = (page, n) =>
  page.evaluate((n) => document.querySelector(`.vecina[data-hoja="${n - 1}"]`).getBoundingClientRect().top, n)

try {
  const page = await conPdf({ viewport: { width: 1366, height: 768 } })

  // La rueda pasa de una página a otra, y el número y la miniatura la siguen
  await rueda(page, 2600)
  const llego = await numero(page)
  assert.ok(llego >= 3, 'llegó a ' + llego)
  assert.equal(await deLaHoja(page), `Hoja ${llego} arriba`)
  assert.equal((await page.locator('.pageItem.current').innerText()).trim(), String(llego))
  assert.equal(await page.locator('.paper').count(), 1)
  await rueda(page, -6000)
  assert.equal(await numero(page), 1)
  await rueda(page, 40000)
  assert.equal(await numero(page), 20)
  assert.ok((await page.locator('.vecina').count()) < 7, 'solo existen las que están cerca')

  // Ir a una página desde el panel, las flechas o el número la deja arriba, y ahí se queda
  await page.getByTitle('Página 7', { exact: true }).click()
  await page.waitForTimeout(500)
  assert.equal(await numero(page), 7)
  const arriba = (await page.locator('.surface').boundingBox()).y
  assert.ok(Math.abs((await borde(page, 7)) - arriba - 14) < 3)
  await page.getByLabel('Número de página').fill('5')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  assert.equal(await deLaHoja(page), 'Hoja 5 arriba')
  await page.waitForTimeout(400)
  assert.equal(await numero(page), 5)

  // Un clic en el texto de otra página lo elige sin mover la vista
  await page.getByTitle('Página 9', { exact: true }).click()
  await page.waitForTimeout(400)
  await rueda(page, 800)
  const actual = await numero(page),
    otra = actual === 9 ? 10 : 9
  const antes = await borde(page, otra),
    hoja = await page.locator(`.vecina[data-hoja="${otra - 1}"]`).boundingBox()
  const escala = hoja.width / 595
  await page.mouse.click(hoja.x + 90 * escala, hoja.y + (otra === 10 ? 76 : 842 - 64) * escala)
  await page.waitForTimeout(300)
  assert.equal(await numero(page), otra)
  const elegido = `Hoja ${otra} ${otra === 10 ? 'arriba' : 'abajo'}`
  assert.equal(await page.locator('.paper .object.text.selected').getAttribute('aria-label'), elegido)
  assert.ok(Math.abs((await borde(page, otra)) - antes) < 1.5, 'la vista no saltó')

  // Lo que se escribe queda en su página, también al irse, volver y deshacer
  await page.keyboard.press('Enter')
  await page.locator('.paper textarea').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Cambiado')
  await rueda(page, 3000)
  const lejos = await numero(page)
  assert.ok(lejos > otra)
  assert.equal(await page.locator('.paper textarea').count(), 0)
  await page.getByTitle('Página ' + otra, { exact: true }).click()
  await page.locator('.paper [aria-label="Cambiado"]').waitFor()
  await rueda(page, 3000)
  await page.keyboard.press('Control+z')
  await page.locator(`.paper [aria-label="${elegido}"]`).waitFor()
  assert.equal(await numero(page), otra)

  // Con algo elegido a la vista, un pequeño desplazamiento no lo suelta
  await page.getByTitle('Página 12', { exact: true }).click()
  await page.getByLabel('Hoja 12 abajo').waitFor()
  await rueda(page, 400)
  await page.getByLabel('Hoja 12 abajo').click()
  await rueda(page, 200)
  assert.equal(await page.locator('.paper .object.text.selected').count(), 1)
  await page.keyboard.press('Escape')

  // Acercar y alejar no cambia de página ni se va de lugar
  await page.getByTitle('Página 15', { exact: true }).click()
  await rueda(page, 400)
  const conZoom = await numero(page)
  const ancho = () => page.evaluate(() => document.querySelector('.paper').getBoundingClientRect().width)
  const deAncho = await ancho()
  for (let n = 0; n < 4; n++) await page.getByTitle('Acercar (Ctrl y +)').click()
  await page.waitForTimeout(500)
  assert.ok((await ancho()) > deAncho * 1.2)
  assert.equal(await numero(page), conZoom)
  for (let n = 0; n < 8; n++) await page.getByTitle('Alejar (Ctrl y −)').click()
  await page.waitForTimeout(500)
  assert.equal(await numero(page), conZoom)
  assert.equal(await page.locator('.paper').count(), 1)

  // Un trazo empezado en otra página se dibuja en esa
  await page.getByTitle('Página 2', { exact: true }).click()
  await page.waitForTimeout(400)
  await rueda(page, 800)
  await page.keyboard.press('l')
  const sig = await page.locator('.vecina[data-hoja="2"]').boundingBox(),
    y0 = Math.max(sig.y + 30, 150)
  await page.mouse.move(sig.x + 60, y0)
  await page.mouse.down()
  await page.mouse.move(sig.x + 160, y0 + 20, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(300)
  assert.equal(await numero(page), 3)
  assert.equal(await page.locator('.paper .trazos').count(), 1)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('v')

  // Añadir, quitar y mover páginas
  const opcion = async (n, cual) => {
    await page.getByTitle('Página ' + n, { exact: true }).hover()
    await page.getByTitle('Opciones página ' + n, { exact: true }).click()
    await page.locator('.pageMore .menu').getByRole('button', { name: cual, exact: true }).click()
    await page.waitForTimeout(400)
  }
  await page.getByTitle('Página 2', { exact: true }).click()
  await opcion(2, 'Duplicar')
  assert.equal(await page.locator('.pageItem').count(), 21)
  await opcion(3, 'Eliminar')
  assert.equal(await page.locator('.pageItem').count(), 20)
  await page.getByTitle('Página 20', { exact: true }).click()
  await page.waitForTimeout(400)
  await opcion(20, 'Eliminar')
  assert.equal(await numero(page), 19)
  assert.equal(await deLaHoja(page), 'Hoja 19 arriba')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(400)
  assert.equal(await page.locator('.pageItem').count(), 20)

  // En la vista previa también se recorren, sin poder tocar nada
  await page.keyboard.press('p')
  await page.getByText('Volver a editar').waitFor()
  await rueda(page, -3000)
  const enPrevia = await numero(page)
  assert.ok(enPrevia < 19)
  await page.keyboard.press('p')
  await page.waitForTimeout(300)
  assert.equal(await numero(page), enPrevia)
  await page.context().close()

  // Con el dedo: desliza, toca un texto de otra página y acerca con dos dedos
  const cel = await conPdf({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  const cdp = await cel.context().newCDPSession(cel)
  const [cx, cy] = await centro(cel)
  const dedo = (type, ...puntos) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) })
  /** Sube la hoja con pasadas cortas del dedo. */
  const desliza = async (total) => {
    for (let falta = total; falta > 0; falta -= 300) {
      await dedo('touchStart', [cx, cy + 150])
      for (let d = 0; d <= Math.min(300, falta); d += 20) {
        await dedo('touchMove', [cx, cy + 150 - d])
        await cel.waitForTimeout(8)
      }
      await cel.waitForTimeout(60)
      await dedo('touchEnd')
    }
    // Sigue un poco por el impulso: se espera a que se detenga
    await cel.evaluate(async () => {
      const s = document.querySelector('.surface')
      for (let antes = -1; antes !== s.scrollTop; await new Promise((ok) => setTimeout(ok, 300)))
        antes = s.scrollTop
    })
  }
  await desliza(1500)
  const enCel = await deLaHoja(cel)
  assert.notEqual(enCel, 'Hoja 1 arriba')
  await desliza(420)
  const fuera = await cel.evaluate(() => {
    const activa = document.querySelector('.encima').getBoundingClientRect().top,
      caja = document.querySelector('.surface').getBoundingClientRect()
    for (const v of document.querySelectorAll('.vecina')) {
      const r = v.getBoundingClientRect()
      if (Math.abs(r.top - activa) < 2) continue
      const s = r.width / ([3, 4].includes(+v.dataset.hoja) ? 900 : 595)
      for (const [donde, y] of [
        ['arriba', r.top + 75 * s],
        ['abajo', r.bottom - 65 * s],
      ])
        if (y > caja.top + 20 && y < caja.bottom - 90)
          return { x: r.left + 90 * s, y, texto: `Hoja ${+v.dataset.hoja + 1} ${donde}` }
    }
  })
  if (fuera) {
    await cel.touchscreen.tap(fuera.x, fuera.y)
    await cel.waitForTimeout(350)
    assert.equal(await cel.locator('.paper .object.text.selected').getAttribute('aria-label'), fuera.texto)
    await cel.touchscreen.tap(cx, cy)
    await cel.waitForTimeout(200)
  } else console.log('  (sin texto vecino a la vista en el celular)')
  const mide = () => cel.evaluate(() => document.querySelector('.paper').getBoundingClientRect().width)
  const antesDeAcercar = await mide(),
    enEsa = await deLaHoja(cel)
  await dedo('touchStart', [cx - 50, cy], [cx + 50, cy])
  for (let d = 56; d <= 100; d += 6) await dedo('touchMove', [cx - d, cy], [cx + d, cy])
  await dedo('touchEnd')
  await cel.waitForTimeout(600)
  assert.ok((await mide()) > antesDeAcercar * 1.6, 'acercó')
  assert.equal(await deLaHoja(cel), enEsa)
  await desliza(500)
  assert.equal(await cel.locator('.paper').count(), 1)

  assert.deepEqual(errores, [])
  console.log('recorrer: bien')
} finally {
  await browser.close()
  await rm(carpeta, { recursive: true, force: true })
}
