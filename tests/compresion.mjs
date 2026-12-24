// Comprimir a un tamaño máximo. Requiere el servidor del editor ya iniciado (o la versión de Android servida
// como página estática): PLIEGO_URL=http://127.0.0.1:5193/ node tests/compresion.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-compresion')
const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const python = join(root, '.venv', 'Scripts', 'python.exe')
await mkdir(out, { recursive: true })

// Seis páginas con una foto de ruido cada una (el ruido no se comprime bien): obliga a bajar la calidad por niveles.
const heavy = join(out, 'pesado.pdf')
execFileSync(
  python,
  [
    '-B',
    '-X',
    'utf8',
    '-c',
    `
import io, os, sys, pymupdf as fitz
from PIL import Image
with fitz.open() as doc:
    for n in range(6):
        noise = Image.frombytes("RGB", (3000, 1800), os.urandom(3000 * 1800 * 3))
        stream = io.BytesIO(); noise.save(stream, "JPEG", quality=95)
        p = doc.new_page(width=420, height=300)
        p.insert_image(fitz.Rect(30, 30, 390, 220), stream=stream.getvalue())
        p.insert_text((30, 250), "Texto digital " + str(n + 1))
    doc.save(sys.argv[1])
`,
    heavy,
  ],
  { windowsHide: true },
)
const original = (await stat(heavy)).size

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 940 } })
page.setDefaultTimeout(60_000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (res) => {
  if (res.url().includes('/api/') && !res.ok()) errors.push(res.status() + ' ' + res.url())
})
const tools = page.getByRole('dialog', { name: 'Herramientas PDF' })

try {
  await page.goto(url)
  await page.locator('input[type=file]').first().setInputFiles(heavy)
  await page.getByText('pesado.pdf').first().waitFor()
  await page.getByTitle('Herramientas PDF (M)', { exact: true }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Comprimir PDF', exact: true }).click()
  await tools.locator('.toolBody').waitFor()

  // Sin límite: lo de siempre (nivel 0). Se guarda una copia para medirla.
  const [plain] = await Promise.all([
    page.waitForEvent('download'),
    tools.getByRole('button', { name: 'Descargar copia', exact: true }).click(),
  ])
  const plainPath = join(out, 'sin-limite.pdf')
  await plain.saveAs(plainPath)
  const plainSize = (await stat(plainPath)).size
  assert.ok(plainSize < original, 'comprimir sin límite debe reducir el archivo')
  await tools.locator('.toolSuccess').waitFor()

  // Con límite de 1 MB (uno de los valores del selector). Sin límite, el resultado pesa más que eso.
  assert.ok(plainSize > 1048576, `la prueba necesita que sin límite pese más de 1 MB y pesa ${plainSize}`)
  const option = tools.getByLabel('Tamaño máximo')
  await option.selectOption('1')
  const [fitted] = await Promise.all([
    page.waitForEvent('download'),
    tools.getByRole('button', { name: 'Descargar copia', exact: true }).click(),
  ])
  const fittedPath = join(out, 'con-limite.pdf')
  await fitted.saveAs(fittedPath)
  const fittedSize = (await stat(fittedPath)).size
  assert.ok(fittedSize <= 1048576, `debe caber en 1 MB y pesa ${fittedSize}`)
  assert.ok(fittedSize < plainSize, 'el límite debe reducir más que sin límite')
  await tools.getByText('cabe en 1 MB').waitFor()

  // Aplicar al PDF con 25 MB: el original (más de 25 MB) se comprime y el diálogo se cierra.
  assert.ok(original > 25 * 1048576, `la prueba necesita un original de más de 25 MB y pesa ${original}`)
  await tools.getByLabel('Tamaño máximo').selectOption('25')
  await tools.getByRole('button', { name: 'Aplicar al PDF', exact: true }).click()
  await tools.waitFor({ state: 'hidden' })
  await page.getByText('cabe en 25 MB').first().waitFor()

  // Si el documento ya cabe, no se toca.
  await page.getByTitle('Herramientas PDF (M)', { exact: true }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Comprimir PDF', exact: true }).click()
  await tools.locator('.toolBody').waitFor()
  await tools.getByLabel('Tamaño máximo').selectOption('25')
  await tools.getByRole('button', { name: 'Aplicar al PDF', exact: true }).click()
  await tools.getByText('Ya pesa menos de 25 MB').waitFor()

  assert.deepEqual(errors, [])
  console.log(
    `✓ Original ${original} B · sin límite ${plainSize} B · con límite de 1 MB ${fittedSize} B · aplicado con 25 MB y, al repetir, sin cambios`,
  )
} finally {
  await browser.close()
}
