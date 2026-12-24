// Comparar versiones: montos, fechas y números emparejados con su reemplazo, y renglones que solo cambiaron de página.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const out = 'tmp/qa-comparar/'
await mkdir(out, { recursive: true })
// Contrato inventado en dos versiones
execFileSync('.venv/Scripts/python.exe', ['-X', 'utf8', '-c', `
import pymupdf as f
def hacer(nombre, lineas):
    d = f.open(); y = 900
    for l in lineas:
        if y > 780: p = d.new_page(); y = 60
        for x, t in (l if isinstance(l, list) else [(50, l)]): p.insert_text((x, y), t, fontsize=10)
        y += 18
    d.save("${out}" + nombre)
relleno = [f"Compromiso general {chr(65+i)} que las partes aceptan sin observaciones" for i in range(26)]
def contrato(monto, fecha, mora, meses, total, extra, adelanto):
    return ["CONTRATO DE SERVICIOS", "CLÁUSULA PRIMERA: Objeto", "El proveedor prestará el servicio de mantenimiento",
        "CLÁUSULA SEGUNDA: Pago", f"El cliente pagará {monto} hasta el {fecha} mediante transferencia",
        f"La mora será de {mora} por cada mes de atraso", f"El adelanto es de {adelanto} a la firma", *extra, "CLÁUSULA TERCERA: Plazo",
        f"El contrato dura {meses} meses desde su firma", *relleno, *[r.replace("general", "adicional") for r in relleno],
        [(50, "Total"), (400, total)]]
hacer("v1.pdf", contrato("S/ 1,200.00", "15/01/2027", "2%", "12", "S/ 14,400.00", [], "S/ 500.00"))
hacer("v2.pdf", contrato("S/ 1,500.00", "28/02/2027", "5%", "6", "S/ 9,000.00",
    ["El cliente pagará además US$ 80.00 por visita", "Las visitas se coordinan por correo"], "S/500.00"))
`])
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  for (const movil of [false, true]) {
    const page = await browser.newPage({ viewport: movil ? { width: 390, height: 800 } : { width: 1280, height: 900 } })
    page.setDefaultTimeout(30000)
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    await page.goto(base + '?inicio')
    const [elegir] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Abrir PDF' }).click()])
    await elegir.setFiles(out + 'v1.pdf')
    await page.locator('.paper .object.text').first().waitFor()
    await page.waitForTimeout(600)
    if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
    const ventana = page.getByRole('dialog', { name: 'Herramientas PDF' })
    const comparar = async (con) => {
      await page.getByTitle('Herramientas PDF (M)').click()
      await page.getByRole('toolbar').getByRole('button', { name: 'Comparar versiones', exact: true }).click()
      await ventana.getByLabel('Segundo PDF').setInputFiles(out + con)
      await ventana.getByRole('button', { name: 'Comparar ahora' }).click()
      await ventana.locator('.comparePane').waitFor()
    }
    await comparar('v2.pdf')
    if (process.env.CAPTURAS) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.CAPTURAS + (movil ? 'cel' : 'pc') + '-datos.png' }) }
    assert.match(await ventana.locator('.comparePane > p').first().innerText(), /· 3 montos, 1 fecha, 1 porcentaje, 1 número$/)
    const grupo = (n) => ventana.getByRole('region', { name: n, exact: true })
    const cambios = async (n) => (await grupo(n).locator('.datoCambio').allInnerTexts()).map((s) => s.split(/\s*\n\s*/).filter(Boolean))
    assert.deepEqual(await cambios('montos'), [
      ['S/ 1,200.00', 'S/ 1,500.00', '+ S/ 300.00'],
      ['No estaba', 'US$ 80.00'],
      ['S/ 14,400.00', 'S/ 9,000.00', '− S/ 5,400.00'],
    ])
    assert.deepEqual(await cambios('fechas'), [['15/01/2027', '28/02/2027']])
    assert.deepEqual(await cambios('porcentajes'), [['2%', '5%']])
    assert.deepEqual(await cambios('números'), [['12', '6']])
    assert.match(await grupo('montos').innerText(), /CLÁUSULA SEGUNDA/)
    assert.match(await grupo('números').innerText(), /CLÁUSULA TERCERA/)
    assert.match(await grupo('montos').innerText(), /Total S\/ 9,000\.00/)
    // Lo que se corrió a la página siguiente no aparece como cambio
    await ventana.getByRole('button', { name: /^Todo el texto/ }).click()
    if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + (movil ? 'cel' : 'pc') + '-todo.png' })
    const todo = await ventana.locator('.comparePane').innerText()
    assert.ok(!todo.includes('Compromiso') && /solo cambiaron de lugar/.test(todo), todo)
    assert.deepEqual(await ventana.locator('.removed mark').allInnerTexts(), ['S/ 1,200.00', '15/01/2027', '2%', '12', 'S/ 14,400.00'])
    const [txt] = await Promise.all([page.waitForEvent('download'), ventana.getByRole('button', { name: 'Guardar TXT' }).click()])
    await txt.saveAs(out + 'informe.txt')
    const informe = await readFile(out + 'informe.txt', 'utf8')
    assert.ok(informe.includes('[p. 1 · CLÁUSULA SEGUNDA] S/ 1,200.00 → S/ 1,500.00 (+ S/ 300.00)'), informe)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    await ventana.getByTitle('Cerrar herramientas').click()
    await ventana.waitFor({ state: 'detached' })
    await comparar('v1.pdf')
    assert.match(await ventana.innerText(), /0 páginas con cambios[\s\S]*El texto es el mismo/)
    assert.deepEqual(errores, [])
    await page.close()
  }
  console.log('comparar ok')
} finally {
  await browser.close()
}
