import { aiWeb } from './aiWeb'
import sello from '../../assets/sello-willay.txt?raw'
import { WEB } from '../producto'
import { PDFDocument, PDFPage, ColorSpace, Matrix, emptyStore, type Pixmap } from 'mupdf'
import { ApiError } from '../model'
import { inspect, paint, fonts } from './engine'
import { cargadas, cargarUsadas } from './letras'
import { applyFields, fields } from './forms'
import { enlazar } from './enlaces'
import type { Extras } from '../escribir/enlaces'
import { convert, selection } from './convert'
import { recognize, grids } from './recognition'
import { ai } from './ai'
import { compress, LEVELS } from './compress'
import { redact } from './redact'
import { batch } from './batch'
import { reunir } from '../recursos'

declare global {
  interface Window {
    pliegoSave?: (blob: Blob, name: string) => Promise<boolean>
    pliegoHttp: (url: string, init: RequestInit) => Promise<Response>
  }
}

type Data = Uint8Array<ArrayBuffer>
type Session = {
  bytes: Data
  name: string
  password: string
  copy: boolean
  pages: ReturnType<typeof inspect>[]
  scans: Map<string, any[]>
}
const sessions = new Map<string, Session>()
// A session's source bytes never change. Check signatures once, in bounded chunks.
const checked = new WeakSet<Data>()
function signed(bytes: Data) {
  if (checked.has(bytes)) return false
  const decode = new TextDecoder('latin1'),
    chunk = 256 * 1024
  for (let i = 0; i < bytes.length; i += chunk) {
    if (/\/ByteRange\s*\[\s*0\s+\d+\s+\d+\s+\d+/.test(decode.decode(bytes.subarray(i, i + chunk + 256))))
      return true
  }
  checked.add(bytes)
  return false
}
function json(data: unknown) {
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
}
function pdf(data: Data, previous?: number, target?: { reached: boolean }, redacted?: number) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/pdf',
    'X-Original-Size': String(previous ?? data.length),
  }
  if (target) headers['X-Target-Reached'] = target.reached ? '1' : '0'
  if (redacted != null) headers['X-Redacted'] = String(redacted)
  return new Response(data, { headers })
}
// Tamaño máximo pedido para comprimir, en bytes. 0 significa sin límite.
function limitBytes(opts: { targetMb?: unknown }) {
  const value = opts.targetMb
  if (value == null || value === 0 || value === false) return 0
  if (typeof value !== 'number' || !(value >= 0.2 && value <= 200))
    throw Error('El tamaño máximo debe estar entre 0,2 y 200 MB')
  return Math.floor(value * 1048576)
}
function open(bytes: Data, password = '') {
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-'))
    throw Error('Selecciona un archivo PDF válido')
  const doc = new PDFDocument(bytes)
  try {
    const auth = doc.needsPassword() || password ? doc.authenticatePassword(password) : 1
    if (!auth) throw new ApiError('Este PDF requiere una contraseña válida', 401)
    if (!doc.hasPermission('edit') && !(auth & 4))
      throw new ApiError('Se requiere la contraseña de propietario', 401)
    if (!doc.getTrailer().get('Root', 'Perms', 'DocMDP').isNull() || signed(bytes))
      throw Error('El PDF tiene una firma digital. Usa una copia sin firmar')
    return doc
  } catch (error) {
    doc.destroy()
    throw error
  }
}
function write(doc: PDFDocument, options: Record<string, string | number> = {}): Data {
  const buffer = doc.saveToBuffer({ garbage: 3, compress: 'yes', encrypt: 'keep', ...options })
  try {
    return new Uint8Array(buffer.asUint8Array())
  } finally {
    buffer.destroy()
  }
}
function publicBlocks(blocks: any[]) {
  return blocks.map(({ _rects, _masks, _photo, ...rest }) => rest)
}
const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
async function register(bytes: Data, name: string, password = '', scans = new Map<string, any[]>()) {
  const doc = open(bytes, password)
  try {
    const index: Session['pages'] = [],
      pages = []
    if (!doc.countPages()) throw Error('El PDF no tiene páginas')
    for (let src = 0; src < doc.countPages(); src++) {
      const page = doc.loadPage(src)
      try {
        const [x, y, r, b] = page.getBounds()
        const info = inspect(page)
        index.push(info)
        pages.push({
          ...info,
          blocks: publicBlocks(info.blocks),
          src,
          w: r - x,
          h: b - y,
          fields: fields(page),
        })
      } finally {
        page.destroy()
      }
      if (src % 6 === 5) await yieldFrame()
    }
    const key = crypto.randomUUID()
    const encrypted = !doc.getTrailer().get('Encrypt').isNull()
    sessions.set(key, {
      name,
      bytes,
      password,
      pages: index,
      scans,
      copy: doc.hasPermission('copy') || !!(password && doc.authenticatePassword(password) & 4),
    })
    return { key, name, bytes: bytes.length, protected: encrypted, fonts, pages }
  } finally {
    doc.destroy()
    emptyStore()
  }
}
function appendBlank(doc: PDFDocument, w = 595.276, h = 841.89) {
  const n = doc.countPages()
  doc.insertPage(n, doc.addPage([0, 0, w, h], 0, {}, ''))
  return n
}
async function load(data: FormData) {
  const kind = data.get('kind')
  if (kind === 'blank') {
    const doc = new PDFDocument()
    try {
      appendBlank(doc)
      return json(await register(write(doc), 'Sin título.pdf'))
    } finally {
      doc.destroy()
    }
  }
  if (kind === 'demo' || kind === 'structure') {
    const demo = kind === 'demo'
    const response = await fetch(demo ? '/demo.pdf' : '/estructura.pdf')
    return json(
      await register(
        new Uint8Array(await response.arrayBuffer()),
        demo ? 'Casa del Valle.pdf' : 'Taller de arquitectura.pdf',
      ),
    )
  }
  const file = data.get('file') as File
  return json(
    await register(
      new Uint8Array(await file.arrayBuffer()),
      file.name || 'Documento.pdf',
      String(data.get('password') || ''),
    ),
  )
}
function scanKey(src: number, lang: string, mode: string) {
  return [src, lang, mode || 'auto'].join('/')
}
function originals(session: Session, spec: any) {
  const items = session.pages[spec.src]?.blocks || []
  if (!spec.ocr) return items
  const lines = session.scans.get(scanKey(spec.src, spec.ocr, spec.ocrMode))
  if (!lines) throw Error('Repite el OCR para recuperar las líneas de esta página')
  return [...items, ...lines]
}
function apply(page: PDFPage, session: Session, spec: any, draw: boolean) {
  paint(page, spec, originals(session, spec), draw)
  applyFields(page, spec.fields, spec.newFields)
}
/**
 * La página como BMP, sin comprimir. Comprimirla a PNG era el 90 % del tiempo de dibujarla, y para verla en pantalla no
 * sirve de nada; lo que se guarda (miniaturas de borradores) sigue en PNG, que ocupa mucho menos.
 */
function mapa(pix: Pixmap): Data {
  const w = pix.getWidth(),
    h = pix.getHeight(),
    fila = pix.getStride(),
    ancho = (w * 3 + 3) & ~3,
    puntos = pix.getPixels(),
    bmp = new Uint8Array(54 + ancho * h),
    v = new DataView(bmp.buffer)
  v.setUint16(0, 0x424d)
  v.setUint32(2, bmp.length, true)
  v.setUint32(10, 54, true)
  v.setUint32(14, 40, true)
  v.setInt32(18, w, true)
  // Alto negativo: las filas van de arriba abajo
  v.setInt32(22, -h, true)
  v.setUint16(26, 1, true)
  v.setUint16(28, 24, true)
  v.setUint32(34, ancho * h, true)
  if (fila === ancho) bmp.set(puntos.subarray(0, ancho * h), 54)
  else for (let y = 0; y < h; y++) bmp.set(puntos.subarray(y * fila, y * fila + w * 3), 54 + y * ancho)
  return bmp
}
function render(session: Session, req: any) {
  const spec = req.page
  const doc = spec.src === null ? new PDFDocument() : open(session.bytes, session.password)
  try {
    const page = doc.loadPage(spec.src ?? appendBlank(doc, spec.w, spec.h))
    try {
      apply(page, session, spec, req.preview)
      const scale = Math.min(
        req.scale,
        Math.sqrt(8000000 / (spec.w * spec.h)),
        7000 / Math.max(spec.w, spec.h),
      )
      const colores = req.rapido ? ColorSpace.DeviceBGR : ColorSpace.DeviceRGB
      const pix = page.toPixmap(Matrix.scale(scale, scale), colores, false, true)
      try {
        return req.rapido
          ? new Response(mapa(pix), { headers: { 'Content-Type': 'image/bmp' } })
          : new Response(new Uint8Array(pix.asPNG()), { headers: { 'Content-Type': 'image/png' } })
      } finally {
        pix.destroy()
      }
    } finally {
      page.destroy()
    }
  } finally {
    doc.destroy()
  }
}
/** Por dónde corta la imprenta cada página (x, y, ancho y alto, de 0 a 1), o null si se usa entera. */
function cortes(session: Session) {
  const doc = open(session.bytes, session.password)
  try {
    return Array.from({ length: doc.countPages() }, (_, n) => {
      const page = doc.loadPage(n)
      try {
        const [x, y, r, b] = page.getBounds(),
          caja = page.getBounds('TrimBox'),
          w = r - x,
          h = b - y,
          de = [Math.max(x, caja[0]), Math.max(y, caja[1])],
          a = [Math.min(r, caja[2]), Math.min(b, caja[3])],
          parte = [(de[0] - x) / w, (de[1] - y) / h, (a[0] - de[0]) / w, (a[1] - de[1]) / h]
        return parte[2] < 0.5 || parte[3] < 0.5 || (parte[2] > 0.995 && parte[3] > 0.995) ? null : parte
      } finally {
        page.destroy()
      }
    })
  } finally {
    doc.destroy()
  }
}
function duplicate(doc: PDFDocument, src: number) {
  const page = doc.loadPage(src)
  try {
    if (page.getWidgets().length) throw Error('No se puede duplicar una página con campos')
  } finally {
    page.destroy()
  }
  const index = doc.countPages()
  doc.graftPage(index, doc, src)
  return index
}
async function exportPdf(session: Session, specs: any[], extras?: Extras) {
  reunir(specs)
  await cargarUsadas(specs.flatMap((s) => s.items ?? []))
  const doc = open(session.bytes, session.password)
  try {
    const used = new Set<number>()
    const order = specs.map((spec) => {
      if (spec.src === null) return appendBlank(doc, spec.w, spec.h)
      if (used.has(spec.src)) return duplicate(doc, spec.src)
      used.add(spec.src)
      return spec.src
    })
    if (order.length !== doc.countPages() || order.some((n, i) => n !== i)) doc.rearrangePages(order)
    for (let i = 0; i < specs.length; i++) {
      const page = doc.loadPage(i)
      try {
        apply(page, session, specs[i], true)
      } finally {
        page.destroy()
      }
      if (i % 4 === 3) await yieldFrame()
    }
    if (extras) enlazar(doc, extras)
    // Solo las letras usadas: sin esto cada variante añade más de medio mega a la copia
    if (cargadas.size) doc.subsetFonts()
    return write(doc)
  } finally {
    doc.destroy()
    emptyStore()
  }
}
async function stage(session: Session, sheets: any[]) {
  const doc = open(session.bytes, session.password)
  try {
    const scans = new Map(session.scans)
    const sources = sheets.map((s) => {
      const src = s.src === null ? appendBlank(doc, s.w, s.h) : s.duplicate ? duplicate(doc, s.src) : s.src
      const page = doc.loadPage(src)
      try {
        paint(page, { ...s, hidden: [] }, [], true)
      } finally {
        page.destroy()
      }
      for (const key of scans.keys()) if (key.startsWith(src + '/')) scans.delete(key)
      return src
    })
    return json({ document: await register(write(doc), session.name, session.password, scans), sources })
  } finally {
    doc.destroy()
  }
}
function compare(a: PDFDocument, b: PDFDocument) {
  function lines(doc: PDFDocument, n: number) {
    if (n >= doc.countPages()) return []
    const page = doc.loadPage(n),
      text = page.toStructuredText('')
    try {
      // Lo que está a la misma altura forma un solo renglón, como en Windows: «Total» queda junto a su monto
      const items: { x: number; y: number; h: number; s: string }[] = []
      for (const block of JSON.parse(text.asJSON()).blocks)
        for (const line of block.lines ?? []) {
          const { x, y, h } = line.bbox
          if (line.text?.trim()) items.push({ x, y: y + h / 2, h, s: line.text })
        }
      const filas: (typeof items)[] = []
      for (const item of items.sort((p, q) => p.y - q.y)) {
        const fila = filas.at(-1)
        if (fila && Math.abs(fila[0].y - item.y) < Math.min(fila[0].h, item.h) * 0.4) fila.push(item)
        else filas.push([item])
      }
      return filas.map((fila) =>
        fila
          .sort((p, q) => p.x - q.x)
          .map((item) => item.s)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
    } finally {
      text.destroy()
      page.destroy()
    }
  }
  function minus(x: string[], y: string[]) {
    const counts = new Map<string, number>()
    for (const s of y) counts.set(s, (counts.get(s) || 0) + 1)
    return x.filter((s) => {
      const n = counts.get(s) || 0
      counts.set(s, n - 1)
      return n <= 0
    })
  }
  const pages = []
  let total = 0
  for (let n = 0; n < Math.max(a.countPages(), b.countPages()); n++) {
    const x = lines(a, n),
      y = lines(b, n),
      added = minus(y, x),
      removed = minus(x, y)
    if (added.length || removed.length) {
      total++
      if (pages.length < 200) pages.push({ number: n + 1, added, removed })
    }
  }
  return json({ total, pages, truncated: total > pages.length })
}
// Marca de agua del plan gratis en todas las páginas de una copia que se va a descargar.
// Sello del plan gratis en la esquina inferior derecha: los mismos trazos que usa Windows (pdf_tools.py).
// Va dibujado dentro de la página, no como imagen ni texto, para que no se pueda seleccionar y borrar.
const SELLO_OPACIDAD = 0.42
function stamp(data: Data, _text: string, password = ''): Data {
  const doc = open(data, password)
  try {
    const gs = doc.addObject({ Type: doc.newName('ExtGState'), CA: SELLO_OPACIDAD, ca: SELLO_OPACIDAD })
    for (let n = 0; n < doc.countPages(); n++) {
      const page = doc.loadPage(n)
      try {
        const [x, y, r, b] = page.getBounds(),
          escala = Math.min(1.6, Math.max(0.5, Math.min(r - x, b - y) / 595)),
          lado = 60 * escala,
          margen = 20 * escala
        const obj = page.getObject()
        // Los recursos pueden ser heredados: la página recibe su propia copia del diccionario
        const recursos = doc.newDictionary()
        obj.getInheritable('Resources').forEach((v, k) => recursos.put(k, v))
        const estados = doc.newDictionary()
        recursos.get('ExtGState').forEach((v, k) => estados.put(k, v))
        estados.put('WillaySello', gs)
        recursos.put('ExtGState', estados)
        obj.put('Resources', recursos)
        // De las coordenadas del dibujo (120 × 120) a las del PDF, respetando giro y recorte
        const cm = Matrix.concat(
          [lado / 120, 0, 0, -lado / 120, r - margen - lado, b - margen],
          Matrix.invert(page.getTransform()),
        )
        const antes = doc.addStream('q\n', {})
        const despues = doc.addStream(`Q\nq /WillaySello gs ${cm.join(' ')} cm\n${sello}Q\n`, {})
        const contenidos = doc.newArray()
        contenidos.push(antes)
        const previo = obj.get('Contents')
        if (previo.isArray()) previo.forEach((c) => contenidos.push(c))
        else if (!previo.isNull()) contenidos.push(previo)
        contenidos.push(despues)
        obj.put('Contents', contenidos)
      } finally {
        page.destroy()
      }
    }
    return write(doc)
  } finally {
    doc.destroy()
  }
}

function paintMark(page: PDFPage, text: string, opacity: number) {
  const [x, y, r, b] = page.getBounds(),
    w = r - x,
    h = b - y
  const size = Math.min(w * 0.15, (w * 1.2) / Math.max(1, text.length))
  const item = {
    kind: 'text' as const,
    font: 'Arial',
    text,
    size,
    lineHeight: 1.16,
    letterSpacing: 0,
    color: '#455675',
    opacity,
    angle: -32,
    x: w * 0.13,
    y: h * 0.5 + w * 0.21 - size / 2,
    w: w * 0.88,
    h: size * 1.2,
    align: 'center' as const,
    bold: true,
  }
  paint(page, { hidden: [], items: [item], imageEdits: [] }, [], true)
}

async function tools(session: Session, form: FormData) {
  const action = form.get('action')
  const specs = JSON.parse(await (form.get('pages') as Blob).text())
  const opts = JSON.parse(String(form.get('options')))
  const source = await exportPdf(session, specs)
  const doc = open(source, session.password)
  let password = session.password,
    focus = Number(form.get('current'))
  const saving: Record<string, string | number> = {}
  let redacted: number | undefined
  try {
    const limit = action === 'compress' ? limitBytes(opts) : 0
    const chosen = selection(opts.range ?? '', doc.countPages())
    if (action === 'compare' || action === 'merge') {
      const other = open(new Uint8Array(await (form.get('extra') as File).arrayBuffer()))
      try {
        if (action === 'compare') return compare(doc, other)
        if (other.countPages() && !other.getTrailer().get('Root', 'AcroForm').isNull())
          other.bake(false, true)
        const map = doc.newGraftMap()
        try {
          for (let n = 0; n < other.countPages(); n++) map.graftPage(-1, other, n)
        } finally {
          map.destroy()
        }
      } finally {
        other.destroy()
      }
    } else if (action === 'extract') {
      doc.rearrangePages(chosen)
    } else if (action === 'protect') {
      password = opts.password
      if (!password || /[,\x00-\x1f]/.test(password) || new TextEncoder().encode(password).length > 127)
        throw Error('Usa entre 1 y 127 bytes y evita las comas en la contraseña')
      Object.assign(saving, { encrypt: 'aes-256', 'user-password': password, 'owner-password': password })
    } else if (action === 'batch') {
      const bytes = await batch(opts.marca ? stamp(source, opts.marca, session.password) : source, opts)
      return new Response(bytes, {
        headers: {
          'Content-Type': opts.mode === 'single' ? 'application/pdf' : 'application/zip',
          'X-Batch-Count': String(opts.rows.length),
        },
      })
    } else if (action === 'redact') {
      redacted = redact(doc, opts)
      if (!redacted)
        return form.get('apply') === '1'
          ? json({ unchanged: true, redacted: 0 })
          : pdf(source, source.length, undefined, 0)
    } else if (action === 'compress') {
      if (limit && source.length <= limit) {
        // Ya cabe: no hace falta perder calidad.
        const target = { limit, reached: true }
        return form.get('apply') === '1'
          ? json({ unchanged: true, target })
          : pdf(source, source.length, target)
      }
      compress(doc)
      Object.assign(saving, { garbage: 4, 'compress-images': 'yes', 'compress-fonts': 'yes', objstms: 'yes' })
    } else {
      if (!chosen.includes(focus)) focus = chosen[0]
      for (const [ordinal, src] of chosen.entries()) {
        const page = doc.loadPage(src)
        try {
          if (action === 'rotate') {
            const obj = page.getObject()
            obj.put('Rotate', ((obj.getInheritable('Rotate').asNumber() || 0) + opts.degrees + 360) % 360)
            continue
          }
          if (action === 'watermark') {
            paintMark(page, opts.text, opts.opacity)
            continue
          }
          const [x, y, r, b] = page.getBounds(),
            w = r - x,
            h = b - y
          const item = {
            kind: 'text' as const,
            font: 'Arial',
            text: String(opts.start + ordinal),
            size: 11,
            lineHeight: 1.16,
            letterSpacing: 0,
            color: '#243755',
            opacity: 1,
            angle: 0,
            x: 25,
            y: h - 33,
            w: w - 50,
            h: 11 * 1.2,
            align: opts.position,
            bold: false,
          }
          paint(page, { hidden: [], items: [item], imageEdits: [] }, [], true)
        } finally {
          page.destroy()
        }
      }
    }
    let data = write(doc, saving)
    if (limit && data.length > limit && doc.getTrailer().get('Encrypt').isNull()) {
      // Cada nivel parte del original, nunca de una copia ya comprimida.
      for (let level = 1; level < LEVELS.length && data.length > limit; level++) {
        const again = open(source, session.password)
        try {
          compress(again, LEVELS[level])
          const smaller = write(again, saving)
          if (smaller.length < data.length) data = smaller
        } finally {
          again.destroy()
        }
      }
    }
    const unchanged = action === 'compress' && data.length >= source.length
    const target = limit ? { limit, reached: (unchanged ? source : data).length <= limit } : undefined
    if (form.get('apply') !== '1') return pdf(unchanged ? source : data, source.length, target, redacted)
    if (unchanged) return json({ unchanged: true, target })
    return json({
      document: await register(data, session.name, password),
      previous: source.length,
      focus,
      target,
      redacted,
    })
  } finally {
    doc.destroy()
  }
}

// Flujos guardados: une los archivos extra y aplica cada paso en orden sobre una copia.
// Mismas reglas que `flow` en pdf_tools.py.
const FLOW_STEPS = ['watermark', 'number', 'compress', 'protect']
async function flow(session: Session, form: FormData) {
  const opts = JSON.parse(String(form.get('options')))
  if (!Array.isArray(opts.steps) || !opts.steps.every((s: any) => FLOW_STEPS.includes(s?.action)))
    throw Error('Pasos del flujo incorrectos')
  let data: Data = await exportPdf(session, JSON.parse(await (form.get('pages') as Blob).text()))
  let password = session.password,
    marca = opts.marca || ''
  const previous = data.length
  const step = async (action: string, options: object, extra?: File) => {
    const doc = open(data, password)
    const pages = Array.from({ length: doc.countPages() }, (_, src) => ({
      src,
      hidden: [],
      items: [],
      imageEdits: [],
    }))
    doc.destroy()
    const next = new FormData()
    next.set('action', action)
    next.set('pages', new Blob([JSON.stringify(pages)]))
    next.set('options', JSON.stringify(options))
    next.set('current', '0')
    if (extra) next.set('extra', extra)
    const res = await tools({ ...session, bytes: data, password, pages: [], scans: new Map() }, next)
    data = new Uint8Array(await res.arrayBuffer())
    await yieldFrame()
  }
  for (const extra of form.getAll('extra') as File[])
    try {
      await step('merge', {}, extra)
    } catch (error) {
      throw Error(extra.name + ': ' + (error as Error).message)
    }
  for (const options of opts.steps) {
    if (options.action === 'protect' && marca) {
      data = stamp(data, marca, password)
      marca = ''
    }
    await step(options.action, options)
    if (options.action === 'protect') password = options.password
  }
  if (marca) data = stamp(data, marca, password)
  return pdf(data, previous)
}

export async function request(path: string, req: any, signal?: AbortSignal): Promise<Response> {
  if (path === 'open') return load(req)
  if (path === 'close' || path === 'ping') {
    if (path === 'close') for (const key of req.keys || [req.key]) sessions.delete(key)
    return new Response(null, { status: 204 })
  }
  const session = sessions.get(req instanceof FormData ? String(req.get('key')) : req.key)
  if (!session) throw Error('Vuelve a abrir el documento para continuar')
  if (path === 'original') return pdf(session.bytes)
  if (path === 'cortes') return Response.json(cortes(session))
  if (path === 'render') {
    // Quien elige una letra que el documento no traía también la necesita aquí
    await cargarUsadas(req.page.items ?? [])
    return render(session, req)
  }
  // Copia de salida, con la marca del plan gratis cuando corresponde.
  const output = async () => {
    const data = await exportPdf(session, req.pages, req.extras)
    return req.marca ? stamp(data, req.marca, session.password) : data
  }
  if (path === 'export') return pdf(await output())
  if (path === 'ocr-images') return stage(session, req.pages)
  if (path === 'tools' && req.get('action') === 'flow') return flow(session, req)
  if (path === 'tools') {
    const res = await tools(session, req)
    const opts = JSON.parse(String(req.get('options')))
    const download = req.get('apply') !== '1' && res.headers.get('Content-Type') === 'application/pdf'
    if (!opts.marca || !download || req.get('action') === 'batch') return res
    const password = req.get('action') === 'protect' ? opts.password : session.password
    const data = stamp(new Uint8Array(await res.arrayBuffer()), opts.marca, password)
    return new Response(data, { headers: res.headers })
  }
  if (path.startsWith('ai/')) return WEB ? aiWeb(path, req, signal) : ai(path, req, signal)
  if (path === 'convert') {
    if (!session.copy) throw Error('El PDF requiere permiso para copiar contenido')
    return convert(req, await output(), {
      password: session.password,
      ocr: (page) => recognize(page),
      grids,
    })
  }
  const doc = open(session.bytes, session.password)
  try {
    const page = doc.loadPage(req.src)
    try {
      if (path === 'tables') return json({ tables: grids(page, originals(session, req)) })
      if (path === 'ocr') {
        const key = scanKey(req.src, req.lang, req.mode)
        if (!session.scans.has(key)) {
          const lines = await recognize(page, req.lang, req.mode, session.pages[req.src])
          session.scans.set(key, lines)
        }
        return json({ blocks: publicBlocks(session.scans.get(key)!) })
      }
      throw Error('Operación desconocida')
    } finally {
      page.destroy()
    }
  } finally {
    doc.destroy()
  }
}
