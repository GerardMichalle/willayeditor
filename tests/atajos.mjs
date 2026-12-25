// Atajos de una letra, aviso de privacidad e iconos del menú Herramientas.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const fotos = process.env.PLIEGO_FOTOS
const browser = await chromium.launch({
  channel: process.env.PLIEGO_CHANNEL || 'msedge',
  headless: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 } })
  page.setDefaultTimeout(20000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  const foto = (n) => fotos && page.screenshot({ path: `${fotos}/atajos-${n}.png` })
  const boton = (titulo) => page.getByTitle(titulo, { exact: true })
  const elegida = async (titulo) =>
    assert.match((await boton(titulo).getAttribute('class')) || '', /selectedTool/, titulo)

  await page.goto(base + '?inicio')
  await page.getByText('Tus archivos no salen de tu equipo').waitFor()
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
  await page.locator('.paper').waitFor()
  await page.waitForTimeout(700)
  if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')

  // Cada letra activa la herramienta que anuncia su botón
  for (const [tecla, titulo] of [
    ['h', 'Mover por el documento sin cambiar nada (H)'],
    ['v', 'Editar texto (V)'],
    ['t', 'Añadir texto (T)'],
    ['r', 'Resaltar (R)'],
    ['l', 'Dibujar flechas, figuras y marcas (L)'],
    ['n', 'Añadir nota (N)'],
    ['H', 'Mover por el documento sin cambiar nada (H)'],
  ]) {
    await page.keyboard.press(tecla)
    await elegida(titulo)
  }
  const elegir = page.waitForEvent('filechooser')
  await page.waitForTimeout(400) // Lo que tarda el navegador de pruebas en quedar a la escucha
  await page.keyboard.press('i')
  await elegir

  // El código QR también, y Esc lo cierra
  await page.keyboard.press('q')
  const qr = page.getByRole('dialog', { name: 'Código QR' })
  await qr.waitFor()
  assert.equal(await qr.getByLabel('Enlace o texto').inputValue(), '')
  await page.keyboard.press('Escape')
  await qr.waitFor({ state: 'detached' })

  // La firma se abre y la letra no se cuela en sus campos
  await page.keyboard.press('f')
  const firma = page.getByRole('dialog', { name: 'Firma y sellos' })
  await firma.waitFor()
  for (const campo of await firma.locator('input:not([type=file]):not([type=range]), textarea').all())
    assert.notEqual(await campo.inputValue(), 'f')
  await page.keyboard.press('h')
  assert.equal(await firma.count(), 1)
  await firma
    .getByTitle(/^Cerrar/)
    .first()
    .click()
  await firma.waitFor({ state: 'detached' })

  // Al escribir, las letras son texto y no cambian de herramienta
  await page.keyboard.press('t')
  await page.locator('.paper').click({ position: { x: 200, y: 200 } })
  await page.locator('.object textarea').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('hvtnrifqabs')
  assert.equal(await page.locator('.object textarea').inputValue(), 'hvtnrifqabs')
  await page.keyboard.press('Escape')

  // Con Ctrl siguen mandando los de siempre
  await page.keyboard.press('Control+f')
  await page.locator('.findBar').waitFor()
  await page.keyboard.press('Escape')

  await boton('Archivo y proyecto').click()
  await foto('menu-archivo')
  await page.getByRole('button', { name: 'Ayuda y atajos', exact: true }).first().click()
  assert.equal(await page.locator('.shortcuts section').count(), 7)
  await page.waitForTimeout(400)
  await foto('ayuda')
  await page.getByRole('button', { name: 'Entendido' }).click()

  // Privacidad: visible en el pie y explicada al tocarla
  await page.getByRole('button', { name: 'Procesamiento local seguro' }).click()
  assert.match(await page.locator('.toast').innerText(), /no salen de tu equipo/)

  // Los trece iconos son de la misma familia, y la ventana de cada herramienta usa el suyo
  await boton('Herramientas PDF (M)').click()
  assert.equal(await page.locator('.toolsMenu button').count(), 13)
  assert.equal(await page.locator('.toolsMenu svg.herramienta').count(), 13)
  const grosores = await page
    .locator('.toolsMenu svg.herramienta path:not(.barra)')
    .evaluateAll((l) => [...new Set(l.map((p) => getComputedStyle(p).strokeWidth))])
  assert.equal(grosores.length, 1)
  for (const nombre of [
    'Numerar páginas',
    'Código QR',
    'Censurar datos',
    'Combinar con lista',
    'Flujos en 1 clic',
  ]) {
    if (!(await page.locator('.toolsMenu').count())) await boton('Herramientas PDF (M)').click()
    await page.locator('.toolsMenu').getByRole('button', { name: nombre }).click()
    await page.locator('.dialogTitle svg.herramienta').waitFor()
    await page.waitForTimeout(350)
    await foto(nombre.split(' ')[0].toLowerCase())
    await page.locator('.dialogTitle button').last().click()
    await page.locator('.dialogTitle').waitFor({ state: 'detached' })
  }

  // El pie cabe en cualquier ancho
  for (const width of [1920, 1366, 1100, 1024, 900, 820, 768, 760, 700, 600, 480, 430, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForTimeout(60)
    const mal = await page.evaluate(() => {
      const cajas = [...document.querySelectorAll('footer > *')]
        .filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width)
        .map((e) => e.getBoundingClientRect())
      const f = document.querySelector('footer')
      const partido = [...f.querySelectorAll('button')].some((b) => b.getBoundingClientRect().height > 30)
      return (
        f.scrollWidth > f.clientWidth + 1 ||
        partido ||
        cajas.some((c, i) => i && c.left < cajas[i - 1].right - 1) ||
        cajas.at(-1).right > innerWidth + 1
      )
    })
    assert.equal(mal, false, 'pie a ' + width)
  }
  await foto('pie-320')
  assert.deepEqual(errores, [])
  console.log('✓ Atajos de una letra, privacidad, iconos y pie')
} finally {
  await browser.close()
}
