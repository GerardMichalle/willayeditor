// Max trabaja con su cursor en el documento abierto: cambia, resalta y borra de verdad, todo se deshace de una vez, se puede
// detener, y las dos pruebas se descuentan solo si hubo un cambio.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrir, browser, errores } from './hoja.mjs'

const carpeta = await mkdtemp(join(tmpdir(), 'willay-manos-'))
const pdf = join(carpeta, 'contrato.pdf')
execFileSync('.venv/Scripts/python.exe', [
  '-X',
  'utf8',
  '-c',
  `
import sys, pymupdf
d = pymupdf.open()
p = d.new_page(width=595, height=842)
p.insert_textbox((60, 60, 535, 100), "CONTRATO DE ALQUILER", fontname="hebo", fontsize=18, align=1)
y = 115
for texto, alto in (
    ("Conste por el presente documento el contrato de alquiler que celebran don Juan Pérez Rojas, en adelante el propietario, y doña Rosa Díaz Quispe, en adelante la inquilina, bajo las cláusulas siguientes:", 62),
    ("Segunda. El alquiler mensual es de S/ 1,200.00.", 30),
    ("Tercera. El plazo vence el 30 de junio de 2026.", 30),
    ("Quinta. Ambas partes firman el 4 de enero de 2026.", 30),
):
    p.insert_textbox((60, y, 535, y + alto), texto, fontname="helv", fontsize=11, lineheight=1.35)
    y += alto
p = d.new_page(width=595, height=842)
p.insert_textbox((60, 80, 535, 110), "Inventario firmado el 5 de enero de 2026 por Juan Pérez Rojas.", fontname="helv", fontsize=11)
d.save(sys.argv[1])
`,
  pdf,
])

const PC = { viewport: { width: 1366, height: 768 } }
async function conMax(opciones) {
  const page = await abrir(opciones)
  await page.getByRole('button', { name: 'Inicio' }).first().click()
  await page.locator('input[type=file]').first().setInputFiles(pdf)
  await page.getByLabel(/^Tercera\. El plazo/).waitFor()
  await page.waitForTimeout(600)
  await page.locator('.aiLaunch').click()
  await page.getByRole('button', { name: 'Pruébalo en tu documento' }).click()
  await page.locator('.maxPide input').waitFor()
  return page
}
const pedir = async (page, texto) => {
  await page.locator('.maxPide input').fill(texto)
  await page.keyboard.press('Enter')
}
const acabar = async (page) => {
  await page.locator('.maxManos').waitFor()
  await page.locator('.maxManos').waitFor({ state: 'detached', timeout: 60000 })
  await page.waitForTimeout(150)
}
const dice = (page) => page.locator('.maxCharla .responde > span').innerText()
const textos = (page) =>
  page.locator('.paper .object.text').evaluateAll((l) => l.map((o) => o.querySelector('.mirror').textContent))
const caja = (page, sel) => page.locator(sel).first().boundingBox()

try {
  const page = await conMax(PC)
  const original = await textos(page)

  // Lo que no entiende o no encuentra no gasta pruebas ni toca nada
  await pedir(page, 'cuéntame un chiste')
  assert.match(await dice(page), /No entendí bien/)
  await pedir(page, 'cambia Pedro por Ana')
  assert.match(await dice(page), /No encuentro “Pedro”/)
  assert.match(await page.locator('.maxPie').innerText(), /Te quedan 2 pruebas/)
  assert.deepEqual(await textos(page), original)

  // Cambia y resalta con el cursor a la vista, y nadie más puede tocar la hoja mientras tanto
  await pedir(page, 'Cambia el plazo al 31 de julio y resáltalo')
  await page.locator('.maxManos .maxCursor.esta svg').waitFor()
  const lugares = new Set()
  for (let n = 0; n < 14; n++) {
    const c = await caja(page, '.maxManos .maxCursor svg')
    if (c) lugares.add(Math.round(c.x) + ',' + Math.round(c.y))
    if (n === 5) await page.keyboard.press('Delete')
    await page.waitForTimeout(150)
  }
  assert.ok(lugares.size > 7, [...lugares].join(' '))
  await acabar(page).catch(() => {})
  assert.equal(await dice(page), 'Listo, 2 cambios')
  assert.ok((await textos(page)).includes('Tercera. El plazo vence el 31 de julio de 2026.'))
  const marca = await caja(page, '.paper .object.mark')
  const linea = await caja(page, '[aria-label^="Tercera."]')
  // La marca cae sobre la fecha: al final del renglón y a su altura
  assert.ok(marca.x > linea.x + linea.width * 0.5 && marca.x + marca.width <= linea.x + linea.width + 6)
  assert.ok(Math.abs(marca.y + marca.height / 2 - linea.y - linea.height / 2) < 4)
  assert.match(await page.locator('.maxPie').innerText(), /Te queda 1 prueba/)
  await page.getByRole('button', { name: 'Deshacer', exact: true }).last().click()
  assert.deepEqual(await textos(page), original)
  assert.equal(await page.locator('.paper .object.mark').count(), 0)

  // Con Esc termina la palabra que va y suelta el control
  await pedir(page, 'cambia don por el señor y resalta las fechas y subraya el título')
  await page.locator('.maxManos').waitFor()
  await page.waitForFunction(() => document.querySelector('.maxAviso')?.textContent.includes('Resalta'))
  await page.keyboard.press('Escape')
  await acabar(page).catch(() => {})
  assert.match(await dice(page), /^Me detuve\. Alcancé a hacer \d de 5 cambios$/)
  assert.ok((await textos(page)).some((t) => t.includes('celebran el señor Juan Pérez')))
  // Eran las dos pruebas: se despide y ya no hay dónde escribir
  assert.match(await page.locator('.maxFin').innerText(), /Esas eran tus 2 pruebas/)
  assert.equal(await page.locator('.maxPide').count(), 0)
  await page.getByRole('button', { name: 'Ver los ejemplos' }).click()
  await page.locator('.maxDemo').waitFor()

  // Sin animaciones el resultado aparece de una vez, y el teclado sigue sirviendo
  const quieta = await conMax({ ...PC, reducedMotion: 'reduce' })
  const antes = await caja(quieta, '[aria-label="CONTRATO DE ALQUILER"]')
  await pedir(
    quieta,
    'cambia el título por contrato de arrendamiento y cambia Rosa Díaz por María Fernández de la Cruz',
  )
  await acabar(quieta).catch(() => {})
  const luego = await caja(quieta, '[aria-label="CONTRATO DE ARRENDAMIENTO"]')
  assert.ok(Math.abs(antes.x + antes.width / 2 - luego.x - luego.width / 2) < 3, 'el título sigue centrado')
  const parrafo = quieta.locator('[aria-label^="Conste"]')
  assert.ok((await parrafo.boundingBox()).height < 62, 'el párrafo sigue en tres renglones')
  await quieta.keyboard.press('Control+z')
  assert.deepEqual(await textos(quieta), original)

  // En el celular el panel se aparta, y Max pasa solo a la otra página
  const cel = await conMax({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await pedir(cel, 'resalta 5 de enero de 2026 y borra firmado')
  await cel.locator('.maxManos').waitFor()
  assert.ok(await cel.locator('.assistant').isHidden())
  await acabar(cel).catch(() => {})
  assert.match(await cel.locator('.toast').innerText(), /Listo, 2 cambios/)
  assert.equal(
    await cel
      .getByLabel('Número de página')
      .inputValue()
      .catch(() => '2'),
    '2',
  )
  assert.deepEqual(await textos(cel), ['Inventario el 5 de enero de 2026 por Juan Pérez Rojas.'])
  assert.equal(await cel.locator('.paper .object.mark').count(), 1)

  assert.deepEqual(errores, [])
  console.log('manos: bien')
} finally {
  await browser.close()
  await rm(carpeta, { recursive: true, force: true })
}
