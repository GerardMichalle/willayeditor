// Reparte el texto en hojas de verdad mientras se escribe.
// Todo vive en un solo cuadro de texto: cada salto de hoja es un espacio que empuja lo que sigue hasta la
// hoja siguiente. Solo se mide lo que cambió, para que un trabajo largo vaya igual de rápido.
import type { Node } from 'prosemirror-model'
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view'
import { extra } from '../letras'
import { ajustesDe, espacios, esquema, subida, vistaDe, type AtributosParrafo } from './esquema'
import { NATURAL, estiloDe, medidas, nivelDe, type Ajustes, type IndiceDe } from './formatos'
import { claveMarcas } from './marcas'

/** Separación entre hojas en pantalla, en puntos. */
export const ENTRE_HOJAS = 18
const PT = 0.75
/** Del centro de una letra a la línea en la que se apoya, por cada punto de tamaño. */
const medioDe = (letra: string) => extra(letra)?.medio ?? 0.34

export type Corte = {
  /** Dónde empieza la hoja nueva. */
  pos: number
  /** Puntos que se empuja hacia abajo. */
  alto: number
  tipo: 'bloque' | 'linea' | 'fila' | 'entrada'
  /** Espacio que el bloque conserva arriba en la hoja nueva. */
  aire?: number
  /** En un índice, el renglón que pasa a la otra hoja. */
  n?: number
  /** En una cita que cruza de hoja, la letra donde se parte. */
  dentro?: number
}
export type Entrada = { texto: string; nivel: number; pos: number; hoja: number }
/** El título de una figura o de una tabla, para su propio índice. */
export type Rotulo = Entrada & { de: 'figura' | 'tabla' }
export type Plan = { cortes: Corte[]; entradas: Entrada[]; rotulos: Rotulo[]; hojas: number }
export const SIN_PLAN: Plan = { cortes: [], entradas: [], rotulos: [], hojas: 1 }
/** Lo que lista cada índice. */
export const entradasDe = (plan: Plan, de: IndiceDe): Entrada[] =>
  de === 'titulos'
    ? plan.entradas
    : plan.rotulos.filter((r) => r.de === (de === 'tablas' ? 'tabla' : 'figura'))
/** `crudos`: los saltos antes del ajuste fino. Si el reparto vuelve a dar lo mismo, no hay nada que mover. */
type Estado = Plan & { crudos: Corte[]; set: DecorationSet; puestos: number }

export const clavePaginas = new PluginKey<Estado>('paginas')
export const planDe = (state: Parameters<typeof clavePaginas.getState>[0]): Plan =>
  clavePaginas.getState(state) ?? SIN_PLAN
/** Hoja (desde 0) en la que cae una posición del documento. */
export const hojaDe = (plan: Plan, pos: number) => {
  let n = 0
  for (const c of plan.cortes) if (c.pos <= pos) n++
  return n
}

export const zoomDe = (view: EditorView) => Number(view.dom.style.getPropertyValue('--z')) || 1

// ---------- Medidas ----------
/** Lo que puede pasarse del margen por redondeo, en puntos. */
const HOLGURA = 0.1
type Renglon = { arriba: number; abajo: number }
type Medida = {
  clave: string
  alto: number
  renglones?: Renglon[]
  trozos?: Renglon[]
  /** Dónde empieza cada renglón que ya se buscó, contando desde el párrafo. */
  inicios?: Map<number, { pos: number; dentro?: number }>
}
const medidasHechas = new WeakMap<Node, Medida>()

const huecosDe = (el: Element) =>
  [...el.querySelectorAll<HTMLElement>('.escCorte')].map((c) => c.getBoundingClientRect())
/** Alto de los huecos que quedan por encima de una altura de la pantalla. */
const encima = (huecos: DOMRect[], y: number) =>
  huecos.reduce((s, h) => s + (h.top + h.height / 2 < y ? h.height : 0), 0)

/** Caja de un carácter del documento; en un salto de renglón, la del propio salto. */
const rango = document.createRange()
export function cajaDe(view: EditorView, pos: number): DOMRect | undefined {
  const { node, offset } = view.domAtPos(pos, 1)
  if (node.nodeType === 3) {
    const largo = node.nodeValue!.length
    if (!largo) return
    const desde = Math.min(offset, largo - 1)
    rango.setStart(node, desde)
    rango.setEnd(node, desde + 1)
    const cajas = rango.getClientRects()
    return cajas[cajas.length - 1]
  }
  const hijo = node.childNodes[offset]
  // Una cita puede ocupar dos renglones: cuenta donde empieza
  if (hijo instanceof HTMLElement) return hijo.getClientRects()[0] ?? hijo.getBoundingClientRect()
}

/** Alto de cada renglón de un párrafo, y si todos miden lo mismo. */
function pasoDe(node: Node, ajustes: Ajustes) {
  const v = vistaDe(node.attrs as AtributosParrafo, ajustes)
  const paso = v.inter * (NATURAL[v.letra] ?? 1.15) * v.tam
  let parejo = true
  node.forEach((hijo) => {
    if (hijo.marks.some((m) => m.type.name === 'tamano' || m.type.name === 'letra')) parejo = false
  })
  return { v, paso, parejo }
}

/** Renglones de un párrafo, sin contar los huecos de salto de hoja que ya tenga puestos. */
function renglonesDe(node: Node, el: HTMLElement, alto: number, ajustes: Ajustes, z: number): Renglon[] {
  const { v, paso, parejo } = pasoDe(node, ajustes)
  if (parejo) {
    const n = Math.max(1, Math.round(alto / paso))
    return Array.from({ length: n }, (_, i) => ({ arriba: i * paso, abajo: (i + 1) * paso }))
  }
  // Con letras de distinto tamaño cada renglón tiene su alto: manda la más grande, y nunca baja del alto
  // que da la letra del párrafo. Todas se apoyan en la misma línea, así que se cuenta desde ahí
  const base = el.getBoundingClientRect().top
  const huecos = huecosDe(el)
  const salida: Renglon[] = []
  const paseo = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let t = paseo.nextNode(); t; t = paseo.nextNode()) {
    const padre = t.parentElement!
    if (padre.closest('.escCorte')) continue
    // Un superíndice o un subíndice no cambia el alto: cuenta la letra que lo lleva
    const volado = padre.closest('sup, sub')
    const css = getComputedStyle(volado?.parentElement ?? padre)
    const tam = parseFloat(css.fontSize) * PT
    const mitad = (parseFloat(css.lineHeight) * PT) / 2
    const propio = volado ? parseFloat(getComputedStyle(padre).fontSize) * PT : tam
    const subido = !volado ? 0 : volado.tagName === 'SUP' ? tam / 3 + PT : -tam / 5 - PT
    const centro = medioDe(padre.closest<HTMLElement>('[data-letra]')?.dataset.letra ?? v.letra)
    rango.selectNodeContents(t)
    for (const c of rango.getClientRects()) {
      const linea =
        ((c.top + c.height / 2 - base - encima(huecos, c.top)) / z) * PT + centro * propio + subido
      const y = linea - centro * tam
      const medio = linea - medioDe(v.letra) * v.tam
      const arriba = Math.min(y - mitad, medio - paso / 2)
      const abajo = Math.max(y + mitad, medio + paso / 2)
      const ultimo = salida.at(-1)
      if (ultimo && medio < ultimo.abajo - 1) {
        ultimo.arriba = Math.min(ultimo.arriba, arriba)
        ultimo.abajo = Math.max(ultimo.abajo, abajo)
      } else salida.push({ arriba, abajo })
    }
  }
  if (!salida.length) return [{ arriba: 0, abajo: alto }]
  salida[0].arriba = 0
  salida.at(-1)!.abajo = alto
  for (let i = 1; i < salida.length; i++) salida[i].arriba = salida[i - 1].abajo
  return salida
}

/** Primera posición del renglón `n` de un párrafo; si cae dentro de una cita, también la letra. */
function inicioDe(
  view: EditorView,
  pos: number,
  node: Node,
  el: HTMLElement,
  renglones: Renglon[],
  n: number,
  z: number,
): { pos: number; dentro?: number } {
  const base = el.getBoundingClientRect().top
  const huecos = huecosDe(el)
  const limite = renglones[n].arriba
  const alto = (c?: DOMRect) =>
    c ? ((c.top + c.height / 2 - base - encima(huecos, c.top)) / z) * PT : Infinity
  const altura = (p: number) => alto(cajaDe(view, p))
  let lo = pos + 1,
    hi = pos + node.nodeSize - 1
  while (lo < hi) {
    const mitad = (lo + hi) >> 1
    if (altura(mitad) > limite) hi = mitad
    else lo = mitad + 1
  }
  if (view.state.doc.resolve(lo).nodeBefore?.type === esquema.nodes.cita) {
    const cita = view.nodeDOM(lo - 1) as HTMLElement
    const paseo = document.createTreeWalker(cita, NodeFilter.SHOW_TEXT)
    let van = 0
    for (let t = paseo.nextNode(); t; t = paseo.nextNode()) {
      const largo = t.nodeValue!.length
      for (let i = 0; i < largo; i++) {
        rango.setStart(t, i)
        rango.setEnd(t, i + 1)
        // Un espacio al final del renglón no tiene sitio propio
        const cajas = rango.getClientRects()
        if (t.nodeValue![i] !== ' ' && alto(cajas[cajas.length - 1]) > limite)
          return { pos: lo - 1, dentro: van + i }
      }
      van += largo
    }
  }
  return { pos: lo }
}

function medir(view: EditorView, node: Node, pos: number, clave: string, z: number): Medida {
  const hecha = medidasHechas.get(node)
  if (hecha?.clave === clave) return hecha
  const el = view.nodeDOM(pos) as HTMLElement | null
  if (!(el instanceof HTMLElement)) return { clave, alto: 0 }
  const caja = el.getBoundingClientRect()
  const huecos = huecosDe(el)
  let alto = ((caja.height - huecos.reduce((s, h) => s + h.height, 0)) / z) * PT
  if (node.type === esquema.nodes.parrafo) {
    // La pantalla redondea cada renglón: en una hoja entera serían unas décimas, que deciden si entra uno más
    const { paso, parejo } = pasoDe(node, ajustesDe(view.state.doc))
    const exacto = Math.max(1, Math.round(alto / paso)) * paso
    if (parejo && Math.abs(exacto - alto) < 1) alto = exacto
  }
  const m: Medida = { clave, alto }
  if (node.type === esquema.nodes.table || node.type === esquema.nodes.indice) {
    const filas = el.querySelectorAll<HTMLElement>(
      node.type === esquema.nodes.table ? 'tr:not(.escCorte)' : '.entrada',
    )
    m.trozos = [...filas].map((f) => {
      const c = f.getBoundingClientRect()
      const arriba = ((c.top - caja.top - encima(huecos, c.top + 1)) / z) * PT
      return { arriba, abajo: arriba + (c.height / z) * PT }
    })
  }
  medidasHechas.set(node, m)
  return m
}

/** Cambia cuando algo externo al texto altera las medidas: una letra que terminó de cargar, por ejemplo. */
let vuelta = 0
export function olvidarMedidas() {
  vuelta++
}

// ---------- Reparto ----------
function repartir(view: EditorView): Plan {
  const { doc } = view.state
  const ajustes = ajustesDe(doc)
  const z = zoomDe(view)
  const { w, h } = medidas(ajustes)
  const [mt, md, mb, mi] = ajustes.margenes
  const util = Math.max(60, h - mt - mb)
  const cruce = mb + ENTRE_HOJAS + mt
  const version = [vuelta, ajustes.formato, ajustes.letra, ajustes.tam, ajustes.inter, w - md - mi].join('|')
  const numeros = claveMarcas.getState(view.state)?.marcas ?? []
  const cortes: Corte[] = []
  const titulos: Omit<Entrada, 'hoja'>[] = []
  const rotulos: Omit<Rotulo, 'hoja'>[] = []

  type Bloque = { node: Node; pos: number; m: Medida; antes: number; despues: number; junto: boolean }
  const bloques: Bloque[] = []
  let i = 0
  doc.forEach((node, pos) => {
    const marca = numeros[i++]
    // El índice cambia de alto con los títulos, no con su propio contenido
    const m = medir(
      view,
      node,
      pos,
      version +
        '|' +
        (marca?.texto ?? '') +
        (node.type === esquema.nodes.indice ? '|' + view.nodeDOM(pos)?.textContent : ''),
      z,
    )
    const [antes, despues] = espacios(node, ajustes)
    const esParrafo = node.type === esquema.nodes.parrafo
    const e = esParrafo ? estiloDe(ajustes.formato, node.attrs.estilo) : undefined
    // Una imagen no se separa de su título ni de su nota
    const vecino = node.type === esquema.nodes.figura && i < doc.childCount ? doc.child(i).attrs : undefined
    const junto = vecino ? /^(leyenda|nota)$/.test(vecino.estilo) : !!e?.junto && node.content.size > 0
    bloques.push({ node, pos, m, antes, despues, junto })
    if (esParrafo && nivelDe(node.attrs.estilo) && node.textContent.trim())
      titulos.push({
        texto: (marca ? marca.texto + ' ' : '') + node.textContent.trim(),
        nivel: nivelDe(node.attrs.estilo),
        pos,
      })
    if (marca?.clase === 'leyenda' && node.textContent.trim())
      rotulos.push({
        texto: marca.texto + '. ' + node.textContent.trim(),
        nivel: 1,
        pos,
        de: node.attrs.de,
      })
  })

  const renglones = (b: Bloque) => {
    b.m.renglones ??= renglonesDe(b.node, view.nodeDOM(b.pos) as HTMLElement, b.m.alto, ajustes, z)
    return b.m.renglones
  }
  /** El comienzo de un renglón se busca una vez: mientras el párrafo no cambie, sigue en el mismo sitio. */
  const dondeEmpieza = (b: Bloque, partes: Renglon[], n: number) => {
    const hechos = (b.m.inicios ??= new Map())
    let x = hechos.get(n)
    if (!x) {
      const { pos, dentro } = inicioDe(view, b.pos, b.node, view.nodeDOM(b.pos) as HTMLElement, partes, n, z)
      x = { pos: pos - b.pos, dentro }
      hechos.set(n, x)
    }
    return { ...x, pos: b.pos + x.pos }
  }
  /** El aire del interlineado va debajo del texto: en el último renglón de la hoja puede pasar del margen. */
  const cuelga = (b: Bloque) => {
    const { letra, tam } = ajustes
    if (b.node.type === esquema.nodes.indice) return 2 * subida({ inter: 1.5, letra, tam })
    if (b.node.type !== esquema.nodes.parrafo) return 0
    return Math.max(0, 2 * subida(vistaDe(b.node.attrs as AtributosParrafo, ajustes)))
  }
  /** Lo menos que puede quedar de un bloque al final de una hoja. */
  const minimo = (b: Bloque) => {
    if (b.junto) return b.m.alto
    if (b.node.type === esquema.nodes.parrafo) {
      const r = renglones(b)
      return (r.length < 4 ? b.m.alto : r[1].abajo) - cuelga(b)
    }
    return b.m.trozos?.length ? b.m.trozos[Math.min(1, b.m.trozos.length - 1)].abajo : b.m.alto
  }

  let y = 0 // Lo ocupado en la hoja actual
  bloques.forEach((b, k) => {
    const aire = cuelga(b)
    const previo = bloques[k - 1]
    const forzado = k > 0 && b.node.attrs.salto
    let arriba = previo ? Math.max(previo.despues, b.antes) : b.antes
    /** Pasa a la hoja siguiente; `antes` es el espacio de antes que se conserva. */
    const nueva = (antes = 0) => {
      cortes.push({ pos: b.pos, alto: util - y + cruce + antes, tipo: 'bloque', aire: antes })
      y = 0
      arriba = antes
    }
    if (forzado) nueva(b.antes)
    else if (y > 0) {
      // Un título arrastra a los que le siguen y a las primeras líneas del texto
      let falta = arriba + minimo(b)
      for (let j = k; bloques[j].junto && j + 1 < bloques.length && !bloques[j + 1].node.attrs.salto; j++)
        falta += Math.max(bloques[j].despues, bloques[j + 1].antes) + minimo(bloques[j + 1])
      const propio = arriba + minimo(b)
      if (y + falta > util + HOLGURA && falta <= util) nueva()
      // Con lo que le sigue no entra en ninguna hoja: al menos ella pasa entera
      else if (y + propio > util + HOLGURA && b.node.type === esquema.nodes.figura) nueva()
    }
    const { alto, trozos } = b.m
    if (y + arriba + alto - aire <= util + HOLGURA || (!trozos && b.node.type !== esquema.nodes.parrafo)) {
      y += arriba + alto
      return
    }
    // No cabe entero: se parte por renglones, filas de tabla o entradas del índice
    const partes = trozos ?? renglones(b)
    const suelto = trozos ? 1 : 2
    let desde = 0
    for (;;) {
      const libre = util - y - arriba
      const inicio = partes[desde]?.arriba ?? 0
      let n = desde
      while (n < partes.length && partes[n].abajo - inicio - aire <= libre + HOLGURA) n++
      if (n >= partes.length) {
        y += arriba + (alto - inicio)
        break
      }
      // Ni una línea sola al final de la hoja ni una sola al comienzo de la otra
      if (partes.length - n < suelto) n = partes.length - suelto
      if (n - desde < suelto) n = desde
      if (n <= desde) {
        if (y > 0 && !desde) {
          nueva()
          continue
        }
        // Una fila más alta que la hoja no se puede partir: se deja donde está
        n = Math.max(desde + 1, n)
        if (n >= partes.length) {
          y = Math.min(util, y + arriba + (alto - inicio))
          break
        }
      }
      const usado = y + arriba + partes[n].arriba - inicio
      const hueco = Math.max(-aire, util - usado) + cruce
      if (trozos && b.node.type === esquema.nodes.indice)
        cortes.push({ pos: b.pos, alto: hueco, tipo: 'entrada', n })
      else if (trozos) {
        let pos = b.pos + 1
        for (let f = 0; f < n; f++) pos += b.node.child(f).nodeSize
        cortes.push({ pos, alto: hueco, tipo: 'fila' })
      } else cortes.push({ ...dondeEmpieza(b, partes, n), alto: hueco, tipo: 'linea' })
      desde = n
      y = 0
      arriba = 0
    }
  })
  const plan: Plan = { ...SIN_PLAN, cortes, hojas: cortes.length + 1 }
  plan.entradas = titulos.map((t) => ({ ...t, hoja: hojaDe(plan, t.pos) }))
  plan.rotulos = rotulos.map((t) => ({ ...t, hoja: hojaDe(plan, t.pos) }))
  return plan
}

/**
 * Con los saltos ya puestos, corrige los que quedaron corridos un punto o dos (pasa al mezclar letras de
 * distinto tamaño): así cada hoja empieza justo en su margen y el error no llega a las siguientes.
 */
function afinar(view: EditorView, plan: Plan): Corte[] | undefined {
  const ajustes = ajustesDe(view.state.doc)
  const paso = medidas(ajustes).h + ENTRE_HOJAS
  const z = zoomDe(view)
  const arriba = view.dom.getBoundingClientRect().top
  const huecos = [...view.dom.querySelectorAll('.escCorte')]
  let previo = 0
  let cambio = false
  let h = 0
  const cortes = plan.cortes.map((c, i) => {
    let y: number | undefined
    if (c.tipo !== 'bloque') y = huecos[h++]?.getBoundingClientRect().bottom
    else y = (view.nodeDOM(c.pos) as HTMLElement | null)?.getBoundingClientRect().top
    // El texto se dibuja un poco más arriba de su sitio: se cuenta desde donde de verdad empieza
    const node = c.tipo === 'linea' ? view.state.doc.resolve(c.pos).parent : view.state.doc.nodeAt(c.pos)
    if (y !== undefined && node?.type === esquema.nodes.parrafo)
      y += (subida(vistaDe(node.attrs as AtributosParrafo, ajustes)) * z) / PT
    if (y === undefined) return c
    const corrido = (i + 1) * paso + ajustes.margenes[0] + (c.aire ?? 0) - ((y - arriba) / z) * PT
    // Más de unos puntos no es redondeo: es que falta medir otra vez
    if (Math.abs(corrido - previo) < 0.2 || Math.abs(corrido) > 12) return c
    const alto = c.alto + corrido - previo
    previo = corrido
    cambio = true
    return { ...c, alto }
  })
  return cambio ? cortes : undefined
}

// ---------- En pantalla ----------
function hueco(alto: number) {
  return () => {
    const s = document.createElement('span')
    s.className = 'escCorte'
    s.style.height = alto + 'pt'
    s.setAttribute('aria-hidden', 'true')
    return s
  }
}
function filaHueca(alto: number, columnas: number) {
  return () => {
    const tr = document.createElement('tr')
    tr.className = 'escCorte'
    tr.setAttribute('aria-hidden', 'true')
    const td = document.createElement('td')
    td.colSpan = columnas
    td.style.height = alto + 'pt'
    tr.append(td)
    return tr
  }
}

function dibujar(doc: Node, plan: Plan) {
  const lista: Decoration[] = []
  for (const c of plan.cortes) {
    const clave = c.tipo + c.alto.toFixed(2)
    if (c.dentro != null) lista.push(Decoration.node(c.pos, c.pos + 1, {}, { corte: c }))
    else if (c.tipo === 'linea')
      lista.push(Decoration.widget(c.pos, hueco(c.alto), { side: -1, key: clave, ignoreSelection: true }))
    else if (c.tipo === 'fila') {
      const tabla = doc.resolve(c.pos).parent
      let columnas = 0
      tabla.firstChild?.forEach((celda) => void (columnas += celda.attrs.colspan))
      lista.push(
        Decoration.widget(c.pos, filaHueca(c.alto, columnas), {
          side: -1,
          key: clave,
          ignoreSelection: true,
        }),
      )
    } else if (c.tipo === 'bloque') {
      const node = doc.nodeAt(c.pos)
      if (node)
        lista.push(
          Decoration.node(c.pos, c.pos + node.nodeSize, {
            class: 'escNueva',
            style: `--corte:${c.alto}pt`,
          }),
        )
    }
  }
  doc.forEach((node, pos) => {
    if (node.type !== esquema.nodes.indice) return
    const cortes = plan.cortes.filter((c) => c.tipo === 'entrada' && c.pos === pos)
    const datos = { entradas: entradasDe(plan, node.attrs.de), cortes }
    lista.push(Decoration.node(pos, pos + node.nodeSize, { 'data-v': firma({ ...plan, cortes }) }, datos))
  })
  return DecorationSet.create(doc, lista)
}

const firma = (p: Plan) =>
  p.cortes.map((c) => [c.pos, c.tipo, c.alto.toFixed(1), c.n ?? c.dentro ?? ''].join()).join(';') +
  '#' +
  [...p.entradas, ...p.rotulos].map((e) => [e.pos, e.hoja, e.nivel, e.texto].join()).join(';')

export type Avisar = (plan: Plan) => void

const alDia = new WeakMap<EditorView, () => void>()
/** Vuelve a repartir las hojas ahora mismo, sin esperar al próximo cuadro. */
export const repartirYa = (view: EditorView) => alDia.get(view)?.()

export const paginas = (avisar: Avisar) =>
  new Plugin<Estado>({
    key: clavePaginas,
    state: {
      init: () => ({ ...SIN_PLAN, crudos: [], set: DecorationSet.empty, puestos: 0 }),
      apply(tr, previo) {
        const nuevo = tr.getMeta(clavePaginas) as (Plan & { crudos: Corte[] }) | undefined
        if (nuevo) {
          const set = dibujar(tr.doc, nuevo)
          return { ...nuevo, set, puestos: set.find().length }
        }
        if (!tr.docChanged) return previo
        // Hasta que se vuelva a medir, los saltos se mueven con el texto
        const mover = <T extends { pos: number }>(c: T) => ({ ...c, pos: tr.mapping.map(c.pos) })
        return {
          hojas: previo.hojas,
          crudos: previo.crudos.map(mover),
          cortes: previo.cortes.map(mover),
          entradas: previo.entradas.map(mover),
          rotulos: previo.rotulos.map(mover),
          set: previo.set.map(tr.mapping, tr.doc),
          puestos: previo.puestos,
        }
      },
    },
    props: { decorations: (state) => clavePaginas.getState(state)?.set },
    view(view) {
      let cuadro = 0
      let espera = 0
      let seguir = false
      let vueltas = 0
      const revisar = () => {
        cuadro = 0
        if (view.isDestroyed) return
        // Mientras se compone una letra (´ + a, o el teclado del celular) no se toca el texto
        if (view.composing) {
          clearTimeout(espera)
          espera = window.setTimeout(pedir, 150)
          return
        }
        const plan = repartir(view)
        const crudos = plan.cortes
        const poner = (plan: Plan) =>
          view.dispatch(
            view.state.tr.setMeta(clavePaginas, { ...plan, crudos }).setMeta('addToHistory', false),
          )
        const antes = clavePaginas.getState(view.state)!
        // Al cambiar entero un bloque que abre hoja se pierde su salto: aunque el reparto sea el mismo, se repone
        const completo = antes.set.find().length === antes.puestos
        if (completo && firma(plan) === firma({ ...antes, cortes: antes.crudos })) {
          vueltas = 0
          return avisar(plan)
        }
        poner(plan)
        const cortes = afinar(view, plan)
        if (cortes) poner({ ...plan, cortes })
        if (seguir && view.hasFocus()) view.dispatch(view.state.tr.scrollIntoView())
        seguir = false
        avisar(plan)
        // El índice puede cambiar de alto al conocer las páginas: se mide otra vez, con un tope
        if (vueltas++ < 4) pedir()
        else vueltas = 0
      }
      const pedir = () => {
        cuadro ||= requestAnimationFrame(revisar)
      }
      const letras = () => {
        olvidarMedidas()
        pedir()
      }
      alDia.set(view, revisar)
      document.fonts?.addEventListener('loadingdone', letras)
      // La primera vez se reparte antes de mostrar nada
      queueMicrotask(() => !view.isDestroyed && revisar())
      return {
        update(v, previo) {
          if (v.state.doc === previo.doc) return
          seguir = true
          pedir()
        },
        destroy() {
          cancelAnimationFrame(cuadro)
          clearTimeout(espera)
          document.fonts?.removeEventListener('loadingdone', letras)
        },
      }
    },
  })
