// El panel de Max AI mientras dice «Muy pronto»: su cursor hace los cuatro ejemplos, y sin animaciones queda el resultado.
import assert from 'node:assert/strict'
import { abrir, browser, errores } from './hoja.mjs'

const ejemplos = {
  Edita: [/^Listo, 2 cambios$/, /El plazo vence el 31 de julio/],
  Pregunta: [/según la cláusula 5$/, /La garantía es de S\/ 1,800/],
  Corrige: [/^Listo, corregí 3 palabras$/, /Mañana .*hay reunión/],
  Traduce: [/mismo formato$/, /Certificate of enrollment/],
}
async function panel(opciones) {
  const page = await abrir(opciones)
  await page.getByRole('button', { name: 'Max AI' }).first().click()
  await page.locator('.maxPronto').waitFor()
  return page
}
const dice = (page) => page.locator('.maxDemo .responde span').innerText()
const probar = (page, nombre) => page.locator('.maxPuede').getByRole('button', { name: nombre }).click()

try {
  const page = await panel({ viewport: { width: 1366, height: 768 } })
  const hoja = page.locator('.maxHoja')
  const cursor = page.locator('.maxCursor')
  assert.equal(await page.getByRole('button', { name: /Crear con Max/ }).count(), 0)
  for (const [nombre, [final, texto]] of Object.entries(ejemplos)) {
    await probar(page, nombre)
    await page.locator('.maxCursor.esta svg').waitFor()
    // El cursor se mueve de verdad y siempre dentro de lo que se ve
    const lugares = new Set()
    for (let n = 0; n < 8; n++) {
      const c = await cursor.locator('svg').boundingBox()
      lugares.add(Math.round(c.x) + ',' + Math.round(c.y))
      await page.waitForTimeout(220)
    }
    assert.ok(lugares.size > 4, nombre + ': ' + [...lugares].join(' '))
    await page.waitForFunction(() => !document.querySelector('.maxCursor.esta'), null, { timeout: 12000 })
    assert.match(await dice(page), final)
    assert.match((await hoja.textContent()).replace(/\s+/g, ' '), texto)
  }
  // Elegir otro a medias lo corta y empieza el nuevo, sin mezclar
  await probar(page, 'Edita')
  await page.waitForTimeout(2600)
  await probar(page, 'Corrige')
  await page.waitForTimeout(500)
  assert.equal(await page.locator('.maxHoja .tramo').count(), 0)
  assert.equal(await page.locator('.maxHoja .ya').count(), 0)
  // «Max AI» queda por debajo del reflejo, donde el agua deformaba las letras
  const [reflejo, titulo] = await page.evaluate(() => {
    const orbita = document.querySelector('.maxOrbita')
    return [orbita.offsetTop + 102 + 34, document.querySelector('.maxPronto h2').offsetTop + 8]
  })
  assert.ok(titulo > reflejo, `${titulo} > ${reflejo}`)
  const escena = page.locator('.maxEscena')
  assert.ok(await escena.evaluate((e) => e.scrollHeight <= e.clientHeight + 1))

  // En un celular bajo la vista baja hasta la hoja
  const cel = await panel({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })
  await cel.locator('.maxCursor.esta svg').waitFor()
  await cel.waitForTimeout(900)
  const ventana = await cel.locator('.maxVentana').boundingBox()
  const vista = await cel.locator('.maxEscena').boundingBox()
  assert.ok(ventana.y >= vista.y && ventana.y + ventana.height <= vista.y + vista.height)
  assert.ok(ventana.x >= 0 && ventana.x + ventana.width <= 360)

  const quieta = await panel({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  for (const [nombre, [final, texto]] of Object.entries(ejemplos)) {
    await probar(quieta, nombre)
    assert.match(await dice(quieta), final)
    assert.match((await quieta.locator('.maxHoja').textContent()).replace(/\s+/g, ' '), texto)
    assert.equal(await quieta.locator('.maxCursor.esta').count(), 0)
  }
  assert.deepEqual(errores, [])
  console.log('pronto: bien')
} finally {
  await browser.close()
}
