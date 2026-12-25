// Un mismo objeto en todas las páginas: un logo, un encabezado o un pie. Las copias comparten `serie`, así se pueden
// igualar o quitar juntas, pero cada una sigue siendo un objeto normal que se mueve o se borra por separado.
import { bounds, keepOnPage, uid, type Block, type Sheet } from './model'

/** Solo se repite lo que añadió el usuario, no lo que ya traía el PDF. */
export const repetible = (b?: Block): b is Block => !!b && !!b.changed && !b.native && !b.embedded

function escalar(b: Block, factor: number): Block {
  if (factor === 1) return b
  return {
    ...b,
    w: b.w * factor,
    h: b.h * factor,
    size: b.size * factor,
    letterSpacing: b.letterSpacing * factor,
    ...(b.stroke ? { stroke: b.stroke * factor } : {}),
  }
}

/** El mismo lugar en otra hoja: a igual distancia del borde más cercano, aunque el papel sea de otro tamaño. */
export function sitioEn(b: Block, de: Sheet, a: Sheet): Block {
  if (de.w === a.w && de.h === a.h) return b
  const f = bounds(b),
    // Un membrete que llena la hoja se adapta a la nueva; lo demás conserva su medida si cabe
    llena = f.w > de.w * 0.9 && f.h > de.h * 0.9,
    factor = llena ? Math.min(a.w / de.w, a.h / de.h) : Math.min(1, a.w / f.w, a.h / f.h),
    w = f.w * factor,
    h = f.h * factor
  const eje = (antes: number, despues: number, hoja: number, nueva: number, largo: number) => {
    const centrado = Math.abs(antes - despues) < hoja * 0.03
    if (centrado || llena) return (nueva - largo) / 2 + ((antes - despues) / 2) * factor
    return antes < despues ? antes : nueva - despues - largo
  }
  const x = eje(f.x, de.w - f.x - f.w, de.w, a.w, w),
    y = eje(f.y, de.h - f.y - f.h, de.h, a.h, h)
  return keepOnPage({ ...escalar(b, factor), x: x + (b.x - f.x) * factor, y: y + (b.y - f.y) * factor }, a)
}

const miembro = (p: Sheet, b: Block) => (b.serie ? p.blocks.find((o) => o.serie === b.serie) : undefined)
const CLAVES = [
  'x',
  'y',
  'w',
  'h',
  'angle',
  'size',
  'letterSpacing',
  'stroke',
  'data',
  'text',
  'color',
  'font',
  'bold',
  'italic',
  'underline',
  'strike',
  'align',
  'lineHeight',
  'opacity',
  'behind',
  'flipX',
  'flipY',
  'fill',
  'note',
  'qr',
] as const satisfies (keyof Block)[]
function iguales(a: Block, b: Block) {
  return (
    CLAVES.every((k) => {
      const x = a[k] || 0,
        y = b[k] || 0
      return x === y || (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) < 0.05)
    }) && String(a.crop ?? '') === String(b.crop ?? '')
  )
}

/** En cuántas páginas está el objeto y si alguna de sus copias quedó diferente. */
export function estadoDeSerie(pages: Sheet[], i: number, b: Block) {
  let veces = 1,
    distinto = false
  if (b.serie)
    pages.forEach((p, n) => {
      const otro = n === i ? undefined : miembro(p, b)
      if (!otro) return
      veces++
      distinto ||= !iguales(otro, sitioEn(b, pages[i], p))
    })
  return { veces, distinto }
}

/** Pone el objeto en todas las páginas donde todavía no está. */
export function repetir(pages: Sheet[], i: number, b: Block): Sheet[] {
  const serie = b.serie ?? uid(),
    modelo = { ...b, serie }
  return pages.map((p, n) => {
    if (n === i) return { ...p, blocks: p.blocks.map((o) => (o.id === b.id ? modelo : o)) }
    if (miembro(p, modelo)) return p
    return { ...p, blocks: [...p.blocks, { ...sitioEn(modelo, pages[i], p), id: uid() }] }
  })
}

/** Deja las copias de las demás páginas como la que está elegida. */
export function igualar(pages: Sheet[], i: number, b: Block): Sheet[] {
  return pages.map((p, n) => {
    const otro = n === i ? undefined : miembro(p, b)
    if (!otro) return p
    const nuevo = { ...sitioEn(b, pages[i], p), id: otro.id }
    return { ...p, blocks: p.blocks.map((o) => (o === otro ? nuevo : o)) }
  })
}

/** Quita las copias y deja solo la elegida, que vuelve a ser un objeto suelto. */
export function soloAqui(pages: Sheet[], i: number, b: Block): Sheet[] {
  return pages.map((p, n) => {
    if (n === i)
      return { ...p, blocks: p.blocks.map((o) => (o.id === b.id ? { ...o, serie: undefined } : o)) }
    return miembro(p, b) ? { ...p, blocks: p.blocks.filter((o) => o.serie !== b.serie) } : p
  })
}
