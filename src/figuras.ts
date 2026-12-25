// Figuras del lápiz: su forma se calcula una sola vez aquí, y la pantalla y los dos motores del PDF pintan
// exactamente los mismos trazos.
import type { Block } from './model'

export const FIGURAS = ['lapiz', 'flecha', 'linea', 'cuadro', 'circulo', 'check', 'equis'] as const
/** La cuadrícula de una tabla se crea en Estructura, no con el lápiz. */
export type Figura = (typeof FIGURAS)[number] | 'tabla'
export type LineasTabla = 'todas' | 'horizontales' | 'ninguna'
/** Dónde va cada línea por dentro, en fracciones de la caja. */
export type Rejilla = { xs: number[]; ys: number[]; lineas: LineasTabla; cabecera: boolean }
/** Instrucciones de dibujo, como en SVG y PDF: mover, línea, curva y cerrar. */
export type Paso = ['m' | 'l', number, number] | ['c', number, number, number, number, number, number] | ['z']
export type Trazo = { pasos: Paso[]; color: string; grosor: number; relleno?: number }

/** Líneas y flechas: van de un extremo al otro por el medio de su caja. */
export const esLinea = (b?: Block) => b?.shape === 'linea' || b?.shape === 'flecha'
/** Marcas para casillas: el grosor crece con el tamaño. */
export const esMarca = (figura?: Figura) => figura === 'check' || figura === 'equis'

const punta = (grosor: number, largo: number) => Math.min(5 + grosor * 3, largo)
/** Alto de la caja de una línea o flecha, según su grosor. */
export const altoLinea = (figura: Figura, grosor: number, largo: number) =>
  figura === 'flecha' ? punta(grosor, largo) * 1.2 + grosor : Math.max(grosor, 0.5)

/** Curva suave que pasa por todos los puntos. */
function suave(puntos: number[][]): Paso[] {
  const [inicio] = puntos
  if (puntos.length === 1)
    return [
      ['m', inicio[0], inicio[1]],
      ['l', inicio[0] + 0.01, inicio[1]],
    ]
  const pasos: Paso[] = [['m', inicio[0], inicio[1]]]
  for (let n = 0; n < puntos.length - 1; n++) {
    const a = puntos[n - 1] ?? puntos[n],
      b = puntos[n],
      c = puntos[n + 1],
      d = puntos[n + 2] ?? c
    pasos.push([
      'c',
      b[0] + (c[0] - a[0]) / 6,
      b[1] + (c[1] - a[1]) / 6,
      c[0] - (d[0] - b[0]) / 6,
      c[1] - (d[1] - b[1]) / 6,
      c[0],
      c[1],
    ])
  }
  return pasos
}

/** Trazos de una figura dentro de su propia caja, sin girar. */
export function trazosDe(b: Block): Trazo[] {
  const { w, h, color } = b,
    // Lleno del todo no lleva borde: sería del mismo color
    grosor = b.fill === 1 ? 0 : esMarca(b.shape) ? Math.min(w, h) * 0.13 : (b.stroke ?? 2),
    borde = Math.min(grosor / 2, w / 2, h / 2)
  const une = (...puntos: number[][]): Paso[] => puntos.map(([x, y], n) => [n ? 'l' : 'm', x, y])
  const trazo = (pasos: Paso[], relleno?: number): Trazo => ({ pasos, color, grosor, relleno })
  switch (b.shape) {
    case 'linea':
      return [trazo(une([0, h / 2], [w, h / 2]))]
    case 'flecha': {
      const largo = punta(grosor, w)
      return [
        trazo(une([0, h / 2], [w, h / 2])),
        trazo(une([w - largo, h / 2 - largo * 0.6], [w, h / 2], [w - largo, h / 2 + largo * 0.6])),
      ]
    }
    case 'cuadro':
      return [
        trazo(
          [...une([borde, borde], [w - borde, borde], [w - borde, h - borde], [borde, h - borde]), ['z']],
          b.fill,
        ),
      ]
    case 'circulo': {
      const cx = w / 2,
        cy = h / 2,
        rx = cx - borde,
        ry = cy - borde,
        k = 0.5522847
      return [
        trazo(
          [
            ['m', cx + rx, cy],
            ['c', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry],
            ['c', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
            ['c', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry],
            ['c', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy],
            ['z'],
          ],
          b.fill,
        ),
      ]
    }
    case 'tabla': {
      const { xs = [], ys = [], lineas = 'todas', cabecera = false } = b.rejilla ?? {}
      const bordes: Paso[] = []
      if (lineas !== 'ninguna')
        for (const y of [0, ...ys, 1]) bordes.push(...une([-borde, y * h], [w + borde, y * h]))
      if (lineas === 'todas') for (const x of [0, ...xs, 1]) bordes.push(...une([x * w, 0], [x * w, h]))
      const alto = (ys[0] ?? 1) * h
      return [
        ...(cabecera
          ? [
              {
                pasos: [...une([0, 0], [w, 0], [w, alto], [0, alto]), ['z']] as Paso[],
                color,
                grosor: 0,
                relleno: 0.12,
              },
            ]
          : []),
        ...(bordes.length ? [trazo(bordes)] : []),
      ]
    }
    case 'check':
      return [trazo(une([w * 0.1, h * 0.55], [w * 0.38, h * 0.84], [w * 0.9, h * 0.18]))]
    case 'equis':
      return [
        trazo(une([w * 0.15, h * 0.15], [w * 0.85, h * 0.85])),
        trazo(une([w * 0.85, h * 0.15], [w * 0.15, h * 0.85])),
      ]
    default: {
      const puntos: number[][] = []
      for (let n = 0; n + 1 < (b.points?.length ?? 0); n += 2)
        puntos.push([b.points![n] * w, b.points![n + 1] * h])
      return puntos.length ? [trazo(suave(puntos))] : []
    }
  }
}

/** Los mismos trazos en puntos de la hoja, ya girados: lo único que reciben los motores del PDF. */
export function trazosEnHoja(b: Block): Trazo[] {
  const r = ((b.angle || 0) * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r),
    fino = (n: number) => Math.round(n * 1000) / 1000
  return trazosDe(b).map((t) => ({
    ...t,
    grosor: fino(t.grosor),
    pasos: t.pasos.map(([tipo, ...n]) => {
      const lugar: number[] = []
      for (let i = 0; i < n.length; i += 2) {
        const x = n[i]!,
          y = n[i + 1]!
        lugar.push(fino(b.x + x * c - y * s), fino(b.y + x * s + y * c))
      }
      return [tipo, ...lugar] as Paso
    }),
  }))
}

/** Los trazos escritos para el atributo `d` de un `<path>`. */
export const enSvg = (pasos: Paso[]) =>
  pasos
    .map(([tipo, ...n]) => tipo.toUpperCase() + n.map((v) => Math.round(v! * 100) / 100).join(' '))
    .join('')
