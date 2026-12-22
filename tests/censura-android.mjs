// Censura real en el motor de Android (src/mobile/redact.ts), sin navegador: se empaqueta con esbuild y se prueba
// en Node con los mismos casos que tests/test_redact.py. Uso: node tests/censura-android.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = join(root, 'tmp', 'qa-censura')
await mkdir(out, { recursive: true })
const python = join(root, '.venv', 'Scripts', 'python.exe')
const mupdfEntry = pathToFileURL(join(root, 'node_modules', 'mupdf', 'dist', 'mupdf.js')).href
const bundle = join(await mkdtemp(join(tmpdir(), 'censura-')), 'redact.mjs')
await build({
  entryPoints: [join(root, 'src', 'mobile', 'redact.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: bundle,
  logLevel: 'error',
  plugins: [{ name: 'mupdf', setup: (b) => b.onResolve({ filter: /^mupdf$/ }, () => ({ path: mupdfEntry, external: true })) }],
})
const { redact } = await import(pathToFileURL(bundle).href)
const mupdf = await import(mupdfEntry)

// Los mismos documentos de prueba que en Python.
execFileSync(
  python,
  [
    '-B',
    '-I',
    '-c',
    `
import io, sys, pymupdf as fitz
from PIL import Image
out = sys.argv[1]
def sample(rotation=0, extras=False):
    red = Image.new("RGB", (200, 100), (230, 20, 20)); stream = io.BytesIO(); red.save(stream, "PNG")
    with fitz.open() as doc:
        p = doc.new_page(width=400, height=300)
        p.insert_text((40, 60), "Cliente: Marta Ruiz  DNI 12345678", fontsize=12)
        p.insert_text((40, 90), "Correo marta.ruiz@correo.pe  Cel 987 654 321", fontsize=12)
        p.insert_text((40, 120), "RUC 20555666777  Pedido 9876543", fontsize=12)
        p.insert_image(fitz.Rect(40, 150, 240, 250), stream=stream.getvalue())
        if rotation: p.set_rotation(rotation)
        if extras:
            p.add_text_annot((210, 50), "El DNI es 12345678")
            for name, rect, value in (("Documento", fitz.Rect(200, 40, 330, 62), "12345678"), ("Aparte", fitz.Rect(40, 270, 200, 290), "")):
                w = fitz.Widget(); w.field_name = name; w.field_type = fitz.PDF_WIDGET_TYPE_TEXT; w.field_value = value; w.rect = rect; p.add_widget(w)
        q = doc.new_page(width=400, height=300)
        q.insert_text((40, 60), "Documento CONFIDENCIAL de Marta", fontsize=12)
        q.insert_text((40, 90), "Hijo: DNI 87654321", fontsize=12)
        doc.set_metadata({"title": "Ficha de Marta Ruiz", "author": "Secretaría"})
        return doc.tobytes()
for name, data in (("base", sample()), ("r90", sample(90)), ("r180", sample(180)), ("r270", sample(270)), ("extras", sample(0, True))):
    open(out + "/" + name + ".pdf", "wb").write(data)
`,
    out,
  ],
  { windowsHide: true },
)

const open = async (name) => new mupdf.PDFDocument(new Uint8Array(await readFile(join(out, name + '.pdf'))))
const text = (doc, n = 0) => {
  const page = doc.loadPage(n)
  const stext = page.toStructuredText('')
  try {
    return stext.asText().split(/\s+/).filter(Boolean).join(' ')
  } finally {
    stext.destroy()
    page.destroy()
  }
}
// El PDF guardado sin comprimir: así un dato que siguiera dentro se vería a simple vista.
const raw = (doc) => {
  const buffer = doc.saveToBuffer({ garbage: 4, decompress: 'yes' })
  return Buffer.from(buffer.asUint8Array()).toString('latin1')
}
const pixel = (doc, x, y) => {
  const page = doc.loadPage(0)
  const pix = page.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false)
  try {
    const i = (y * pix.getWidth() + x) * pix.getNumberOfComponents()
    return [...pix.getPixels().slice(i, i + 3)]
  } finally {
    pix.destroy()
    page.destroy()
  }
}
const hit = (doc, needle) => {
  const page = doc.loadPage(0)
  try {
    const [quad] = page.search(needle, '')[0]
    return {
      x: Math.min(quad[0], quad[2], quad[4], quad[6]),
      y: Math.min(quad[1], quad[3], quad[5], quad[7]),
      w: Math.max(quad[0], quad[2], quad[4], quad[6]) - Math.min(quad[0], quad[2], quad[4], quad[6]),
      h: Math.max(quad[1], quad[3], quad[5], quad[7]) - Math.min(quad[1], quad[3], quad[5], quad[7]),
    }
  } finally {
    page.destroy()
  }
}

// 1) Recuadros: texto, píxeles de la imagen y metadatos.
{
  const doc = await open('base')
  const dni = hit(doc, '12345678')
  const count = redact(doc, {
    areas: [
      { page: 0, x: dni.x - 1, y: dni.y - 1, w: dni.w + 2, h: dni.h + 2 },
      { page: 0, x: 40, y: 150, w: 100, h: 100 },
    ],
  })
  assert.equal(count, 2)
  const body = text(doc)
  assert.ok(!body.includes('12345678') && body.includes('Cliente: Marta Ruiz') && body.includes('marta.ruiz@correo.pe'), body)
  assert.deepEqual(pixel(doc, 80, 200), [0, 0, 0], 'bajo el recuadro debe quedar negro')
  assert.ok(pixel(doc, 200, 200)[0] > 200, 'fuera del recuadro la imagen sigue roja')
  assert.ok(!doc.getMetaData('info:Title') && !doc.getMetaData('info:Author'), 'los metadatos deben vaciarse')
  assert.equal(text(doc, 1), 'Documento CONFIDENCIAL de Marta Hijo: DNI 87654321')
  const bytes = raw(doc)
  assert.ok(!bytes.includes('12345678') && !bytes.includes('Ficha de Marta'), 'el dato no debe quedar en el archivo')
  doc.destroy()
}

// 2) Tipos de dato en todas las páginas.
{
  const doc = await open('base')
  const count = redact(doc, { presets: ['dni', 'correo', 'telefono', 'ruc'] })
  assert.equal(count, 5)
  const first = text(doc)
  for (const gone of ['12345678', 'marta.ruiz@correo.pe', '987 654 321', '20555666777']) assert.ok(!first.includes(gone), gone)
  assert.ok(!text(doc, 1).includes('87654321'))
  assert.ok(first.includes('9876543'), 'un número de 7 cifras no es un DNI')
  const bytes = raw(doc)
  for (const gone of ['12345678', '87654321', 'marta.ruiz']) assert.ok(!bytes.includes(gone), gone)
  doc.destroy()
  const solo = await open('base')
  redact(solo, { presets: ['dni'] })
  assert.ok(text(solo).includes('987 654 321'))
  solo.destroy()
}

// 3) Frases, sin importar mayúsculas ni espacios de más.
{
  const doc = await open('base')
  redact(doc, { terms: ['  confidencial ', 'marta   ruiz'] })
  assert.ok(!text(doc, 1).includes('CONFIDENCIAL') && !text(doc).includes('Marta Ruiz'))
  assert.ok(text(doc, 1).includes('Documento'))
  doc.destroy()
}

// 4) Páginas giradas: el recuadro se interpreta tal como se ve en pantalla.
for (const name of ['r90', 'r180', 'r270']) {
  const doc = await open(name)
  const dni = hit(doc, '12345678')
  redact(doc, { areas: [{ page: 0, x: dni.x, y: dni.y, w: dni.w, h: dni.h }] })
  const body = text(doc)
  assert.ok(!body.includes('12345678') && body.includes('marta.ruiz@correo.pe'), name + ': ' + body)
  doc.destroy()
}

// 5) Comentarios y campos bajo la zona se eliminan; los demás se conservan.
{
  const doc = await open('extras')
  redact(doc, { areas: [{ page: 0, x: 190, y: 35, w: 170, h: 35 }] })
  const page = doc.loadPage(0)
  try {
    assert.deepEqual(page.getWidgets().map((w) => w.getName()), ['Aparte'])
    assert.equal(page.getAnnotations().filter((a) => a.getType() !== 'Link').length, 0)
  } finally {
    page.destroy()
  }
  assert.ok(!raw(doc).includes('12345678'), 'el valor del campo no debe quedar en el archivo')
  doc.destroy()
}

// 6) Sin coincidencias no cambia nada; las peticiones inválidas se rechazan.
{
  const doc = await open('base')
  assert.equal(redact(doc, { terms: ['no aparece'] }), 0)
  assert.equal(redact(doc, {}), 0)
  for (const bad of [
    { areas: [{ page: 5, x: 0, y: 0, w: 10, h: 10 }] },
    { areas: [{ page: 0, x: 0, y: 0, w: -4, h: 10 }] },
    { areas: [{ page: 0, x: '0', y: 0, w: 4, h: 10 }] },
    { areas: 'todo' },
    { presets: ['pasaporte'] },
    { terms: [3] },
    { terms: ['a'.repeat(201)] },
    { terms: Array(61).fill('x') },
    { areas: Array(501).fill({ page: 0, x: 0, y: 0, w: 1, h: 1 }) },
  ])
    assert.throws(() => redact(doc, bad), Error, JSON.stringify(bad).slice(0, 60))
  doc.destroy()
}
console.log('✓ Censura en el motor de Android: recuadros, tipos de dato, frases, páginas giradas, campos y validación')
