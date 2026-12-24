// Firma dibujada y sellos sobre un PDF existente. Requiere el servidor del editor ya iniciado (o la versión de
// Android servida como página estática): PLIEGO_URL=http://127.0.0.1:5193/ node tests/firma.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-firma')
const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5193/'
const python = join(root, '.venv', 'Scripts', 'python.exe')
await mkdir(out, { recursive: true })

// Imágenes de la primera página: rectángulo y si tienen transparencia (máscara suave).
const images = (path) =>
  JSON.parse(
    execFileSync(
      python,
      [
        '-B',
        '-I',
        '-c',
        `
import json, sys, pymupdf as fitz
with fitz.open(sys.argv[1]) as doc:
    page = doc[0]
    info = page.get_image_info(xrefs=True)
    print(json.dumps({"width": page.rect.width, "images": [
        {"w": i["bbox"][2] - i["bbox"][0], "h": i["bbox"][3] - i["bbox"][1], "mask": bool(doc.extract_image(i["xref"]).get("smask"))}
        for i in info]}))
`,
        path,
      ],
      { encoding: 'utf8', windowsHide: true },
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
const dialog = page.getByRole('dialog', { name: 'Firma y sellos' })
const objects = () => page.locator('.paper .object')

async function signature() {
  const pad = dialog.getByLabel('Recuadro para dibujar la firma')
  const box = await pad.boundingBox()
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy]
  await page.mouse.move(...at(0.12, 0.62))
  await page.mouse.down()
  for (const [fx, fy] of [[0.2, 0.2], [0.3, 0.7], [0.42, 0.25], [0.55, 0.68], [0.7, 0.3], [0.88, 0.58]])
    await page.mouse.move(...at(fx, fy), { steps: 6 })
  await page.mouse.up()
}

try {
  await page.goto(url)
  await page.locator('input[type=file]').first().setInputFiles(join(root, 'assets', 'estructura.pdf'))
  await page.getByText('estructura.pdf').first().waitFor()
  await page.locator('.paper').first().waitFor()
  const before = await objects().count()

  // 1) Firma dibujada: aparece como imagen nueva y se recuerda en el dispositivo.
  await page.getByTitle('Firma y sellos (F)', { exact: true }).click()
  await dialog.waitFor()
  await dialog.getByRole('button', { name: 'Colocar firma' }).click()
  await dialog.getByRole('alert').waitFor() // sin trazos no coloca nada
  await signature()
  await page.screenshot({ path: join(out, 'firma-dialogo.png') })
  await dialog.getByRole('button', { name: 'Colocar firma' }).click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await objects().count(), before + 1, 'la firma debe añadirse a la página')
  await page.screenshot({ path: join(out, 'firma-colocada.png') })

  // 2) Sello con fecha: vista previa y colocación.
  await page.getByTitle('Firma y sellos (F)', { exact: true }).click()
  await dialog.waitFor()
  assert.equal(await dialog.locator('.firmaGuardada').count(), 1, 'la firma debe quedar guardada')
  await dialog.getByRole('button', { name: 'Sello', exact: true }).click()
  await dialog.getByRole('button', { name: 'APROBADO', exact: true }).click()
  await dialog.getByRole('img', { name: 'Vista previa del sello' }).waitFor()
  await page.screenshot({ path: join(out, 'sello-dialogo.png') })
  await dialog.getByRole('button', { name: 'Colocar sello' }).click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await objects().count(), before + 2, 'el sello debe añadirse a la página')

  // 3) Reutilizar la firma guardada con un clic.
  await page.getByTitle('Firma y sellos (F)', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Usar firma guardada 1' }).click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await objects().count(), before + 3)
  await page.screenshot({ path: join(out, 'firma-sello-pagina.png') })

  // 4) Exportar: las tres imágenes quedan dentro del PDF, con fondo transparente y tamaño razonable.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Exportar PDF (Ctrl+S)', { exact: true }).click(),
  ])
  const exported = join(out, 'firmado.pdf')
  await download.saveAs(exported)
  const original = images(join(root, 'assets', 'estructura.pdf'))
  const result = images(exported)
  assert.equal(result.images.length, original.images.length + 3, 'el PDF debe incluir las tres imágenes nuevas')
  const added = result.images.slice(-3)
  for (const image of added) {
    assert.ok(image.mask, 'la imagen debe conservar la transparencia')
    assert.ok(image.w > 40 && image.w < result.width * 0.5, `ancho razonable en el PDF: ${image.w}`)
  }

  // 5) Quitar la firma guardada.
  await page.getByTitle('Firma y sellos (F)', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Quitar firma guardada 1' }).click()
  assert.equal(await dialog.locator('.firmaGuardada').count(), 0)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()

  assert.deepEqual(errors, [])
  console.log(`✓ Firma y sellos: +3 imágenes en el PDF (ancho ${added.map((i) => Math.round(i.w)).join(', ')} pt)`)
} finally {
  await browser.close()
}
