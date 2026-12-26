import { esLinea, FIGURAS, trazosEnHoja, type Figura, type Rejilla } from './figuras'
import { porCargar } from './letras'
import { compartir, reunir } from './recursos'

export type Block = {
  id: string
  kind: 'text' | 'image' | 'mark' | 'shape'
  x: number
  y: number
  w: number
  h: number
  angle?: number
  font: string
  size: number
  lineHeight: number
  letterSpacing: number
  color: string
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  align: 'left' | 'center' | 'right' | 'justify'
  text: string
  lines?: string[]
  data?: string
  /** Solo en imágenes añadidas: se mezcla con la hoja para que lo escrito se lea encima. */
  behind?: boolean
  opacity?: number
  flipX?: boolean
  flipY?: boolean
  /** Parte visible de la imagen original, en fracciones: x, y, ancho y alto. */
  crop?: Recorte
  /** Imagen a la que se le quitó el fondo, tal como era, para poder devolvérselo. */
  conFondo?: { data: string; crop?: Recorte }
  /** Espacio que ocupaba la imagen antes de cambiarla por otra. */
  hueco?: [number, number]
  /** Lo que dice un código QR hecho aquí, para poder cambiarlo. */
  qr?: string
  /** Lo comparten las copias de un mismo objeto puesto en varias páginas. */
  serie?: string
  embedded?: boolean
  originalFont?: string
  ocr?: boolean
  native?: boolean
  changed?: boolean
  fixed?: boolean
  frameHeight?: number
  /** Color del papel cuando el texto es una nota adhesiva. */
  note?: string
  /** Alto que eligió el usuario para la nota; crece solo si el texto no cabe. */
  noteHeight?: number
  /** Figura dibujada, con el grosor de su trazo. */
  shape?: Figura
  stroke?: number
  /** Relleno de un cuadro o círculo, de 0 a 1, con su mismo color. */
  fill?: number
  /** Trazo del lápiz: x, y de cada punto en fracciones de su caja. */
  points?: number[]
  /** Líneas de una tabla creada en Estructura. */
  rejilla?: Rejilla
}
export type Recorte = [number, number, number, number]
export type Area = { x: number; y: number; w: number; h: number }
export type Field = Area & {
  id: string
  name: string
  label: string
  kind: 'text' | 'checkbox' | 'combo' | 'list' | 'radio' | 'unsupported'
  value: string
  options: string[]
  readOnly: boolean
  required: boolean
  multiline: boolean
  editable?: boolean
  reason?: string
  maxLength: number
  boxes?: (Area & { option: string })[]
}
export type Sheet = {
  uid: string
  src: number | null
  w: number
  h: number
  blocks: Block[]
  hidden: string[]
  blank?: boolean
  ocr?: string
  ocrMode?: string
  hasImages?: boolean
  images?: (Area & { id: string; pixels: number[] })[]
  recognized?: Block[]
  fields?: Field[]
  fieldUpdates?: Record<string, string>
  newFields?: Field[]
  order?: string[]
}
export type Doc = {
  name: string
  key: string
  pages: Sheet[]
  fonts: string[]
  protected: boolean
  bytes: number
  demo?: boolean
  sourcePages?: Sheet[]
}
export type Snapshot = { pages: Sheet[]; i: number; selected?: string }
export type Mode = 'edit' | 'text' | 'mark' | 'note' | 'draw' | 'preview' | 'hand'
export const uid = () => crypto.randomUUID()
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export const round = (n: number) => Math.round(n * 100) / 100
export function turn(x: number, y: number, angle = 0) {
  const r = (angle * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r)
  return { x: x * c - y * s, y: x * s + y * c }
}
export function bounds(b: Block) {
  const u = turn(b.w, 0, b.angle),
    v = turn(0, b.h, b.angle)
  const x = b.x + Math.min(0, u.x) + Math.min(0, v.x),
    y = b.y + Math.min(0, u.y) + Math.min(0, v.y)
  return { x, y, w: Math.abs(u.x) + Math.abs(v.x), h: Math.abs(u.y) + Math.abs(v.y) }
}
export function keepOnPage(b: Block, p: Sheet) {
  const frame = bounds(b)
  return {
    ...b,
    x: b.x + clamp(frame.x, 0, p.w - frame.w) - frame.x,
    y: b.y + clamp(frame.y, 0, p.h - frame.h) - frame.y,
  }
}
export function rotateCenter(b: Block, p: Sheet, angle: number) {
  const first = turn(b.w / 2, b.h / 2, b.angle),
    second = turn(b.w / 2, b.h / 2, angle)
  return keepOnPage({ ...b, angle, x: b.x + first.x - second.x, y: b.y + first.y - second.y }, p)
}
/** Margen entre el borde de la nota y su texto, en puntos. */
export const NOTE_PAD = 10
export const noteColors = [
  ['#fff1a3', 'Amarillo'],
  ['#ffd3de', 'Rosado'],
  ['#d2efc4', 'Verde'],
  ['#cbe5fb', 'Celeste'],
  ['#ffdcb3', 'Naranja'],
  ['#e2d6f7', 'Lila'],
] as const
export function freshNote(x: number, y: number, w = 150, h = 110): Block {
  return {
    ...fresh(x, y),
    text: '',
    size: 12,
    lineHeight: 1.3,
    w: Math.max(60, w),
    h: Math.max(40, h),
    noteHeight: Math.max(40, h),
    note: noteColors[0][0],
    fixed: true,
  }
}
/** Lo que recibe el motor: una nota es un papel de color con su texto encima; una figura, sus trazos. */
export function drawn(b: Block): object[] {
  if (b.kind === 'shape') {
    const { id, kind, behind } = b
    return [{ id, kind, behind, ...bounds(b), trazos: trazosEnHoja(b) }]
  }
  if (!b.note) {
    const { conFondo, hueco, qr, serie, ...resto } = b
    return [resto]
  }
  const paper = { id: b.id, kind: 'note', x: b.x, y: b.y, w: b.w, h: b.h, color: b.note }
  if (!b.text.trim()) return [paper]
  const { note, noteHeight, ...text } = b
  return [paper, { ...text, x: b.x + NOTE_PAD, y: b.y + NOTE_PAD, w: b.w - 2 * NOTE_PAD, h: b.h - 2 * NOTE_PAD }]
}
export function fresh(x: number, y: number): Block {
  return {
    id: uid(),
    kind: 'text',
    text: 'Nuevo texto',
    x,
    y,
    w: 185,
    h: 24,
    font: 'Arial',
    size: 18,
    lineHeight: 1.25,
    letterSpacing: 0,
    color: '#1c242c',
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    align: 'left',
    changed: true,
  }
}
export const native = (b: Block): Block => ({
  ...b,
  native: true,
  kind: 'text',
  letterSpacing: b.letterSpacing ?? 0,
})
export function imageEdits(p: Sheet) {
  const byId = new Map(p.blocks.filter((b) => b.embedded).map((b) => [b.id, b]))
  return (p.images || [])
    .filter((image) => !byId.has(image.id) || byId.get(image.id)?.changed)
    .map((image) => {
      const b = byId.get(image.id)
      return { id: image.id, box: b ? [b.x, b.y, b.w, b.h] : null }
    })
}
/** Capa de un objeto, de abajo hacia arriba. La pantalla y el PDF usan el mismo orden. */
export const capaDe = (b: Block) => (b.embedded ? 0 : b.behind ? 1 : !b.changed ? 2 : b.note ? 4 : 3)
/** `active`: textos del PDF que se están editando o moviendo, y que la hoja deja de mostrar. */
export function spec(p: Sheet, active?: string | string[], draw = true) {
  const activos = typeof active === 'string' ? [active] : (active ?? [])
  return {
    src: p.src,
    imageEdits: imageEdits(p),
    w: p.w,
    h: p.h,
    ocr: p.ocr,
    ocrMode: p.ocrMode,
    fields: p.fieldUpdates,
    newFields: p.newFields,
    hidden: [
      ...p.hidden,
      ...activos.filter((id) => p.blocks.some((b) => b.id === id && b.native && !b.changed)),
    ],
    // Primero lo que va detrás del texto y al final las notas, que quedan pegadas encima de lo demás
    items: draw
      ? p.blocks
          .filter((b) => b.changed && !b.embedded)
          .sort((a, b) => capaDe(a) - capaDe(b))
          .flatMap(drawn)
      : [],
  }
}
/** Todas las páginas en un solo texto para enviarlas al motor; una imagen repetida va una sola vez. */
export const enviar = (pages: Sheet[]) => JSON.stringify(compartir(pages.map((p) => spec(p))))
const measure = document.createElement('canvas').getContext('2d')!
const letraDe = (b: Block) => (b.italic ? 'italic ' : '') + (b.bold ? 'bold ' : '') + '100px "' + b.font + '"'
const centros = new Map<string, number>()
/** Lo que se corre el texto en pantalla para apoyarse donde lo escribe el motor del PDF, igual en todas las letras. */
export function apoyo(b: Block) {
  const letra = letraDe(b)
  let centro = centros.get(letra)
  if (centro === undefined) {
    measure.font = letra
    const m = measure.measureText('H')
    centro = 0.35 - (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200
    // Las habituales ya coinciden; un navegador antiguo no da esta medida
    if (!(Math.abs(centro) > 0.02 && Math.abs(centro) < 0.4)) centro = 0
    if (document.fonts.check(letra)) centros.set(letra, centro)
  }
  return centro * b.size
}
export function widthOf(s: string, b: Block) {
  measure.font = letraDe(b)
  measure.fontKerning = 'none'
  return (measure.measureText(s).width * b.size) / 100 + [...s].length * b.letterSpacing
}
/** Ensancha las cajas del PDF cuando el mismo renglón mide un poco más al reescribirlo, para que no baje de línea. */
function holgura(p: Sheet) {
  for (const b of p.blocks) {
    if (b.kind !== 'text' || !b.native || b.angle) continue
    const need = Math.max(...b.text.split('\n').map((line) => widthOf(line, b))) + 1
    if (need <= b.w || need > b.w * 1.15) continue
    const x = b.x - (need - b.w) * (b.align === 'center' ? 0.5 : b.align === 'right' ? 1 : 0)
    if (x < 0 || x + need > p.w) continue
    b.x = Math.round(x * 1000) / 1000
    b.w = Math.round(need * 1000) / 1000
  }
}
export function layout(b: Block, p: Sheet, expand = false): Block {
  if (b.kind !== 'text') return b
  const text = b.text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  let w = b.note ? Math.max(b.size, b.w - 2 * NOTE_PAD) : b.w
  if (expand && !b.note && !b.fixed && !b.angle && !text.includes('\n') && b.align === 'left') {
    const next = p.blocks.filter(
      (a) =>
        a.id !== b.id && a.kind === 'text' && !a.note && a.x >= b.x + b.w - 2 && a.y < b.y + b.h && a.y + a.h > b.y,
    )
    const limit = Math.min(p.w - 5, ...next.map((a) => a.x - 3)) - b.x
    w = Math.max(w, Math.min(widthOf(text, b) + 3, limit))
  }
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let rest = para
    while (rest && widthOf(rest, b) > w + 0.05) {
      let lo = 1,
        hi = rest.length
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (widthOf(rest.slice(0, mid), b) <= w + 0.05) lo = mid
        else hi = mid - 1
      }
      let end = rest.lastIndexOf(' ', lo)
      if (end <= 0) end = lo
      if (/[\uD800-\uDBFF]/.test(rest[end - 1])) end++
      lines.push(rest.slice(0, end).trimEnd())
      rest = rest.slice(end).trimStart()
    }
    if (rest || !para) lines.push(rest)
  }
  const h = Math.max(1, lines.length) * b.size * b.lineHeight
  if (b.note) return { ...b, text, lines, h: Math.max(b.noteHeight || 0, h + 2 * NOTE_PAD) }
  return { ...b, w, text, lines, h }
}
// Check both the current frame and its neighbours. A frame may already
// overlap other lines if the user expanded it just before asking for help.
export function fitSuggestion(page: Sheet, box: Block, text: string) {
  if (text.length > 4500) return null
  const fits = (size: number) => {
    const test = layout({ ...box, text, size, changed: true }, page)
    return (
      test.h <= box.h + 0.1 &&
      !issue(page, test) &&
      test.lines?.every((line) => widthOf(line, test) <= box.w + 0.1)
    )
  }
  if (fits(box.size)) return box.size
  if (box.size <= 7 || !fits(7)) return null
  let lo = 70,
    hi = Math.floor(box.size * 10)
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (fits(mid / 10)) lo = mid
    else hi = mid - 1
  }
  return lo / 10
}
export function update(p: Sheet, id: string, delta: Partial<Block> | null) {
  const old = p.blocks.find((b) => b.id === id)
  if (!old) return p
  const hidden = old.native && !old.changed ? [...p.hidden, id] : p.hidden
  const blocks = delta
    ? p.blocks.map((b) =>
        b.id !== id
          ? b
          : layout(
              { ...b, ...delta, changed: true },
              p,
              ['text', 'font', 'size', 'bold', 'italic', 'letterSpacing'].some((k) => k in delta),
            ),
      )
    : p.blocks.filter((b) => b.id !== id)
  return { ...p, blocks, hidden }
}
export function issue(p: Sheet, b: Block) {
  if (!b.changed || (b.kind === 'text' && !b.note && !b.text.trim())) return ''
  const box = bounds(b),
    // La caja de una línea es un poco más alta que su trazo
    margen = esLinea(b) ? b.h : 0.1
  if (
    box.x < -margen ||
    box.y < -margen ||
    box.x + box.w > p.w + margen ||
    box.y + box.h > p.h + margen
  )
    return 'El contenido sale de la página'
  if (
    b.kind === 'text' &&
    !b.note &&
    p.blocks.some(
      (o) =>
        b.id !== o.id &&
        o.kind === 'text' &&
        !o.note &&
        intersects(box, bounds(o), Math.min(b.size, o.size) * 0.26),
    )
  )
    return 'El cuadro se cruza con otro texto'
  return ''
}
function intersects(a: ReturnType<typeof bounds>, b: ReturnType<typeof bounds>, tolerance: number) {
  return (
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 3 &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > tolerance
  )
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api(path: string, payload: object, signal?: AbortSignal) {
  if (import.meta.env.MODE === 'android' || import.meta.env.MODE === 'web') {
    const { request } = await import('./mobile/backend')
    signal?.throwIfAborted()
    return request(path, payload, signal)
  }
  const multi = payload instanceof FormData
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: multi ? { 'X-Pliego': '1' } : { 'X-Pliego': '1', 'Content-Type': 'application/json' },
    body: multi
      ? payload
      : JSON.stringify(
          'pages' in payload && Array.isArray(payload.pages)
            ? { ...payload, pages: compartir(payload.pages) }
            : payload,
        ),
    signal,
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    // Los mensajes del motor de Windows se muestran sin punto final
    throw new ApiError(String(detail.error || 'El servicio local no pudo procesar el archivo').replace(/\.$/, ''), res.status)
  }
  return res
}
export async function save(blob: Blob, name: string) {
  if (import.meta.env.MODE === 'android' && window.pliegoSave) return window.pliegoSave(blob, name)
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(blob)
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000)
  return true
}

export type Source = 'blank' | 'demo' | 'structure' | File
// A project contains the unmodified PDF and a versioned description of its layers.
const magic = 'PLIEGO-1\n'
export async function project(doc: Doc) {
  if (doc.protected)
    throw Error(
      'El formato de proyecto guarda el texto sin cifrar. Para este documento protegido, usa Exportar PDF para conservar la contraseña',
    )
  return empaquetar(doc.name, doc.pages, await originalDe(doc.key))
}
export const originalDe = async (key: string) => (await api('original', { key })).blob()
/** Los cambios de un documento, sin su PDF. */
export type Cambios = { name: string; capas: boolean; pages: Sheet[] }
export const cambiosDe = (name: string, pages: Sheet[], capas = true): Cambios => ({
  name,
  capas,
  // Original widget metadata and OCR source lines are rebuilt from the embedded PDF.
  pages: compartir(pages.map(({ fields, recognized, ...sheet }) => sheet)),
})
export function empaquetar(name: string, pages: Sheet[], pdf: Blob, capas = true) {
  const meta = new Blob([JSON.stringify(cambiosDe(name, pages, capas))])
  return new Blob([magic, meta.size.toString().padStart(10, '0'), meta, pdf], {
    type: 'application/octet-stream',
  })
}
export function hasDigitalText(p: Sheet) {
  return p.blocks.some((b) => b.kind === 'text' && b.native && !b.ocr)
}
export function prepareDoc(doc: Doc) {
  doc.pages = doc.pages.map((p) => ({
    ...p,
    uid: uid(),
    hidden: [],
    blocks: [
      ...(p.images || []).map(
        (img): Block => ({
          ...fresh(img.x, img.y),
          ...img,
          kind: 'image',
          embedded: true,
          text: '',
          changed: false,
        }),
      ),
      ...p.blocks.map(native),
    ],
  }))
  doc.sourcePages = doc.pages
  return doc
}
export const hasNewImage = (page: Sheet) =>
  page.blocks.some((b) => b.kind === 'image' && !b.embedded) || imageEdits(page).length > 0
export const scanCandidate = (p: Sheet) =>
  !p.ocr &&
  !p.fields?.length &&
  !p.blocks.some((b) => b.native) &&
  !p.hidden.length &&
  (hasNewImage(p) || (p.src !== null && (!p.blank || !!p.hasImages)))

const FOTO = /^data:image\/(jpeg|png);base64,/
const rejillaValida = (r?: Rejilla) =>
  !!r &&
  [r.xs, r.ys].every(
    (n) => Array.isArray(n) && n.length < 100 && n.every((v) => Number.isFinite(v) && v > 0 && v < 1),
  ) &&
  ['todas', 'horizontales', 'ninguna'].includes(r.lineas)
const recorteValido = (r?: Recorte) =>
  !r || (r.length === 4 && r.every((n) => n >= 0 && n <= 1) && r[2] > 0 && r[3] > 0)
/** `ultimos`: cambios más recientes que los del archivo, que alcanzaron a anotarse al recargar la página. */
export async function openFile(source: Source, password = '', ultimos?: Cambios): Promise<Doc> {
  const data = new FormData()
  let restore: { name: string; pages: Sheet[]; capas?: boolean } | undefined
  if (typeof source === 'string') data.set('kind', source)
  else if (source.name.toLowerCase().endsWith('.pliego')) {
    const start = magic.length + 10,
      header = await source.slice(0, start).text()
    const len = Number(header.slice(magic.length))
    if (!header.startsWith(magic) || !Number.isInteger(len) || len < 1 || len > source.size - start)
      throw Error('El archivo de proyecto no es válido')
    restore = JSON.parse(await source.slice(start, start + len).text())
    if (!restore?.pages?.length || typeof restore.name !== 'string') throw Error('Proyecto incompleto')
    reunir(restore.pages.filter((p) => Array.isArray(p.blocks)))
    data.set('file', source.slice(start + len), restore.name)
  } else data.set('file', source)
  if (ultimos) {
    restore = structuredClone(ultimos)
    reunir(restore.pages)
  }
  if (password) data.set('password', password)
  const doc: Doc = await (await api('open', data)).json()
  doc.demo = source === 'demo'
  prepareDoc(doc)
  // Las medidas de renglón deben hacerse con la letra ya cargada
  await porCargar([...doc.pages, ...(restore?.pages ?? [])].flatMap((p) => p.blocks?.map((b) => b.font) ?? []))
  doc.pages.forEach(holgura)
  if (restore) {
    const scanned = new Map<string, Block[]>()
    for (const p of restore.pages) {
      if (
        (p.src !== null && !doc.pages[p.src]) ||
        !Array.isArray(p.blocks) ||
        !Array.isArray(p.hidden) ||
        !(p.w > 0 && p.h > 0)
      )
        throw Error('No se pudo recuperar esta página del proyecto')
      for (const b of p.blocks) {
        if (
          !['text', 'mark', 'image', 'shape'].includes(b.kind) ||
          (b.kind === 'shape' &&
            !(
              (b.shape === 'tabla' ? rejillaValida(b.rejilla) : FIGURAS.includes(b.shape!)) &&
              b.w > 0 &&
              b.h > 0 &&
              (b.stroke ?? 2) > 0 &&
              (b.stroke ?? 2) <= 100 &&
              (b.fill ?? 0) >= 0 &&
              (b.fill ?? 0) <= 1 &&
              (b.points ?? []).every(Number.isFinite)
            )) ||
          typeof b.text !== 'string' ||
          !/^#[a-f0-9]{6}$/i.test(b.color) ||
          typeof b.font !== 'string' ||
          ![b.x, b.y, b.w, b.h, b.size, b.lineHeight, b.letterSpacing, b.angle ?? 0].every(Number.isFinite) ||
          (b.note !== undefined && !/^#[a-f0-9]{6}$/i.test(b.note)) ||
          !Number.isFinite(b.noteHeight ?? 0) ||
          !((b.opacity ?? 1) >= 0 && (b.opacity ?? 1) <= 1) ||
          !recorteValido(b.crop) ||
          (b.qr !== undefined && typeof b.qr !== 'string') ||
          (b.hueco && !(b.hueco.length === 2 && b.hueco.every((n) => n > 0))) ||
          (b.serie !== undefined && typeof b.serie !== 'string') ||
          (b.conFondo && !(FOTO.test(b.conFondo.data) && recorteValido(b.conFondo.crop))) ||
          (b.kind === 'image' && !b.embedded && !FOTO.test(b.data ?? ''))
        )
          throw Error('El proyecto contiene un objeto inválido')
        if (!doc.fonts.includes(b.font)) b.font = 'Arial'
      }
      // En los proyectos anteriores el texto añadido se veía siempre encima de las imágenes
      if (!restore.capas && p.blocks.some((b) => b.kind === 'image' && !b.embedded)) {
        const suelto = (b: Block) => b.kind === 'text' && !!b.changed
        p.blocks = [...p.blocks.filter((b) => !suelto(b)), ...p.blocks.filter(suelto)]
      }
      if (p.src !== null) {
        const base = doc.pages[p.src]
        if (!p.images) p.blocks.unshift(...base.blocks.filter((b) => b.embedded))
        p.images = base.images
        p.fields = base.fields
        p.hasImages = doc.pages[p.src].hasImages
        p.blank = doc.pages[p.src].blank
      }
      const scanKey = [p.src, p.ocr, p.ocrMode || 'auto'].join('/')
      if (p.ocr && p.src !== null && !scanned.has(scanKey)) {
        const recognition = await (
          await api('ocr', {
            key: doc.key,
            src: p.src,
            imageEdits: imageEdits(p),
            lang: p.ocr,
            mode: p.ocrMode,
            mixed: hasDigitalText(doc.pages[p.src]),
          })
        ).json()
        scanned.set(scanKey, recognition.blocks.map(native))
      }
      p.recognized = scanned.get(scanKey)
    }
    doc.pages = restore.pages
  }
  return doc
}
