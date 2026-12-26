// Citas automáticas: cada una sabe de qué fuente viene, y la lista de referencias se arma sola con las que
// de verdad se citan. Lo que se corrige a mano en la lista se respeta mientras no cambien sus datos.
import { closeHistory } from 'prosemirror-history'
import { Fragment, type Node } from 'prosemirror-model'
import {
  NodeSelection,
  Plugin,
  TextSelection,
  type Command,
  type EditorState,
  type Transaction,
} from 'prosemirror-state'
import type { Decoration, EditorView, NodeView } from 'prosemirror-view'
import {
  aTexto,
  comparar,
  contextoDe,
  fechaDe,
  type Contexto,
  type Item,
  type Modo,
  type Trozo,
  type Union,
} from './apa'
import { ajustesDe, esquema, esReferencia } from './esquema'
import { conNumeros, listaAparte, type Norma } from './formatos'
import { misFuentes, plano, type Fuente } from './fuentes'
import { citaDe, referenciaEn, rotuloDe, vaEnLista } from './normas'
import type { Corte } from './paginas'

const N = esquema.nodes
export type AtributosCita = { items: Item[]; modo: Modo; trozos: Trozo[] }
export const fuentesDe = (doc: Node) => doc.attrs.fuentes as Fuente[]
export const unionDe = (doc: Node) => doc.attrs.union as Union
export const normaDe = (doc: Node) => ajustesDe(doc).citas
export const citaElegida = (state: EditorState) =>
  state.selection instanceof NodeSelection && state.selection.node.type === N.cita
    ? { ...(state.selection.node.attrs as AtributosCita), pos: state.selection.from }
    : undefined

// ---------- Leer el documento ----------
type Hallada = { node: Node; pos: number }
type Resumen = {
  citas: Hallada[]
  refs: Hallada[]
  /** Lo escrito en la lista, en orden: de qué fuente sale, o nada si se escribió a mano. */
  lista: (string | null)[]
  /** Qué número tiene cada fuente en la lista. */
  numeros: Map<string, number>
}
const porBloque = new WeakMap<Node, Hallada[]>()
const resumenes = new WeakMap<Node, Resumen>()
/** Citas y referencias del documento. Cada párrafo se mira una sola vez mientras no cambie. */
export function resumir(doc: Node): Resumen {
  const hecho = resumenes.get(doc)
  if (hecho) return hecho
  const r: Resumen = { citas: [], refs: [], lista: [], numeros: new Map() }
  doc.forEach((b, pos) => {
    const id = b.attrs.ref as string | null
    if (id) r.refs.push({ node: b, pos })
    if (esReferencia(b)) {
      r.lista.push(id)
      if (id && !r.numeros.has(id)) r.numeros.set(id, r.lista.length)
    }
    if (b.isLeaf) return
    let suyas = porBloque.get(b)
    if (!suyas) {
      suyas = []
      b.descendants((n, p) => void (n.type === N.cita && suyas!.push({ node: n, pos: p })))
      porBloque.set(b, suyas)
    }
    for (const c of suyas) r.citas.push({ node: c.node, pos: pos + 1 + c.pos })
  })
  resumenes.set(doc, r)
  return r
}
const itemsDe = (c: Hallada) => c.node.attrs.items as Item[]
/** Cuántas veces se cita cada fuente. Salen en el orden en que aparecen en el texto. */
export function vecesCitada(doc: Node) {
  const n = new Map<string, number>()
  for (const c of resumir(doc).citas) for (const { id } of itemsDe(c)) n.set(id, (n.get(id) ?? 0) + 1)
  return n
}

type Calculo = {
  norma: Norma
  fuentes: Map<string, Fuente>
  contexto: Contexto
  /** Con números, en el orden en que se citan; en APA, el orden lo pone el alfabeto. */
  lista: Map<string, Trozo[]>
}
const calculos = new WeakMap<Node, Calculo>()
/** Qué debe decir la lista de referencias de este documento. */
export function calcular(doc: Node): Calculo {
  let c = calculos.get(doc)
  if (c) return c
  const norma = normaDe(doc)
  const citadas = vecesCitada(doc)
  const fuentes = new Map(fuentesDe(doc).map((f) => [f.id, f]))
  let enUso = fuentesDe(doc).filter((f) => citadas.has(f.id) || f.siempre)
  if (conNumeros(norma))
    enUso = [
      ...[...citadas.keys()].flatMap((id) => fuentes.get(id) ?? []),
      ...enUso.filter((f) => !citadas.has(f.id)),
    ]
  const contexto = contextoDe(conNumeros(norma) ? [] : enUso, unionDe(doc))
  c = {
    norma,
    fuentes,
    contexto,
    lista: new Map(
      enUso.filter((f) => vaEnLista(f, norma)).map((f) => [f.id, referenciaEn(norma, f, contexto)]),
    ),
  }
  calculos.set(doc, c)
  return c
}
/** ¿Cambió algo de lo que dependen las citas o la lista? */
function igual(a: Node, b: Node) {
  if (fuentesDe(a) !== fuentesDe(b) || unionDe(a) !== unionDe(b) || normaDe(a) !== normaDe(b)) return false
  const [x, y] = [resumir(a), resumir(b)]
  // Una referencia escrita a mano también mueve los números de las que siguen
  if (conNumeros(normaDe(a)) && x.lista.join() !== y.lista.join()) return false
  return (
    x.citas.length === y.citas.length &&
    x.refs.length === y.refs.length &&
    x.citas.every((c, i) => {
      const o = y.citas[i].node
      return c.node === o || (c.node.attrs.items === o.attrs.items && c.node.attrs.modo === o.attrs.modo)
    }) &&
    x.refs.every((r, i) => r.node.attrs.ref === y.refs[i].node.attrs.ref)
  )
}

// ---------- La lista de referencias ----------
const TITULO = /^(referencias|bibliografia|fuentes|lista de referencias|referencias bibliograficas)\b/
const ANEXOS = /^(anexos?|apendices?)\b/
export const PISTA_LISTA = 'Aquí aparecen solas las fuentes que cites'
const esEntrada = (n: Node) => n.type === N.parrafo && n.attrs.estilo === 'referencia'
const esPista = (n: Node) => esEntrada(n) && !n.content.size
const textoDe = (n: Node) => n.textContent
const parecido = (s: string) => plano(s).replace(/\s+/g, ' ').replace(/\.$/, '')
const contenido = (x: Trozo[]) =>
  Fragment.from(x.map((r) => esquema.text(r.t, r.i ? [esquema.marks.cursiva.create()] : [])))
const entrada = (id: string, x: Trozo[]) => N.parrafo.create({ estilo: 'referencia', ref: id }, contenido(x))
const con = (n: Node, attrs: object, dentro = n.content) => n.type.create({ ...n.attrs, ...attrs }, dentro)

/** Con números, la lista sigue el orden de las citas. Las escritas a mano no se mueven: conservan su número. */
function enTurno(puestas: Node[], nuevas: Node[], orden: string[]): Node[] {
  const lista = [...puestas]
  lista.splice(lista.findLastIndex((n) => n.content.size > 0) + 1, 0, ...nuevas)
  const suyas = (n: Node) => orden.indexOf(n.attrs.ref)
  const turno = lista.filter((n) => n.attrs.ref).sort((a, b) => suyas(a) - suyas(b))
  return lista.map((n, i) => {
    const x = n.attrs.ref ? turno.shift()! : n
    return x.attrs.salto && i ? con(x, { salto: false }) : x
  })
}

type Cambio = { de: number; a: number; nodos: Node[] }
function ponerLista(tr: Transaction, antes: Calculo) {
  const { norma, lista, fuentes, contexto } = calcular(tr.doc)
  const numerada = conNumeros(norma)
  const bloques: Hallada[] = []
  tr.doc.forEach((node, pos) => void bloques.push({ node, pos }))

  // La lista es el grupo de referencias seguidas que ya tiene alguna automática, o el que va bajo su título
  const grupos: [number, number][] = []
  bloques.forEach(({ node }, i) => {
    if (!esEntrada(node)) return
    if (grupos.length && grupos.at(-1)![1] === i) grupos.at(-1)![1]++
    else grupos.push([i, i + 1])
  })
  const nombre = (i: number) => plano(bloques[i]?.node.textContent ?? '')
  const zona =
    grupos.find(([a, b]) => bloques.slice(a, b).some((x) => x.node.attrs.ref)) ??
    grupos.findLast(([a]) => TITULO.test(nombre(a - 1))) ??
    grupos.at(-1)
  if (!zona && !lista.size) return

  const vistos = new Set<string>()
  const porColocar: Node[] = []
  /** Qué queda de un párrafo de la lista: igual, al día, suelto (ya no es automático) o nada. */
  const tratar = (node: Node, enLista: boolean): Node | null => {
    const id = node.attrs.ref as string | null
    if (!id) return node
    const nuevo = lista.get(id)
    const viejo = antes.lista.get(id)
    const texto = textoDe(node)
    if (vistos.has(id)) return enLista && nuevo && texto === aTexto(nuevo) ? null : con(node, { ref: null })
    // Ya no se cita: se va, salvo que la hayan corregido a mano
    if (!nuevo) return viejo && texto === aTexto(viejo) ? null : con(node, { ref: null })
    vistos.add(id)
    // Al pasar de APA a IEEE se escribe de nuevo, también lo corregido: era para el otro estilo
    const otra = antes.norma !== norma
    if (!otra && viejo && aTexto(viejo) === aTexto(nuevo)) return node
    const aMano = !otra && viejo && texto !== aTexto(viejo) && antes.fuentes.get(id) === fuentes.get(id)
    let dentro = contenido(nuevo)
    if (aMano) {
      // Solo cambió la letra del año (2020 a 2020a): se cambia eso y se respeta lo corregido
      const [f, g] = [antes, { contexto }].map(
        (c) => '(' + fechaDe(fuentes.get(id)!, c.contexto.letra.get(id)),
      )
      const i = texto.indexOf(f)
      if (f === g || i < 0) return node
      dentro = node.content
        .cut(0, i)
        .append(Fragment.from(esquema.text(g)))
        .append(node.content.cut(i + f.length))
    }
    const x = con(node, {}, dentro)
    // Con números no cambia de sitio por cambiar su texto: el orden lo ponen las citas
    if (!enLista || numerada) return x
    porColocar.push(x)
    return null
  }

  const cambios: Cambio[] = []
  const [z0, z1] = zona ?? [-1, -1]
  const viejos = zona ? bloques.slice(z0, z1).map((b) => b.node) : []
  let nuevos: Node[] = []
  bloques.forEach(({ node, pos }, i) => {
    if (i >= z0 && i < z1) {
      const x = tratar(node, true)
      if (x) nuevos.push(x)
    } else if (node.attrs.ref) {
      const x = tratar(node, false)
      if (x !== node) cambios.push({ de: pos, a: pos + node.nodeSize, nodos: x ? [x] : [] })
    }
  })
  for (const [id, x] of lista) {
    if (vistos.has(id)) continue
    // Si ya la habían escrito a mano, esa misma pasa a ser la automática
    const k = nuevos.findIndex(
      (n) => !n.attrs.ref && n.content.size && parecido(textoDe(n)) === parecido(aTexto(x)),
    )
    if (k >= 0) nuevos[k] = con(nuevos[k], { ref: id })
    else porColocar.push(entrada(id, x))
  }
  if (porColocar.length) nuevos = nuevos.filter((n) => !(esPista(n) && n.attrs.guia))
  if (numerada) nuevos = enTurno(nuevos, porColocar, [...lista.keys()])
  else
    for (const n of porColocar.sort((a, b) => comparar(textoDe(a), textoDe(b)))) {
      let k = nuevos.findIndex((o) => o.content.size && comparar(textoDe(o), textoDe(n)) > 0)
      if (k < 0) k = nuevos.findLastIndex((o) => o.content.size > 0) + 1
      nuevos.splice(k, 0, con(n, { salto: false }))
    }

  if (zona) {
    if (viejos[0].attrs.salto && nuevos.length && !nuevos[0].attrs.salto)
      nuevos[0] = con(nuevos[0], { salto: true })
    let de = bloques[z0].pos
    const a = bloques[z1 - 1].pos + viejos.at(-1)!.nodeSize
    if (!nuevos.length && viejos.some((n) => n.attrs.ref)) {
      const titulo = bloques[z0 - 1]
      // El título que se puso solo también se va solo
      if (titulo?.node.attrs.guia === 'Referencias' && tr.doc.childCount > z1 - z0 + 1) de = titulo.pos
      else
        nuevos = [N.parrafo.create({ estilo: 'referencia', guia: PISTA_LISTA, salto: viejos[0].attrs.salto })]
      cambios.push({ de, a, nodos: nuevos })
    } else {
      // Solo se toca lo que cambió, para no mover el cursor ni volver a medir toda la lista
      let i = 0
      while (i < viejos.length && i < nuevos.length && viejos[i] === nuevos[i]) i++
      let j = 0
      while (j < viejos.length - i && j < nuevos.length - i && viejos.at(-1 - j) === nuevos.at(-1 - j)) j++
      const suma = (l: Node[]) => l.reduce((s, n) => s + n.nodeSize, 0)
      if (i + j < Math.max(viejos.length, nuevos.length))
        cambios.push({
          de: de + suma(viejos.slice(0, i)),
          a: a - suma(viejos.slice(viejos.length - j)),
          nodos: nuevos.slice(i, nuevos.length - j),
        })
    }
  } else if (nuevos.length) {
    const t = bloques.findIndex(
      ({ node }, i) => /^t\d$|^titulo$/.test(node.attrs.estilo) && TITULO.test(nombre(i)),
    )
    if (t >= 0) {
      const { pos, node } = bloques[t]
      const sigue = bloques[t + 1]?.node
      const vacio =
        sigue?.type === N.parrafo && !sigue.content.size && !sigue.attrs.salto ? sigue.nodeSize : 0
      cambios.push({ de: pos + node.nodeSize, a: pos + node.nodeSize + vacio, nodos: nuevos })
    } else {
      const anexo = bloques.find(({ node }, i) => node.attrs.estilo === 't1' && ANEXOS.test(nombre(i)))
      const donde = anexo?.pos ?? tr.doc.content.size
      const titulo = N.parrafo.create(
        { estilo: 't1', guia: 'Referencias', salto: listaAparte(ajustesDe(tr.doc).formato) },
        esquema.text(norma === 'vancouver' ? 'Referencias bibliográficas' : 'Referencias'),
      )
      cambios.push({ de: donde, a: donde, nodos: [titulo, ...nuevos] })
    }
  }
  for (const c of cambios.sort((x, y) => y.de - x.de)) tr.replaceWith(c.de, c.a, c.nodos)
}

function sincronizar(viejo: EditorState, nuevo: EditorState, avisar: (texto: string) => void) {
  const { citas, refs } = resumir(nuevo.doc)
  if (igual(viejo.doc, nuevo.doc)) return null
  const tr = nuevo.tr
  // Lo pegado de otro trabajo trae la fuente desde “Mis fuentes”; si no está, queda como texto
  const tengo = new Set(fuentesDe(tr.doc).map((f) => f.id))
  const traidas: Fuente[] = []
  let mias: Fuente[] | undefined
  const conseguir = (id: string) => {
    if (tengo.has(id)) return true
    const f =
      fuentesDe(viejo.doc).find((x) => x.id === id) ?? (mias ??= misFuentes()).find((x) => x.id === id)
    if (!f) return false
    tengo.add(id)
    traidas.push({ ...f, siempre: false })
    return true
  }
  for (const { node, pos } of [...citas].reverse()) {
    const items = node.attrs.items as Item[]
    const sirven = items.filter((i) => conseguir(i.id))
    if (sirven.length === items.length && items.length) continue
    if (sirven.length) tr.setNodeAttribute(pos, 'items', sirven)
    else {
      const t = aTexto(node.attrs.trozos)
      tr.replaceWith(pos, pos + 1, t ? esquema.text(t, node.marks) : [])
    }
  }
  if (traidas.length) tr.setDocAttribute('fuentes', [...fuentesDe(tr.doc), ...traidas])

  const { norma, fuentes, contexto, lista } = calcular(tr.doc)
  const antes = calcular(viejo.doc)
  const quedan = new Set(refs.map((r) => r.node.attrs.ref))
  if (resumir(viejo.doc).refs.some(({ node: { attrs: a } }) => !quedan.has(a.ref) && lista.has(a.ref)))
    queueMicrotask(() => avisar('Sigue en la lista porque la citas en tu texto'))
  // Primero la lista: el número de cada cita es el lugar que le tocó a su fuente
  ponerLista(tr, antes)
  const { citas: puestas, numeros } = resumir(tr.doc)
  const presentadas = new Set<string>()
  for (const { node, pos } of puestas) {
    const { items, modo, trozos } = node.attrs as AtributosCita
    const x = citaDe(
      norma,
      items,
      modo,
      (id) => fuentes.get(id),
      contexto,
      (id) => numeros.get(id),
      presentadas,
    )
    if (JSON.stringify(x) !== JSON.stringify(trozos)) tr.setNodeAttribute(pos, 'trozos', x)
  }
  return tr.docChanged ? tr : null
}

/** Qué número tendría cada fuente si se citara así en ese lugar. Sirve para mostrarlo antes de ponerla. */
export function numerosCon(
  doc: Node,
  items: Item[],
  en: Rango,
  buscar: (id: string) => Fuente | undefined,
): Map<string, number> {
  const { citas, lista } = resumir(doc)
  const orden = new Set<string>()
  const sumar = (ids: string[]) => {
    for (const id of ids) {
      const f = buscar(id)
      if (f && vaEnLista(f, normaDe(doc))) orden.add(id)
    }
  }
  const suyos = items.map((i) => i.id)
  for (const c of citas) {
    if (c.pos >= en.desde) sumar(suyos)
    if (c.pos < en.desde || c.pos >= en.hasta) sumar(itemsDe(c).map((i) => i.id))
  }
  sumar(suyos)
  sumar(fuentesDe(doc).flatMap((f) => (f.siempre ? [f.id] : [])))
  const turno = [...orden]
  const numeros = new Map<string, number>()
  let n = 0
  for (const id of lista) {
    // Las escritas a mano no se mueven; una que ya no se cita deja su lugar
    if (id && !orden.has(id)) continue
    n++
    if (id) numeros.set(turno.shift()!, n)
  }
  for (const id of turno) numeros.set(id, ++n)
  return numeros
}

type Opciones = { avisar: (texto: string) => void; citar: () => void }
export const citas = ({ avisar, citar }: Opciones) =>
  new Plugin({
    // Deshacer vuelve a un momento en que todo ya estaba al día
    appendTransaction: (trs, viejo, nuevo) =>
      trs.some((t) => t.docChanged) && !trs.some((t) => t.getMeta('history$'))
        ? sincronizar(viejo, nuevo, avisar)
        : null,
    props: {
      // Con una cita elegida se sigue escribiendo después de ella: no se reemplaza sin querer
      handleTextInput(view, _, __, texto) {
        if (!citaElegida(view.state)) return false
        const { to } = view.state.selection
        view.dispatch(despuesDe(view.state).insertText(texto, to).scrollIntoView())
        return true
      },
      handleDOMEvents: {
        compositionstart(view) {
          if (citaElegida(view.state)) view.dispatch(despuesDe(view.state))
          return false
        },
      },
      handleKeyDown(view, e) {
        if (!citaElegida(view.state) || e.ctrlKey || e.metaKey || e.altKey) return false
        if (e.key === 'Enter') citar()
        else if (e.key === 'Escape') view.dispatch(despuesDe(view.state))
        else return false
        return true
      },
      handleDoubleClickOn(_, __, node) {
        if (node.type !== N.cita) return false
        citar()
        return true
      },
    },
  })
const despuesDe = (state: EditorState) =>
  state.tr.setSelection(TextSelection.create(state.doc, state.selection.to))

// ---------- Acciones ----------
const agregar = (tr: Transaction, nuevas: Fuente[]) => {
  if (!nuevas.length) return
  const lista = fuentesDe(tr.doc).map((f) => nuevas.find((n) => n.id === f.id) ?? f)
  tr.setDocAttribute('fuentes', [...lista, ...nuevas.filter((n) => !lista.some((f) => f.id === n.id))])
}
/** Guarda una fuente nueva o los cambios de una que ya estaba. */
export const guardarFuentes =
  (nuevas: Fuente[]): Command =>
  (state, dispatch) => {
    const tr = state.tr
    agregar(tr, nuevas)
    dispatch?.(tr)
    return true
  }
/** Quita la fuente del trabajo, con sus citas. */
export const quitarFuente =
  (id: string): Command =>
  (state, dispatch) => {
    const tr = state.tr
    for (const c of [...resumir(state.doc).citas].reverse()) {
      const items = itemsDe(c).filter((i) => i.id !== id)
      if (items.length === itemsDe(c).length) continue
      if (items.length) tr.setNodeAttribute(c.pos, 'items', items)
      else sacar(tr, c.pos)
    }
    tr.setDocAttribute(
      'fuentes',
      fuentesDe(tr.doc).filter((f) => f.id !== id),
    )
    dispatch?.(closeHistory(tr))
    return true
  }
export const ponerUnion =
  (union: Union): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setDocAttribute('union', union))
    return true
  }

/** La cita que hay en ese lugar, si todavía está: al deshacer, el documento puede haberse acortado. */
export const citaEn = (doc: Node, pos: number) => {
  const n = pos < doc.content.size ? doc.nodeAt(pos) : null
  return n?.type === N.cita ? (n.attrs as AtributosCita) : undefined
}
/** Borra una cita y el espacio que la separaba de lo anterior. */
function sacar(tr: Transaction, pos: number) {
  const $p = tr.doc.resolve(pos)
  const { parent, parentOffset: o } = $p
  const antes = parent.textBetween(Math.max(0, o - 1), o, '', '\ufffc')
  const sigue = parent.textBetween(o + 1, Math.min(parent.content.size, o + 2), '', '\ufffc')
  tr.delete(antes === ' ' && (!sigue || /[\s.,;:)?!”]/.test(sigue)) ? pos - 1 : pos, pos + 1)
}
export const borrarCita =
  (pos: number): Command =>
  (state, dispatch) => {
    if (!citaEn(state.doc, pos)) return false
    const tr = state.tr
    sacar(tr, pos)
    dispatch?.(closeHistory(tr))
    return true
  }
export const cambiarCita =
  (pos: number, x: Partial<Pick<AtributosCita, 'items' | 'modo'>>, nuevas: Fuente[] = []): Command =>
  (state, dispatch) => {
    if (!citaEn(state.doc, pos)) return false
    const tr = state.tr
    agregar(tr, nuevas)
    for (const [k, v] of Object.entries(x)) tr.setNodeAttribute(pos, k, v)
    dispatch?.(tr)
    return true
  }

export type Rango = { desde: number; hasta: number }
/** Pone la cita donde está el cursor (o en lugar de una escrita a mano), con sus espacios. */
export const ponerCita =
  (items: Item[], modo: Modo, nuevas: Fuente[] = [], en?: Rango): Command =>
  (state, dispatch) => {
    let desde = en?.desde ?? state.selection.$to.pos
    const hasta = en?.hasta ?? desde
    const $d = state.doc.resolve(desde)
    const { parent, parentOffset: o } = $d
    if (!parent.inlineContent || !$d.sameParent(state.doc.resolve(hasta))) return false
    const letra = (a: number, b: number) =>
      parent.textBetween(Math.max(0, a), Math.max(0, Math.min(parent.content.size, b)), '', '\ufffc')
    let antes = letra(o - 1, o)
    // Entre paréntesis va antes del punto final. En una cita en bloque, APA la pide después
    const alPunto =
      !en &&
      modo === 'parentesis' &&
      antes === '.' &&
      parent.attrs.estilo !== 'cita' &&
      !/[.\s]/.test(letra(o - 2, o - 1))
    if (alPunto) {
      desde--
      antes = letra(o - 2, o - 1)
    }
    const fin = alPunto ? desde : hasta
    const sigue = letra(fin - $d.start(), fin - $d.start() + 1)
    const marcas = $d.marks()
    const nodos = [N.cita.create({ items, modo }, null, marcas)]
    if (antes && /[^\s([“"¿¡]/.test(antes)) nodos.unshift(esquema.text(' ', marcas))
    const largo = nodos.reduce((s, n) => s + n.nodeSize, 0)
    if (sigue && /[\p{L}\p{N}“¿¡(]/u.test(sigue)) nodos.push(esquema.text(' ', marcas))
    const tr = state.tr
    agregar(tr, nuevas)
    tr.replaceWith(desde, fin, nodos)
    tr.setSelection(TextSelection.create(tr.doc, desde + largo + (alPunto ? 1 : 0)))
    // Un paso aparte: deshacer quita la cita y no lo que se acababa de escribir
    dispatch?.(closeHistory(tr).scrollIntoView())
    return true
  }

/** La lista escrita a mano que se entiende: se puede citar como si se hubiera llenado el formulario. */
export const entradasAMano = (doc: Node) => {
  const salida: string[] = []
  doc.forEach((n) => void (esEntrada(n) && !n.attrs.ref && n.content.size && salida.push(textoDe(n))))
  return salida
}

// ---------- En pantalla ----------
/** Una cita es texto corrido, pero se toca y se borra entera. Si cruza de hoja, el corte va por dentro. */
export class VistaCita implements NodeView {
  dom = document.createElement('span')
  private hecho = ''
  constructor(
    private node: Node,
    view: EditorView,
    deco: readonly Decoration[],
  ) {
    this.dom.className = 'escCita'
    this.dom.addEventListener('mouseenter', () => {
      const { norma, fuentes, contexto } = calcular(view.state.doc)
      const { numeros } = resumir(view.state.doc)
      this.dom.title = (this.node.attrs.items as Item[])
        .flatMap((i) => {
          const f = fuentes.get(i.id)
          if (!f || !vaEnLista(f, norma)) return []
          const n = conNumeros(norma) && numeros.get(f.id)
          return [(n ? rotuloDe(norma, n) + ' ' : '') + aTexto(referenciaEn(norma, f, contexto))]
        })
        .join('\n')
    })
    this.pintar(deco)
  }
  private pintar(deco: readonly Decoration[]) {
    const corte = deco.map((d) => (d.spec as { corte?: Corte }).corte).find(Boolean)
    const trozos = this.node.attrs.trozos as Trozo[]
    const clave = JSON.stringify([trozos, corte?.dentro, corte?.alto.toFixed(2)])
    if (clave === this.hecho) return
    this.hecho = clave
    const partes: globalThis.Node[] = []
    let van = 0
    for (const { t, i } of trozos) {
      const meter = (s: string) => {
        if (!s) return
        const texto = document.createTextNode(s)
        const em = i ? document.createElement('em') : undefined
        em?.append(texto)
        partes.push(em ?? texto)
      }
      const n = corte ? corte.dentro! - van : -1
      if (n >= 0 && n < t.length) {
        meter(t.slice(0, n))
        const hueco = document.createElement('span')
        hueco.className = 'escCorte'
        hueco.style.height = corte!.alto + 'pt'
        partes.push(hueco)
        meter(t.slice(n))
      } else meter(t)
      van += t.length
    }
    this.dom.replaceChildren(...partes)
  }
  update(node: Node, deco: readonly Decoration[]) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.pintar(deco)
    return true
  }
  ignoreMutation() {
    return true
  }
}
