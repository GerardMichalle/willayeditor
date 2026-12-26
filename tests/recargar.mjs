// Recargar la página: se vuelve al mismo documento y al mismo lugar, sin dejar rastros al salir.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const python = fileURLToPath(new URL('../.venv/Scripts/python.exe', import.meta.url))
const out = fileURLToPath(new URL('../tmp/recargar/', import.meta.url))
await mkdir(out, { recursive: true })
execFileSync(python, [
  '-B',
  '-c',
  `
import sys, pymupdf as fitz
pdf = fitz.open()
for n in range(6):
    p = pdf.new_page(width=595, height=842)
    for k in range(30): p.insert_text((60, 70 + k * 25), f"Hoja {n + 1}, renglon {k + 1}", fontsize=12)
pdf.save(sys.argv[1] + "seis hojas.pdf")
pdf.save(sys.argv[1] + "con clave.pdf", encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="clave-31", owner_pw="clave-31")
`,
  out,
])
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
let etapa = ''
try {
  for (const viewport of [
    { width: 1360, height: 800 },
    { width: 390, height: 780 },
  ]) {
    const movil = viewport.width < 800
    const context = await browser.newContext({ viewport, ...(movil && { hasTouch: true, isMobile: true }) })
    const errores = []
    const nueva = async () => {
      const page = await context.newPage()
      page.setDefaultTimeout(20000)
      page.on('pageerror', (e) => errores.push(e.message))
      page.on('dialog', (d) => d.accept())
      // Anota si en algún momento se vio el inicio desde que cargó la página
      await page.addInitScript(() => {
        new MutationObserver(() => {
          if (document.querySelector('.abrirBorrador, [aria-label="Mis borradores"], .inicio'))
            window.vioInicio = true
        }).observe(document, { childList: true, subtree: true })
      })
      return page
    }
    const enInicio = (page) => page.getByRole('heading', { name: '¿Qué quieres hacer hoy?' }).waitFor()
    const copias = (page) =>
      page.evaluate(
        () =>
          new Promise((ok) => {
            indexedDB.open('willay-borradores').onsuccess = (e) => {
              const t = e.target.result.transaction('archivos').objectStore('archivos').getAllKeys()
              t.onsuccess = () => ok(t.result.filter((k) => String(k).startsWith('sesion:')).length)
            }
          }),
      )
    const espera = async (leer, valor, cuanto = 8000) => {
      let ahora
      for (const fin = Date.now() + cuanto; Date.now() < fin; await new Promise((ok) => setTimeout(ok, 60)))
        if ((ahora = await leer()) === valor) return
      assert.equal(ahora, valor, etapa)
    }
    const listo = async (page) => {
      await page.locator('.paper').first().waitFor()
      await page.waitForTimeout(500)
      // La guía de la primera vez
      if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
    }
    const donde = (page) =>
      page.evaluate(() => {
        const s = document.querySelector('.surface')
        return {
          nombre: document.querySelector('.filename span').textContent,
          hoja: document.querySelector('.paper').innerText.match(/Hoja (\d)/)?.[1],
          alto: Math.round(document.querySelector('.paper').getBoundingClientRect().height),
          y: Math.round(s.scrollTop),
        }
      })
    const abrirArchivo = async (page, nombre) => {
      await page
        .locator('input[type=file][accept*=".pdf"]')
        .first()
        .setInputFiles(out + nombre)
    }

    // ---------- Un PDF sin cambios ----------
    etapa = 'sin cambios'
    let page = await nueva()
    await page.goto(base + '?inicio')
    await enInicio(page)
    await abrirArchivo(page, 'seis hojas.pdf')
    await listo(page)
    for (let k = 0; k < 3; k++) await page.keyboard.press('PageDown')
    await page.keyboard.press('Control+Equal')
    await page.keyboard.press('Control+Equal')
    await page.waitForTimeout(300)
    await page.locator('.surface').evaluate((s) => s.scrollTo(0, 260))
    const antes = await donde(page)
    assert.ok(antes.hoja === '4' && antes.y > 200, JSON.stringify(antes))
    await espera(() => copias(page), 1)
    for (let vez = 0; vez < 4; vez++) {
      await page.reload()
      await listo(page)
      assert.deepEqual(await donde(page), antes, 'Recarga ' + (vez + 1))
      assert.equal(await page.evaluate(() => !!window.vioInicio), false, 'No parpadea el inicio')
      assert.equal(
        await page.locator('.nube[data-estado="guardado"]').count(),
        0,
        'Sin cambios no hay borrador',
      )
    }
    // Lo que se guardó no se puede leer sin la pestaña
    assert.equal(
      await page.evaluate(
        () =>
          new Promise((ok) => {
            indexedDB.open('willay-borradores').onsuccess = (e) => {
              const t = e.target.result.transaction('archivos').objectStore('archivos').getAll()
              t.onsuccess = async () => ok((await t.result.at(-1).slice(0, 5).text()) === '%PDF-')
            }
          }),
      ),
      false,
      'La copia va cifrada',
    )

    // ---------- Con cambios ----------
    etapa = 'con cambios'
    const escribir = async (texto, y) => {
      await page.getByTitle('Añadir texto (T)').click()
      const r = await page.locator('.surface').boundingBox()
      await page.mouse.click(r.x + r.width / 2 - 40, r.y + y)
      await page.getByLabel('Editar contenido del texto').fill(texto)
      await page.keyboard.press('Escape')
    }
    const nube = (estado) => page.locator(`header .nube[data-estado="${estado}"]`)
    await escribir('Mi cambio', 200)
    await nube('guardado').waitFor()
    await espera(() => copias(page), 0)
    await page.reload()
    await listo(page)
    await page.locator('.paper').getByText('Mi cambio').first().waitFor()
    assert.equal((await donde(page)).hoja, antes.hoja)
    await escribir('Otro más', 300)
    // Sin esperar a que se guarde: lo último también vuelve, y sigue su camino al mismo borrador
    await page.reload()
    await listo(page)
    await page.locator('.paper').getByText('Otro más').first().waitFor()
    await page.locator('.paper').getByText('Mi cambio').first().waitFor()
    await nube('guardado').waitFor()

    await page.reload()
    await listo(page)
    await page.locator('.paper').getByText('Otro más').first().waitFor()
    assert.equal(await page.evaluate(() => sessionStorage.getItem('willay-ultimo')), null)

    // ---------- En el inicio no se vuelve a nada ----------
    etapa = 'inicio'
    await page.getByRole('button', { name: 'Inicio' }).click()
    await enInicio(page)
    await page.locator('.inicioBorradores li').first().waitFor()
    assert.equal(await page.locator('.inicioBorradores li').count(), 1, 'Todo fue al mismo borrador')
    await page.reload()
    await enInicio(page)
    await page.waitForTimeout(600)
    assert.equal(await page.locator('.paper').count(), 0)
    assert.equal(await copias(page), 0)

    // ---------- Entrar de nuevo no es recargar ----------
    etapa = 'entrar'
    await abrirArchivo(page, 'seis hojas.pdf')
    await listo(page)
    await espera(() => copias(page), 1)
    await page.goto(base + '?inicio=1')
    await enInicio(page)
    await espera(() => copias(page), 0, 12000)
    await page.reload()
    await enInicio(page)

    // ---------- PDF con contraseña ----------
    etapa = 'contraseña'
    const clave = page.getByRole('dialog').locator('input[type=password]')
    await abrirArchivo(page, 'con clave.pdf')
    await clave.fill('clave-31')
    await page.getByRole('button', { name: 'Abrir PDF' }).last().click()
    await listo(page)
    await page.keyboard.press('PageDown')
    await page.keyboard.press('PageDown')
    await page.waitForTimeout(300)
    const protegido = await donde(page)
    await espera(() => copias(page), 1)
    await page.reload()
    await clave.fill('otra')
    await page.getByRole('button', { name: 'Abrir PDF' }).last().click()
    await page.getByText('Contraseña incorrecta').waitFor()
    await clave.fill('clave-31')
    await page.getByRole('button', { name: 'Abrir PDF' }).last().click()
    await listo(page)
    assert.deepEqual(await donde(page), protegido)
    await page.reload()
    await clave.waitFor()
    await page.getByRole('button', { name: 'Cancelar' }).click()
    await enInicio(page)
    await espera(() => copias(page), 0)
    await page.reload()
    await enInicio(page)

    // ---------- Pestaña duplicada y pestaña cerrada ----------
    etapa = 'pestañas'
    await abrirArchivo(page, 'seis hojas.pdf')
    await listo(page)
    await espera(() => copias(page), 1)
    const sesion = await page.evaluate(() => sessionStorage.getItem('willay-sesion'))
    const otra = await nueva()
    await otra.goto(base + '?inicio')
    await enInicio(otra)
    await otra.evaluate((s) => sessionStorage.setItem('willay-sesion', s), sesion)
    await otra.reload()
    await enInicio(otra)
    await otra.waitForTimeout(6000)
    assert.equal(await copias(otra), 1, 'No borra la copia de una pestaña abierta')
    await page.reload()
    await listo(page)
    assert.equal((await donde(page)).nombre, 'seis hojas.pdf')
    await page.close()
    await otra.reload()
    await enInicio(otra)
    await espera(() => copias(otra), 0, 12000)
    page = otra

    // ---------- Escribir desde cero ----------
    etapa = 'escribir'
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('dialog').getByText('APA 7', { exact: true }).click()
    const lista = () => page.waitForFunction(() => window.escribir?.hasFocus())
    await lista()
    await page.reload()
    await lista()
    assert.equal(await page.evaluate(() => window.escribir.state.doc.firstChild.type.name !== ''), true)
    assert.equal(
      await page.evaluate(() => [...window.escribir.state.doc.content.content].some((n) => n.attrs.guia)),
      true,
      'Vuelve el mismo formato, todavía sin escribir',
    )
    await page.evaluate(() => {
      const v = window.escribir
      v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.atEnd(v.state.doc)).scrollIntoView())
      v.focus()
    })
    for (let k = 0; k < 40; k++) {
      await page.keyboard.type('Renglon ' + k)
      await page.keyboard.press('Enter')
    }
    await page.getByRole('button', { name: 'Guardado en este equipo' }).waitFor()
    const escrito = () =>
      page.evaluate(() => {
        const v = window.escribir
        return {
          texto: v.state.doc.textContent.length,
          cursor: v.state.selection.head,
          y: Math.round(document.querySelector('.escSuperficie').scrollTop),
        }
      })
    await page.evaluate(() => {
      const v = window.escribir
      let p = 0
      v.state.doc.descendants((n, pos) => void (n.isText && n.text === 'Renglon 20' && (p = pos + 4)))
      v.dispatch(
        v.state.tr.setSelection(v.state.selection.constructor.near(v.state.doc.resolve(p))).scrollIntoView(),
      )
      const s = document.querySelector('.escSuperficie')
      s.scrollTop -= 120
    })
    await page.waitForTimeout(400)
    const aqui = await escrito()
    assert.ok(aqui.y > 500, JSON.stringify(aqui))
    await page.reload()
    await lista()
    await page.waitForTimeout(500)
    assert.deepEqual(await escrito(), aqui)
    assert.equal(await page.evaluate(() => !!window.vioInicio), false)
    // Y lo que se escribe después sigue en el mismo documento
    await page.keyboard.type('XYZ')
    await page.reload()
    await lista()
    await page.getByRole('button', { name: 'Guardado en este equipo' }).waitFor()
    assert.match(await page.evaluate(() => window.escribir.state.doc.textContent), /RengXYZlon 20/)
    await page.getByRole('button', { name: 'Inicio' }).click()
    await enInicio(page)
    assert.equal(await page.locator('.inicioBorradores li').count(), 2)
    await page.reload()
    await enInicio(page)

    // ---------- La hoja en blanco del editor ----------
    etapa = 'lienzo'
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await listo(page)
    await page.reload()
    await listo(page)
    assert.equal(await page.locator('.paper').count(), 1)

    assert.deepEqual(errores, [])
    console.log('✓ recargar', viewport.width)
    await context.close()
  }
} catch (e) {
  console.error('Falló en:', etapa)
  throw e
} finally {
  await browser.close()
}
