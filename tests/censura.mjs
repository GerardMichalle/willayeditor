// Censura real desde la interfaz: recuadros, tipos de dato y frases, y comprobación del PDF exportado.
// Requiere el servidor ya iniciado (o la versión de Android como página estática):
// PLIEGO_URL=http://127.0.0.1:5193/ node tests/censura.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-censura-ui')
const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5193/'
const python = join(root, '.venv', 'Scripts', 'python.exe')
await mkdir(out, { recursive: true })
const py = (code, ...args) =>
  execFileSync(python, ['-B', '-I', '-X', 'utf8', '-c', code, ...args], { encoding: 'utf8', windowsHide: true })

const ficha = join(out, 'ficha.pdf')
py(
  `
import io, sys, pymupdf as fitz
from PIL import Image
red = Image.new("RGB", (200, 100), (230, 20, 20)); s = io.BytesIO(); red.save(s, "PNG")
with fitz.open() as doc:
    p = doc.new_page(width=400, height=300)
    p.insert_text((40, 60), "Cliente: Marta Ruiz  DNI 12345678", fontsize=12)
    p.insert_text((40, 90), "Correo marta.ruiz@correo.pe", fontsize=12)
    p.insert_image(fitz.Rect(40, 150, 240, 250), stream=s.getvalue())
    q = doc.new_page(width=400, height=300)
    q.insert_text((40, 60), "Hijo: DNI 87654321", fontsize=12)
    doc.set_metadata({"title": "Ficha de Marta Ruiz"})
    doc.save(sys.argv[1])
`,
  ficha,
)
// Resultado del PDF exportado: texto de cada página, color de un punto de la imagen y metadatos.
const inspect = (path) =>
  JSON.parse(
    py(
      `
import json, sys, pymupdf as fitz
with fitz.open(sys.argv[1]) as d:
    pix = d[0].get_pixmap(dpi=72)
    print(json.dumps({"text": [" ".join(p.get_text().split()) for p in d], "dentro": pix.pixel(80, 200)[:3],
        "fuera": pix.pixel(200, 200)[:3], "titulo": d.metadata.get("title") or ""}))
`,
      path,
    ),
  )

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 940 } })
page.setDefaultTimeout(45_000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (res) => {
  if (res.url().includes('/api/') && !res.ok()) errors.push(res.status() + ' ' + res.url())
})
const dialog = page.getByRole('dialog', { name: 'Censurar datos' })
const apply = dialog.getByRole('button', { name: 'Censurar y aplicar' })
const openDialog = async () => {
  await page.getByTitle('Herramientas PDF (M)', { exact: true }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Censurar datos', exact: true }).click()
  await dialog.waitFor()
  await dialog.locator('.censuraLienzo img').waitFor()
}
async function exportTo(name) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Exportar PDF (Ctrl+S)', { exact: true }).click(),
  ])
  const path = join(out, name)
  await download.saveAs(path)
  return inspect(path)
}

try {
  await page.goto(url)
  await page.locator('input[type=file]').first().setInputFiles(ficha)
  await page.getByText('ficha.pdf').first().waitFor()
  await page.locator('.paper').first().waitFor()

  // 1) Sin nada elegido no se puede aplicar. Dos recuadros sobre la imagen; uno se quita.
  await openDialog()
  assert.ok(await apply.isDisabled(), 'sin recuadros, tipos ni frases no debe poder aplicarse')
  const lienzo = dialog.locator('.censuraLienzo')
  const caja = await lienzo.boundingBox()
  const arrastra = async (x0, y0, x1, y1) => {
    await page.mouse.move(caja.x + caja.width * x0, caja.y + caja.height * y0)
    await page.mouse.down()
    await page.mouse.move(caja.x + caja.width * x1, caja.y + caja.height * y1, { steps: 8 })
    await page.mouse.up()
  }
  await arrastra(0.1, 0.5, 0.35, 0.83)
  await arrastra(0.7, 0.1, 0.9, 0.2)
  assert.equal(await dialog.locator('.zonaCensura').count(), 2)
  const segunda = dialog.locator('.zonaCensura').nth(1)
  await segunda.hover()
  await segunda.getByRole('button', { name: 'Quitar recuadro' }).click()
  assert.equal(await dialog.locator('.zonaCensura').count(), 1)
  await dialog.getByRole('checkbox', { name: 'DNI' }).check()
  await dialog.getByLabel('Palabras o frases').fill('marta ruiz\n')
  await page.screenshot({ path: join(out, 'censura-dialogo.png') })
  await apply.click()
  await dialog.waitFor({ state: 'hidden' })
  await page.getByText('Censurado · 4 zonas').first().waitFor() // 1 recuadro, 2 DNI y el nombre

  // 2) El PDF exportado ya no contiene lo censurado.
  const result = await exportTo('censurado.pdf')
  const all = result.text.join(' ')
  assert.ok(!all.includes('12345678') && !all.includes('87654321'), 'los DNI deben desaparecer')
  assert.ok(!/marta ruiz\b(?!@)/i.test(result.text[0].replace('marta.ruiz@correo.pe', '')), 'el nombre debe desaparecer')
  assert.ok(result.text[0].includes('marta.ruiz@correo.pe'), 'lo que no se pidió se conserva')
  assert.deepEqual(result.dentro, [0, 0, 0], 'la imagen bajo el recuadro debe quedar negra')
  assert.ok(result.fuera[0] > 200, 'fuera del recuadro la imagen se conserva')
  assert.equal(result.titulo, '', 'los metadatos deben vaciarse')

  // 3) Deshacer devuelve el documento anterior.
  await page.getByTitle('Deshacer (Ctrl+Z)', { exact: true }).click()
  const back = await exportTo('restaurado.pdf')
  assert.ok(back.text.join(' ').includes('12345678'), 'al deshacer vuelve el dato')

  // 4) Sin coincidencias, avisa y no cambia nada.
  await openDialog()
  await dialog.getByLabel('Palabras o frases').fill('palabra inexistente')
  await apply.click()
  await dialog.getByText('No se encontró nada que censurar').waitFor()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.waitFor({ state: 'hidden' })

  assert.deepEqual(errors, [])
  console.log('✓ Censura: recuadros, DNI y frases aplicados, PDF exportado limpio, deshacer y aviso sin coincidencias')
} finally {
  await browser.close()
}
