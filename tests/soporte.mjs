// Soporte: conversación con Max, atajos a las herramientas, paso al equipo y mensaje listo para enviar.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const fotos = process.env.PLIEGO_FOTOS
const browser = await chromium.launch({
  channel: process.env.PLIEGO_CHANNEL || 'msedge',
  headless: true,
})
try {
  for (const movil of [false, true]) {
    const context = await browser.newContext(
      movil
        ? {
            viewport: { width: 390, height: 800 },
            hasTouch: true,
            isMobile: true,
          }
        : { viewport: { width: 1366, height: 800 } },
    )
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    const caja = page.getByRole('dialog', { name: 'Soporte' })
    const foto = (n) =>
      fotos &&
      page.screenshot({
        path: `${fotos}/soporte-${movil ? 'cel' : 'pc'}-${n}.png`,
      })
    const callado = () => page.waitForFunction(() => !document.querySelector('.soporteMensaje.puntos'))
    const dichos = () => caja.locator('.soporteMensaje:not(.puntos)').allInnerTexts()
    const escribir = async (texto) => {
      await caja.getByLabel('Escribe tu duda').fill(texto)
      await caja.getByRole('button', { name: 'Enviar', exact: true }).click()
    }

    // Sin documento: saluda, y el botón lleva primero a abrir uno
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Soporte' }).first().click()
    // El saludo ya está al abrir: la ventana nunca aparece vacía
    await caja.getByText(/^¡Buen[ao]s (días|tardes|noches)! Soy Max/).waitFor({ timeout: 400 })
    await callado()
    // Los temas se ven completos desde el principio
    const temas = caja.locator('.soporteOpciones button')
    assert.equal(await temas.count(), 5)
    const visto = await caja.locator('.soporteChat').boundingBox()
    for (const t of await temas.all()) {
      const b = await t.boundingBox()
      assert.ok(b.x >= visto.x && b.x + b.width <= visto.x + visto.width + 1)
      assert.ok(b.y >= visto.y && b.y + b.height <= visto.y + visto.height + 1)
    }
    // En el celular no se abre el teclado encima
    assert.equal(
      await caja.getByLabel('Escribe tu duda').evaluate((e) => e === document.activeElement),
      !movil,
    )
    // El código fuente se ofrece en la ayuda y en el inicio, no aquí
    assert.equal(await caja.getByText(/código fuente/i).count(), 0)
    await escribir('¿cómo pongo mi firma?')
    await callado()
    assert.equal(await caja.locator('.soporteAccion').innerText(), 'Abrir un PDF')
    // El escáner está en la app de Willay: el botón es un enlace a Google Play, también sin documento
    await escribir('willay tiene escaner?')
    await callado()
    const tienda = caja.getByRole('link', { name: 'Ver la app en Google Play' })
    assert.equal(
      await tienda.getAttribute('href'),
      'https://play.google.com/store/apps/details?id=com.willay.app',
    )
    await foto('escaner')
    await escribir('¿cuánto cuesta?')
    await callado()
    await caja.getByRole('button', { name: 'Ver planes' }).click()
    await caja.waitFor({ state: 'detached' })
    await page.keyboard.press('Escape')

    // Con documento: sabe cuál es, recuerda la conversación al volver y abre la herramienta
    await page.reload()
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await page.locator('.paper').waitFor()
    await page.waitForTimeout(600)
    if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
    const abrir = async () => {
      const pie = page.locator('footer button[aria-label="Soporte"]')
      if (await pie.isVisible()) return pie.click()
      await page.locator('header button:has(svg.lucide-chevron-down)').first().click()
      await page.locator('.menu button', { hasText: 'Soporte' }).click()
    }
    await abrir()
    await callado()
    assert.match((await dichos())[1], /Veo que tienes abierto “.+”/)
    await foto('saludo')
    await escribir('no me deja firmar')
    await foto('escribiendo')
    await callado()
    assert.match((await dichos()).at(-2), /Lamento|Qué pena/)
    await foto('respuesta')
    await caja.getByRole('button', { name: 'Abrir Firma y sellos' }).click()
    await caja.waitFor({ state: 'detached' })
    await page.getByRole('dialog', { name: /firma/i }).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog', { name: /firma/i }).waitFor({ state: 'detached' })
    await abrir()
    assert.equal((await dichos()).length, 5)

    // Cerrar mientras escribe no pierde la respuesta
    await caja.getByRole('button', { name: 'Editar texto' }).click()
    await page.keyboard.press('Escape')
    await caja.waitFor({ state: 'detached' })
    await abrir()
    assert.equal((await dichos()).length, 8)

    // Entiende un «sí» y un «no» según lo que preguntó, y ofrece temas cuando no sabe de qué le hablan
    await callado()
    await caja.getByRole('button', { name: 'Sí, me sirvió' }).click()
    await callado()
    await escribir('No')
    await callado()
    assert.match((await dichos()).at(-1), /Aquí estaré|Que te vaya/)
    await foto('no')
    await escribir('xyzzy')
    await callado()
    assert.equal(await caja.locator('.soporteOpciones').last().locator('button').count(), 3)
    await foto('opciones')
    await caja.locator('.soporteOpciones').last().locator('button').first().click()
    await caja.locator('.soporteSirvio').waitFor()

    // Una grosería no se ve en pantalla y Max pide respeto
    await escribir('oye puto')
    await callado()
    assert.ok((await dichos()).includes('oye p***'))
    assert.match((await dichos()).at(-2), /respeto/)
    await foto('respeto')

    // Es sincero sobre lo que es, y si no sirvió pasa lo contado al equipo
    await escribir('¿eres un robot?')
    await callado()
    assert.match((await dichos()).at(-2), /asistente automático/)
    await escribir('mi pdf pesa mucho')
    await callado()
    await caja.getByRole('button', { name: 'No me sirvió' }).click()
    await callado()
    assert.equal(await caja.locator('.soporteSirvio').count(), 0)
    await caja.getByRole('button', { name: 'Hablar con un asesor' }).last().click()
    assert.equal(await caja.getByLabel('¿En qué te ayudamos?').inputValue(), 'mi pdf pesa mucho')
    const correo = caja.getByRole('link', { name: /^Enviar por/ })
    // Si falta algo no se abre nada: lo dice en cada casilla y lleva a la primera
    await correo.click()
    await caja.getByText('Escribe tu nombre').waitFor()
    assert.ok(await caja.getByLabel('Tu nombre').evaluate((e) => e === document.activeElement))
    assert.equal(context.pages().length, 1)
    await foto('equipo')
    await caja.getByLabel('Tu nombre').fill('Prueba Uno')
    // El celular es opcional, pero si se pone tiene que servir
    assert.equal(await caja.locator('.falta').count(), 0)
    assert.doesNotMatch(decodeURIComponent(await correo.getAttribute('href')), /Contacto:/)
    await caja.getByLabel(/^Celular/).fill('12345')
    await caja.getByText('Un celular tiene 9 dígitos').waitFor()
    await caja.getByLabel(/^Celular/).fill('000 000 000')
    assert.equal(await caja.locator('.falta').count(), 0)
    assert.equal(await caja.getByLabel(/AnyDesk/).count(), 0)
    await caja.getByLabel(/se conecte a mi equipo/).check()
    await caja.getByLabel(/Código de AnyDesk/).fill('123')
    let cuerpo = decodeURIComponent(await correo.first().getAttribute('href'))
    assert.match(cuerpo, /Nombre: Prueba Uno\nContacto: 000 000 000/)
    assert.match(cuerpo, /Código de AnyDesk: 123/)
    assert.match(cuerpo, /Lo que ya le preguntó a Max:\n(- .+\n)*- xyzzy/)
    assert.doesNotMatch(cuerpo, /No me sirvió|- mi pdf pesa mucho/)
    await foto('completo')
    // Si se arrepiente de la conexión, el código no viaja
    await caja.getByLabel(/se conecte a mi equipo/).uncheck()
    cuerpo = decodeURIComponent(await correo.first().getAttribute('href'))
    assert.doesNotMatch(cuerpo, /AnyDesk/)
    // Se abre el correo con todo escrito y la ventana dice qué falta
    await context.route(/mail\.google\.com/, (r) => r.fulfill({ body: 'correo de prueba' }))
    const nueva = context.waitForEvent('page')
    await correo.click()
    await (await nueva).close()
    await caja.getByText('Falta un paso').waitFor()
    await foto('enviado')

    // Nada se sale de la ventana a lo ancho, y al cambiar de pestaña no salta
    const altos = []
    for (const vista of ['Hablar con un asesor', 'Chat con Max']) {
      await caja.locator('.soporteTabs button', { hasText: vista }).click()
      assert.ok(await caja.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), vista + ' desborda')
      altos.push((await caja.boundingBox()).height)
    }
    assert.equal(altos[0], altos[1])

    // El enlace del código está en la ayuda, legible
    await page.keyboard.press('Escape')
    await caja.waitFor({ state: 'detached' })
    await page.locator('header button:has(svg.lucide-chevron-down)').first().click()
    await page.locator('.menu button', { hasText: 'Ayuda y atajos' }).click()
    const codigo = page.getByRole('link', { name: 'Código fuente (AGPL)' })
    await codigo.waitFor()
    await page.waitForTimeout(300)
    assert.match(await codigo.getAttribute('href'), /^https:\/\/github\.com\//)
    await foto('ayuda')
    await page.getByRole('button', { name: 'Entendido' }).click()
    await codigo.waitFor({ state: 'detached' })
    assert.deepEqual(errores, [])
    await context.close()
    console.log('✓ Soporte en ' + (movil ? 'celular' : 'computadora'))
  }
} finally {
  await browser.close()
}
