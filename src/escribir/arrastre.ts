// Llevar una imagen a cualquier parte de la hoja, junto con su título y su nota.
// Donde hay texto, entra entre dos párrafos y el resto se acomoda; donde está vacío, se queda donde se suelta.
import { closeHistory } from 'prosemirror-history'
import { Fragment, Slice, type Node } from 'prosemirror-model'
import { NodeSelection, Plugin, type Command, type Transaction } from 'prosemirror-state'
import { Mapping } from 'prosemirror-transform'
import type { EditorView } from 'prosemirror-view'
import {
  AIRE,
  ajustesDe,
  esRotulo,
  espacios,
  esquema,
  izquierdaDe,
  subida,
  vistaDe,
  type AtributosFigura,
  type AtributosParrafo,
} from './esquema'
import { medidas, rotulosDe, type Ajustes } from './formatos'
import { ENTRE_HOJAS, planDe, repartirYa, zoomDe } from './paginas'

const { figura: FIGURA, parrafo: PARRAFO } = esquema.nodes
const PT = 0.75
/** Lo mínimo que se deja a una leyenda para que no salga de una palabra por renglón. */
const LEYENDA = 180

const anchoDe = (doc: Node) => {
  const a = ajustesDe(doc)
  return medidas(a).w - a.margenes[1] - a.margenes[3]
}

// ---------- La imagen y lo que va con ella ----------
export type Grupo = {
  /** Primer bloque y cuántos son. */
  i: number
  n: number
  desde: number
  hasta: number
  nodos: Node[]
  /** Cuál de ellos es la imagen. */
  cual: number
}
/** En APA el título va arriba y la nota abajo; en los demás formatos el título va abajo. */
export function grupoDe(doc: Node, pos: number): Grupo {
  const k = doc.resolve(pos).index(0)
  const hijo = (n: number) => (n >= 0 && n < doc.childCount ? doc.child(n) : undefined)
  const es = (n: Node | undefined, estilo: string) =>
    n?.type === PARRAFO && n.attrs.estilo === estilo && (estilo !== 'leyenda' || n.attrs.de === 'figura')
  const apa = rotulosDe(ajustesDe(doc).formato) === 'apa'
  const arriba = es(hijo(k - 1), 'leyenda')
  const abajo = es(hijo(k + 1), 'leyenda')
  let i = k
  let fin = k
  if (arriba && (apa || (!abajo && hijo(k - 2)?.type !== FIGURA))) i--
  else if (abajo && (!apa || hijo(k + 2)?.type !== FIGURA)) fin++
  if (es(hijo(fin + 1), 'nota')) fin++
  let desde = pos
  if (i < k) desde -= hijo(i)!.nodeSize
  const nodos = Array.from({ length: fin - i + 1 }, (_, n) => doc.child(i + n))
  return {
    i,
    n: nodos.length,
    desde,
    hasta: desde + nodos.reduce((s, n) => s + n.nodeSize, 0),
    nodos,
    cual: k - i,
  }
}

/** Lo que no se separa: cada imagen y cada tabla con su título y su nota. */
function conjuntosDe(doc: Node): { i: number; n: number }[] {
  const salida: { i: number; n: number }[] = []
  const apa = rotulosDe(ajustesDe(doc).formato) === 'apa'
  const estilo = (k: number) => (k >= 0 && k < doc.childCount ? doc.child(k).attrs.estilo : undefined)
  doc.forEach((n, pos, k) => {
    if (n.type === FIGURA) salida.push(grupoDe(doc, pos))
    if (n.type !== esquema.nodes.table) return
    const arriba = estilo(k - 1) === 'leyenda' && doc.child(k - 1).attrs.de === 'tabla' ? 1 : 0
    salida.push({ i: k - arriba, n: 1 + arriba + (apa && estilo(k + 1) === 'nota' ? 1 : 0) })
  })
  return salida
}

/** El renglón vacío del final solo está para seguir escribiendo: la imagen no se pone debajo de él. */
const esElFinal = (doc: Node, k: number) => {
  const n = doc.child(k)
  return k > 0 && k === doc.childCount - 1 && n.type === PARRAFO && !n.content.size && !n.attrs.salto
}

/** Dónde termina lo que va junto con este bloque, si acompaña a una imagen o a una tabla. */
export function finDelConjunto(doc: Node, k: number): number | undefined {
  const o = conjuntosDe(doc).find((o) => k >= o.i && k < o.i + o.n)
  if (!o) return
  let pos = 0
  for (let i = 0; i < o.i + o.n; i++) pos += doc.child(i).nodeSize
  return pos
}

const vacio = (n?: Node | null) => esRotulo(n) && !n!.content.size
const piezas = (doc: Node) => {
  let n = 0
  doc.forEach((x) => void (x.type !== PARRAFO && n++))
  return n
}

/** Al irse una imagen, una tabla o el índice, lo que solo estaba para acompañarlos se va también. */
function quitarSobrantes(antes: Node, tr: Transaction, mapa: Mapping) {
  const { doc } = tr
  const inicio: number[] = []
  antes.forEach((_, pos) => void inicio.push(pos))
  const seFue = (k: number) => mapa.mapResult(inicio[k], 1).deleted
  const sobran = new Set<number>()
  const saltos: number[] = []
  const grupos = conjuntosDe(antes)
  antes.forEach((n, _, k) => {
    if (n.type !== esquema.nodes.indice) return
    const titulo = k > 0 && antes.child(k - 1).attrs.estilo === 'titulo' ? 1 : 0
    grupos.push({ i: k - titulo, n: 1 + titulo })
  })
  for (const { i, n } of grupos) {
    const suyos = Array.from({ length: n }, (_, j) => i + j)
    const pieza = suyos.find((k) => antes.child(k).type !== PARRAFO)!
    if (!seFue(pieza)) continue
    const acompana = suyos.filter((k) => k !== pieza && !seFue(k))
    const indice = antes.child(pieza).type === esquema.nodes.indice
    const solos = acompana.filter((k) => {
      const ahora = doc.nodeAt(mapa.map(inicio[k], 1))
      return indice ? /^índice( de (tablas|figuras))?$/i.test(ahora?.textContent.trim() ?? '') : vacio(ahora)
    })
    solos.forEach((k) => sobran.add(mapa.map(inicio[k], 1)))
    // Si abría una hoja, ahora la abre lo que venía después. Solo cuando no se borró nada más
    const sigue = i + n
    if (
      antes.child(i).attrs.salto &&
      solos.length === acompana.length &&
      i > 0 &&
      sigue < antes.childCount &&
      !seFue(i - 1) &&
      !seFue(sigue)
    )
      saltos.push(mapa.map(inicio[sigue], 1))
  }
  for (const pos of saltos) if (doc.nodeAt(pos)) tr.setNodeAttribute(pos, 'salto', true)
  if (sobran.size >= doc.childCount) tr.insert(doc.content.size, PARRAFO.create())
  for (const pos of [...sobran].sort((a, b) => b - a)) tr.delete(pos, pos + doc.nodeAt(pos)!.nodeSize)
}

/** Copiar o cortar una imagen se lleva también su título y su nota. */
function copiar(view: EditorView, e: ClipboardEvent) {
  const { selection, doc } = view.state
  if (!e.clipboardData || !(selection instanceof NodeSelection) || selection.node.type !== FIGURA)
    return false
  const g = grupoDe(doc, selection.from)
  const { dom, text } = view.serializeForClipboard(new Slice(Fragment.from(g.nodos), 0, 0))
  e.preventDefault()
  e.clipboardData.clearData()
  e.clipboardData.setData('text/html', dom.innerHTML)
  e.clipboardData.setData('text/plain', text)
  if (e.type === 'cut') view.dispatch(closeHistory(view.state.tr).delete(g.desde, g.hasta).scrollIntoView())
  return true
}

/** Mantiene juntas las piezas con lo que las acompaña y deja siempre un renglón al final para seguir. */
export const conjuntos = () =>
  new Plugin({
    appendTransaction(trs, { doc: antes }, { doc, tr }) {
      if (doc === antes || trs.some((t) => t.getMeta('history$'))) return null
      if (piezas(doc) < piezas(antes))
        quitarSobrantes(antes, tr, new Mapping(trs.flatMap((t) => t.mapping.maps)))
      const n = tr.doc.childCount
      const fin = tr.doc.child(n - 1)
      const suelto = esRotulo(fin) && (fin.attrs.de || (n > 1 && tr.doc.child(n - 2).type !== PARRAFO))
      if (fin.type !== PARRAFO || suelto) tr.insert(tr.doc.content.size, PARRAFO.create())
      return tr.docChanged ? tr : null
    },
    props: { handleDOMEvents: { copy: copiar, cut: copiar } },
  })

const dos = (n: number) => Math.round(n * 100) / 100
/** Deja el título y la nota debajo (o encima) de la imagen, no en el centro de la hoja. */
function acomodado(a: AtributosParrafo, f: AtributosFigura, ajustes: Ajustes, ancho: number) {
  const x = izquierdaDe(f, ancho)
  const libre: Partial<AtributosParrafo> = { izq: null, der: null, primera: null }
  const poner = (como: 'left' | 'center' | 'right', izq = 0, der = 0): AtributosParrafo => {
    const propio = vistaDe({ ...a, alinear: null }, ajustes).alinear
    return {
      ...a,
      ...libre,
      alinear: como === propio ? null : como,
      izq: izq > 0.5 ? dos(izq) : null,
      der: der > 0.5 ? dos(der) : null,
    }
  }
  if (rotulosDe(ajustes.formato) === 'apa') return poner('left', Math.max(0, Math.min(x, ancho - LEYENDA)))
  if (f.x == null) return poner(f.alinear === 'justify' ? 'center' : f.alinear)
  const medio = Math.max(f.w, LEYENDA) / 2
  const izq = x + f.w / 2 - medio
  const der = ancho - (x + f.w / 2 + medio)
  if (izq < 0) return poner('left', x, Math.max(0, ancho - x - medio * 2))
  if (der < 0) return poner('right', Math.max(0, x + f.w - medio * 2), ancho - x - f.w)
  return poner('center', izq, der)
}
/** Cambia la imagen y acomoda lo que va con ella. No mueve nada de sitio, así que sigue elegida. */
export function ajustarFigura(tr: Transaction, pos: number, cambio: Partial<AtributosFigura>) {
  const node = tr.doc.nodeAt(pos)!
  const f = { ...(node.attrs as AtributosFigura), ...cambio }
  const g = grupoDe(tr.doc, pos)
  const ajustes = ajustesDe(tr.doc)
  const ancho = anchoDe(tr.doc)
  for (const [k, v] of Object.entries(cambio)) if (node.attrs[k] !== v) tr.setNodeAttribute(pos, k, v)
  let p = g.desde
  g.nodos.forEach((n, i) => {
    if (i !== g.cual) {
      const nuevo = acomodado(n.attrs as AtributosParrafo, f, ajustes, ancho)
      for (const [k, v] of Object.entries(nuevo)) if (n.attrs[k] !== v) tr.setNodeAttribute(p, k, v)
    }
    p += n.nodeSize
  })
  return tr
}

// ---------- Cambiar de lugar ----------
type Destino = {
  /** Antes de qué bloque entra, contando los de ahora. */
  i: number
  /** Espacio extra que se deja arriba, si se soltó en una parte vacía. */
  y: number
  /** Entra al comienzo de la hoja, delante del bloque que la abre. */
  abre?: boolean
  /** Hay que fijarla al comienzo de su hoja para que respete el espacio. */
  fijar?: boolean
}
/** Aire que ya trae un bloque arriba, sin lo que se le agregó al moverlo. */
const aireDe = (n: Node, ajustes: Ajustes) =>
  n.type === FIGURA
    ? AIRE.figura[0]
    : vistaDe({ ...(n.attrs as AtributosParrafo), antes: null }, ajustes).antes
const conAire = (n: Node, y: number, ajustes: Ajustes): Record<string, unknown> =>
  n.type === FIGURA ? { y: dos(y) } : { antes: y > 0 ? dos(aireDe(n, ajustes) + y) : null }

function llevarGrupo(tr: Transaction, g: Grupo, d: Destino, f: Partial<AtributosFigura>) {
  const { doc } = tr
  const ajustes = ajustesDe(doc)
  const ancho = anchoDe(doc)
  const antes = g.nodos[g.cual].attrs as AtributosFigura
  const despues = { ...antes, ...f }
  const aLado = despues.x !== antes.x || despues.alinear !== antes.alinear
  const propio = d.i >= g.i && d.i <= g.i + g.n
  const siguiente = d.i < doc.childCount ? doc.child(d.i) : undefined
  const heredado = propio ? g.nodos[0].attrs.salto : !!d.abre && !!siguiente?.attrs.salto
  const nuevos = g.nodos.map((n, k) => {
    const attrs = {
      ...(k === g.cual
        ? { ...despues, y: 0 }
        : aLado
          ? acomodado(n.attrs as AtributosParrafo, despues, ajustes, ancho)
          : n.attrs),
      salto: !k && (heredado || !!d.fijar),
    }
    return n.type.create({ ...attrs, ...(k ? {} : conAire(n, d.y, ajustes)) }, n.content, n.marks)
  })
  let inicio = g.desde
  if (propio) {
    if (nuevos.every((n, k) => n.eq(g.nodos[k]))) return
    tr.replaceWith(g.desde, g.hasta, nuevos)
  } else {
    let pos = 0
    for (let k = 0; k < d.i; k++) pos += doc.child(k).nodeSize
    // El comienzo de hoja es del lugar, no de la imagen: se queda con el bloque que ahora la abre
    if (g.nodos[0].attrs.salto && doc.nodeAt(g.hasta)) tr.setNodeAttribute(g.hasta, 'salto', true)
    if (heredado) tr.setNodeAttribute(pos, 'salto', false)
    const largo = g.hasta - g.desde
    tr.insert(pos, nuevos)
    const viejo = pos <= g.desde ? g.desde + largo : g.desde
    tr.delete(viejo, viejo + largo)
    inicio = pos <= g.desde ? pos : pos - largo
  }
  let pos = inicio
  for (let k = 0; k < g.cual; k++) pos += nuevos[k].nodeSize
  tr.setSelection(NodeSelection.create(tr.doc, pos))
  return { inicio, pos }
}

/** Sube o baja la imagen elegida un párrafo. */
export const pasarFigura =
  (sentido: 1 | -1): Command =>
  (state, dispatch) => {
    const { selection, doc } = state
    if (!(selection instanceof NodeSelection) || selection.node.type !== FIGURA) return false
    const g = grupoDe(doc, selection.from)
    const vecino = sentido < 0 ? g.i - 1 : g.i + g.n
    if (vecino < 0 || vecino >= doc.childCount || (sentido > 0 && esElFinal(doc, vecino))) return false
    // Si al lado hay otra imagen o una tabla, se pasa entera con su título
    const o = conjuntosDe(doc).find((o) => vecino >= o.i && vecino < o.i + o.n) ?? { i: vecino, n: 1 }
    const i = sentido < 0 ? o.i : o.i + o.n
    if (!dispatch) return true
    const tr = state.tr
    if (llevarGrupo(tr, g, { i, y: 0, abre: sentido < 0 }, {})) dispatch(tr.scrollIntoView())
    return true
  }

// ---------- Con el ratón o el dedo ----------
type Caja = { i: number; arriba: number; abajo: number }

/** Empieza a llevar la imagen. Mientras tanto se mueve una copia; el documento cambia al soltar. */
export function llevar(view: EditorView, pos: number, marco: HTMLElement, e: PointerEvent) {
  const doc = view.state.doc
  const ajustes = ajustesDe(doc)
  const { w: W, h: H } = medidas(ajustes)
  const [mt, md, mb, mi] = ajustes.margenes
  const ancho = W - md - mi
  const paso = H + ENTRE_HOJAS
  const z = zoomDe(view)
  const g = grupoDe(doc, pos)
  const f = g.nodos[g.cual].attrs as AtributosFigura
  const zona = view.dom.closest<HTMLElement>('.escSuperficie')
  const raiz = view.dom.parentElement!
  /** Un punto de la pantalla, en puntos desde la esquina de la primera hoja. */
  const aqui = (x: number, y: number) => {
    const c = view.dom.getBoundingClientRect()
    return { x: ((x - c.left) / z) * PT, y: ((y - c.top) / z) * PT }
  }
  const inicio = aqui(e.clientX, e.clientY)
  const suyos: HTMLElement[] = []
  const cajas: Caja[] = []
  const grupo = { arriba: 0, alto: 0 }
  const juntos: { i: number; n: number }[] = []
  const medir = () => {
    juntos.push(...conjuntosDe(doc))
    doc.forEach((node, p, i) => {
      const el = view.nodeDOM(p) as HTMLElement
      const c = el.getBoundingClientRect()
      const corrido = node.type === PARRAFO ? subida(vistaDe(node.attrs as AtributosParrafo, ajustes)) : 0
      const caja = { i, arriba: aqui(0, c.top).y + corrido, abajo: aqui(0, c.bottom).y + corrido }
      if (i < g.i || i >= g.i + g.n) return void (esElFinal(doc, i) || cajas.push(caja))
      suyos.push(el)
      if (i === g.i) grupo.arriba = caja.arriba
      grupo.alto = caja.abajo - grupo.arriba
    })
  }
  const caja = marco.getBoundingClientRect()
  const foto = aqui(caja.left, caja.top)

  let copia: HTMLElement | undefined
  let guia: HTMLElement
  let eje: HTMLElement
  let raton = { x: e.clientX, y: e.clientY, alt: e.altKey }
  let cuadro = 0
  let lado: Pick<AtributosFigura, 'x' | 'alinear'> = { x: f.x, alinear: f.alinear }
  let destino: Destino | undefined
  /** Alto al que debe quedar la foto si se suelta en una parte vacía. */
  let altura: number | undefined

  const pieza = (clase: string) => {
    const d = document.createElement('div')
    d.className = clase
    d.setAttribute('aria-hidden', 'true')
    raiz.append(d)
    return d
  }
  function empezar() {
    medir()
    copia = pieza('escTexto escCopia')
    const origen = view.dom.getBoundingClientRect()
    for (const el of suyos) {
      const c = el.getBoundingClientRect()
      const o = el.cloneNode(true) as HTMLElement
      o.classList.remove('elegida', 'escNueva', 'ProseMirror-selectednode')
      Object.assign(o.style, {
        position: 'absolute',
        margin: 0,
        left: (c.left - origen.left) / z + 'px',
        top: (c.top - origen.top) / z + 'px',
        width: c.width / z + 'px',
      })
      copia.append(o)
    }
    guia = pieza('escLugar')
    eje = pieza('escEje')
    marco.parentElement!.classList.add('llevada')
    view.dom.classList.add('llevando')
    document.body.classList.add('escLlevando')
  }

  /** Dónde caería si se suelta ahora. */
  function buscar(y: number, arribaFoto: number): Destino & { linea?: number; altura?: number } {
    const hoja = Math.max(0, Math.min(planDe(view.state).hojas - 1, Math.floor(y / paso)))
    const techo = hoja * paso + mt
    const suelo = hoja * paso + H - mb
    y = Math.max(techo, Math.min(suelo, y))
    const enHoja = (c?: Caja): c is Caja => !!c && c.abajo > techo + 0.5 && c.arriba < suelo - 0.5
    const propio = (i: number) => i >= g.i && i <= g.i + g.n
    const sobre = cajas.find((c) => enHoja(c) && y >= c.arriba && y < c.abajo)
    let i: number
    if (sobre) {
      const empieza = sobre.arriba >= techo - 1
      const acaba = sobre.abajo <= suelo + 1
      const antes = empieza !== acaba ? empieza : y < (sobre.arriba + sobre.abajo) / 2
      i = antes ? sobre.i : sobre.i + 1
    } else i = (cajas.findLast((c) => c.abajo <= y)?.i ?? -1) + 1
    // Entre un título y su figura o su tabla no se mete nada: va antes o después de los dos
    const junto = !propio(i) && juntos.find((o) => i > o.i && i < o.i + o.n)
    if (junto) {
      const primera = cajas.find((c) => c.i === junto.i)!
      const ultima = cajas.findLast((c) => c.i < junto.i + junto.n)!
      i = y < (primera.arriba + ultima.abajo) / 2 ? junto.i : junto.i + junto.n
    }
    const previo = cajas.findLast((c) => c.i < (propio(i) ? g.i : i))
    const proximo = cajas.find((c) => c.i >= (propio(i) ? g.i + g.n : i))
    if (!propio(i) && enHoja(proximo) && (sobre || enHoja(previo) || proximo.arriba > y)) {
      const abre = !enHoja(previo)
      return { i, y: 0, abre, linea: abre ? proximo.arriba - 4 : (previo.abajo + proximo.arriba) / 2 }
    }
    // Está en su propio sitio o en lo que queda vacío de la hoja: se respeta la altura
    const base = enHoja(previo) ? previo.abajo : techo
    const dentro = foto.y - grupo.arriba
    const libre = Math.min(arribaFoto - dentro - base, suelo - base - grupo.alto)
    const aire = aireDe(g.nodos[0], ajustes)
    const natural = enHoja(previo) ? Math.max(aire, espacios(doc.child(previo.i), ajustes)[1]) : 0
    if (libre <= natural + 5) return { i, y: 0, linea: propio(i) ? undefined : base + 4 }
    return {
      i,
      y: Math.max(0, libre - aire),
      fijar: !enHoja(previo) && !!previo,
      altura: base + libre + dentro,
    }
  }

  function pintar() {
    cuadro = 0
    if (!copia) return
    // Cerca del borde, la hoja avanza sola
    if (zona) {
      const c = zona.getBoundingClientRect()
      const fuera =
        raton.y < c.top + 50 ? raton.y - c.top - 50 : raton.y > c.bottom - 50 ? raton.y - c.bottom + 50 : 0
      if (fuera) {
        const antes = zona.scrollTop
        zona.scrollTop += Math.max(-22, Math.min(22, fuera / 3))
        if (zona.scrollTop !== antes) pedir()
      }
    }
    const a = aqui(raton.x, raton.y)
    const tope = Math.max(0, ancho - f.w)
    let x = Math.max(0, Math.min(tope, foto.x - mi + a.x - inicio.x))
    lado = { x: dos(x), alinear: 'left' }
    let marca: number | undefined
    if (!raton.alt)
      for (const [como, donde, linea] of [
        ['center', tope / 2, ancho / 2],
        ['left', 0, 0],
        ['right', tope, ancho],
      ] as const)
        if (Math.abs(x - donde) < 7 / Math.max(0.6, z)) {
          x = donde
          lado = { x: null, alinear: como }
          marca = linea
          break
        }
    const arriba = foto.y + a.y - inicio.y
    copia.style.transform = `translate(${x - (foto.x - mi)}pt, ${a.y - inicio.y}pt)`
    const d = buscar(a.y, arriba)
    destino = d
    altura = d.altura
    guia.style.cssText = `display:${d.linea == null ? 'none' : 'block'};left:${mi}pt;width:${ancho}pt;top:${d.linea}pt`
    const hoja = Math.max(0, Math.floor(a.y / paso))
    eje.style.cssText = `display:${marca == null ? 'none' : 'block'};left:${mi + (marca ?? 0)}pt;top:${hoja * paso + mt}pt;height:${H - mt - mb}pt`
  }
  const pedir = () => {
    cuadro ||= requestAnimationFrame(pintar)
  }
  const mover = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return
    raton = { x: m.clientX, y: m.clientY, alt: m.altKey }
    if (!copia) {
      if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return
      empezar()
    }
    pedir()
  }
  function terminar() {
    cancelAnimationFrame(cuadro)
    window.removeEventListener('pointermove', mover)
    window.removeEventListener('pointerup', soltar)
    window.removeEventListener('pointercancel', terminar)
    window.removeEventListener('keydown', tecla, true)
    if (!copia) return
    copia.remove()
    guia.remove()
    eje.remove()
    copia = undefined
    marco.parentElement?.classList.remove('llevada')
    view.dom.classList.remove('llevando')
    document.body.classList.remove('escLlevando')
  }
  const tecla = (k: KeyboardEvent) => {
    if (k.key !== 'Escape' || !copia) return
    k.preventDefault()
    k.stopPropagation()
    terminar()
  }
  function soltar(m: PointerEvent) {
    if (m.pointerId !== e.pointerId) return
    if (copia) {
      cancelAnimationFrame(cuadro)
      pintar()
    }
    const d = copia && destino
    terminar()
    if (!d || view.isDestroyed || view.state.doc !== doc) return
    const tr = closeHistory(view.state.tr)
    const hecho = llevarGrupo(tr, g, d, lado)
    if (!hecho) return
    view.dispatch(tr)
    if (m.pointerType !== 'touch') view.focus()
    if (altura != null) clavar(hecho.inicio, hecho.pos, altura, tr)
  }
  /** Lo de arriba pudo subir al sacar la imagen de su sitio: se corrige para que quede donde se soltó. */
  function clavar(inicio: number, pos: number, altura: number, origen: Transaction) {
    for (let k = 0; k < 3; k++) {
      repartirYa(view)
      const el = view.nodeDOM(pos) as HTMLElement | null
      const ahora = el?.querySelector('img')?.getBoundingClientRect()
      const primero = view.state.doc.nodeAt(inicio)
      if (!ahora || !primero) return
      const y = aqui(0, ahora.top).y
      const falta = altura - y
      const hojas = Math.floor(altura / paso) - Math.floor(y / paso)
      if (Math.abs(falta) < 0.5 || hojas < 0) return
      const tiene =
        primero.type === FIGURA
          ? primero.attrs.y
          : (primero.attrs.antes ?? aireDe(primero, ajustes)) - aireDe(primero, ajustes)
      const nuevo = hojas
        ? Math.max(
            0,
            altura -
              (foto.y - grupo.arriba) -
              Math.floor(altura / paso) * paso -
              mt -
              aireDe(primero, ajustes),
          )
        : Math.max(0, tiene + falta)
      if (!hojas && Math.abs(nuevo - tiene) < 0.3) return
      const tr = view.state.tr
      for (const [c, v] of Object.entries(conAire(primero, nuevo, ajustes))) tr.setNodeAttribute(inicio, c, v)
      if (hojas) tr.setNodeAttribute(inicio, 'salto', true)
      view.dispatch(tr.setMeta('appendedTransaction', origen))
    }
  }
  window.addEventListener('pointermove', mover)
  window.addEventListener('pointerup', soltar)
  window.addEventListener('pointercancel', terminar)
  window.addEventListener('keydown', tecla, true)
}
