// Combinar con lista (motor de Android): rellena el formulario una vez por fila y devuelve un ZIP con un PDF
// por fila, o un solo PDF. Mismas reglas y mensajes que `_batch` en pdf_tools.py.
import { PDFDocument } from 'mupdf'
import { zipSync } from 'fflate'
import type { Field } from '../model'
import { applyFields, fields } from './forms'

export const BATCH_MAX = 300
const BATCH_BYTES = 200 * 1024 * 1024
const YES = new Set(['si', 'sí', 'x', '1', 'true', 'verdadero', 'yes', 'y', 'marcado', '✓'])
type Options = { rows?: unknown; mode?: unknown; flatten?: unknown; names?: unknown }

function valor(info: Field, raw: unknown) {
  let text = (raw == null ? '' : String(raw)).replace(/\0/g, '').trim()
  if (info.kind === 'checkbox') {
    const on = info.options.find((o) => o !== 'Off')
    return YES.has(text.toLowerCase()) ? (on ?? 'Yes') : 'Off'
  }
  if (info.kind === 'combo' || info.kind === 'list' || info.kind === 'radio') {
    if (!text) return ''
    const found = info.options.find((o) => o.toLowerCase() === text.toLowerCase())
    if (found) return found
    if (info.editable) return text
    throw Error(`«${text}» no es una opción de «${info.label}».`)
  }
  if (!info.multiline) text = text.split(/\s+/).filter(Boolean).join(' ')
  if (info.maxLength && text.length > info.maxLength)
    throw Error(`El campo «${info.label}» admite hasta ${info.maxLength} caracteres.`)
  return text
}

function llenar(doc: PDFDocument, fila: Record<string, unknown>) {
  for (let n = 0; n < doc.countPages(); n++) {
    const page = doc.loadPage(n)
    try {
      const cambios: Record<string, string> = {}
      for (const f of fields(page))
        if (Object.hasOwn(fila, f.name) && !f.readOnly) cambios[f.id] = valor(f, fila[f.name])
      if (Object.keys(cambios).length) applyFields(page, cambios)
    } finally {
      page.destroy()
    }
  }
}

function guardar(doc: PDFDocument) {
  const buffer = doc.saveToBuffer({ garbage: 3, compress: 'yes' })
  try {
    return new Uint8Array(buffer.asUint8Array())
  } finally {
    buffer.destroy()
  }
}

function nombreArchivo(raw: unknown, numero: number, usados: Set<string>) {
  const limpio = (typeof raw === 'string' ? raw : '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ')
    .replace(/^[ .]+|[ .]+$/g, '')
    .slice(0, 80)
  const base = limpio || String(numero).padStart(3, '0')
  let candidato = base,
    extra = 1
  while (usados.has(candidato.toLowerCase())) candidato = `${base} (${++extra})`
  usados.add(candidato.toLowerCase())
  return candidato + '.pdf'
}

export async function batch(source: Uint8Array<ArrayBuffer>, opts: Options) {
  const { rows, names } = opts
  const mode = opts.mode ?? 'zip',
    flatten = opts.flatten ?? true
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    !rows.every((r) => r && typeof r === 'object' && !Array.isArray(r))
  )
    throw Error('La lista no tiene filas.')
  if (rows.length > BATCH_MAX)
    throw Error(`La lista tiene ${rows.length} filas; el máximo por lote es ${BATCH_MAX}.`)
  if ((mode !== 'zip' && mode !== 'single') || typeof flatten !== 'boolean')
    throw Error('Opciones de lote incorrectas.')
  if (names != null && (!Array.isArray(names) || names.length !== rows.length))
    throw Error('Opciones de lote incorrectas.')
  const base = new PDFDocument(source)
  try {
    if (!base.getTrailer().get('Encrypt').isNull())
      throw Error('Quita la protección del PDF antes de generar el lote.')
    if (base.getTrailer().get('Root', 'AcroForm').isNull())
      throw Error('Este PDF no tiene campos de formulario. Créalos en Estructura › Formularios.')
  } finally {
    base.destroy()
  }
  const partes: Uint8Array[] = []
  let total = 0
  for (const [n, fila] of rows.entries()) {
    const doc = new PDFDocument(source)
    try {
      try {
        llenar(doc, fila)
      } catch (error) {
        throw Error(`Fila ${n + 1}: ${(error as Error).message}`)
      }
      // Varias filas en un solo PDF compartirían los mismos campos: se dejan como texto fijo.
      if (flatten || mode === 'single') doc.bake(false, true)
      partes.push(guardar(doc))
      total += partes[n].length
    } finally {
      doc.destroy()
    }
    if (total > BATCH_BYTES) throw Error('El lote pesaría demasiado. Genera menos filas por vez.')
    if (n % 5 === 4) await new Promise((r) => setTimeout(r, 0))
  }
  if (mode === 'single') {
    const salida = new PDFDocument()
    try {
      for (const parte of partes) {
        const otra = new PDFDocument(parte)
        const mapa = salida.newGraftMap()
        try {
          for (let n = 0; n < otra.countPages(); n++) mapa.graftPage(-1, otra, n)
        } finally {
          mapa.destroy()
          otra.destroy()
        }
      }
      return guardar(salida)
    } finally {
      salida.destroy()
    }
  }
  const usados = new Set<string>()
  const archivos: Record<string, [Uint8Array, { level: 0 }]> = {}
  partes.forEach(
    (p, n) =>
      (archivos[nombreArchivo((names as unknown[] | null | undefined)?.[n], n + 1, usados)] = [
        p,
        { level: 0 },
      ]),
  )
  return zipSync(archivos)
}
