// Manejar el editor solo con el teclado: moverse, copiar y pegar, menús, ventanas y teclas que el navegador no debe tomar.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({
  channel: process.env.PLIEGO_CHANNEL || 'msedge',
  headless: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 800 } })
  page.setDefaultTimeout(20000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  // Anota, después de que el editor la atienda, si el navegador se quedó con la tecla
  await page.addInitScript(() => {
    window.tecla = {}
    window.addEventListener('keydown', (e) => setTimeout(() => (window.tecla[e.key] = e.defaultPrevented)))
  })
  const tomada = async (atajo) => {
    const k = atajo.split('+').at(-1)
    await page.evaluate((k) => delete window.tecla[k], k)
    await page.keyboard.press(atajo)
    return (await page.waitForFunction((k) => k in window.tecla && { si: window.tecla[k] }, k)).evaluate(
      (r) => r.si,
    )
  }
  const teclas = async (...lista) => {
    for (const k of lista) await page.keyboard.press(k)
  }
  const elegida = (titulo) =>
    page.waitForFunction(
      (t) => document.querySelector(`[title="${t}"]`)?.classList.contains('selectedTool'),
      titulo,
    )
  const pagina = () => page.getByLabel('Número de página').inputValue()
  const objetos = () => page.locator('.paper .object').count()
  const caja = () => page.locator('.object.selected').evaluate((o) => [o.offsetLeft, o.offsetTop])

  // En el inicio, Ctrl+O abre el selector del editor y Ctrl+S no guarda la página web
  await page.goto(base + '?inicio')
  await page.getByRole('button', { name: 'Documento en blanco' }).waitFor()
  const elegir = page.waitForEvent('filechooser')
  await page.waitForTimeout(400) // Lo que tarda el navegador de pruebas en quedar a la escucha
  await page.keyboard.press('Control+o')
  await elegir
  assert.equal(await tomada('Control+s'), true)

  await page.goto(base + '?ejemplo')
  await page.locator('.paper .object').first().waitFor()
  await page.waitForTimeout(700)
  if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')

  // Teclas que abrirían marcadores, código fuente, impresión o pintarían toda la pantalla
  for (const k of ['d', 'u', 'p', 'a']) assert.equal(await tomada('Control+' + k), true, k)
  assert.match(await page.locator('.toast').innerText(), /imprimir/)

  // Páginas
  const total = await page.locator('.pageLink').count()
  assert.ok(total > 1)
  await page.keyboard.press('End')
  assert.equal(await pagina(), String(total))
  await page.keyboard.press('Home')
  assert.equal(await pagina(), '1')
  await page.keyboard.press('ArrowRight')
  assert.equal(await pagina(), '2')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('PageDown')
  assert.equal(await pagina(), '2')
  await page.keyboard.press('PageUp')

  // Con un botón recién pulsado, los atajos siguen vivos
  await page.getByTitle('Mover por el documento sin cambiar nada (H)').click()
  await page.keyboard.press('t')
  await elegida('Añadir texto (T)')

  // Espacio: mano mientras está pulsada, y vuelve la herramienta que había
  await page.keyboard.down('Space')
  await elegida('Mover por el documento sin cambiar nada (H)')
  await page.keyboard.up('Space')
  await elegida('Añadir texto (T)')

  // Vista previa, de ida y vuelta
  await page.keyboard.press('p')
  await page.getByText('Volver a editar').waitFor()
  await page.keyboard.press('p')
  await page.getByText('Volver a editar').waitFor({ state: 'detached' })

  // Buscar: segunda vez vuelve al campo, F3 avanza
  await page.keyboard.press('Control+f')
  await page.keyboard.type('a')
  const cuenta = page.locator('.findBar small')
  assert.match(await cuenta.innerText(), /^1 de/)
  await page.keyboard.press('F3')
  assert.match(await cuenta.innerText(), /^2 de/)
  await page.keyboard.press('Shift+F3')
  await page.keyboard.press('Control+f')
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Buscar texto')
  await teclas('Escape', 'Escape', 'Home')

  // Escribir, elegir, copiar y pegar un objeto; cada copia queda visible
  await page.keyboard.press('t')
  await page.locator('.paper').click({ position: { x: 60, y: 60 } })
  await page.locator('.object textarea').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('copia mía')
  await page.keyboard.press('Escape')
  const antes = await objetos()
  const origen = await caja()
  await page.keyboard.press('Control+c')
  await teclas('Control+v', 'Control+v')
  assert.equal(await objetos(), antes + 2)
  const tercera = await caja()
  assert.ok(tercera[0] - origen[0] > 20 && tercera[1] - origen[1] > 20)
  assert.equal(await page.locator('.object[aria-label="copia mía"]').count(), 3)
  // Cortar y pegar en otra página lo lleva al mismo sitio, y deshacer lo devuelve
  await page.keyboard.press('Control+x')
  assert.equal(await objetos(), antes + 1)
  await teclas('End', 'Control+v')
  assert.equal(await page.locator('.object[aria-label="copia mía"]').count(), 1)
  await teclas('Control+z', 'Control+z')
  await page.keyboard.press('Home')
  assert.equal(await page.locator('.object[aria-label="copia mía"]').count(), 3)

  // Tab recorre los objetos de la página, Enter escribe y las flechas mueven
  await page
    .locator('.object[aria-label="copia mía"]')
    .first()
    .click({ position: { x: 5, y: 5 } })
  await page.locator('.object textarea').waitFor()
  await page.keyboard.press('Escape')
  const uno = await page.locator('.object.selected').getAttribute('data-id')
  await page.keyboard.press('Tab')
  const dos = await page.locator('.object.selected').getAttribute('data-id')
  assert.notEqual(uno, dos)
  await page.keyboard.press('Shift+Tab')
  assert.equal(await page.locator('.object.selected').getAttribute('data-id'), uno)
  const [x] = await caja()
  await page.keyboard.press('Shift+ArrowRight')
  assert.ok((await caja())[0] > x)
  await page.keyboard.press('Enter')
  await page.locator('.object textarea').waitFor()
  await teclas('Escape', 'Delete')
  assert.equal(await page.locator('.object[aria-label="copia mía"]').count(), 2)

  // Pegar desde fuera: un texto y una captura de pantalla
  const pegar = (texto, foto) =>
    page.evaluate(
      async ([texto, foto]) => {
        const datos = new DataTransfer()
        if (texto) datos.setData('text/plain', texto)
        if (foto) {
          const lienzo = document.createElement('canvas')
          lienzo.width = lienzo.height = 40
          const blob = await new Promise((r) => lienzo.toBlob(r))
          datos.items.add(new File([blob], 'captura.png', { type: 'image/png' }))
        }
        document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: datos, bubbles: true }))
      },
      [texto, foto],
    )
  await pegar('Primera línea\r\nSegunda línea pegada desde otro programa')
  assert.match(await page.locator('.object.selected .mirror').innerText(), /Primera línea\nSegunda/)
  const imagenes = await page.locator('.object.image').count()
  await pegar('', true)
  await page.waitForFunction((n) => document.querySelectorAll('.object.image').length === n + 1, imagenes)
  // Dentro de un campo se pega como siempre, sin crear objetos
  const quedan = await objetos()
  await page.keyboard.press('Control+f')
  await page.getByLabel('Buscar texto').evaluate((c) => {
    const datos = new DataTransfer()
    datos.setData('text/plain', 'hola')
    c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: datos, bubbles: true }))
  })
  assert.equal(await objetos(), quedan)
  await teclas('Escape', 'Escape')

  // Menú de herramientas: M lo abre, las flechas lo recorren y Enter abre la ventana
  await page.keyboard.press('m')
  await page.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Unir PDF')
  await teclas('ArrowDown', 'ArrowDown')
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Girar páginas')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  const ventana = page.getByRole('dialog', { name: 'Herramientas PDF' })
  await ventana.waitFor()
  // Tab no se escapa de la ventana, y Ctrl+S no guarda la página web
  for (let n = 0; n < 14; n++) {
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]')), 'Tab ' + n)
  }
  for (let n = 0; n < 4; n++) await page.keyboard.press('Shift+Tab')
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]')))
  assert.equal(await tomada('Control+s'), true)
  await page.keyboard.press('Escape')
  await ventana.waitFor({ state: 'detached' })
  await teclas('m', 'Escape')
  assert.equal(await page.locator('.toolsMenu').count(), 0)

  // Estructura y ayuda
  await page.keyboard.press('e')
  await page.locator('[role=dialog]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[role=dialog]').waitFor({ state: 'detached' })
  await page.keyboard.press('?')
  await page.locator('.shortcuts').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.shortcuts').waitFor({ state: 'detached' })

  // Zoom y exportar
  await page.keyboard.press('Control+0')
  await page.waitForTimeout(100)
  const zoom = () => page.getByTitle('Nivel de zoom').innerText()
  const z = parseInt(await zoom())
  await page.keyboard.press('Control+-')
  assert.ok(parseInt(await zoom()) < z)
  await page.keyboard.press('Control+0')
  const bajada = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const aviso = page.getByRole('button', { name: /exportar/i }).last()
  await Promise.race([
    bajada,
    page
      .getByText('se superponen o salen')
      .waitFor()
      .then(() => aviso.click()),
  ])
  await bajada
  assert.deepEqual(errores, [])
  console.log('✓ Todo el editor se maneja con el teclado')
} finally {
  await browser.close()
}
