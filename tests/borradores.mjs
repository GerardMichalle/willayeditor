// Borradores: guardado automático, volver al inicio, cerrar sin guardar, continuar y eliminar.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const url = (process.env.PLIEGO_URL || 'http://127.0.0.1:5186/') + '?inicio'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 780 }]) {
    const context = await browser.newContext({ viewport })
    const errores = []
    const abrir = async () => {
      const page = await context.newPage()
      page.on('pageerror', (e) => errores.push(e.message))
      await page.goto(url)
      await page.getByRole('heading', { name: '¿Qué quieres hacer hoy?' }).waitFor()
      return page
    }
    const escribir = async (page, texto) => {
      await page.getByTitle('Añadir texto (T)').click()
      await page.locator('.paper').click({ position: { x: 90, y: 120 } })
      await page.getByLabel('Editar contenido del texto').fill(texto)
      await page.keyboard.press('Escape')
    }
    const sinDesborde = async (page) =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)

    let page = await abrir()
    assert.equal(await page.getByRole('heading', { name: 'Mis borradores' }).count(), 0)

    // Un documento sin cambios no crea borrador
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.getByRole('heading', { name: '¿Qué quieres hacer hoy?' }).waitFor()
    await page.waitForTimeout(500)
    assert.equal(await page.locator('.inicioBorradores li').count(), 0)

    // Volver al inicio guarda lo que se estaba haciendo
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await escribir(page, 'Primer borrador')
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.inicioBorradores li').first().waitFor()
    assert.equal(await page.locator('.inicioBorradores li').count(), 1)
    await page.locator('.abrirBorrador .vista img').waitFor()
    await sinDesborde(page)
    if (process.env.CAPTURAS)
      await page.screenshot({ path: `${process.env.CAPTURAS}/borradores-${viewport.width}.png` })

    // Continuar recupera el contenido y los cambios siguientes van al mismo borrador
    await page.locator('.abrirBorrador').click()
    await page.getByText('Primer borrador').first().waitFor()
    // La nube de la cabecera dice la verdad: guardado, guardando y otra vez guardado
    const nube = (estado) => page.locator(`header .nube[data-estado="${estado}"]`)
    await nube('guardado').waitFor()
    await escribir(page, 'Cambio sin guardar')
    await nube('guardando').waitFor()
    await nube('guardado').waitFor({ timeout: 9000 })
    await sinDesborde(page)
    await nube('guardado').click()
    await page.getByText('Guardado en este equipo').first().waitFor()
    // Cierre brusco: la ventana desaparece sin pasar por «Inicio»
    await page.close()
    page = await abrir()
    await page.locator('.inicioBorradores li').first().waitFor()
    assert.equal(await page.locator('.inicioBorradores li').count(), 1)
    await page.locator('.abrirBorrador').click()
    await page.getByText('Primer borrador').first().waitFor()
    await page.getByText('Cambio sin guardar').first().waitFor()

    // Un borrador sin vista previa la recupera al mostrarse el panel
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.abrirBorrador .vista img').waitFor()
    await page.evaluate(
      () =>
        new Promise((listo) => {
          indexedDB.open('willay-borradores').onsuccess = (e) => {
            const t = e.target.result.transaction('fichas', 'readwrite')
            const fichas = t.objectStore('fichas')
            fichas.getAll().onsuccess = (r) => r.target.result.forEach(({ mini, ...f }) => fichas.put(f))
            t.oncomplete = listo
          }
        }),
    )
    await page.reload()
    await page.locator('.abrirBorrador .vista img').waitFor()

    // Eliminar pide confirmación
    await page.getByTitle('Eliminar borrador').click()
    await page.getByRole('button', { name: 'No', exact: true }).click()
    assert.equal(await page.locator('.inicioBorradores li').count(), 1)
    await page.getByTitle('Eliminar borrador').click()
    await page.getByRole('button', { name: 'Sí, eliminar' }).click()
    await page.getByRole('heading', { name: 'Mis borradores' }).waitFor({ state: 'detached' })
    await page.reload()
    await page.getByRole('heading', { name: '¿Qué quieres hacer hoy?' }).waitFor()
    await page.waitForTimeout(500)
    assert.equal(await page.locator('.inicioBorradores li').count(), 0)
    assert.deepEqual(errores, [])
    console.log('✓ borradores', viewport.width)
    await context.close()
  }
} finally {
  await browser.close()
}
