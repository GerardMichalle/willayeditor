// Firma dibujada y sellos de texto. Todo se genera como imagen PNG con fondo transparente en el navegador,
// así que la página la inserta con el mismo mecanismo que cualquier otra imagen y funciona igual en Windows
// y en Android.
const KEY = 'pliego-firmas'
export const MAX_FIRMAS = 4
const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/

export const SELLOS = [
  'RECIBIDO',
  'APROBADO',
  'REVISADO',
  'COPIA',
  'ORIGINAL',
  'PAGADO',
  'ANULADO',
  'URGENTE',
  'CONFIDENCIAL',
  'PENDIENTE',
]
export const COLORES_SELLO = [
  ['Rojo', '#c51f1f'],
  ['Azul', '#1d4ed8'],
  ['Verde', '#15803d'],
  ['Negro', '#17181a'],
] as const
export const TINTAS = [
  ['Negro', '#17181a'],
  ['Azul', '#1e3a8a'],
] as const

export function firmasGuardadas(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter((s) => typeof s === 'string' && PNG.test(s)).slice(0, MAX_FIRMAS) : []
  } catch {
    return []
  }
}
function guardar(list: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // Sin espacio o sin almacenamiento: la firma se usa igual, solo no se recuerda.
  }
  return list
}
export const guardarFirma = (png: string) =>
  guardar([png, ...firmasGuardadas().filter((s) => s !== png)].slice(0, MAX_FIRMAS))
export const borrarFirma = (png: string) => guardar(firmasGuardadas().filter((s) => s !== png))

/** Recorta los márgenes transparentes. Devuelve null si no hay nada dibujado. */
export function recortar(source: HTMLCanvasElement, margen = 10): HTMLCanvasElement | null {
  const { width, height } = source
  const data = source.getContext('2d')!.getImageData(0, 0, width, height).data
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < 0) return null
  const w = x1 - x0 + 1,
    h = y1 - y0 + 1
  const out = document.createElement('canvas')
  out.width = w + margen * 2
  out.height = h + margen * 2
  out.getContext('2d')!.drawImage(source, x0, y0, w, h, margen, margen, w, h)
  return out
}

export type Trazo = { x: number; y: number; w: number }[]

/** Dibuja los trazos con curvas suaves entre puntos. */
export function dibujarTrazos(canvas: HTMLCanvasElement, trazos: Trazo[], tinta: string) {
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = tinta
  ctx.fillStyle = tinta
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const t of trazos) {
    if (t.length === 1) {
      ctx.beginPath()
      ctx.arc(t[0].x, t[0].y, t[0].w / 2, 0, Math.PI * 2)
      ctx.fill()
      continue
    }
    for (let i = 1; i < t.length; i++) {
      const a = t[i - 1],
        b = t[i]
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2
      const prev = i > 1 ? { x: (t[i - 2].x + a.x) / 2, y: (t[i - 2].y + a.y) / 2 } : a
      ctx.lineWidth = (a.w + b.w) / 2
      ctx.beginPath()
      ctx.moveTo(prev.x, prev.y)
      ctx.quadraticCurveTo(a.x, a.y, mx, my)
      ctx.stroke()
    }
    const last = t[t.length - 1],
      before = t[t.length - 2]
    ctx.lineWidth = last.w
    ctx.beginPath()
    ctx.moveTo((before.x + last.x) / 2, (before.y + last.y) / 2)
    ctx.lineTo(last.x, last.y)
    ctx.stroke()
  }
}

export const fechaSello = (d = new Date()) =>
  d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })

export type OpcionesSello = { texto: string; color: string; fecha: boolean; inclinado: boolean }

/** Sello rectangular con borde doble, texto en mayúsculas y fecha opcional. Devuelve un PNG transparente. */
export async function dibujarSello({ texto, color, fecha, inclinado }: OpcionesSello): Promise<string | null> {
  const titulo = texto.trim().toUpperCase().slice(0, 24)
  if (!titulo) return null
  const fuenteTitulo = '800 84px "Inter Variable", Inter, "Segoe UI", system-ui, sans-serif'
  const fuenteFecha = '500 40px "IBM Plex Mono", ui-monospace, Consolas, monospace'
  await Promise.all([document.fonts.load(fuenteTitulo, titulo), document.fonts.load(fuenteFecha, '0123456789/')]).catch(
    () => {},
  )
  const medida = document.createElement('canvas').getContext('2d')!
  medida.font = fuenteTitulo
  const anchoTitulo = medida.measureText(titulo).width
  medida.font = fuenteFecha
  const etiqueta = fecha ? fechaSello() : ''
  const anchoFecha = etiqueta ? medida.measureText(etiqueta).width : 0
  const relleno = 38
  const w = Math.ceil(Math.max(anchoTitulo, anchoFecha) + relleno * 2)
  const h = Math.ceil(84 + (etiqueta ? 58 : 0) + relleno * 2 - 10)
  const lado = Math.ceil(Math.hypot(w, h)) + 40
  const canvas = document.createElement('canvas')
  canvas.width = lado
  canvas.height = lado
  const ctx = canvas.getContext('2d')!
  ctx.translate(lado / 2, lado / 2)
  if (inclinado) ctx.rotate((-7 * Math.PI) / 180)
  ctx.globalAlpha = 0.94
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineJoin = 'round'
  const caja = (dx: number, grosor: number, radio: number) => {
    ctx.lineWidth = grosor
    ctx.beginPath()
    ctx.roundRect(-w / 2 + dx, -h / 2 + dx, w - dx * 2, h - dx * 2, radio)
    ctx.stroke()
  }
  caja(4, 8, 20)
  caja(18, 3, 12)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = fuenteTitulo
  const arriba = etiqueta ? -14 : 30
  ctx.fillText(titulo, 0, arriba)
  if (etiqueta) {
    ctx.font = fuenteFecha
    ctx.fillText(etiqueta, 0, arriba + 56)
  }
  const final = recortar(canvas, 12)
  return final ? final.toDataURL('image/png') : null
}
