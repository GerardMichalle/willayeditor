import { PDFPage, type PDFDocument, type Quad, type Rect } from 'mupdf'

// Censura real: borra el texto y los píxeles bajo los recuadros y las coincidencias, no solo los tapa.
// Misma lógica y mismos mensajes que `_redact` en pdf_tools.py.

// Datos personales frecuentes. Cada patrón se busca en el texto de la página y luego se localiza en ella.
const PRESETS: Record<string, RegExp> = {
  dni: /(?<!\d)\d{8}(?!\d)/g,
  correo: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  telefono: /(?<!\d)(?:\+?51[ -]?)?9\d{2}[ -]?\d{3}[ -]?\d{3}(?!\d)/g,
  ruc: /(?<!\d)(?:10|15|17|20)\d{9}(?!\d)/g,
  tarjeta: /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g,
}
const MAX_AREAS = 500,
  MAX_TERMS = 60

type Area = { page: number; x: number; y: number; w: number; h: number }
type Options = { areas?: unknown; terms?: unknown; presets?: unknown }

function request(opts: Options, count: number) {
  const { areas = [], terms = [], presets = [] } = opts
  if (!Array.isArray(areas) || !Array.isArray(terms) || !Array.isArray(presets))
    throw Error('Opciones de censura incorrectas.')
  if (areas.length > MAX_AREAS || terms.length > MAX_TERMS)
    throw Error('Hay demasiados recuadros o frases para censurar de una vez.')
  const byPage = new Map<number, Rect[]>()
  for (const area of areas as Area[]) {
    if (!area || typeof area !== 'object') throw Error('Opciones de censura incorrectas.')
    const { page, x, y, w, h } = area
    if (!Number.isInteger(page) || page < 0 || page >= count)
      throw Error('Un recuadro apunta a una página que no existe.')
    if (![x, y, w, h].every((v) => typeof v === 'number' && Math.abs(v) < 1e6) || !(w > 0) || !(h > 0))
      throw Error('Un recuadro de censura no es válido.')
    byPage.set(page, [...(byPage.get(page) ?? []), [x, y, x + w, y + h]])
  }
  const clean: string[] = []
  for (const term of terms) {
    if (typeof term !== 'string') throw Error('Escribe las frases como texto.')
    const text = term.split(/\s+/).filter(Boolean).join(' ')
    if (!text) continue
    if (text.length > 200) throw Error('Cada frase puede tener hasta 200 caracteres.')
    clean.push(text)
  }
  if (presets.some((p) => typeof p !== 'string' || !(p in PRESETS))) throw Error('Tipo de dato desconocido.')
  return { byPage, terms: clean, presets: [...new Set(presets as string[])] }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const box = (q: Quad): Rect => [
  Math.min(q[0], q[2], q[4], q[6]),
  Math.min(q[1], q[3], q[5], q[7]),
  Math.max(q[0], q[2], q[4], q[6]),
  Math.max(q[1], q[3], q[5], q[7]),
]
const touches = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** Devuelve cuántas zonas se censuraron. */
export function redact(doc: PDFDocument, opts: Options): number {
  const { byPage, terms, presets } = request(opts, doc.countPages())
  let total = 0
  for (let n = 0; n < doc.countPages(); n++) {
    const page = doc.loadPage(n)
    try {
      // Los recuadros dibujados vienen de la página tal como se ve, igual que el espacio de MuPDF.js.
      const [ox, oy] = page.getBounds()
      let marks: Rect[] = (byPage.get(n) ?? []).map(([a, b, c, d]) => [ox + a, oy + b, ox + c, oy + d])
      if (terms.length || presets.length) {
        const stext = page.toStructuredText('')
        let text = ''
        try {
          text = stext.asText()
        } finally {
          stext.destroy()
        }
        // La búsqueda de MuPDF.js distingue mayúsculas: se localiza cada coincidencia en el texto de la página
        // (sin importar mayúsculas ni espacios de más) y se busca tal como está escrita allí.
        const needles: string[] = []
        for (const term of terms) {
          const pattern = term.split(' ').map(escape).join('\\s+')
          for (const m of text.matchAll(new RegExp(pattern, 'giu'))) needles.push(m[0].split(/\s+/).join(' '))
        }
        for (const name of presets)
          for (const m of text.matchAll(PRESETS[name])) needles.push(m[0].split(/\s+/).join(' '))
        for (const needle of new Set(needles))
          for (const hit of page.search(needle, '')) for (const quad of hit) marks.push(box(quad))
      }
      marks = marks
        .filter((r) => r[2] > r[0] && r[3] > r[1])
        .map(([a, b, c, d]) => [a - 1, b - 1, c + 1, d + 1] as Rect)
      if (!marks.length) continue
      // Un comentario o un campo bajo la zona podría contener justo el dato que se quiere ocultar.
      for (const annot of page.getAnnotations()) {
        const type = annot.getType()
        if (type === 'Redact' || type === 'Link') continue
        const r = annot.getBounds()
        if (marks.some((m) => touches(r, m))) page.deleteAnnotation(annot)
      }
      for (const field of page.getWidgets()) {
        if (!marks.some((m) => touches(field.getBounds(), m))) continue
        if (field.isText()) field.setTextValue('')
        page.deleteAnnotation(field)
      }
      for (const r of marks) page.createAnnotation('Redact').setRect(r)
      page.applyRedactions(
        true,
        PDFPage.REDACT_IMAGE_PIXELS,
        PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED,
        PDFPage.REDACT_TEXT_REMOVE,
      )
      page._annots = null
      page._widgets = null
      total += marks.length
    } finally {
      page.destroy()
    }
  }
  if (total) {
    // Título, autor o miniaturas podrían repetir lo censurado.
    const root = doc.getTrailer()
    const info = root.get('Info')
    if (!info.isNull()) root.delete('Info')
    const catalog = root.get('Root')
    if (!catalog.get('Metadata').isNull()) catalog.delete('Metadata')
  }
  return total
}
