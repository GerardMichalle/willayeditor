// Cómo se ven y se manejan las piezas que no son texto: tablas, imágenes e índice.
import type { Node } from 'prosemirror-model'
import { NodeSelection, Plugin } from 'prosemirror-state'
import type { Decoration, EditorView, NodeView } from 'prosemirror-view'
import { ajustarFigura, llevar } from './arrastre'
import { AIRE, ajustesDe, izquierdaDe, type AtributosFigura } from './esquema'
import { medidas, type IndiceDe } from './formatos'
import { zoomDe, type Corte, type Entrada } from './paginas'

const PT = 0.75

/** Ancho disponible para el texto, en puntos. */
export const anchoUtil = (doc: Node) => {
  const a = ajustesDe(doc)
  return medidas(a).w - a.margenes[1] - a.margenes[3]
}
export const altoUtil = (doc: Node) => {
  const a = ajustesDe(doc)
  return medidas(a).h - a.margenes[0] - a.margenes[2]
}

export function columnasDe(tabla: Node) {
  let n = 0
  tabla.firstChild?.forEach((c) => void (n += c.attrs.colspan))
  return n
}
/** Parte del ancho que le toca a cada columna; suman 1. */
export function anchosDe(tabla: Node): number[] {
  const n = columnasDe(tabla)
  const a = tabla.attrs.anchos as number[] | null
  if (!a || a.length !== n) return Array(n).fill(1 / n)
  const total = a.reduce((s, x) => s + x, 0)
  return a.map((x) => x / total)
}

// ---------- Tabla ----------
export class VistaTabla implements NodeView {
  dom: HTMLTableElement
  contentDOM: HTMLElement
  private cols = document.createElement('colgroup')
  constructor(private node: Node) {
    this.dom = document.createElement('table')
    this.contentDOM = document.createElement('tbody')
    this.dom.append(this.cols, this.contentDOM)
    this.pintar()
  }
  private pintar() {
    this.dom.dataset.lineas = this.node.attrs.lineas
    this.anchos(anchosDe(this.node))
  }
  /** También se usa mientras se arrastra el borde de una columna. */
  anchos(a: number[]) {
    while (this.cols.children.length < a.length) this.cols.append(document.createElement('col'))
    while (this.cols.children.length > a.length) this.cols.lastChild!.remove()
    a.forEach((x, i) => ((this.cols.children[i] as HTMLElement).style.width = (x * 100).toFixed(3) + '%'))
  }
  update(node: Node) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.pintar()
    return true
  }
  ignoreMutation(m: { type: string; target: globalThis.Node }) {
    return m.type === 'attributes' && (m.target === this.dom || this.cols.contains(m.target))
  }
}

/** Arrastrar el borde entre dos columnas reparte su ancho sin que la tabla se salga de la hoja. */
export const anchoColumnas = () => {
  type Borde = { tabla: HTMLTableElement; pos: number; col: number }
  const buscar = (view: EditorView, e: MouseEvent): Borde | undefined => {
    const celda = (e.target as HTMLElement).closest?.('td,th') as HTMLTableCellElement | null
    const tabla = celda?.closest('table')
    if (!celda || !tabla || !view.dom.contains(tabla) || celda.closest('.escCorte')) return
    const c = celda.getBoundingClientRect()
    const lado = Math.abs(e.clientX - c.right) < 5 ? 1 : Math.abs(e.clientX - c.left) < 5 ? 0 : -1
    if (lado < 0) return
    const t = tabla.getBoundingClientRect()
    const x = (lado ? c.right : c.left) - t.left
    const pos = view.posAtDOM(tabla.tBodies[0], 0) - 1
    const node = view.state.doc.nodeAt(pos)
    if (!node) return
    let suma = 0
    const anchos = anchosDe(node)
    for (let col = 0; col < anchos.length - 1; col++) {
      suma += anchos[col] * t.width
      if (Math.abs(suma - x) < 6) return { tabla, pos, col }
    }
  }
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousemove(view, e) {
          if (!e.buttons) view.dom.classList.toggle('moverColumna', !!buscar(view, e))
        },
        mousedown(view, e) {
          if (e.button) return false
          const b = buscar(view, e)
          const node = b && view.state.doc.nodeAt(b.pos)
          if (!b || !node) return false
          e.preventDefault()
          const inicio = anchosDe(node)
          const total = b.tabla.getBoundingClientRect().width
          const cols = b.tabla.querySelectorAll<HTMLElement>('col')
          let ahora = inicio
          const mover = (m: PointerEvent | MouseEvent) => {
            const junto = inicio[b.col] + inicio[b.col + 1]
            const min = Math.min(0.04, junto / 2)
            const izq = Math.max(min, Math.min(junto - min, inicio[b.col] + (m.clientX - e.clientX) / total))
            ahora = inicio.map((x, i) => (i === b.col ? izq : i === b.col + 1 ? junto - izq : x))
            ahora.forEach((x, i) => (cols[i].style.width = (x * 100).toFixed(3) + '%'))
          }
          const soltar = () => {
            window.removeEventListener('mousemove', mover)
            window.removeEventListener('mouseup', soltar)
            view.dom.classList.remove('moverColumna')
            if (ahora !== inicio) view.dispatch(view.state.tr.setNodeAttribute(b.pos, 'anchos', ahora))
          }
          window.addEventListener('mousemove', mover)
          window.addEventListener('mouseup', soltar)
          return true
        },
      },
    },
  })
}

// ---------- Imagen ----------
export class VistaFigura implements NodeView {
  dom = document.createElement('div')
  private img = document.createElement('img')
  private marco = document.createElement('span')
  constructor(
    private node: Node,
    private view: EditorView,
    private pos: () => number | undefined,
  ) {
    this.dom.className = 'escFigura'
    this.marco.append(this.img)
    this.dom.append(this.marco)
    for (const lado of ['ai', 'ad', 'bi', 'bd']) {
      const t = document.createElement('i')
      t.className = 'tirador ' + lado
      t.title = 'Arrastra para cambiar el tamaño'
      t.addEventListener('pointerdown', (e) => this.estirar(e, lado[1] === 'd' ? 1 : -1))
      this.marco.append(t)
    }
    this.marco.addEventListener('pointerdown', (e) => {
      const tocada = this.dom.classList.contains('elegida')
      // Con el dedo, el primer toque la elige y así la hoja se puede deslizar por encima de ella
      if (e.button || !e.isPrimary || (e.pointerType === 'touch' && !tocada)) return
      this.elegir(e.pointerType !== 'touch')
      const pos = this.pos()
      if (pos != null) llevar(this.view, pos, this.marco, e)
    })
    this.marco.addEventListener('mousedown', (e) => e.preventDefault())
    this.marco.addEventListener('click', () => this.elegir(false))
    this.pintar()
  }
  private elegir(enfocar: boolean) {
    const { state } = this.view
    const pos = this.pos()
    if (pos == null) return
    if (state.selection.from !== pos || !(state.selection instanceof NodeSelection))
      this.view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)))
    if (enfocar) this.view.focus()
  }
  private pintar() {
    const a = this.node.attrs as AtributosFigura
    if (this.img.getAttribute('src') !== a.src) this.img.src = a.src
    this.img.alt = a.alt
    this.img.draggable = false
    this.dom.style.marginTop = a.y ? AIRE.figura[0] + a.y + 'pt' : ''
    this.medida(a)
  }
  private medida(a: AtributosFigura) {
    this.dom.dataset.alinear = a.x == null ? a.alinear : 'left'
    this.dom.style.paddingLeft = a.x == null ? '' : izquierdaDe(a, anchoUtil(this.view.state.doc)) + 'pt'
    this.marco.style.width = a.w + 'pt'
    this.marco.style.height = a.h + 'pt'
  }
  private estirar(e: PointerEvent, sentido: number) {
    e.preventDefault()
    e.stopPropagation()
    const a = this.node.attrs as AtributosFigura
    const z = zoomDe(this.view)
    // Centrada, crece por los dos lados a la vez
    const doble = a.x == null && a.alinear === 'center' ? 2 : 1
    const razon = a.h / a.w
    const { doc } = this.view.state
    const ancho = anchoUtil(doc)
    // En un sitio propio, el lado contrario no se mueve
    const lugar = a.x == null ? ancho : sentido > 0 ? ancho - a.x : a.x + a.w
    const max = Math.min(lugar, (altoUtil(doc) - 24) / razon)
    let w = a.w
    const nueva = () => ({
      w,
      h: w * razon,
      x: a.x == null || sentido > 0 ? a.x : Math.max(0, a.x + a.w - w),
      // Crece sobre el espacio que tenía arriba, sin empujar lo de abajo
      y: Math.max(0, Math.min(a.y, a.y + a.h - w * razon)),
    })
    const mover = (m: PointerEvent) => {
      w = Math.max(24, Math.min(max, a.w + (((m.clientX - e.clientX) * sentido * doble) / z) * PT))
      this.medida({ ...a, ...nueva() })
    }
    const soltar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      const pos = this.pos()
      if (pos == null || w === a.w) return
      this.view.dispatch(ajustarFigura(this.view.state.tr, pos, nueva()))
      this.view.focus()
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }
  update(node: Node) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.pintar()
    return true
  }
  selectNode() {
    this.dom.classList.add('elegida')
  }
  deselectNode() {
    this.dom.classList.remove('elegida')
  }
  stopEvent(e: Event) {
    return /^(pointer|mouse|touch|drag|click|dblclick)/.test(e.type)
  }
  ignoreMutation() {
    return true
  }
}

// ---------- Índice ----------
const SIN_ENTRADAS: Record<IndiceDe, string> = {
  titulos: 'Aquí aparecerán tus títulos con su número de página',
  tablas: 'Aquí aparecerán tus tablas cuando les pongas título',
  figuras: 'Aquí aparecerán tus figuras cuando les pongas título',
}
export class VistaIndice implements NodeView {
  dom = document.createElement('div')
  private hecho = ''
  constructor(
    private node: Node,
    private view: EditorView,
    deco: readonly Decoration[],
  ) {
    this.dom.className = 'escIndice'
    this.dom.setAttribute('aria-label', 'Índice')
    this.pintar(deco)
  }
  private pintar(deco: readonly Decoration[]) {
    const datos = deco
      .map((d) => d.spec as { entradas?: Entrada[]; cortes?: Corte[] })
      .find((d) => d.entradas)
    const entradas = datos?.entradas ?? []
    const cortes = datos?.cortes ?? []
    const de = this.node.attrs.de as IndiceDe
    const clave = JSON.stringify([de, entradas, cortes])
    if (clave === this.hecho) return
    this.hecho = clave
    const partes: HTMLElement[] = []
    if (!entradas.length) {
      const p = document.createElement('p')
      p.className = 'entrada vacia'
      p.textContent = SIN_ENTRADAS[de]
      partes.push(p)
    }
    entradas.forEach((e, i) => {
      const corte = cortes.find((c) => c.n === i)
      if (corte) {
        const hueco = document.createElement('div')
        hueco.className = 'escCorte'
        hueco.style.height = corte.alto + 'pt'
        partes.push(hueco)
      }
      const p = document.createElement('p')
      p.className = 'entrada'
      p.dataset.nivel = String(e.nivel)
      p.title = 'Ir a ' + e.texto
      const [texto, hoja] = [document.createElement('span'), document.createElement('b')]
      texto.textContent = e.texto
      hoja.textContent = String(e.hoja + 1)
      p.append(texto, document.createElement('i'), hoja)
      p.addEventListener('dblclick', () => {
        const donde = this.view.nodeDOM(e.pos)
        if (donde instanceof HTMLElement) donde.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
      partes.push(p)
    })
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
