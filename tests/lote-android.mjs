// Combinar con lista en el motor de Android (src/mobile/batch.ts), sin navegador: se empaqueta con esbuild y se
// prueba en Node con los mismos casos que tests/test_batch.py. Uso: node tests/lote-android.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { unzipSync } from 'fflate'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-lote')
await mkdir(out, { recursive: true })
const python = join(root, '.venv', 'Scripts', 'python.exe')
const mupdfEntry = pathToFileURL(join(root, 'node_modules', 'mupdf', 'dist', 'mupdf.js')).href
const bundle = join(await mkdtemp(join(tmpdir(), 'lote-')), 'batch.mjs')
await build({
  entryPoints: [join(root, 'src', 'mobile', 'batch.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
  logLevel: 'error',
  plugins: [{ name: 'mupdf', setup: (b) => b.onResolve({ filter: /^mupdf$/ }, () => ({ path: mupdfEntry, external: true })) }],
})
const { batch } = await import(pathToFileURL(bundle).href)
const mupdf = await import(mupdfEntry)

execFileSync(
  python,
  [
    '-B',
    '-I',
    '-c',
    `
import sys, pymupdf as fitz
out = sys.argv[1]
def plantilla(rotation=0):
    with fitz.open() as doc:
        page = doc.new_page(width=400, height=300)
        page.insert_text((30, 40), "Constancia", fontsize=14)
        for name, kind, rect, value in (("alumno", fitz.PDF_WIDGET_TYPE_TEXT, (30, 60, 250, 80), ""), ("beca", fitz.PDF_WIDGET_TYPE_CHECKBOX, (30, 100, 50, 120), "Off"), ("turno", fitz.PDF_WIDGET_TYPE_COMBOBOX, (30, 140, 200, 160), "")):
            w = fitz.Widget(); w.field_name = name; w.field_type = kind; w.rect = fitz.Rect(*rect); w.field_value = value
            if name == "turno": w.choice_values = ["Mañana", "Tarde"]
            page.add_widget(w)
        if rotation: page.set_rotation(rotation)
        return doc.tobytes()
open(out + "/plantilla.pdf", "wb").write(plantilla())
open(out + "/rotada.pdf", "wb").write(plantilla(90))
with fitz.open() as d:
    d.new_page(); open(out + "/sin-campos.pdf", "wb").write(d.tobytes())
with fitz.open("pdf", plantilla()) as d:
    open(out + "/cifrada.pdf", "wb").write(d.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, user_pw="a", owner_pw="b"))
`,
    out,
  ],
  { stdio: 'inherit' },
)
const leer = async (n) => new Uint8Array(await readFile(join(out, n)))
const plantilla = await leer('plantilla.pdf')

function valores(bytes) {
  const doc = mupdf.PDFDocument.openDocument(bytes, 'application/pdf')
  try {
    const r = {}
    for (let n = 0; n < doc.countPages(); n++) {
      const page = doc.loadPage(n)
      for (const w of page.getWidgets()) r[w.getName()] = w.getValue()
    }
    return r
  } finally {
    doc.destroy()
  }
}
function texto(bytes, n = 0) {
  const doc = mupdf.PDFDocument.openDocument(bytes, 'application/pdf')
  try {
    return doc.loadPage(n).toStructuredText().asText()
  } finally {
    doc.destroy()
  }
}
const widgets = (bytes, n = 0) => {
  const doc = mupdf.PDFDocument.openDocument(bytes, 'application/pdf')
  try {
    return doc.loadPage(n).getWidgets().length
  } finally {
    doc.destroy()
  }
}
const falla = async (datos, opts, mensaje) => {
  await assert.rejects(() => batch(datos, opts), (e) => (assert.match(e.message, mensaje), true))
}
const FILAS = [
  { alumno: 'Ana Quispe', beca: 'sí', turno: 'tarde' },
  { alumno: 'Luis Rojas', beca: 'no', turno: 'Mañana' },
  { alumno: 'Ana Quispe', beca: 'x', turno: '' },
]

// 1. ZIP con un PDF por fila y campos todavía editables.
let archivos = unzipSync(await batch(plantilla, { rows: FILAS, flatten: false }))
assert.deepEqual(Object.keys(archivos).sort(), ['001.pdf', '002.pdf', '003.pdf'])
const primera = valores(archivos['001.pdf'])
assert.equal(primera.alumno, 'Ana Quispe')
assert.notEqual(primera.beca, 'Off')
assert.equal(primera.turno, 'Tarde')
assert.equal(valores(archivos['002.pdf']).beca, 'Off')
console.log('ok zip con campos editables')

// 2. Aplanado: texto fijo y sin campos.
archivos = unzipSync(await batch(plantilla, { rows: FILAS.slice(0, 1), flatten: true }))
assert.equal(widgets(archivos['001.pdf']), 0)
assert.match(texto(archivos['001.pdf']), /Ana Quispe/)
console.log('ok aplanado')

// 3. Nombres limpios y únicos.
archivos = unzipSync(await batch(plantilla, { rows: FILAS, names: ['Ana/Quispe: <1>', 'Ana/Quispe: <1>', ''] }))
assert.deepEqual(Object.keys(archivos).sort(), ['003.pdf', 'Ana Quispe 1 (2).pdf', 'Ana Quispe 1.pdf'])
console.log('ok nombres')

// 4. Un solo PDF, una página por fila.
const unico = await batch(plantilla, { rows: FILAS, mode: 'single' })
const doc = mupdf.PDFDocument.openDocument(unico, 'application/pdf')
assert.equal(doc.countPages(), 3)
doc.destroy()
assert.equal(widgets(unico, 0), 0)
assert.match(texto(unico, 1), /Luis Rojas/)
assert.doesNotMatch(texto(unico, 0), /Luis Rojas/)
console.log('ok un solo PDF')

// 5. Plantilla girada.
archivos = unzipSync(await batch(await leer('rotada.pdf'), { rows: FILAS.slice(0, 1) }))
assert.match(texto(archivos['001.pdf']), /Ana Quispe/)
console.log('ok plantilla girada')

// 6. Errores.
await falla(plantilla, { rows: [] }, /no tiene filas/)
await falla(plantilla, { rows: 'x' }, /no tiene filas/)
await falla(plantilla, { rows: [1] }, /no tiene filas/)
await falla(plantilla, { rows: Array(301).fill({}) }, /máximo por lote/)
await falla(plantilla, { rows: FILAS, mode: 'otro' }, /Opciones de lote/)
await falla(plantilla, { rows: FILAS, flatten: 'si' }, /Opciones de lote/)
await falla(plantilla, { rows: FILAS, names: ['a'] }, /Opciones de lote/)
await falla(await leer('sin-campos.pdf'), { rows: FILAS }, /no tiene campos/)
await falla(await leer('cifrada.pdf'), { rows: FILAS }, /protección/)
await falla(plantilla, { rows: [{ turno: 'Noche' }] }, /Fila 1/)
console.log('ok errores')

// 7. Una columna que no es un campo no hace nada, y «constructor» no se cuela.
archivos = unzipSync(await batch(plantilla, { rows: [{ alumno: 'Ana', constructor: 'x', otra: 'y' }] }))
assert.match(texto(archivos['001.pdf']), /Ana/)
console.log('ok columnas ajenas')
console.log('TODO OK')
