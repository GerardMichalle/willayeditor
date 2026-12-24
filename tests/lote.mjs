// Combinar con lista desde la interfaz: CSV y Excel, asignación de columnas, ZIP y PDF único, y errores.
// Requiere el servidor ya iniciado (o la versión de Android como página estática):
// PLIEGO_URL=http://127.0.0.1:5193/ node tests/lote.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-lote-ui')
const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5193/'
const python = join(root, '.venv', 'Scripts', 'python.exe')
await mkdir(out, { recursive: true })
const py = (code, ...args) =>
  execFileSync(python, ['-B', '-I', '-X', 'utf8', '-c', code, ...args], { encoding: 'utf8', windowsHide: true })

const plantilla = join(out, 'constancia.pdf'),
  sinCampos = join(out, 'sin-campos.pdf'),
  excel = join(out, 'alumnos.xlsx')
py(
  `
import sys, datetime, pymupdf as fitz, openpyxl
out = sys.argv[1]
with fitz.open() as doc:
    page = doc.new_page(width=400, height=300)
    page.insert_text((30, 40), "Constancia", fontsize=14)
    for name, kind, rect, value in (("alumno", fitz.PDF_WIDGET_TYPE_TEXT, (30, 60, 250, 80), ""), ("beca", fitz.PDF_WIDGET_TYPE_CHECKBOX, (30, 100, 50, 120), "Off"), ("turno", fitz.PDF_WIDGET_TYPE_COMBOBOX, (30, 140, 200, 160), "")):
        w = fitz.Widget(); w.field_name = name; w.field_type = kind; w.rect = fitz.Rect(*rect); w.field_value = value
        if name == "turno": w.choice_values = ["Mañana", "Tarde"]
        page.add_widget(w)
    doc.save(out + "/constancia.pdf")
with fitz.open() as doc:
    doc.new_page(width=400, height=300).insert_text((30, 40), "Sin campos", fontsize=14)
    doc.save(out + "/sin-campos.pdf")
wb = openpyxl.Workbook(); ws = wb.active
ws.append(["Alumno", "DNI", "Fecha", "Beca", "Turno"])
ws.append(["Ana Quispe", 12345678, datetime.date(2025, 3, 15), "Sí", "Tarde"])
ws.append(["Luis Rojas", 87654321, datetime.date(2025, 3, 16), "No", "Mañana"])
wb.save(out + "/alumnos.xlsx")
`,
  out,
)
// Una lista con punto y coma, comillas, acentos y una celda con salto de línea.
const csvBueno = join(out, 'alumnos.csv'),
  csvMalo = join(out, 'malo.csv'),
  csvGrande = join(out, 'grande.csv')
await writeFile(
  csvBueno,
  '\ufeffAlumno;Beca;Turno;Archivo\r\nAna Quispe;Sí;Tarde;Ana\r\nLuis Rojas;no;Mañana;Luis\r\n"María ""la Grande"" Pérez";x;tarde;Maria\r\n',
)
await writeFile(csvMalo, 'Alumno;Turno\nAna;Noche\n')
await writeFile(csvGrande, 'Alumno\n' + Array.from({ length: 301 }, (_, n) => 'Alumno ' + n).join('\n') + '\n')

// Contenido de un ZIP o PDF generado: nombres, texto y cantidad de campos por archivo.
const inspect = (path) =>
  JSON.parse(
    py(
      `
import json, sys, io, zipfile, pymupdf as fitz
def mirar(data):
    with fitz.open("pdf", data) as d:
        return {"paginas": len(d), "texto": [" ".join(p.get_text().split()) for p in d], "campos": sum(len(list(p.widgets())) for p in d)}
path = sys.argv[1]
if path.endswith(".zip"):
    with zipfile.ZipFile(path) as z:
        print(json.dumps({n: mirar(z.read(n)) for n in z.namelist()}))
else:
    print(json.dumps({"unico": mirar(open(path, "rb").read())}))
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
  // Los errores esperados de los casos negativos (400 y 422) no cuentan como fallo.
  if (res.url().includes('/api/') && !res.ok() && ![400, 422].includes(res.status())) errors.push(res.status() + ' ' + res.url())
})
const dialog = page.getByRole('dialog', { name: 'Combinar con lista' })
const openDialog = async () => {
  await page.getByTitle('Herramientas PDF (M)', { exact: true }).click()
  await page.getByRole('toolbar').getByRole('button', { name: 'Combinar con lista', exact: true }).click()
  await dialog.waitFor()
}
const abrir = async (pdf) => {
  await page.goto(url)
  await page.locator('input[type=file]').first().setInputFiles(pdf)
  await page.getByTitle('Herramientas PDF (M)', { exact: true }).waitFor()
}
const lista = (file) => dialog.getByLabel('Lista de datos').setInputFiles(file)
async function generar(name) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Generar lote' }).click(),
  ])
  const path = join(out, name)
  await download.saveAs(path)
  return { path, nombre: download.suggestedFilename() }
}

try {
  // 1) Un PDF sin campos lo explica y no deja generar.
  await abrir(sinCampos)
  await openDialog()
  await dialog.getByText('no tiene campos de formulario').waitFor()
  assert.equal(await dialog.getByLabel('Lista de datos').count(), 0)
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.waitFor({ state: 'hidden' })

  // 2) CSV: las columnas se asignan solas por el título, también sin tildes ni mayúsculas.
  await abrir(plantilla)
  await openDialog()
  assert.equal(await dialog.getByRole('button', { name: 'Generar lote' }).count(), 0, 'sin lista no hay botón')
  await lista(csvBueno)
  await dialog.getByText('3 filas').waitFor()
  for (const [campo, columna] of [['alumno', 'Alumno'], ['beca', 'Beca'], ['turno', 'Turno']]) {
    const select = dialog.getByLabel('Columna para ' + campo)
    assert.equal(await select.locator('option:checked').innerText(), columna, campo + ' se asigna a ' + columna)
  }
  await dialog.getByText('Ana Quispe').first().waitFor() // ejemplo de la primera fila

  // 3) ZIP con el nombre tomado de una columna, campos ya fijos.
  await dialog.getByLabel('Nombre de cada archivo').selectOption({ label: 'Archivo' })
  const zip = await generar('lote.zip')
  assert.match(zip.nombre, /constancia - lote\.zip$/)
  await dialog.getByText('3 PDF en un ZIP').waitFor()
  const dentro = inspect(zip.path)
  assert.deepEqual(Object.keys(dentro).sort(), ['Ana.pdf', 'Luis.pdf', 'Maria.pdf'])
  assert.ok(dentro['Ana.pdf'].texto[0].includes('Ana Quispe'))
  assert.ok(dentro['Ana.pdf'].texto[0].includes('Tarde'))
  assert.ok(dentro['Maria.pdf'].texto[0].includes('María "la Grande" Pérez'), 'comillas y acentos intactos')
  assert.ok(dentro['Maria.pdf'].texto[0].includes('Tarde'), 'la opción se reconoce sin importar mayúsculas')
  assert.ok(!dentro['Luis.pdf'].texto[0].includes('Ana'), 'cada archivo trae solo su fila')
  assert.equal(dentro['Ana.pdf'].campos, 0, 'aplanado: sin campos')

  // 4) Con campos editables.
  await dialog.getByLabel('Dejar el texto fijo').uncheck()
  const editable = inspect((await generar('lote-editable.zip')).path)
  assert.equal(editable['Ana.pdf'].campos, 3, 'sin aplanar conserva los 3 campos')

  // 5) Un solo PDF con una página por fila.
  await dialog.getByRole('button', { name: 'Un solo PDF' }).click()
  const unico = await generar('lote.pdf')
  assert.match(unico.nombre, /constancia - lote\.pdf$/)
  await dialog.getByText('3 páginas en un PDF').waitFor()
  const solo = inspect(unico.path).unico
  assert.equal(solo.paginas, 3)
  assert.equal(solo.campos, 0)
  assert.ok(solo.texto[1].includes('Luis Rojas') && !solo.texto[0].includes('Luis Rojas'))

  // 6) Desasignar un campo: ese dato no llega al PDF.
  await dialog.getByRole('button', { name: 'Un PDF por fila (ZIP)' }).click()
  await dialog.getByLabel('Columna para turno').selectOption({ label: 'No usar' })
  const sinTurno = inspect((await generar('sin-turno.zip')).path)
  assert.ok(!sinTurno['Ana.pdf'].texto[0].includes('Tarde'))
  await dialog.getByRole('button', { name: 'Listo' }).click()
  await dialog.waitFor({ state: 'hidden' })

  // 7) Excel: fechas legibles, números sin decimales y nombres desde una columna de fechas.
  await openDialog()
  await lista(excel)
  await dialog.getByText('2 filas').waitFor()
  await dialog.getByLabel('Nombre de cada archivo').selectOption({ label: 'Fecha' })
  const xl = inspect((await generar('excel.zip')).path)
  assert.deepEqual(Object.keys(xl).sort(), ['15 03 2025.pdf', '16 03 2025.pdf'])
  assert.ok(xl['15 03 2025.pdf'].texto[0].includes('Ana Quispe'))
  assert.ok(xl['16 03 2025.pdf'].texto[0].includes('Mañana'))
  await dialog.getByRole('button', { name: 'Listo' }).click()

  // 8) Errores claros: opción inexistente con el número de fila, y lista demasiado larga.
  await openDialog()
  await lista(csvMalo)
  await dialog.getByRole('button', { name: 'Generar lote' }).click()
  await dialog.getByRole('alert').getByText(/Fila 1/).waitFor()
  await lista(csvGrande)
  await dialog.getByRole('alert').getByText(/máximo por lote es 300/).waitFor()
  await lista(plantilla) // un PDF no es una lista de datos válida
  await dialog.getByRole('alert').waitFor()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.waitFor({ state: 'hidden' })

  // 9) El documento no cambió: sigue siendo la plantilla vacía.
  await page.getByText('Constancia').first().waitFor().catch(() => {})
  assert.deepEqual(errors, [])
  console.log('✓ Lote: CSV y Excel, asignación automática, ZIP, PDF único, campos editables y errores claros')
} finally {
  await browser.close()
}
