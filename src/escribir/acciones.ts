// Todo lo que se puede hacer con el texto. Cada acción es un solo paso que se puede deshacer.
import { baseKeymap, chainCommands, deleteSelection, exitCode } from 'prosemirror-commands'
import { GapCursor } from 'prosemirror-gapcursor'
import { closeHistory, redo, undo } from 'prosemirror-history'
import { ellipsis, InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules'
import { Fragment, type Attrs, type Mark, type MarkType, type Node } from 'prosemirror-model'
import {
  AllSelection,
  NodeSelection,
  Selection,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state'
import {
  CellSelection,
  deleteTable,
  goToNextCell,
  isInTable,
  selectedRect,
  TableMap,
} from 'prosemirror-tables'
import { canSplit } from 'prosemirror-transform'
import {
  ajustesDe,
  esquema,
  esRotulo,
  PISTAS,
  vistaDe,
  type AtributosFigura,
  type AtributosParrafo,
  type Lista,
} from './esquema'
import { ajustarFigura, finDelConjunto, grupoDe } from './arrastre'
import { citaElegida, type AtributosCita } from './citas'
import { estiloDe, rotulosDe, type Ajustes, type Alinear, type EstiloId, type IndiceDe } from './formatos'
import { faltaTexto } from './marcas'
import { altoUtil, anchosDe, anchoUtil } from './vistas'

const N = esquema.nodes
const M = esquema.marks
export const SANGRIA = 36

type Tocado = { node: Node; pos: number; enTabla: boolean }
/** Párrafos que toca la selección, también si son celdas. */
export function parrafos(state: EditorState): Tocado[] {
  const salida: Tocado[] = []
  const vistos = new Set<number>()
  for (const { $from, $to } of state.selection.ranges)
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos, padre) => {
      if (node.type !== N.parrafo) return true
      if (!vistos.has(pos)) salida.push({ node, pos, enTabla: padre !== state.doc })
      vistos.add(pos)
      return false
    })
  return salida
}

const cambiarParrafos =
  (cambio: (a: AtributosParrafo, t: Tocado) => Partial<AtributosParrafo> | undefined): Command =>
  (state, dispatch) => {
    const tr = state.tr
    for (const t of parrafos(state)) {
      const a = t.node.attrs as AtributosParrafo
      const x = cambio(a, t)
      if (x && Object.entries(x).some(([k, v]) => a[k as keyof AtributosParrafo] !== v))
        tr.setNodeMarkup(t.pos, undefined, { ...a, ...x })
    }
    if (!tr.docChanged) return false
    dispatch?.(tr.scrollIntoView())
    return true
  }

const SIN_MANO = {
  alinear: null,
  izq: null,
  der: null,
  primera: null,
  antes: null,
  despues: null,
  inter: null,
}
/** Al elegir un estilo manda el formato: se quita lo que se había cambiado a mano en ese párrafo. */
export const ponerEstilo = (estilo: EstiloId, de: AtributosParrafo['de'] = null) =>
  cambiarParrafos((a) => ({
    ...SIN_MANO,
    estilo,
    de,
    lista: null,
    nivel: 0,
    ref: estilo === 'referencia' ? a.ref : null,
  }))

export const alinear = (como: Alinear): Command => {
  const texto = cambiarParrafos((a, t) => {
    const propio = vistaDe({ ...a, alinear: null }, ajustes!, t.enTabla).alinear
    return { alinear: como === propio ? null : como }
  })
  let ajustes: Ajustes | undefined
  return (state, dispatch, view) => {
    ajustes = ajustesDe(state.doc)
    const { selection } = state
    if (selection instanceof NodeSelection && selection.node.type === N.figura) {
      dispatch?.(
        ajustarFigura(state.tr, selection.from, { alinear: como === 'justify' ? 'center' : como, x: null }),
      )
      return true
    }
    return texto(state, dispatch, view)
  }
}

export const ponerLista =
  (tipo: Lista): Command =>
  (state, dispatch, view) => {
    // El título de una imagen o de una tabla ya lleva su número
    const todos = parrafos(state).filter((t) => !t.node.attrs.de)
    const quitar = todos.length > 0 && todos.every((t) => t.node.attrs.lista === tipo)
    return cambiarParrafos((a) =>
      a.de
        ? undefined
        : quitar
          ? { lista: null, nivel: 0, izq: null, primera: null }
          : { lista: tipo, izq: null, primera: null, estilo: a.estilo.startsWith('t') ? 'normal' : a.estilo },
    )(state, dispatch, view)
  }

/** Mueve la sangría izquierda; en una lista, cambia de nivel. */
export const sangrar =
  (sentido: 1 | -1): Command =>
  (state, dispatch, view) => {
    const ajustes = ajustesDe(state.doc)
    const tope = anchoUtil(state.doc) - 72
    return cambiarParrafos((a, t) => {
      if (a.lista) return { nivel: Math.max(0, Math.min(5, a.nivel + sentido)) }
      const v = vistaDe(a, ajustes, t.enTabla)
      const izq = Math.max(0, Math.min(tope, Math.round((v.izq + sentido * SANGRIA) * 100) / 100))
      return { izq: izq === vistaDe({ ...a, izq: null }, ajustes, t.enTabla).izq ? null : izq }
    })(state, dispatch, view)
  }

export const ponerMedida = (
  x: Partial<Pick<AtributosParrafo, 'izq' | 'der' | 'primera' | 'antes' | 'despues' | 'inter'>>,
) => cambiarParrafos(() => x)

// ---------- Letra ----------
const tieneMarca = (marcas: readonly Mark[], tipo: MarkType, de?: string) =>
  marcas.some((m) => m.type === tipo && (de === undefined || m.attrs.de === de))

function tramos(state: EditorState) {
  const lista: {
    desde: number
    hasta: number
    marcas: readonly Mark[]
    estiloNegrita: boolean
    estiloCursiva: boolean
    cita: boolean
  }[] = []
  const ajustes = ajustesDe(state.doc)
  for (const { $from, $to } of state.selection.ranges)
    state.doc.nodesBetween($from.pos, $to.pos, (node, pos, padre) => {
      const cita = node.type === N.cita
      if (!(node.isText || cita) || !padre) return true
      const e = estiloDe(ajustes.formato, padre.attrs.estilo)
      lista.push({
        desde: Math.max(pos, $from.pos),
        hasta: Math.min(pos + node.nodeSize, $to.pos),
        marcas: node.marks,
        estiloNegrita: e.negrita,
        estiloCursiva: e.cursiva,
        cita,
      })
      return false
    })
  return lista
}
function marcasAqui(state: EditorState) {
  const { $from } = state.selection
  const e = estiloDe(ajustesDe(state.doc).formato, $from.parent.attrs.estilo ?? 'normal')
  return { marcas: state.storedMarks ?? $from.marks(), estiloNegrita: e.negrita, estiloCursiva: e.cursiva }
}
type Peso = 'negrita' | 'cursiva'
const activa = (t: { marcas: readonly Mark[]; estiloNegrita: boolean; estiloCursiva: boolean }, cual: Peso) =>
  tieneMarca(t.marcas, M[cual]) ||
  ((cual === 'negrita' ? t.estiloNegrita : t.estiloCursiva) && !tieneMarca(t.marcas, M.recta, cual))

/** Negrita o cursiva, contando la que ya trae el estilo: en un título, la quita de verdad. */
export const alternarPeso =
  (cual: Peso): Command =>
  (state, dispatch) => {
    const recta = M.recta.create({ de: cual })
    const { selection } = state
    if (selection.empty) {
      if (!selection.$from.parent.inlineContent) return false
      const t = marcasAqui(state)
      const tr = state.tr
      const propia = cual === 'negrita' ? t.estiloNegrita : t.estiloCursiva
      if (activa(t, cual)) {
        tr.removeStoredMark(M[cual])
        if (propia) tr.addStoredMark(recta)
      } else {
        tr.removeStoredMark(recta)
        if (!propia) tr.addStoredMark(M[cual].create())
      }
      dispatch?.(tr)
      return true
    }
    const lista = tramos(state)
    if (!lista.length) return false
    const quitar = lista.every((t) => activa(t, cual))
    const tr = state.tr
    for (const t of lista) {
      const propia = cual === 'negrita' ? t.estiloNegrita : t.estiloCursiva
      tr.removeMark(t.desde, t.hasta, M[cual]).removeMark(t.desde, t.hasta, recta)
      if (quitar && propia) tr.addMark(t.desde, t.hasta, recta)
      if (!quitar && !propia) tr.addMark(t.desde, t.hasta, M[cual].create())
    }
    dispatch?.(tr.scrollIntoView())
    return true
  }

export const alternar =
  (tipo: MarkType): Command =>
  (state, dispatch) => {
    if (state.selection.empty) {
      if (!state.selection.$from.parent.inlineContent) return false
      const hay = tieneMarca(marcasAqui(state).marcas, tipo)
      dispatch?.(hay ? state.tr.removeStoredMark(tipo) : state.tr.addStoredMark(tipo.create()))
      return true
    }
    const lista = tramos(state)
    if (!lista.length) return false
    const quitar = lista.every((t) => tieneMarca(t.marcas, tipo))
    const tr = state.tr
    for (const t of lista)
      if (quitar) tr.removeMark(t.desde, t.hasta, tipo)
      else tr.addMark(t.desde, t.hasta, tipo.create())
    dispatch?.(tr.scrollIntoView())
    return true
  }

/** Pone una letra, un tamaño o un color; con `undefined` vuelve al del estilo. */
export const ponerMarca =
  (tipo: MarkType, attrs?: Attrs): Command =>
  (state, dispatch) => {
    const tr = state.tr
    if (state.selection.empty) {
      if (!state.selection.$from.parent.inlineContent) return false
      if (attrs) tr.addStoredMark(tipo.create(attrs))
      else tr.removeStoredMark(tipo)
    } else
      for (const t of tramos(state)) {
        tr.removeMark(t.desde, t.hasta, tipo)
        if (attrs) tr.addMark(t.desde, t.hasta, tipo.create(attrs))
      }
    dispatch?.(tr)
    return true
  }

/** Deja el texto elegido como lo pide su estilo. */
export const limpiar: Command = (state, dispatch) => {
  const tr = state.tr
  for (const { $from, $to } of state.selection.ranges) tr.removeMark($from.pos, $to.pos)
  for (const { node, pos } of parrafos(state))
    if (Object.keys(SIN_MANO).some((k) => node.attrs[k] !== null))
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...SIN_MANO })
  tr.setStoredMarks([])
  dispatch?.(tr)
  return true
}

const TAMANOS = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72]
export const cambiarTamano =
  (sentido: 1 | -1): Command =>
  (state, dispatch, view) => {
    const ahora = leer(state).tam
    const otro = sentido > 0 ? TAMANOS.find((t) => t > ahora) : TAMANOS.findLast((t) => t < ahora)
    return otro ? ponerMarca(M.tamano, { pt: otro })(state, dispatch, view) : false
  }

export const cambiarMayusculas: Command = (state, dispatch) => {
  const lista = tramos(state).filter((t) => !t.cita)
  if (state.selection.empty || !lista.length) return false
  const todo = lista.map((t) => state.doc.textBetween(t.desde, t.hasta)).join('')
  if (todo.toLocaleUpperCase('es') === todo.toLocaleLowerCase('es')) return false
  const arriba = todo !== todo.toLocaleUpperCase('es')
  const tr = state.tr
  const { from, to } = state.selection
  // De atrás hacia adelante, por si una letra cambia de largo
  for (const t of lista.reverse()) {
    const s = state.doc.textBetween(t.desde, t.hasta)
    tr.replaceWith(
      t.desde,
      t.hasta,
      esquema.text(arriba ? s.toLocaleUpperCase('es') : s.toLocaleLowerCase('es'), t.marcas),
    )
  }
  if (tr.doc.content.size === state.doc.content.size) tr.setSelection(TextSelection.create(tr.doc, from, to))
  dispatch?.(tr)
  return true
}

// ---------- Bloques ----------
/** Qué bloque de la hoja tiene el cursor o está elegido. */
const lugarEnLaHoja = ({ selection }: EditorState) =>
  selection instanceof NodeSelection ? selection.$from.index(0) : selection.$to.index(0)
/** Posición donde entra un bloque nuevo: en lugar del párrafo vacío, o después del actual. */
function lugar(state: EditorState): [number, number] {
  const { selection } = state
  // Una imagen o una tabla no se separa de su título: lo nuevo entra después de los dos
  const junto = finDelConjunto(state.doc, lugarEnLaHoja(state))
  if (junto != null) return [junto, junto]
  if (selection instanceof NodeSelection && selection.node.isBlock) return [selection.to, selection.to]
  const $p = selection.$to
  const bloque = $p.node(1)
  if (!bloque) return [state.doc.content.size, state.doc.content.size]
  const vacio = bloque.type === N.parrafo && !bloque.content.size && !bloque.attrs.lista
  return vacio ? [$p.before(1), $p.after(1)] : [$p.after(1), $p.after(1)]
}
function insertar(
  state: EditorState,
  dispatch: ((tr: Transaction) => void) | undefined,
  nodos: Node[],
  enfocar: number,
) {
  const [desde, hasta] = lugar(state)
  const viejo = hasta > desde ? state.doc.nodeAt(desde) : undefined
  // Un paso aparte: deshacer quita solo lo que se puso, no lo que se acababa de escribir
  const tr = closeHistory(state.tr)
  // Se conserva el salto de hoja que tenía el párrafo reemplazado
  if (viejo?.attrs.salto)
    nodos = nodos.map((n, i) => (i ? n : n.type.create({ ...n.attrs, salto: true }, n.content)))
  const alFinal = hasta === state.doc.content.size
  if (alFinal && nodos.at(-1)!.type !== N.parrafo) nodos = [...nodos, N.parrafo.create()]
  tr.replaceWith(desde, hasta, Fragment.from(nodos))
  let pos = desde
  for (let i = 0; i < enfocar; i++) pos += nodos[i].nodeSize
  tr.setSelection(Selection.near(tr.doc.resolve(pos + 1)))
  dispatch?.(tr.scrollIntoView())
  return true
}

const leyenda = (de: 'figura' | 'tabla') => N.parrafo.create({ estilo: 'leyenda', de, guia: PISTAS[de] })
const nota = () => N.parrafo.create({ estilo: 'nota', guia: PISTAS.nota })

export const insertarTabla =
  (filas: number, columnas: number): Command =>
  (state, dispatch) => {
    if (isInTable(state)) return false
    const rotulos = rotulosDe(ajustesDe(state.doc).formato)
    const apa = rotulos === 'apa'
    const fila = (tipo: typeof N.table_cell) =>
      N.table_row.create(
        null,
        Array.from({ length: columnas }, () => tipo.create(null, N.parrafo.create())),
      )
    const tabla = N.table.create({ lineas: rotulos === 'abajo' ? 'todas' : 'apa' }, [
      fila(N.table_header),
      ...Array.from({ length: filas - 1 }, () => fila(N.table_cell)),
    ])
    return insertar(state, dispatch, [leyenda('tabla'), tabla, ...(apa ? [nota()] : [])], 1)
  }

export type FotoNueva = { src: string; w: number; h: number; alt: string }
export const insertarFigura =
  (f: FotoNueva): Command =>
  (state, dispatch) => {
    const apa = rotulosDe(ajustesDe(state.doc).formato) === 'apa'
    const escala = Math.min(1, anchoUtil(state.doc) / f.w, (altoUtil(state.doc) * 0.55) / f.h)
    const alinear = apa ? 'left' : 'center'
    const figura = N.figura.create({ ...f, w: f.w * escala, h: f.h * escala, alinear })
    const titulo = leyenda('figura')
    // En APA el título va arriba de la figura y la nota abajo; en los demás, todo abajo
    const nodos = apa
      ? [titulo, figura, nota()]
      : [figura, titulo.type.create({ ...titulo.attrs, alinear: 'center' })]
    return insertar(state, dispatch, nodos, apa ? 0 : 1)
  }

export const INDICES: Record<IndiceDe, string> = {
  titulos: 'Índice',
  tablas: 'Índice de tablas',
  figuras: 'Índice de figuras',
}
/** El índice que todavía le sirve a este documento: primero el de títulos y después los de sus tablas y figuras. */
export function indiceQueFalta(doc: Node): IndiceDe | undefined {
  const hay = new Set<string>()
  const piezas = new Set<string>()
  doc.forEach((n) => {
    if (n.type === N.indice) hay.add(n.attrs.de)
    else if (n.attrs.estilo === 'leyenda' && n.attrs.de && n.content.size) piezas.add(n.attrs.de + 's')
  })
  if (!hay.has('titulos')) return 'titulos'
  return (['tablas', 'figuras'] as const).find((x) => piezas.has(x) && !hay.has(x))
}
/** Cambia lo que lista un índice, y con él su título si nadie lo escribió a su manera. */
export const cambiarIndice =
  (pos: number, de: IndiceDe): Command =>
  (state, dispatch) => {
    const n = state.doc.nodeAt(pos)
    if (n?.type !== N.indice || n.attrs.de === de) return false
    const tr = state.tr.setNodeAttribute(pos, 'de', de)
    const previo = state.doc.resolve(pos).nodeBefore
    if (previo?.type === N.parrafo && previo.textContent.trim() === INDICES[n.attrs.de as IndiceDe]) {
      const antes = pos - previo.nodeSize
      tr.setNodeAttribute(antes, 'guia', INDICES[de])
      tr.replaceWith(antes + 1, pos - 1, esquema.text(INDICES[de]))
      tr.setSelection(NodeSelection.create(tr.doc, tr.mapping.map(pos)))
    }
    dispatch?.(tr)
    return true
  }

export const insertarIndice: Command = (state, dispatch) => {
  const de = indiceQueFalta(state.doc)
  if (!de) return false
  const [desde] = lugar(state)
  const titulo = N.parrafo.create(
    { estilo: 'titulo', alinear: 'center', salto: desde > 0, guia: INDICES[de] },
    esquema.text(INDICES[de]),
  )
  const siguiente = state.doc.resolve(lugar(state)[1]).nodeAfter
  const tr = state.tr
  const [a, b] = lugar(state)
  const nodos = [titulo, N.indice.create({ de })]
  tr.replaceWith(a, b, nodos)
  // Lo que sigue empieza en su propia hoja
  const despues = a + nodos.reduce((s, n) => s + n.nodeSize, 0)
  if (siguiente && !siguiente.attrs.salto) tr.setNodeAttribute(despues, 'salto', true)
  else if (!siguiente) tr.insert(despues, N.parrafo.create({ salto: true }))
  tr.setSelection(Selection.near(tr.doc.resolve(despues + 1)))
  dispatch?.(tr.scrollIntoView())
  return true
}

/** Corta aquí y sigue en una hoja nueva. */
export const saltoDeHoja: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  const enFigura = state.selection instanceof NodeSelection && state.selection.node.type === N.figura
  const alFinDeRotulo =
    empty && $from.depth === 1 && esRotulo($from.parent) && $from.parentOffset === $from.parent.content.size
  const junto = enFigura || alFinDeRotulo ? finDelConjunto(state.doc, lugarEnLaHoja(state)) : undefined
  if (junto != null) {
    const tr = state.tr.insert(junto, N.parrafo.create({ salto: true }))
    dispatch?.(tr.setSelection(TextSelection.create(tr.doc, junto + 1)).scrollIntoView())
    return true
  }
  if ($from.depth !== 1 || $from.parent.type !== N.parrafo) return false
  const tr = state.tr
  if (!empty) tr.deleteSelection()
  const pos = tr.selection.from
  const $pos = tr.doc.resolve(pos)
  if ($pos.parentOffset === 0 && $pos.parent.content.size && !$pos.parent.attrs.salto) {
    // Al comienzo de un párrafo escrito, es ese párrafo el que pasa a la otra hoja
    if ($pos.before(1) === 0) return false
    tr.setNodeAttribute($pos.before(1), 'salto', true)
  } else {
    const alFinal = $pos.parentOffset === $pos.parent.content.size
    const a = $pos.parent.attrs as AtributosParrafo
    const e = estiloDe(ajustesDe(state.doc).formato, a.estilo)
    const attrs = alFinal
      ? { ...N.parrafo.create().attrs, estilo: e.sigue, salto: true }
      : { ...a, salto: true, guia: '', ref: null }
    tr.split(pos, 1, [{ type: N.parrafo, attrs }])
  }
  dispatch?.(tr.scrollIntoView())
  return true
}

// ---------- Teclas ----------
/** Pone el cursor en el renglón que empieza ahí si está vacío; si no, abre uno. */
function seguirEn(tr: Transaction, pos: number) {
  const n = tr.doc.nodeAt(pos)
  if (!(n?.type === N.parrafo && !n.content.size && !n.attrs.salto)) tr.insert(pos, N.parrafo.create())
  return tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView()
}
/** Desde el título de una imagen o de una tabla, Enter sigue con el trabajo sin meterse entre los dos. */
const enterEnRotulo: Command = (state, dispatch) => {
  const { selection, doc, tr } = state
  if (selection instanceof NodeSelection && selection.node.type === N.figura) {
    dispatch?.(seguirEn(tr, grupoDe(doc, selection.from).hasta))
    return true
  }
  const { $from, empty } = selection
  if (!empty || $from.depth !== 1 || !esRotulo($from.parent)) return false
  if ($from.parentOffset < $from.parent.content.size) return false
  const pos = $from.after()
  const sigue = doc.nodeAt(pos)
  if (sigue?.type === N.table && $from.parent.attrs.de === 'tabla')
    dispatch?.(tr.setSelection(Selection.near(doc.resolve(pos + 1))).scrollIntoView())
  else if (sigue?.type === N.figura && grupoDe(doc, pos).desde < pos)
    dispatch?.(seguirEn(tr, pos + sigue.nodeSize))
  else dispatch?.(seguirEn(tr, pos))
  return true
}

const enter: Command = (state, dispatch) => {
  const { $from, $to, empty } = state.selection
  if (state.selection instanceof NodeSelection) return false
  const parrafo = $from.parent
  if (parrafo.type !== N.parrafo || !$from.sameParent($to)) {
    if (!empty && parrafo.type === N.parrafo && $to.parent.type === N.parrafo) {
      const tr = state.tr.deleteSelection()
      if (dispatch) dispatch(tr.split(tr.selection.from).scrollIntoView())
      return true
    }
    return false
  }
  const a = parrafo.attrs as AtributosParrafo
  // Enter en una viñeta vacía: sube un nivel y al final sale de la lista
  if (a.lista && !parrafo.content.size) {
    const x = a.nivel ? { ...a, nivel: a.nivel - 1 } : { ...a, lista: null, nivel: 0, guia: '' }
    dispatch?.(state.tr.setNodeMarkup($from.before(), undefined, x).scrollIntoView())
    return true
  }
  const tr = state.tr
  if (!empty) tr.deleteSelection()
  const pos = tr.selection.from
  const $pos = tr.doc.resolve(pos)
  const e = estiloDe(ajustesDe(state.doc).formato, a.estilo)
  const alFinal = $pos.parentOffset === $pos.parent.content.size
  const alInicio = $pos.parentOffset === 0 && !alFinal
  // Terminado un título o un dato, Enter sigue en la próxima parte por completar en vez de abrir otro renglón
  const $fin = tr.doc.resolve($pos.after())
  const proxima = $fin.nodeAfter
  if (
    empty &&
    alFinal &&
    parrafo.content.size &&
    !a.lista &&
    (e.sigue !== a.estilo || a.estilo === 'portada' || a.estilo === 'dato') &&
    proxima?.type === N.parrafo &&
    !proxima.attrs.salto &&
    // Después de una pregunta va su respuesta, no la pregunta siguiente
    !(a.estilo === 'pregunta' && proxima.attrs.estilo === 'pregunta') &&
    faltaTexto(proxima)
  ) {
    dispatch?.(
      tr.setSelection(TextSelection.create(tr.doc, $fin.pos + 1 + proxima.content.size)).scrollIntoView(),
    )
    return true
  }
  const siguiente: AtributosParrafo = { ...a, salto: false, guia: '', de: null, ref: null }
  if (alFinal && e.sigue !== a.estilo && !a.lista) Object.assign(siguiente, SIN_MANO, { estilo: e.sigue })
  if (!canSplit(tr.doc, pos, 1, [{ type: N.parrafo, attrs: siguiente }])) return false
  const guardadas = state.storedMarks ?? (alFinal ? $from.marks() : null)
  if (alInicio) {
    // Enter antes de la primera letra: baja el texto tal como es y deja un renglón vacío arriba
    tr.split(pos, 1, [{ type: N.parrafo, attrs: { ...a, salto: false } }])
    tr.setNodeMarkup($pos.before(), undefined, { ...a, guia: '', de: null, ref: null })
  } else tr.split(pos, 1, [{ type: N.parrafo, attrs: siguiente }])
  if (guardadas && siguiente.estilo === a.estilo) tr.ensureMarks(guardadas)
  dispatch?.(tr.scrollIntoView())
  return true
}

/** Con el cursor al lado de una cita, se borra entera. */
const borrarCitaAl =
  (lado: -1 | 1): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection
    const vecino = empty && (lado < 0 ? $from.nodeBefore : $from.nodeAfter)
    if (!vecino || vecino.type !== N.cita) return false
    dispatch?.(state.tr.delete($from.pos + Math.min(0, lado), $from.pos + Math.max(0, lado)).scrollIntoView())
    return true
  }
/** Dos referencias automáticas no se pueden pegar una a la otra: el cursor pasa a la vecina. */
const entreReferencias =
  (lado: -1 | 1): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection
    const alBorde = $from.parentOffset === (lado < 0 ? 0 : $from.parent.content.size)
    if (!empty || $from.depth !== 1 || !alBorde || !$from.parent.content.size) return false
    const borde = lado < 0 ? $from.before() : $from.after()
    const otra = lado < 0 ? state.doc.resolve(borde).nodeBefore : state.doc.resolve(borde).nodeAfter
    if (!otra?.content.size || otra.attrs.estilo !== 'referencia') return false
    if (!otra.attrs.ref && !$from.parent.attrs.ref) return false
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, borde + lado)).scrollIntoView())
    return true
  }

/** Quita el renglón vacío donde está el cursor, que pasa al vecino de ese lado. */
function quitarRenglon(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, lado: -1 | 1) {
  const { $from } = state.selection
  const [desde, hasta] = [$from.before(), $from.after()]
  const antes = state.doc.resolve(desde).nodeBefore
  const despues = state.doc.resolve(hasta).nodeAfter
  const a = $from.parent.attrs as AtributosParrafo
  const tr = state.tr
  if (!antes && !despues) {
    // Es lo único que hay: queda un renglón normal, sin el estilo que tenía
    const guia = a.estilo === 'normal' ? a.guia : ''
    const limpio = N.parrafo.create({ guia })
    if ($from.parent.eq(limpio)) return false
    tr.setNodeMarkup(desde, undefined, limpio.attrs)
  } else {
    tr.delete(desde, hasta)
    // Lo que venía después sigue empezando en su propia hoja
    if (a.salto && antes && despues) tr.setNodeAttribute(desde, 'salto', true)
    const arriba = lado < 0 ? !!antes : !despues
    const vecino = arriba ? antes! : despues!
    const pos = arriba ? desde - vecino.nodeSize : desde
    tr.setSelection(
      vecino.isAtom || (vecino.type === N.table && arriba)
        ? NodeSelection.create(tr.doc, pos)
        : Selection.near(tr.doc.resolve(arriba ? desde - 1 : desde + 1), arriba ? -1 : 1),
    )
  }
  dispatch?.(tr.scrollIntoView())
  return true
}
/** El párrafo vacío donde está el cursor, si no está en una tabla. */
const renglonVacio = ({ selection: { $from, empty } }: EditorState) =>
  empty && $from.depth === 1 && $from.parent.type === N.parrafo && !$from.parent.content.size
    ? $from.parent
    : undefined

/** Se deshace sola, sin arrastrar lo que se hizo un momento antes. */
const aparte =
  (c: Command): Command =>
  (state, dispatch, view) =>
    c(state, dispatch && ((tr) => dispatch(closeHistory(tr))), view)
export const borrarTabla = aparte(deleteTable)
/** Borra la imagen o el índice que está elegido. */
export const borrarPieza: Command = (state, dispatch) =>
  state.selection instanceof NodeSelection && aparte(deleteSelection)(state, dispatch)

/** Con la tabla entera elegida, Retroceso la quita y Suprimir solo vacía sus celdas, como en Word. */
const borrarTablaEntera: Command = (state, dispatch) =>
  state.selection instanceof CellSelection &&
  state.selection.isRowSelection() &&
  state.selection.isColSelection() &&
  borrarTabla(state, dispatch)

const borrarAdelante: Command = (state, dispatch) => {
  const vacio = renglonVacio(state)
  const sigue = vacio && state.doc.resolve(state.selection.$from.after()).nodeAfter
  if (!vacio || !(sigue || vacio.attrs.guia || esRotulo(vacio))) return false
  return quitarRenglon(state, dispatch, 1)
}

const borrarAtras: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  if (!empty || $from.parentOffset || $from.parent.type !== N.parrafo) return false
  const a = $from.parent.attrs as AtributosParrafo
  const pos = $from.before()
  const poner = (x: Partial<AtributosParrafo>) => {
    dispatch?.(state.tr.setNodeMarkup(pos, undefined, { ...a, ...x }).scrollIntoView())
    return true
  }
  const vacio = renglonVacio(state)
  if (esRotulo(vacio)) return quitarRenglon(state, dispatch, -1)
  // Primero se quita lo que lo hace especial y después se une con el de arriba
  if (a.lista) return poner(a.nivel ? { nivel: a.nivel - 1 } : { lista: null })
  if (a.izq || (a.primera ?? 0) > 0) return poner({ izq: null, primera: null })
  if (a.salto && $from.depth === 1) return poner({ salto: false })
  const previo = state.doc.resolve(pos).nodeBefore
  if (previo?.type === N.parrafo && !previo.content.size && $from.depth === 1) {
    // El renglón vacío de arriba se borra y este conserva su apariencia
    const tr = state.tr.delete(pos - previo.nodeSize, pos)
    if (previo.attrs.salto) tr.setNodeAttribute(pos - previo.nodeSize, 'salto', true)
    dispatch?.(tr.scrollIntoView())
    return true
  }
  const sigue = vacio && state.doc.resolve($from.after()).nodeAfter
  // La primera parte de la hoja también se puede quitar: si no hay otra, vuelve a ser un renglón normal
  if (vacio && !previo && (a.guia || !sigue)) return quitarRenglon(state, dispatch, -1)
  // Debajo de una imagen o de una tabla se va el renglón vacío y ella queda elegida
  if (previo && previo.type !== N.parrafo && sigue?.type === N.parrafo)
    return quitarRenglon(state, dispatch, -1)
  if (previo && previo.type !== N.parrafo) {
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, pos - previo.nodeSize)).scrollIntoView())
    return true
  }
  return false
}

const tab =
  (sentido: 1 | -1): Command =>
  (state, dispatch, view) => {
    if (isInTable(state)) {
      if (goToNextCell(sentido)(state, dispatch, view)) return true
      if (sentido < 0) return true
      // En la última celda, Tab añade una fila
      const rect = selectedRect(state)
      return agregarFila(rect.bottom)(
        state,
        dispatch &&
          ((tr) => {
            const pos =
              rect.tableStart +
              TableMap.get(tr.doc.nodeAt(rect.tableStart - 1)!).positionAt(
                rect.bottom,
                0,
                tr.doc.nodeAt(rect.tableStart - 1)!,
              )
            dispatch(tr.setSelection(Selection.near(tr.doc.resolve(pos + 1))).scrollIntoView())
          }),
      )
    }
    const { $from, $to, empty } = state.selection
    // Con todo elegido se mueven todos los párrafos; con una imagen, Tab sigue de largo
    if ($from.parent.type !== N.parrafo)
      return parrafos(state).length > 0 && (sangrar(sentido)(state, dispatch, view) || true)
    const a = $from.parent.attrs as AtributosParrafo
    const entero = !$from.sameParent($to) || (!empty && $from.parentOffset === 0)
    if (a.lista || entero || (sentido < 0 && !$from.parentOffset))
      return sangrar(sentido)(state, dispatch, view) || true
    if (sentido < 0) return true
    dispatch?.(state.tr.insertText('\t').scrollIntoView())
    return true
  }

export const agregarFila =
  (n: number): Command =>
  (state, dispatch) => {
    const rect = selectedRect(state)
    const tabla = rect.table
    const modelo = tabla.child(Math.min(tabla.childCount - 1, Math.max(0, n - 1)))
    const celdas: Node[] = []
    const columnas = rect.map.width
    for (let c = 0; c < columnas; c++) celdas.push(N.table_cell.create(null, N.parrafo.create()))
    if (modelo.childCount !== columnas) return false
    let pos = rect.tableStart
    for (let i = 0; i < n; i++) pos += tabla.child(i).nodeSize
    dispatch?.(state.tr.insert(pos, N.table_row.create(null, celdas)))
    return true
  }

const renglon: Command = (state, dispatch) => {
  if (!state.selection.$from.parent.inlineContent) return false
  dispatch?.(state.tr.replaceSelectionWith(N.renglon.create(), true).scrollIntoView())
  return true
}

/** Ctrl+Inicio llega siempre arriba, aunque la hoja empiece con una imagen o una tabla. */
const alInicio: Command = (state, dispatch) => {
  const $inicio = state.doc.resolve(0)
  const a = state.doc.firstChild!.type === N.parrafo ? Selection.near($inicio) : new GapCursor($inicio)
  dispatch?.(state.tr.setSelection(a).scrollIntoView())
  return true
}
/** Subir desde el título de la imagen o la tabla con que empieza la hoja abre un renglón encima. */
const abrirArriba: Command = (state, dispatch, view) => {
  const { $from, empty } = state.selection
  if (!empty || $from.depth !== 1 || $from.before() > 0 || !esRotulo($from.parent)) return false
  if (view && !view.endOfTextblock('up')) return false
  dispatch?.(seguirEn(state.tr.insert(0, N.parrafo.create()), 0))
  return true
}

const todo: Command = (state, dispatch) => {
  dispatch?.(state.tr.setSelection(new AllSelection(state.doc)))
  return true
}

export const TECLAS: Record<string, Command> = {
  ...baseKeymap,
  Enter: chainCommands(enterEnRotulo, enter, baseKeymap.Enter),
  'Shift-Enter': chainCommands(exitCode, renglon),
  'Mod-Enter': saltoDeHoja,
  Backspace: chainCommands(
    undoInputRule,
    borrarTablaEntera,
    borrarPieza,
    borrarCitaAl(-1),
    entreReferencias(-1),
    borrarAtras,
    baseKeymap.Backspace,
  ),
  'Mod-Backspace': chainCommands(borrarCitaAl(-1), entreReferencias(-1), baseKeymap['Mod-Backspace']),
  Delete: chainCommands(borrarPieza, borrarCitaAl(1), entreReferencias(1), borrarAdelante, baseKeymap.Delete),
  'Mod-Delete': chainCommands(borrarCitaAl(1), entreReferencias(1), baseKeymap['Mod-Delete']),
  Tab: tab(1),
  'Shift-Tab': tab(-1),
  'Mod-z': undo,
  'Mod-y': redo,
  'Mod-Shift-z': redo,
  'Mod-a': todo,
  'Mod-Home': alInicio,
  ArrowUp: abrirArriba,
  // En español, Ctrl+N y Ctrl+K son negrita y cursiva en Word, pero el navegador se queda con Ctrl+N
  'Mod-b': alternarPeso('negrita'),
  'Mod-i': alternarPeso('cursiva'),
  'Mod-u': alternar(M.subrayado),
  'Mod-Shift-x': alternar(M.tachado),
  'Mod-.': alternar(M.sup),
  'Mod-,': alternar(M.sub),
  // En los teclados en español la barra invertida pide AltGr
  'Mod-Space': limpiar,
  'Mod-\\': limpiar,
  'Shift-F3': cambiarMayusculas,
}
/** Atajos que van por la tecla y no por su letra: cada teclado escribe algo distinto con Mayús o con Alt. */
const POR_TECLA: Record<string, Command> = {
  'Alt+Digit0': ponerEstilo('normal'),
  'Alt+Digit1': ponerEstilo('t1'),
  'Alt+Digit2': ponerEstilo('t2'),
  'Alt+Digit3': ponerEstilo('t3'),
  'Shift+KeyL': alinear('left'),
  'Shift+KeyE': alinear('center'),
  'Shift+KeyR': alinear('right'),
  'Shift+KeyJ': alinear('justify'),
  'Shift+Digit7': ponerLista('numero'),
  'Shift+Digit8': ponerLista('vineta'),
  'Shift+Comma': cambiarTamano(-1),
  'Shift+Period': cambiarTamano(1),
}
export function porTecla(e: KeyboardEvent): Command | undefined {
  if (!(e.ctrlKey || e.metaKey) || e.altKey === e.shiftKey) return
  return POR_TECLA[(e.altKey ? 'Alt+' : 'Shift+') + e.code]
}

// ---------- Mientras se escribe ----------
const alEmpezar = (re: RegExp, cambio: (m: RegExpMatchArray) => Partial<AtributosParrafo>) =>
  new InputRule(re, (state, m, desde, hasta) => {
    const $d = state.doc.resolve(desde)
    const a = $d.parent.attrs as AtributosParrafo
    if ($d.parent.type !== N.parrafo || a.lista || a.estilo !== 'normal') return null
    return state.tr.delete(desde, hasta).setNodeMarkup($d.before(), undefined, { ...a, ...cambio(m) })
  })
/** En una entrevista, el renglón que empieza con “¿” es una pregunta, salvo que esté respondiendo a otra. */
const preguntar = new InputRule(/^¿$/, (state, _, desde, hasta) => {
  const $d = state.doc.resolve(desde)
  const a = $d.parent.attrs as AtributosParrafo
  if (state.doc.attrs.formato !== 'entrevista' || $d.depth !== 1 || a.lista || a.estilo !== 'normal')
    return null
  if (state.doc.resolve($d.before()).nodeBefore?.attrs.estilo === 'pregunta') return null
  const tr = state.tr
  // Si la que sigue en la plantilla está vacía, se escribe en ella
  const sigue = state.doc.resolve($d.after()).nodeAfter
  if (sigue?.attrs.estilo === 'pregunta' && !sigue.content.size) {
    tr.insertText('¿', $d.after() + 1).delete($d.before(), $d.after())
    return tr.setSelection(TextSelection.create(tr.doc, $d.before() + 2))
  }
  return tr
    .insertText('¿', desde, hasta)
    .setNodeMarkup($d.before(), undefined, { ...a, estilo: 'pregunta', guia: '' })
})
export const reglas = () =>
  inputRules({
    rules: [
      preguntar,
      alEmpezar(/^[-*•]\s$/, () => ({ lista: 'vineta' })),
      alEmpezar(/^1[.)]\s$/, () => ({ lista: 'numero' })),
      alEmpezar(/^a\)\s$/, () => ({ lista: 'letra' })),
      alEmpezar(/^(#{1,3})\s$/, (m) => ({ estilo: ('t' + m[1].length) as EstiloId })),
      ellipsis,
      new InputRule(/--$/, '—'),
      new InputRule(/(?:^|[\s([{¿¡—])(")$/, '“'),
      new InputRule(/"$/, '”'),
    ],
  })

// ---------- Tablas ----------
/** Columna nueva a la derecha: toma la mitad del ancho de la actual. */
export function repartirAnchos(tabla: Node, accion: 'mas' | 'menos', col: number): number[] {
  const a = anchosDe(tabla)
  if (accion === 'mas') {
    const nueva = 1 / (a.length + 1)
    const resto = a.map((x) => x * (1 - nueva))
    return [...resto.slice(0, col), nueva, ...resto.slice(col)]
  }
  const queda = a.filter((_, i) => i !== col)
  const total = queda.reduce((s, x) => s + x, 0) || 1
  return queda.map((x) => x / total)
}
/** Ejecuta una acción de la librería de tablas y, en el mismo paso, acomoda los anchos. */
export const conAnchos =
  (accion: Command, cual: 'mas' | 'menos', lado: 'left' | 'right'): Command =>
  (state, dispatch) => {
    if (!isInTable(state)) return false
    const rect = selectedRect(state)
    const anchos = repartirAnchos(rect.table, cual, cual === 'menos' ? rect.left : rect[lado])
    return accion(
      state,
      dispatch &&
        ((tr) => {
          const pos = tr.mapping.map(rect.tableStart - 1, -1)
          const tabla = tr.doc.nodeAt(pos)
          if (tabla?.type === N.table && rect.right - rect.left === 1)
            tr.setNodeAttribute(pos, 'anchos', anchos)
          dispatch(tr)
        }),
    )
  }
export const ponerEnTabla =
  (attr: 'lineas', valor: string): Command =>
  (state, dispatch) => {
    if (!isInTable(state)) return false
    dispatch?.(state.tr.setNodeAttribute(selectedRect(state).tableStart - 1, attr, valor))
    return true
  }

// ---------- Ajustes de todo el documento ----------
export const ponerAjustes =
  (x: Partial<Ajustes>): Command =>
  (state, dispatch) => {
    const a = ajustesDe(state.doc)
    const tr = state.tr
    for (const [k, v] of Object.entries(x))
      if (JSON.stringify(a[k as keyof Ajustes]) !== JSON.stringify(v)) tr.setDocAttribute(k, v)
    if (!tr.docChanged) return false
    // Con otro papel u otros márgenes, las imágenes que ya no entran se achican solas
    const { doc } = tr
    const [ancho, alto] = [anchoUtil(doc), altoUtil(doc) - 24]
    doc.forEach((node, pos) => {
      if (node.type !== N.figura) return
      const { w, h } = node.attrs
      const escala = Math.min(1, ancho / w, alto / h)
      const x = node.attrs.x == null ? null : Math.max(0, Math.min(node.attrs.x, ancho - w * escala))
      if (escala < 1 || x !== node.attrs.x) ajustarFigura(tr, pos, { w: w * escala, h: h * escala, x })
    })
    dispatch?.(tr)
    return true
  }

// ---------- Lo que muestra la barra ----------
export type Lectura = {
  estilo: EstiloId | ''
  alinear: Alinear | ''
  lista: Lista | null
  letra: string
  tam: number
  negrita: boolean
  cursiva: boolean
  subrayado: boolean
  tachado: boolean
  sup: boolean
  sub: boolean
  color: string
  resaltado: string
  izq: number
  der: number
  primera: number
  inter: number
  antes: number
  despues: number
  enTabla: boolean
  figura?: AtributosFigura & { pos: number }
  cita?: AtributosCita & { pos: number }
  indice?: { de: IndiceDe; pos: number }
  puedeDeshacer: boolean
  puedeRehacer: boolean
}
export function leer(state: EditorState): Lectura {
  const ajustes = ajustesDe(state.doc)
  const { selection } = state
  const tocados = parrafos(state)
  const vistas = tocados.map((t) => vistaDe(t.node.attrs as AtributosParrafo, ajustes, t.enTabla))
  const v = vistas[0] ?? vistaDe(N.parrafo.create().attrs as AtributosParrafo, ajustes)
  const igual = <T>(xs: T[]) => (xs.every((x) => x === xs[0]) ? xs[0] : undefined)
  const partes = selection.empty ? [marcasAqui(state)] : tramos(state)
  const base = partes.length ? partes : [marcasAqui(state)]
  const attr = (tipo: MarkType, k: string) => base[0].marcas.find((m) => m.type === tipo)?.attrs[k]
  return {
    estilo: igual(tocados.map((t) => t.node.attrs.estilo as EstiloId)) ?? '',
    alinear: igual(vistas.map((x) => x.alinear)) ?? '',
    lista: igual(tocados.map((t) => t.node.attrs.lista as Lista | null)) ?? null,
    letra: attr(M.letra, 'familia') ?? v.letra,
    tam: attr(M.tamano, 'pt') ?? v.tam,
    negrita: base.every((t) => activa(t, 'negrita')),
    cursiva: base.every((t) => activa(t, 'cursiva')),
    subrayado: base.every((t) => tieneMarca(t.marcas, M.subrayado)),
    tachado: base.every((t) => tieneMarca(t.marcas, M.tachado)),
    sup: base.every((t) => tieneMarca(t.marcas, M.sup)),
    sub: base.every((t) => tieneMarca(t.marcas, M.sub)),
    color: attr(M.color, 'valor') ?? '',
    resaltado: attr(M.resaltado, 'valor') ?? '',
    izq: v.izq,
    der: v.der,
    primera: v.primera,
    inter: v.inter,
    antes: v.antes,
    despues: v.despues,
    enTabla: isInTable(state),
    figura:
      selection instanceof NodeSelection && selection.node.type === N.figura
        ? { ...(selection.node.attrs as AtributosFigura), pos: selection.from }
        : undefined,
    cita: citaElegida(state),
    indice:
      selection instanceof NodeSelection && selection.node.type === N.indice
        ? { de: selection.node.attrs.de, pos: selection.from }
        : undefined,
    puedeDeshacer: undo(state),
    puedeRehacer: redo(state),
  }
}
