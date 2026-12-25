import type { LineasTabla } from './figuras'
import {
  bounds,
  fresh,
  layout,
  update,
  widthOf,
  type Block,
  type Field,
  type Sheet,
  type Area,
} from './model'

export type Cell = Area & {
  row: number
  col: number
  rowSpan: number
  colSpan: number
  ids: string[]
  text: string
  locked?: boolean
}
export type Grid = Area & { id: string; method: string; rows: number; cols: number; cells: Cell[] }
/** Cómo se ven los bordes de una tabla. */
export type Trazado = { lineas: LineasTabla; cabecera: boolean }
export type BoxRef = { page: number; block: Block }
const byLine = (a: Block, b: Block) => a.y - b.y || a.x - b.x
const textBlocks = (page: Sheet) => page.blocks.filter((b) => b.kind === 'text' && !b.note && b.text.trim())
const within = (c: Area, x: number, y: number) => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h

// Split at empty gutters. Full-width headings/footers are peeled off by
// horizontal cuts before a new search for column boundaries.
function columns(list: Block[], depth = 0): Block[] {
  if (list.length <= 1 || depth > 12 || list.length > 2500) return [...list].sort(byLine)
  for (const axis of ['x', 'y'] as const) {
    const sorted = list.map((b) => ({ b, r: bounds(b) })).sort((a, b) => a.r[axis] - b.r[axis])
    let right = -Infinity,
      cut = 0,
      score = 0
    for (let j = 0; j < sorted.length; j++) {
      const { b, r } = sorted[j]
      const gap = r[axis] - right
      if (j && gap > score && gap > (axis === 'x' ? Math.max(6, b.size * 0.62) : 1)) {
        score = gap
        cut = j
      }
      right = Math.max(right, r[axis] + (axis === 'x' ? r.w : r.h))
    }
    if (!cut) continue
    const left = sorted.slice(0, cut).map((o) => o.b),
      other = sorted.slice(cut).map((o) => o.b)
    if (axis === 'x') {
      if (
        Math.max(...left.map((b) => b.y + b.h)) <= Math.min(...other.map((b) => b.y)) ||
        Math.max(...other.map((b) => b.y + b.h)) <= Math.min(...left.map((b) => b.y))
      )
        continue
      // Numeric tables with short single-line cells are normally read by row.
      if (
        list.length >= 6 &&
        list.filter((b) => /^[\s\p{Sc}\d.,%+-]+$/u.test(b.text)).length >= list.length * 0.28
      )
        return rows(list)
    }
    return [...columns(left, depth + 1), ...columns(other, depth + 1)]
  }
  return rows(list)
}
function rows(list: Block[]) {
  const out: Block[] = [],
    row: Block[] = []
  for (const b of [...list].sort(byLine)) {
    if (row.length && b.y > row[0].y + 0.46 * Math.min(row[0].size, b.size)) {
      out.push(...row.sort((a, b) => a.x - b.x))
      row.length = 0
    }
    row.push(b)
  }
  return out.concat(row.sort((a, b) => a.x - b.x))
}
export function readingOrder(p: Sheet, strategy: 'auto' | 'rows' | 'saved' = 'saved') {
  const all = textBlocks(p)
  if (strategy === 'rows') return rows(all)
  if (strategy === 'auto' || !p.order?.length) {
    // Keep detached running heads and folios outside the column traversal.
    const header = all.filter((b) => bounds(b).y + bounds(b).h < 0.1 * p.h)
    const footer = all.filter((b) => bounds(b).y > 0.9 * p.h)
    const body = all.filter((b) => bounds(b).y <= 0.9 * p.h && bounds(b).y + bounds(b).h >= 0.1 * p.h)
    if (!body.length || all.length > 2500) return columns(all)
    const top = Math.min(...body.map((b) => bounds(b).y))
    const bottom = Math.max(...body.map((b) => bounds(b).y + bounds(b).h))
    if (header.some((b) => bounds(b).y + bounds(b).h > top - 10)) body.push(...header.splice(0))
    if (footer.some((b) => bounds(b).y < bottom + 10)) body.push(...footer.splice(0))
    return [...columns(header), ...columns(body), ...columns(footer)]
  }
  const lookup = new Map(p.order.map((id, i) => [id, i]))
  return all.sort((a, b) => (lookup.get(a.id) ?? Infinity) - (lookup.get(b.id) ?? Infinity) || byLine(a, b))
}
export function shift<T>(items: T[], index: number, delta: number) {
  const copy = [...items]
  copy.splice(index + delta, 0, ...copy.splice(index, 1))
  return copy
}
export function flowText(pages: Sheet[], refs: BoxRef[], input: string, scale: number) {
  const next = [...pages],
    count: number[] = []
  let rest = input.replace(/\s+/g, ' ').trim()
  for (const { page, block } of refs) {
    const size = Math.round(block.size * scale * 100) / 100
    const lineCount = Math.max(
      1,
      Math.floor(((block.frameHeight ?? block.h) + 0.05) / (size * block.lineHeight)),
    )
    const lines: string[] = []
    const sample = { ...block, size }
    for (let i = 0; i < lineCount && rest; i++) {
      const slice = rest.slice(0, 2048)
      let low = 0,
        high = slice.length
      while (low < high) {
        const m = Math.ceil((low + high) / 2)
        if (widthOf(slice.slice(0, m), sample) <= block.w + 0.05) low = m
        else high = m - 1
      }
      if (!low) break
      if (low < rest.length) {
        const space = rest.lastIndexOf(' ', low)
        if (space > 0) low = space
        else if (/[\uD800-\uDBFF]/.test(rest[low - 1])) low--
      }
      if (!low) break
      lines.push(rest.slice(0, low).trimEnd())
      rest = rest.slice(low).trimStart()
    }
    count.push(lines.length)
    const text = lines.join('\n')
    if (text !== block.text || size !== block.size)
      next[page] = update(next[page], block.id, {
        text,
        size,
        fixed: true,
        frameHeight: block.frameHeight ?? block.h,
      })
  }
  return { next, rest, count }
}

// ---------- Mover el contenido en la hoja ----------
/** Un párrafo, título, imagen o fila que se mueve entero. `zona`: solo cambia de lugar con los de su columna. */
export type Pieza = Area & { ids: string[]; zona: number; texto: string }
type Caja = Area & { b: Block }
const abajo = (c: Area) => c.y + c.h
const derecha = (c: Area) => c.x + c.w
function envolver(cajas: Area[]): Area {
  const x = Math.min(...cajas.map((c) => c.x)),
    y = Math.min(...cajas.map((c) => c.y))
  return { x, y, w: Math.max(...cajas.map(derecha)) - x, h: Math.max(...cajas.map(abajo)) - y }
}
/** Junta lo que está a la misma altura. El roce entre dos renglones seguidos no cuenta. */
function porAltura(cajas: Caja[]): Caja[][] {
  const grupos: { hasta: number; cajas: Caja[] }[] = []
  for (const c of [...cajas].sort((a, b) => a.y - b.y)) {
    const g = grupos.at(-1)
    if (g && g.hasta - c.y > Math.min(c.h, 14) * 0.3) {
      g.cajas.push(c)
      g.hasta = Math.max(g.hasta, abajo(c))
    } else grupos.push({ hasta: abajo(c), cajas: [c] })
  }
  return grupos.map((g) => g.cajas)
}
/** Espacio vacío de arriba abajo que separa dos columnas de texto; una tabla no cuenta como columnas. */
function canal(cajas: Caja[]): [number, number] | undefined {
  if (cajas.length < 2) return
  const orden = [...cajas].sort((a, b) => a.x - b.x)
  let borde = -Infinity
  let mejor: [number, number] | undefined
  for (const c of orden) {
    if (
      borde > -Infinity &&
      c.x - borde > Math.max(9, c.b.size * 0.8) &&
      (!mejor || c.x - borde > mejor[1] - mejor[0])
    )
      mejor = [borde, c.x]
    borde = Math.max(borde, derecha(c))
  }
  if (!mejor) return
  const izq = cajas.filter((c) => derecha(c) <= mejor[0] + 0.1),
    der = cajas.filter((c) => c.x >= mejor[1] - 0.1),
    parrafos = (lado: Caja[]) => lado.some((c) => (c.b.lines?.length ?? c.h / (c.b.size * 1.3)) >= 1.8)
  return parrafos(izq) && parrafos(der) ? mejor : undefined
}
const VINETA = /^\s*([•◦▪●○■\u2013\u2014*-]|\d{1,3}[.)]|[a-z][.)])(\s|$)/i
/** Une los renglones de un mismo párrafo. */
function parrafosDe(cajas: Caja[], ancho: Area): Caja[][] {
  const salida: Caja[][] = []
  for (const fila of porAltura(cajas)) {
    fila.sort((a, b) => a.x - b.x)
    const previo = salida.at(-1)
    const solo = [...(previo ?? []), ...fila].every((c) => c.b.kind === 'text' && !c.b.note)
    if (previo && solo) {
      const ultima = envolver(porAltura(previo).at(-1)!),
        esta = envolver(fila),
        [a, b] = [previo.at(-1)!.b, fila[0].b]
      if (
        esta.y - abajo(ultima) < Math.min(a.size, b.size) * 0.45 &&
        Math.abs(a.size - b.size) < 0.6 &&
        a.bold === fila.at(-1)!.b.bold &&
        !VINETA.test(b.text) &&
        derecha(ultima) > ancho.x + ancho.w * 0.8 &&
        esta.x >= envolver(previo).x - 2
      ) {
        previo.push(...fila)
        continue
      }
    }
    salida.push(fila)
  }
  return salida
}
/** Las piezas de la hoja, de arriba abajo y columna por columna. */
export function piezas(p: Sheet): Pieza[] {
  const cajas = p.blocks
    // El fondo de la hoja no es contenido que se mueva
    .filter((b) => (b.kind !== 'text' || b.note || b.text.trim()) && !(b.w > p.w * 0.85 && b.h > p.h * 0.5))
    .map((b): Caja => ({ ...bounds(b), b }))
  const salida: Pieza[] = []
  let zona = 0
  const anotar = (lista: Caja[]) => {
    if (!lista.length) return
    const ancho = envolver(lista)
    for (const grupo of parrafosDe(lista, ancho)) {
      const texto = grupo
        .filter((c) => c.b.kind === 'text')
        .map((c) => c.b.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      const tabla = grupo.some((c) => c.b.shape === 'tabla')
      const foto = grupo.some((c) => c.b.kind === 'image')
      salida.push({
        ...envolver(grupo),
        ids: grupo.map((c) => c.b.id),
        zona,
        texto: (tabla ? 'Tabla · ' : '') + texto || (foto ? 'Imagen' : 'Dibujo'),
      })
    }
    zona++
  }
  let suelto: Caja[] = []
  let columnas: { cajas: Caja[]; canal: [number, number] } | undefined
  const cerrar = () => {
    if (!columnas) return
    const { cajas, canal } = columnas
    columnas = undefined
    anotar(cajas.filter((c) => c.x < canal[0]))
    anotar(cajas.filter((c) => c.x >= canal[0]))
  }
  /** ¿Queda cada parte a un lado u otro del canal, sin cruzarlo? */
  const aLosLados = (grupo: Caja[], [izq, der]: [number, number]) =>
    grupo.every((c) => derecha(c) <= izq + 0.1 || c.x >= der - 0.1)
  for (const grupo of porAltura(cajas)) {
    const hueco = canal(grupo)
    if (!hueco) {
      // El pie de la hoja, lejos y de un renglón, no es de ninguna columna
      const pie =
        columnas &&
        envolver(grupo).y - abajo(envolver(columnas.cajas)) > 40 &&
        grupo.every((c) => c.h < c.b.size * 2)
      // Un párrafo solo en su columna sigue siendo parte de ella
      if (columnas && !pie && aLosLados(grupo, columnas.canal)) {
        columnas.cajas.push(...grupo)
        continue
      }
      cerrar()
      suelto.push(...grupo)
      continue
    }
    const comun =
      columnas && ([Math.max(columnas.canal[0], hueco[0]), Math.min(columnas.canal[1], hueco[1])] as const)
    if (columnas && comun && comun[1] - comun[0] > 5) {
      columnas.cajas.push(...grupo)
      columnas.canal = [...comun]
    } else {
      cerrar()
      // Los títulos que encabezan cada columna van con ella, no como una sola fila
      const filas = porAltura(suelto)
      const titulos = filas.at(-1) ?? []
      const deCada =
        aLosLados(titulos, hueco) &&
        titulos.some((c) => c.x >= hueco[1] - 0.1) &&
        titulos.some((c) => derecha(c) <= hueco[0] + 0.1) &&
        titulos.every((c) => c.b.kind === 'text') &&
        envolver(grupo).y - abajo(envolver(titulos)) < 40
      anotar(deCada ? filas.slice(0, -1).flat() : suelto)
      suelto = []
      columnas = { cajas: [...(deCada ? titulos : []), ...grupo], canal: hueco }
    }
  }
  cerrar()
  anotar(suelto)
  return salida
}
/** ¿Se puede subir (-1) o bajar (1) esta pieza? */
export const puedeMover = (lista: Pieza[], n: number, hacia: number) =>
  !!lista[n + hacia] && lista[n + hacia].zona === lista[n].zona
/** Cambia dos piezas vecinas de lugar y conserva el espacio que había entre ellas. */
export function moverPieza(lista: Pieza[], n: number, hacia: number): Pieza[] {
  if (!puedeMover(lista, n, hacia)) return lista
  const k = hacia < 0 ? n - 1 : n,
    [a, b] = [lista[k], lista[k + 1]],
    copia = [...lista]
  copia[k] = { ...b, y: a.y }
  copia[k + 1] = { ...a, y: a.y + b.h + (b.y - abajo(a)) }
  return copia
}
/** La hoja con cada pieza en su nuevo sitio. */
export function ponerPiezas(p: Sheet, antes: Pieza[], ahora: Pieza[]): Sheet {
  const y = new Map(antes.map((x) => [x.ids[0], x.y]))
  let hoja = p
  for (const x of ahora) {
    const dy = x.y - y.get(x.ids[0])!
    if (Math.abs(dy) < 0.01) continue
    for (const id of x.ids) hoja = update(hoja, id, { y: p.blocks.find((b) => b.id === id)!.y + dy })
  }
  return hoja
}

/** La letra que más se repite en la hoja: con ella se escribe lo nuevo para que no desentone. */
export function letraDe(p: Sheet): Pick<Block, 'font' | 'size' | 'color'> {
  const cuenta = new Map<string, { n: number; b: Block }>()
  for (const b of textBlocks(p)) {
    if (b.bold || b.angle) continue
    const clave = b.font + '|' + Math.round(b.size * 2)
    const c = cuenta.get(clave) ?? { n: 0, b }
    c.n += b.text.length
    cuenta.set(clave, c)
  }
  const b = [...cuenta.values()].sort((a, z) => z.n - a.n)[0]?.b
  return b
    ? { font: b.font, size: Math.min(14, Math.max(7, b.size)), color: b.color }
    : { font: 'Arial', size: 11, color: '#1c242c' }
}

// ---------- Campos de formulario ----------
const idRotulo = (f: Field) => 'rotulo-' + f.id
export const rotuloDe = (p: Sheet, f: Field) => p.blocks.find((b) => b.id === idRotulo(f))
/** Escribe en la hoja lo que se lee junto al campo: a la derecha de una casilla y a la izquierda de un texto. */
export function ponerRotulo(p: Sheet, f: Field, texto: string): Sheet {
  const id = idRotulo(f)
  const limpia = { ...p, blocks: p.blocks.filter((b) => b.id !== id) }
  if (!texto.trim()) return limpia
  const letra = letraDe(limpia)
  const base: Block = { ...fresh(0, 0), ...letra, id, text: texto.trim(), lineHeight: 1.2, fixed: true }
  const w = widthOf(base.text, base) + 1
  const h = base.size * base.lineHeight
  const libre = (c: Area) =>
    c.x >= 8 &&
    c.y >= 4 &&
    !limpia.blocks.some((b) => {
      const o = bounds(b)
      return (
        b.kind === 'text' && o.x < derecha(c) && c.x < derecha(o) && o.y < abajo(c) - 1 && c.y < abajo(o) - 1
      )
    })
  const medio = f.y + (Math.min(f.h, h * 2) - h) / 2
  let sitio: Area
  if (f.kind === 'checkbox') {
    const x = derecha(f) + 5
    sitio = { x, y: f.y + (f.h - h) / 2, w: Math.min(w, Math.max(30, p.w - x - 8)), h }
  } else {
    const izq = { x: f.x - w - 5, y: medio, w, h }
    sitio = libre(izq) ? izq : { x: f.x, y: Math.max(2, f.y - h - 1.5), w: Math.min(w, p.w - f.x - 8), h }
  }
  return {
    ...limpia,
    blocks: [...limpia.blocks, layout({ ...base, x: sitio.x, y: Math.max(0, sitio.y), w: sitio.w }, limpia)],
  }
}

export function manualGrid(
  area: Area,
  nr: number,
  nc: number,
  id: string,
  xs?: number[],
  ys?: number[],
): Grid {
  const cells: Cell[] = []
  const corte = (n: number, total: number, propios?: number[]) =>
    n <= 0 ? 0 : n >= total ? 1 : (propios?.[n - 1] ?? n / total)
  for (let row = 0; row < nr; row++)
    for (let col = 0; col < nc; col++) {
      cells.push({
        row,
        col,
        x: area.x + area.w * corte(col, nc, xs),
        y: area.y + area.h * corte(row, nr, ys),
        w: area.w * (corte(col + 1, nc, xs) - corte(col, nc, xs)),
        h: area.h * (corte(row + 1, nr, ys) - corte(row, nr, ys)),
        text: '',
        ids: [],
        rowSpan: 1,
        colSpan: 1,
      })
    }
  const { x, y, w, h } = area
  return { x, y, w, h, id, method: 'manual', rows: nr, cols: nc, cells }
}
/** Tablas creadas aquí: se reconocen por sus líneas, aunque después se hayan movido. */
export const tablasPropias = (p: Sheet): Grid[] =>
  p.blocks
    .filter((b) => b.shape === 'tabla' && b.rejilla)
    .map((b) => ({
      ...manualGrid(
        b,
        b.rejilla!.ys.length + 1,
        b.rejilla!.xs.length + 1,
        b.id,
        b.rejilla!.xs,
        b.rejilla!.ys,
      ),
      method: 'propia',
    }))
export const trazadoDe = (p: Sheet, g: Grid): Trazado => {
  const r = p.blocks.find((b) => b.id === g.id)?.rejilla
  return r ? { lineas: r.lineas, cabecera: r.cabecera } : { lineas: 'ninguna', cabecera: false }
}
/** Dibuja, cambia o quita los bordes de una tabla. Van detrás del texto para no estorbar al editarlo. */
export function ponerLineas(p: Sheet, g: Grid, { lineas, cabecera }: Trazado): Sheet {
  const viejo = p.blocks.find((b) => b.id === g.id)
  const resto = p.blocks.filter((b) => b !== viejo)
  if (lineas === 'ninguna' && !cabecera) return viejo ? { ...p, blocks: resto } : p
  const cortes = (eje: 'col' | 'row', n: number) =>
    Array.from({ length: n - 1 }, (_, i) => {
      const c = g.cells.find((o) => o[eje] === i + 1)!
      return eje === 'col' ? (c.x - g.x) / g.w : (c.y - g.y) / g.h
    })
  const { x, y, w, h } = g
  const b: Block = {
    ...fresh(x, y),
    color: '#6b7280',
    stroke: 0.75,
    ...viejo,
    id: g.id,
    kind: 'shape',
    shape: 'tabla',
    text: '',
    behind: true,
    x,
    y,
    w,
    h,
    rejilla: { xs: cortes('col', g.cols), ys: cortes('row', g.rows), lineas, cabecera },
  }
  return { ...p, blocks: viejo ? p.blocks.map((o) => (o === viejo ? b : o)) : [b, ...resto] }
}
export function gridValues(grid: Grid, page: Sheet): Grid {
  const cells = grid.cells.map((c) => ({ ...c, ids: [] as string[], text: '' }))
  const original = new Map<string, Cell>()
  grid.cells.forEach((c, i) => c.ids.forEach((id) => original.set(id, cells[i])))
  for (const block of [...textBlocks(page)].sort(byLine)) {
    const r = bounds(block),
      x = r.x + r.w / 2,
      y = r.y + r.h / 2
    const cell = (!block.changed && original.get(block.id)) || cells.find((c) => within(c, x, y))
    if (!cell) continue
    const tooWide = r.x < cell.x - 3 || r.x + r.w > cell.x + cell.w + 3
    const tooTall = r.y < cell.y - 3 || r.y + r.h > cell.y + cell.h + 3
    // Al crear una tabla sobre un texto suelto, ese texto no es de ninguna celda
    if (grid.method === 'manual' && (tooWide || tooTall)) continue
    if (block.angle || tooWide || tooTall) cell.locked = true
    cell.text += (cell.text ? ' ' : '') + block.text
    cell.ids.push(block.id)
  }
  return { ...grid, cells }
}
/** ¿La tabla nueva quedó encima de un texto que no le pertenece? */
export const tapaTexto = (grid: Grid, page: Sheet) => {
  const suyos = new Set(grid.cells.flatMap((c) => c.ids))
  return textBlocks(page).some((b) => {
    const r = bounds(b)
    return (
      !suyos.has(b.id) &&
      Math.min(derecha(r), derecha(grid)) - Math.max(r.x, grid.x) > 2 &&
      Math.min(abajo(r), abajo(grid)) - Math.max(r.y, grid.y) > 2
    )
  })
}
export const cellKey = (c: Cell) => c.row + '-' + c.col
export function editCells(p: Sheet, grid: Grid, values: Record<string, string>, cabecera = false) {
  const letra = letraDe(p)
  let result = p,
    error = '',
    changes = 0
  for (const c of grid.cells) {
    const value = values[cellKey(c)]
    if (value === undefined || value === c.text || c.locked) continue
    const old = p.blocks.find((b) => c.ids.includes(b.id))
    const neighborCell = grid.cells.find(
      (other) =>
        other.col === c.col &&
        other.row > 0 &&
        other.colSpan === c.colSpan &&
        other.ids.length === 1 &&
        !other.locked,
    )
    const neighbor = neighborCell && p.blocks.find((b) => neighborCell.ids[0] === b.id)
    const inset = Math.min(c.h / 10, 4, c.w / 8)
    const w = c.w - inset * 2,
      h = c.h - inset * 2
    const base = old || {
      ...fresh(c.x + inset, c.y + inset),
      size: Math.min(neighbor?.size || letra.size, Math.max(5, h / 1.2)),
      font: neighbor?.font || letra.font,
      color: neighbor?.color || letra.color,
      align: neighbor?.align || ('left' as const),
      bold: cabecera && !c.row,
    }
    const ref = old || neighbor,
      refCell = old ? c : neighborCell
    const desired: Block = { ...base, w, fixed: true, text: value.trim(), x: c.x + inset, y: c.y + inset }
    if (ref && refCell) {
      const left = ref.x - refCell.x
      const right =
        refCell.x + refCell.w - ref.x - ref.w + (ref.changed ? 0 : Math.max(1.25, ref.size * 0.05))
      if (ref.align === 'right' || (left > refCell.w * 0.36 && left > right * 1.5 && right >= -2)) {
        desired.align = 'right'
        desired.w -= Math.max(0, Math.min(right - inset, w * 0.3))
      } else if (!old && left > inset && left < c.w * 0.25) {
        desired.w -= left - inset
        desired.x = c.x + left
      }
    }
    const min = Math.min(6, base.size)
    let fitted = layout(desired, p)
    const fits = () => fitted.h <= h + 0.1 && fitted.lines?.every((s) => widthOf(s, fitted) <= fitted.w + 0.1)
    if (fitted.size > min && !fits()) {
      let lo = min * 4,
        hi = Math.floor(Math.min(fitted.size, 3000) * 4)
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        fitted = layout({ ...desired, size: mid / 4 }, p)
        if (fits()) lo = mid
        else hi = mid - 1
      }
      fitted = layout({ ...desired, size: lo / 4 }, p)
    }
    if (desired.text && !fits()) {
      error =
        'El texto de la fila ' +
        (c.row + 1) +
        ', columna ' +
        (c.col + 1) +
        ' es demasiado largo. Acórtalo para no invadir otras celdas'
      break
    }
    if (old && c.ids.length === 1 && (old.lines?.length || 1) === (fitted.lines?.length || 1)) {
      if (old.y >= c.y && old.y + fitted.h <= c.y + c.h) fitted.y = old.y
      const off = old.x - fitted.x
      if (
        off >= 0 &&
        off < w * 0.42 &&
        desired.align === 'left' &&
        fitted.lines?.every((s) => widthOf(s, fitted) <= w - off)
      ) {
        fitted.x = old.x
        fitted.w -= off
      }
    } else if (
      !old &&
      neighbor &&
      neighborCell &&
      neighbor.y >= neighborCell.y &&
      neighbor.y - neighborCell.y + fitted.h <= c.h
    ) {
      fitted.y = c.y + neighbor.y - neighborCell.y
    } else fitted.y = c.y + (c.h - fitted.h) / 2
    for (const id of c.ids) if (id !== old?.id) result = update(result, id, null)
    if (old) result = update(result, old.id, desired.text ? fitted : null)
    else if (desired.text) result = { ...result, blocks: [...result.blocks, fitted] }
    changes++
  }
  return { result, error, changes }
}
export function csv(grid: Grid, values: Record<string, string>) {
  const lines = Array.from({ length: grid.rows }, () => Array<string>(grid.cols).fill(''))
  for (const c of grid.cells) lines[c.row][c.col] = values[cellKey(c)] ?? c.text
  return (
    '\ufeff' +
    lines
      .map((row) =>
        row
          .map((s) => {
            const raw = /^\s*[=+@-]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? "'" + s : s
            return '"' + raw.replaceAll('"', '""') + '"'
          })
          .join(';'),
      )
      .join('\r\n')
  )
}
