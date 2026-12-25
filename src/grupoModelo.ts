// Varios objetos elegidos a la vez: se mueven, alinean, reparten y borran como si fueran uno.
import { bounds, clamp, update, type Area, type Block, type Sheet } from './model'

export type Lado = 'izquierda' | 'centro' | 'derecha' | 'arriba' | 'medio' | 'abajo'
export type Eje = 'x' | 'y'

/** Recuadro que encierra a todos. */
export function marcoDe(objetos: Block[]): Area {
  const cajas = objetos.map(bounds),
    x = Math.min(...cajas.map((c) => c.x)),
    y = Math.min(...cajas.map((c) => c.y))
  return {
    x,
    y,
    w: Math.max(...cajas.map((c) => c.x + c.w)) - x,
    h: Math.max(...cajas.map((c) => c.y + c.h)) - y,
  }
}
/** Lo más que puede avanzar el grupo sin salirse de la hoja. */
export function avance(marco: Area, p: Sheet, dx: number, dy: number) {
  return {
    dx: clamp(marco.x + dx, 0, Math.max(0, p.w - marco.w)) - marco.x,
    dy: clamp(marco.y + dy, 0, Math.max(0, p.h - marco.h)) - marco.y,
  }
}
export function cambiarVarios(p: Sheet, objetos: Block[], delta: (b: Block) => Partial<Block> | null) {
  return objetos.reduce((hoja, b) => update(hoja, b.id, delta(b)), p)
}
export function alinearVarios(p: Sheet, objetos: Block[], lado: Lado) {
  const m = marcoDe(objetos)
  return cambiarVarios(p, objetos, (b) => {
    const c = bounds(b)
    switch (lado) {
      case 'izquierda':
        return { x: b.x + m.x - c.x }
      case 'centro':
        return { x: b.x + m.x + m.w / 2 - (c.x + c.w / 2) }
      case 'derecha':
        return { x: b.x + m.x + m.w - (c.x + c.w) }
      case 'arriba':
        return { y: b.y + m.y - c.y }
      case 'medio':
        return { y: b.y + m.y + m.h / 2 - (c.y + c.h / 2) }
      case 'abajo':
        return { y: b.y + m.y + m.h - (c.y + c.h) }
    }
  })
}
/** Deja el mismo espacio entre uno y otro, sin mover los de los extremos. */
export function repartir(p: Sheet, objetos: Block[], eje: Eje) {
  const largo = eje === 'x' ? 'w' : 'h',
    m = marcoDe(objetos),
    fila = objetos
      .map((b) => ({ b, c: bounds(b) }))
      .sort((a, z) => a.c[eje] + a.c[largo] / 2 - (z.c[eje] + z.c[largo] / 2)),
    aire = (m[largo] - fila.reduce((suma, o) => suma + o.c[largo], 0)) / (fila.length - 1),
    lugar = new Map<string, number>()
  let en = m[eje]
  for (const { b, c } of fila) {
    lugar.set(b.id, b[eje] + en - c[eje])
    en += c[largo] + aire
  }
  return cambiarVarios(p, objetos, (b) => ({ [eje]: lugar.get(b.id)! }))
}

/** Una tabla con todo lo que lleva dentro: se mueve como una sola pieza. */
export function piezasDe(p: Sheet, tabla: Block) {
  const dentro = p.blocks.filter((b) => {
    if (b.id === tabla.id || b.embedded) return false
    const c = bounds(b),
      x = c.x + c.w / 2,
      y = c.y + c.h / 2
    return x > tabla.x && x < tabla.x + tabla.w && y > tabla.y && y < tabla.y + tabla.h
  })
  return [tabla, ...dentro]
}

const anadido = (b: Block) => !!b.changed && !b.embedded
/** Todo lo que el usuario puso o cambió en la hoja. */
export const anadidos = (p: Sheet) => p.blocks.filter(anadido)
/**
 * Objetos que toca el recuadro. Si entre ellos hay algo que puso el usuario se elige solo eso: al rodear unas
 * flechas no se quiere arrastrar también los renglones del PDF que hay debajo.
 */
export function enLazo(p: Sheet, area: Area) {
  const tocados = p.blocks.filter((b) => {
      if (b.embedded && p.ocr) return false
      const c = bounds(b)
      // Por dentro, un cuadro sin relleno está vacío
      if (
        b.shape &&
        !b.fill &&
        area.x > c.x &&
        area.y > c.y &&
        area.x + area.w < c.x + c.w &&
        area.y + area.h < c.y + c.h
      )
        return false
      // Una imagen del PDF puede ser el fondo de toda la hoja: solo cuenta si queda dentro
      return b.embedded
        ? c.x >= area.x && c.y >= area.y && c.x + c.w <= area.x + area.w && c.y + c.h <= area.y + area.h
        : c.x < area.x + area.w && area.x < c.x + c.w && c.y < area.y + area.h && area.y < c.y + c.h
    }),
    propios = tocados.filter(anadido)
  return propios.length ? propios : tocados
}
