// Flujos en 1 clic: nombres leídos del PDF, lote en ZIP, unir con numeración, guardar y repetir, y archivos con problemas.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const out = 'tmp/qa-flujos/'
await mkdir(out, { recursive: true })
const py = (code) => execFileSync('.venv/Scripts/python.exe', ['-X', 'utf8', '-c', code], { encoding: 'utf8' }).trim()
// Datos inventados
py(`
import pymupdf as f
def hacer(nombre, lineas, **kw):
    d = f.open(); p = d.new_page()
    for x, y, t, s in lineas: p.insert_text((x, y), t, fontsize=s)
    d.save("${out}" + nombre, **kw)
hacer("scan_001.pdf", [(40,60,"Comercial Andina de Prueba SAC",12),(40,78,"RUC 20123456789",10),(330,60,"FACTURA ELECTRÓNICA",16),(330,82,"F001-00012345",12),
  (40,140,"Señor(es):",10),(120,140,"Colegio Los Ejemplos",10),(330,140,"Fecha de vencimiento: 31/12/2026",10),(40,160,"Fecha de emisión: 05/12/2026",10),
  (40,300,"Este contrato de servicio se paga al contado en la fecha indicada, sin intereses ni recargos",9)])
hacer("scan_002.pdf", [(200,80,"CONSTANCIA DE ESTUDIOS",20),(60,150,"Estudiante: Ana Prueba Demo",12),(60,170,"Fecha de nacimiento: 03/04/2012",12),(60,400,"Lima, 9 de setiembre del 2026",12)])
hacer("sin datos.pdf", [(60,100,"Hola mundo",14)])
hacer("con clave.pdf", [(60,100,"Privado",14)], encryption=f.PDF_ENCRYPT_AES_256, user_pw="x1", owner_pw="x2")
`)
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
const foto = (page, n) => (process.env.CAPTURAS ? page.screenshot({ path: process.env.CAPTURAS + n + '.png' }) : null)
try {
  for (const movil of [false, true]) {
    const context = await browser.newContext({ viewport: movil ? { width: 390, height: 800 } : { width: 1280, height: 900 } })
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
    await page.locator('.paper').waitFor()
    await page.waitForTimeout(600)
    if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
    // El documento abierto participa con sus cambios
    await page.getByTitle('Añadir texto (T)').click()
    await page.locator('.paper').click({ position: { x: 90, y: 120 } })
    await page.getByLabel('Editar contenido del texto').fill('Texto recién escrito')
    await page.keyboard.press('Escape')

    const ventana = page.getByRole('dialog', { name: 'Flujos en 1 clic' })
    const abrir = async () => {
      await page.getByTitle('Herramientas PDF (M)').click()
      await page.getByRole('toolbar').getByRole('button', { name: 'Flujos en 1 clic', exact: true }).click()
      await ventana.waitFor()
    }
    const boton = (name) => ventana.getByRole('button', { name, exact: true })
    const sumar = (...n) => ventana.getByLabel('Añadir PDF al flujo').setInputFiles(n.map((s) => out + s))
    const bajar = async (accion, ruta) => {
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), accion()])
      await d.saveAs(out + ruta)
      return d.suggestedFilename()
    }

    // 1. Lote con nombres según el contenido
    await abrir()
    assert.equal(await boton('Ejecutar flujo').isDisabled(), true)
    await ventana.getByTitle('Quitar Sin título.pdf').click()
    await sumar('scan_001.pdf', 'scan_002.pdf', 'sin datos.pdf', 'con clave.pdf')
    await boton('Ordenar facturas').click()
    await foto(page, 'pasos' + (movil ? '-cel' : ''))
    await boton('Ejecutar flujo').click()
    await ventana.locator('.flujoSalidas').waitFor({ timeout: 60000 })
    await foto(page, 'nombres' + (movil ? '-cel' : ''))
    const nombre = (o) => ventana.getByLabel('Nombre para ' + o)
    assert.equal(await nombre('scan_001.pdf').inputValue(), '2026-12-05 - Factura - F001-00012345 - Colegio Los Ejemplos')
    assert.equal(await nombre('scan_002.pdf').inputValue(), '2026-09-09 - Constancia - Ana Prueba Demo')
    assert.equal(await nombre('sin datos.pdf').inputValue(), 'sin datos')
    assert.match(await ventana.locator('.flujoSalidas .fallo').innerText(), /con clave\.pdf\s+Tiene contraseña/)
    await nombre('sin datos.pdf').fill('Saludo: 1/2')
    assert.match(await bajar(() => boton('Descargar ZIP').click(), 'lote.zip'), /3 PDF\.zip$/)
    const zip = unzipSync(await readFile(out + 'lote.zip'))
    assert.deepEqual(Object.keys(zip).sort(), [
      '2026-09-09 - Constancia - Ana Prueba Demo.pdf',
      '2026-12-05 - Factura - F001-00012345 - Colegio Los Ejemplos.pdf',
      'Saludo- 1-2.pdf',
    ])
    await boton('Listo').click()

    // 2. Unir en el orden elegido, con marca, números y contraseña; se guarda y se repite
    await abrir()
    await sumar('scan_001.pdf', 'scan_002.pdf')
    await ventana.getByText('Unir todo en un PDF').click()
    await ventana.getByTitle('Subir scan_002.pdf').click()
    await ventana.getByText('Marca de agua', { exact: true }).click()
    await ventana.getByLabel('Texto de la marca de agua').fill('COPIA')
    await ventana.getByText('Numerar páginas').click()
    await ventana.getByText('Proteger con contraseña').click()
    await boton('Ejecutar flujo').click()
    assert.match(await ventana.getByRole('alert').innerText(), /Escribe la contraseña/)
    await ventana.getByLabel('Contraseña del flujo').fill('clave-demo')
    await boton('Guardar estos pasos como flujo').click()
    await ventana.getByLabel('Nombre del flujo').fill('Mi expediente')
    await boton('Guardar').click()
    assert.equal(await page.evaluate(() => localStorage.getItem('willay-flujos').includes('clave-demo')), false)
    assert.equal(await bajar(() => boton('Ejecutar flujo').click(), 'unido.pdf'), 'Sin título - Unido.pdf')
    assert.equal(
      py(`
import pymupdf as f
d = f.open("${out}unido.pdf")
assert d.needs_pass and d.authenticate("clave-demo")
t = [" ".join(p.get_text().split()) for p in d]
assert all("COPIA" in s for s in t), t
print(len(d), "recién escrito" in t[0], "CONSTANCIA" in t[1], "FACTURA" in t[2], [s.split()[-1] in "123" or str(n+1) in s.split() for n, s in enumerate(t)])
`),
      '3 True True True [True, True, True]',
    )
    await boton('Listo').click()
    await abrir()
    await boton('Mi expediente').click()
    assert.equal(await ventana.getByLabel('Texto de la marca de agua').inputValue(), 'COPIA')
    assert.equal(await ventana.getByLabel('Contraseña del flujo').inputValue(), '')
    await foto(page, 'guardado' + (movil ? '-cel' : ''))
    await ventana.getByTitle('Borrar el flujo Mi expediente').click()
    assert.equal(await boton('Mi expediente').count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)

    // 3. Plan gratis: cada PDF distinto cuenta; al acabarse, los siguientes llevan sello y se avisa antes de descargar
    const usados = await page.evaluate(() => JSON.parse(localStorage.getItem('willay-plan')).docs.length)
    assert.equal(usados, 4)
    await page.evaluate(() => {
      const uso = JSON.parse(localStorage.getItem('willay-plan'))
      uso.docs = ['a', 'b', 'c', 'd', 'e']
      localStorage.setItem('willay-plan', JSON.stringify(uso))
    })
    await boton('Cancelar').click()
    await abrir()
    await sumar('sin datos.pdf')
    await ventana.getByText('Numerar páginas').click()
    await bajar(() => boton('Ejecutar flujo').click(), 'sellos.zip')
    assert.match(await ventana.innerText(), /2 PDF llevan el sello/)
    assert.deepEqual(errores, [])
    await context.close()
  }
  console.log('flujos ok')
} finally {
  await browser.close()
}
