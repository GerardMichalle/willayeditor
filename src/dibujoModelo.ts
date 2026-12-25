// Dibujar sobre la hoja: crea las figuras a partir del gesto, y las estira o cambia de extremo.
// Cómo se ve cada una está en figuras.ts.
import { altoLinea, esLinea, esMarca, type Figura } from './figuras'
import { redimensionar } from './imagenModelo'
import { clamp, fresh, keepOnPage, turn, type Block, type Sheet } from './model'

export type Pluma = {
  figura: Figura
  color: string
  grosor: number
  /** Color aparte para check y X, que suelen ir en formularios. */
  marca: string
}
export const PLUMA: Pluma = { figura: 'lapiz', color: '#e54043', grosor: 2, marca: '#1c242c' }
export const TINTAS = [
  ['#1c242c', 'Negro'],
  ['#e54043', 'Rojo'],
  ['#f58a21', 'Naranja'],
  ['#19a66a', 'Verde'],
  ['#2964f5', 'Azul'],
  ['#8a52dc', 'Morado'],
] as const
export const GROSORES = [
  [1, 'Fino'],
  [2, 'Medio'],
  [4, 'Grueso'],
  [8, 'Muy grueso'],
] as const

export const esFigura = (b?: Block): b is Block & { kind: 'shape'; shape: Figura } => b?.kind === 'shape'
export const tinta = (pluma: Pluma) => (esMarca(pluma.figura) ? pluma.marca : pluma.color)
/** Tras el lápiz y las marcas se sigue dibujando; las demás quedan elegidas para ajustarlas. */
export const seguida = (figura?: Figura) => figura === 'lapiz' || esMarca(figura)

type Punto = { x: number; y: number }

const nueva = (pluma: Pluma): Block => ({
  ...fresh(0, 0),
  kind: 'shape',
  text: '',
  shape: pluma.figura,
  color: tinta(pluma),
  stroke: pluma.grosor,
})

/** Extremos de una línea o flecha. */
export function puntas(b: Block): [Punto, Punto] {
  const a = turn(0, b.h / 2, b.angle),
    z = turn(b.w, b.h / 2, b.angle)
  return [
    { x: b.x + a.x, y: b.y + a.y },
    { x: b.x + z.x, y: b.y + z.y },
  ]
}
function entre(b: Block, a: Punto, z: Punto): Block {
  const w = Math.max(1, Math.hypot(z.x - a.x, z.y - a.y)),
    h = altoLinea(b.shape!, b.stroke ?? 2, w),
    angle = Math.round((Math.atan2(z.y - a.y, z.x - a.x) * 18000) / Math.PI) / 100,
    medio = turn(0, h / 2, angle)
  return { ...b, x: a.x - medio.x, y: a.y - medio.y, w, h, angle: angle || undefined }
}
/** Endereza la línea si casi está recta; con Mayús va de 45 en 45 grados. */
function recta(a: Punto, z: Punto, mayus: boolean): Punto {
  const largo = Math.hypot(z.x - a.x, z.y - a.y),
    angle = (Math.atan2(z.y - a.y, z.x - a.x) * 180) / Math.PI,
    paso = mayus ? 45 : 90,
    cerca = Math.round(angle / paso) * paso
  if (!largo || (!mayus && Math.abs(angle - cerca) > 2)) return z
  const m = turn(largo, 0, cerca)
  return { x: a.x + m.x, y: a.y + m.y }
}

/** Figura que resulta de arrastrar de un punto a otro. */
export function figuraEntre(pluma: Pluma, a: Punto, z: Punto, mayus: boolean): Block {
  const b = nueva(pluma)
  if (esLinea(b)) return entre(b, a, recta(a, z, mayus))
  let w = Math.max(6, Math.abs(z.x - a.x)),
    h = Math.max(6, Math.abs(z.y - a.y))
  if (mayus || esMarca(pluma.figura)) w = h = Math.max(w, h)
  return { ...b, x: z.x < a.x ? a.x - w : a.x, y: z.y < a.y ? a.y - h : a.y, w, h }
}
/** Figura que aparece con un solo toque. Las marcas repiten el tamaño de la última de la hoja. */
export function figuraEn(pluma: Pluma, en: Punto, p: Sheet): Block {
  const b = nueva(pluma)
  if (esLinea(b)) {
    const largo = Math.min(120, p.w * 0.4)
    return entre(b, en, { x: en.x + largo, y: en.y })
  }
  if (esMarca(pluma.figura)) {
    const lado = p.blocks.findLast((o) => esMarca(o.shape))?.w ?? 16
    return { ...b, x: en.x - lado / 2, y: en.y - lado / 2, w: lado, h: lado }
  }
  const w = Math.min(120, p.w * 0.4),
    h = Math.min(pluma.figura === 'circulo' ? 80 : 70, p.h * 0.4)
  return { ...b, x: en.x - w / 2, y: en.y - h / 2, w, h }
}

/** Quita los puntos que no cambian la forma: el archivo queda ligero y el trazo, limpio. */
function simplificar(puntos: number[][], margen: number) {
  const quedan = new Set([0, puntos.length - 1]),
    tramos = [[0, puntos.length - 1]]
  while (tramos.length) {
    const [a, z] = tramos.pop()!,
      [ax, ay] = puntos[a],
      dx = puntos[z][0] - ax,
      dy = puntos[z][1] - ay,
      largo = dx * dx + dy * dy
    let lejos = margen,
      en = -1
    for (let n = a + 1; n < z; n++) {
      const [x, y] = puntos[n],
        t = largo ? clamp(((x - ax) * dx + (y - ay) * dy) / largo, 0, 1) : 0,
        d = Math.hypot(x - ax - t * dx, y - ay - t * dy)
      if (d > lejos) {
        lejos = d
        en = n
      }
    }
    if (en < 0) continue
    quedan.add(en)
    tramos.push([a, en], [en, z])
  }
  return puntos.filter((_, n) => quedan.has(n))
}
/** Trazo a mano alzada. Los puntos se guardan en fracciones de su caja para poder estirarlo. */
export function trazoLibre(pluma: Pluma, puntos: number[][], margen: number): Block {
  const limpio = simplificar(puntos, margen),
    xs = limpio.map((o) => o[0]),
    ys = limpio.map((o) => o[1]),
    x0 = Math.min(...xs),
    y0 = Math.min(...ys),
    ancho = Math.max(...xs) - x0,
    alto = Math.max(...ys) - y0,
    // Un trazo recto o un punto también necesitan una caja que se pueda tocar
    w = Math.max(ancho, 4),
    h = Math.max(alto, 4),
    x = x0 - (w - ancho) / 2,
    y = y0 - (h - alto) / 2,
    fino = (n: number) => Math.round(n * 1e5) / 1e5
  return {
    ...nueva(pluma),
    x,
    y,
    w,
    h,
    points: limpio.flatMap(([px, py]) => [fino((px - x) / w), fino((py - y) / h)]),
  }
}

/** Arrastra un extremo de la línea. */
export function moverPunta(b: Block, p: Sheet, cual: number, en: Punto, mayus: boolean): Block {
  const extremos = puntas(b),
    fijo = extremos[1 - cual],
    libre = recta(fijo, en, mayus)
  return keepOnPage(cual ? entre(b, fijo, libre) : entre(b, libre, fijo), p)
}
export function estirarFigura(b: Block, p: Sheet, control: string, dx: number, dy: number, mayus: boolean) {
  const libre = b.shape === 'lapiz' ? mayus : !esMarca(b.shape) && !mayus
  return redimensionar(b, p, control, dx, dy, libre)
}
/** Una línea más gruesa necesita una caja más alta, sin mover sus extremos. */
export function ajustarFigura(b: Block, p: Sheet, delta: Partial<Block>): Partial<Block> {
  if (!esLinea(b) || delta.stroke === undefined) return delta
  return { ...delta, ...keepOnPage(entre({ ...b, ...delta }, ...puntas(b)), p) }
}
