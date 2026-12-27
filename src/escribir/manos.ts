// Max en la hoja que se está escribiendo: qué texto tiene y cómo lo cambia, lo marca o lo borra a la vista. Los pasos y el
// cursor son los mismos que en un PDF (MaxManos.tsx); aquí cada cambio es formato de verdad y sale en el PDF y en Word.
import { closeHistory } from 'prosemirror-history'
import type { Node } from 'prosemirror-model'
import { Selection, TextSelection, type Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import type { Manejo } from '../MaxManos'
import type { Area } from '../model'
import { llano, type Accion, type Cuadro, type Hace, type Lectura } from '../ordenes'
import { aTexto } from './apa'
import { ajustesDe, esquema, esRotulo, vistaDe, type AtributosParrafo } from './esquema'
import { medidas } from './formatos'
import { ENTRE_HOJAS, hojaDe, planDe, zoomDe } from './paginas'
import { claveRangos, correr, rangosDe, type Rango } from './rangos'

const { nodes: N, marks: M } = esquema
const PT = 0.75
/** Una cita ocupa un solo sitio en el documento: así cada letra leída cae en su posición. */
const CITA = '\ufffc'
const textoDe = (parrafo: Node) =>
  parrafo.textBetween(0, parrafo.content.size, '', (hoja) => (hoja.type === N.renglon ? '\n' : CITA))
const legible = (s: string) => !!s.replaceAll(CITA, '').trim()

export function estaVacia(doc: Node) {
  let vacia = true
  doc.descendants((n) => {
    if (vacia && n.isText && n.text!.trim()) vacia = false
    return vacia
  })
  return vacia
}

const llevaTitulo = (n: Node) =>
  /^(titulo|portadaTitulo)$/.test(n.attrs.estilo) && !n.textContent.startsWith('Índice')
function tamanoDe(n: Node, doc: Node) {
  const propio = n.firstChild?.marks.find((m) => m.type === M.tamano)?.attrs.pt as number | undefined
  return propio ?? vistaDe(n.attrs as AtributosParrafo, ajustesDe(doc)).tam
}

/** La hoja como la entiende ordenes.ts: un cuadro por párrafo, con su posición como nombre. */
export function leerHoja({ state }: EditorView): Lectura {
  const { doc } = state
  const plan = planDe(state)
  const fuentes: string[] = []
  const parrafos: { pos: number; n: Node; text: string }[] = []
  /** ¿Tiene sitio para el título, aunque todavía no se haya escrito? */
  let conTitulo = false
  doc.descendants((n, pos) => {
    if (n.type === N.cita) fuentes.push(llano(aTexto(n.attrs.trozos)))
    if (!n.isTextblock) return true
    conTitulo ||= llevaTitulo(n)
    const text = textoDe(n)
    if (n.attrs.ref) fuentes.push(llano(text))
    else if (legible(text)) parrafos.push({ pos, n, text })
    return text.includes(CITA)
  })
  /** Dónde empieza cada hoja */
  const desde = (h: number) => (h <= 0 ? 0 : (plan.cortes[h - 1]?.pos ?? Infinity))
  return {
    hojas: plan.hojas,
    vacio: parrafos.length ? '' : 'Tu hoja está vacía. Escribe algo y pídeme el cambio',
    deFuente: (texto) => fuentes.some((f) => f.includes(llano(texto).trim())),
    cuadros: (solo) =>
      parrafos.flatMap(({ pos, n, text }): Cuadro[] => {
        const de = pos + 1
        const pagina = hojaDe(plan, de)
        if (solo !== undefined) {
          // De un párrafo que sigue en otra hoja solo cuenta la parte que está en la pedida
          const x = Math.max(0, desde(solo) - de)
          const y = Math.min(text.length, desde(solo + 1) - de)
          if (y <= x) return []
          text = ' '.repeat(x) + text.slice(x, y) + ' '.repeat(text.length - y)
          if (!legible(text)) return []
        }
        return [
          {
            pagina: solo ?? pagina,
            id: String(pos),
            text,
            llano: llano(text),
            size: tamanoDe(n, doc),
            ...(conTitulo && { titulo: llevaTitulo(n) }),
          },
        ]
      }),
  }
}

const inicioDe = (a: Accion) => Number(a.id) + 1 + a.at
/** La hoja donde está cada cosa de verdad: un párrafo puede empezar en una y seguir en otra. */
export const ubicar = ({ state }: EditorView, acciones: Accion[]) =>
  acciones.map((a) => ({ ...a, pagina: hojaDe(planDe(state), inicioDe(a)) }))

/** La hoja que se está viendo, aunque el cursor haya quedado en otra. */
export function hojaALaVista(view: EditorView, superficie: HTMLElement) {
  const s = superficie.getBoundingClientRect()
  const paso = ((medidas(ajustesDe(view.state.doc)).h + ENTRE_HOJAS) * zoomDe(view)) / PT
  const n = Math.floor((s.top + s.height / 2 - view.dom.getBoundingClientRect().top) / paso)
  return Math.max(0, Math.min(planDe(view.state).hojas - 1, n))
}

/** Suelta lo que estaba elegido, para que se vea lo que elige Max. */
export function soltar(view: EditorView) {
  const { selection: s, tr } = view.state
  if (s instanceof TextSelection && s.empty) return
  const cerca = Selection.findFrom(s.$head, -1, true) ?? Selection.findFrom(s.$head, 1, true)
  if (cerca) view.dispatch(tr.setSelection(TextSelection.create(tr.doc, cerca.head)))
}

/** A qué altura de la letra va cada línea, y su grosor, según el alto del renglón. */
const LINEA = { subraya: 0.89, tacha: 0.57 }
const GROSOR = 0.055
const MARCA = {
  resalta: M.resaltado.create(),
  subraya: M.subrayado.create(),
  tacha: M.tachado.create(),
}
const BOTON: Partial<Record<Hace, string>> = {
  resalta: 'Resaltar',
  subraya: 'Subrayado',
  tacha: 'Más opciones de letra',
}

export function crearManejo(view: EditorView, superficie: HTMLElement, acciones: Accion[]): Manejo {
  const alEmpezar = view.state.doc
  let rangos: Rango[] = acciones.map((a) => ({ de: inicioDe(a), a: inicioDe(a) + a.largo }))
  const claves = acciones.map((a) => [a.id, a.at, a.largo].join())
  /** Cambios que todavía no se ven */
  let tr: Transaction | undefined
  let primera: Transaction | undefined
  let escribiendo: Accion | undefined
  let porMarcar: Accion | undefined

  const rangoDe = (a: Accion) => rangos[acciones.indexOf(a)]
  const hacer = (cambio: (t: Transaction) => void) => {
    tr ??= view.state.tr
    const van = tr.mapping.maps.length
    cambio(tr)
    if (tr.mapping.maps.length > van) {
      const { mapping } = tr
      rangos = rangos.map((r) => correr(r, mapping.slice(van)))
    }
  }
  const poner = () => {
    if (!tr) return
    // Todo lo que hace Max se deshace de una vez: el historial junta lo que viene después con lo primero
    if (primera) tr.setMeta('appendedTransaction', primera)
    else primera = closeHistory(tr)
    const lista = tr.setMeta(claveRangos, { rangos })
    tr = undefined
    view.dispatch(lista)
    rangos = rangosDe(view.state)
  }

  /** Pone el texto nuevo con la letra del que reemplaza. Lo que ya tecleó se queda. */
  const cambiar = (a: Accion, letras?: number) => {
    const { de, a: hasta } = rangoDe(a)
    const nuevo = a.por!.slice(0, letras)
    const van = escribiendo === a ? hasta - de : 0
    escribiendo = a
    if (nuevo.length > van)
      hacer((t) => {
        const marcas = t.doc.nodeAt(de)?.marks
        if (van) t.insert(hasta, esquema.text(nuevo.slice(van), marcas))
        else t.replaceWith(de, hasta, esquema.text(nuevo, marcas))
      })
    // «y resáltalo» apunta al mismo sitio, que ahora tiene otro texto
    const clave = claves[acciones.indexOf(a)]
    rangos = rangos.map((r, i) => (claves[i] === clave ? { de, a: de + nuevo.length } : r))
  }
  const borrar = (a: Accion) =>
    hacer((t) => {
      const r = rangoDe(a)
      const $de = t.doc.resolve(r.de)
      const parrafo = $de.parent
      const texto = textoDe(parrafo)
      let x = $de.parentOffset
      let y = x + r.a - r.de
      // Que no queden dos espacios ni uno suelto antes de la coma. Un tabulador es de la plantilla y se queda
      if (!x || /\s/.test(texto[x - 1])) while (texto[y] === ' ') y++
      if (y === texto.length || /[\s.,;:)]/.test(texto[y])) while (texto[x - 1] === ' ') x--
      // Ni un renglón vacío donde estaba
      if (texto[y] === '\n' && (!x || texto[x - 1] === '\n')) y++
      else if (y === texto.length && texto[x - 1] === '\n') x--
      const { salto, guia } = parrafo.attrs as AtributosParrafo
      const sobra = !x && y === texto.length && $de.depth === 1 && t.doc.childCount > 1
      if (sobra && !salto && !guia && !esRotulo(parrafo)) t.delete($de.before(), $de.after())
      else t.delete($de.start() + x, $de.start() + y)
    })
  const marca = (a: Accion) =>
    hacer((t) => {
      const { de, a: hasta } = rangoDe(a)
      t.addMark(de, hasta, MARCA[a.hace as keyof typeof MARCA])
    })

  /** Un recuadro por renglón, en la pantalla, aunque el texto cambie de letra o siga en otra hoja. */
  const zonas = (a: Accion): Area[] => {
    const r = rangoDe(a)
    if (r.de >= r.a) return []
    const parrafo = view.nodeDOM(view.state.doc.resolve(r.de).before()) as HTMLElement | null
    if (!parrafo) return []
    const salida: Area[] = []
    const sumar = (c: DOMRect) => {
      if (c.width < 0.5) return
      const u = salida.at(-1)
      if (u && Math.abs(u.y + u.h / 2 - c.top - c.height / 2) < Math.max(u.h, c.height) / 2) {
        const y = Math.min(u.y, c.top)
        const derecha = Math.max(u.x + u.w, c.right)
        u.h = Math.max(u.y + u.h, c.bottom) - y
        u.y = y
        u.x = Math.min(u.x, c.left)
        u.w = derecha - u.x
      } else salida.push({ x: c.left, y: c.top, w: c.width, h: c.height })
    }
    const inicio = view.domAtPos(r.de, 1)
    const fin = view.domAtPos(r.a, -1)
    const todo = document.createRange()
    todo.setStart(inicio.node, inicio.offset)
    todo.setEnd(fin.node, fin.offset)
    const trozo = document.createRange()
    const paseo = document.createTreeWalker(parrafo, NodeFilter.SHOW_TEXT)
    for (let t = paseo.nextNode() as Text | null; t; t = paseo.nextNode() as Text | null) {
      if (!todo.intersectsNode(t) || t.parentElement!.closest('.escCorte')) continue
      trozo.setStart(t, t === inicio.node ? inicio.offset : 0)
      trozo.setEnd(t, t === fin.node ? fin.offset : t.length)
      for (const c of trozo.getClientRects()) sumar(c)
    }
    return salida
  }

  return {
    superficie,
    // En el celular el renglón ocupa todo el ancho: ya se ve entero
    lados: [0, 4],
    hoja: () => superficie.querySelector('.escEscala'),
    texto(a) {
      const { de, a: hasta } = rangoDe(a)
      return de < hasta ? (tr?.doc ?? view.state.doc).textBetween(de, hasta) : undefined
    },
    zonas,
    cuadro(a) {
      const [z] = zonas(a)
      if (z) return z
      const c = view.coordsAtPos(Math.min(rangoDe(a).de, view.state.doc.content.size))
      return { x: c.left, y: c.top, w: 1, h: c.bottom - c.top }
    },
    pasar: () => false,
    aplicar(a) {
      if (a.hace === 'cambia') cambiar(a)
      else if (a.hace === 'borra') borrar(a)
      else marca(a)
    },
    mostrar() {
      if (porMarcar) marca(porMarcar)
      porMarcar = undefined
      poner()
    },
    marcar(a) {
      porMarcar = a
      if (a.hace === 'resalta')
        return zonas(a).map((z) => ({ ...z, tono: 'color-mix(in srgb, #ffe234 42%, transparent)' }))
      const { node } = view.domAtPos(rangoDe(a).de, 1)
      const tono = getComputedStyle(node instanceof Element ? node : node.parentElement!).color
      return zonas(a).map((z) => ({
        ...z,
        y: z.y + z.h * LINEA[a.hace as keyof typeof LINEA],
        h: Math.max(1, z.h * GROSOR),
        tono,
      }))
    },
    escribir(a, letras) {
      if (a.hace === 'cambia') cambiar(a, letras)
      else borrar(a)
      poner()
    },
    punta: () => (escribiendo ? zonas(escribiendo).at(-1) : undefined),
    asentado: () => true,
    boton: (hace) => (BOTON[hace] ? document.querySelector(`.escBarra [title^="${BOTON[hace]}"]`) : null),
    version: () => (view.state.doc === alEmpezar ? undefined : view.state.doc),
    cerrar() {
      if (view.isDestroyed) return
      // Lo que se escriba después se deshace aparte
      const cierre = closeHistory(view.state.tr)
      const hallado = acciones[0].hace === 'busca' ? rangoDe(acciones[0]) : undefined
      if (hallado) cierre.setSelection(TextSelection.create(cierre.doc, hallado.a))
      view.dispatch(cierre.setMeta(claveRangos, { rangos: [], hallado }))
    },
  }
}
