// Lo que se puede tocar en el PDF: el índice lleva a cada título, las direcciones se abren y el panel de
// marcadores del lector muestra los títulos.
import type { EditorView } from 'prosemirror-view'
import { direcciones } from './direcciones'
import { ajustesDe, esquema } from './esquema'
import { medidas } from './formatos'
import { cajaDe, ENTRE_HOJAS, entradasDe, zoomDe, type Entrada, type Plan } from './paginas'

/** Un sitio del documento: la hoja, contando desde 0, y los puntos desde su borde de arriba. */
export type Sitio = { hoja: number; y: number }
export type Extras = {
  titulo: string
  enlaces: { hoja: number; caja: [number, number, number, number]; url?: string; a?: Sitio }[]
  marcadores: (Sitio & { texto: string; nivel: number })[]
}

export function extrasDe(view: EditorView, plan: Plan, titulo: string): Extras {
  const { doc } = view.state
  const { h: H } = medidas(ajustesDe(doc))
  const z = zoomDe(view)
  const origen = view.dom.getBoundingClientRect()
  const PT = 0.75 / z
  /** Hoja y altura de un punto de la pantalla. */
  const sitio = (y: number): Sitio => {
    const alto = (y - origen.top) * PT
    const hoja = Math.max(0, Math.min(plan.hojas - 1, Math.floor(alto / (H + ENTRE_HOJAS))))
    return { hoja, y: alto - hoja * (H + ENTRE_HOJAS) }
  }
  const enlaces: Extras['enlaces'] = []
  const poner = (c: DOMRect, destino: { url: string } | { a: Sitio }) => {
    const { hoja, y } = sitio(c.top + c.height / 2)
    const medio = (c.height * PT) / 2
    const x = (c.left - origen.left) * PT
    enlaces.push({ hoja, caja: [x, y - medio, x + c.width * PT, y + medio], ...destino })
  }

  const lugarDe = ({ texto, nivel, pos }: Entrada) => {
    const c = cajaDe(view, pos + 1) ?? (view.nodeDOM(pos) as HTMLElement).getBoundingClientRect()
    return punto(texto, nivel, c)
  }
  /** Una figura o una tabla empieza en su número, que puede ir un renglón más arriba que su título. */
  const rotuloEn = ({ texto, nivel, pos }: Entrada) => {
    const c = (view.nodeDOM(pos) as HTMLElement).getBoundingClientRect()
    return punto(texto, nivel, new DOMRect(c.left, c.top, c.width, Math.min(c.height, 14 / PT)))
  }
  const punto = (texto: string, nivel: number, c: DOMRect) => {
    const { hoja, y } = sitio(c.top + c.height / 2)
    // Con un poco de aire arriba, para que el título no quede pegado al borde del lector
    return { texto, nivel, hoja, y: Math.max(0, y - (c.height * PT) / 2 - 10) }
  }
  const marcadores: Extras['marcadores'] = plan.entradas.map(lugarDe)

  const rango = document.createRange()
  doc.descendants((node, pos) => {
    if (node.type === esquema.nodes.indice) {
      const filas = (view.nodeDOM(pos) as HTMLElement).querySelectorAll('.entrada:not(.vacia)')
      const { de } = node.attrs
      const sitios = de === 'titulos' ? marcadores : entradasDe(plan, de).map(rotuloEn)
      filas.forEach((fila, i) => {
        if (sitios[i]) poner(fila.getBoundingClientRect(), { a: sitios[i] })
      })
    }
    if (node.type !== esquema.nodes.parrafo) return
    if (!/https?:\/\/|www\./i.test(node.textContent)) return false
    // Una dirección puede estar repartida en varios trozos: por letras distintas o por un salto de hoja
    const trozos: { nodo: Text; desde: number }[] = []
    let texto = ''
    const paseo = document.createTreeWalker(
      view.nodeDOM(pos) as HTMLElement,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    )
    for (let t = paseo.nextNode(); t; t = paseo.nextNode()) {
      if (t.nodeName === 'BR') texto += '\n'
      if (!(t instanceof Text) || t.parentElement!.closest('.escCorte, [data-fuera]')) continue
      trozos.push({ nodo: t, desde: texto.length })
      texto += t.data
    }
    for (const { desde: inicio, hasta, url } of direcciones(texto)) {
      // Una caja por renglón
      let caja: DOMRect | undefined
      for (const { nodo, desde } of trozos) {
        const a = Math.max(0, inicio - desde)
        const b = Math.min(nodo.length, hasta - desde)
        if (a >= b) continue
        rango.setStart(nodo, a)
        rango.setEnd(nodo, b)
        for (const c of rango.getClientRects()) {
          if (c.width < 0.5) continue
          if (caja && Math.abs(caja.top - c.top) < c.height / 2) {
            caja = new DOMRect(caja.left, caja.top, c.right - caja.left, caja.height)
            continue
          }
          if (caja) poner(caja, { url })
          caja = c
        }
      }
      if (caja) poner(caja, { url })
    }
    return false
  })
  return { titulo, enlaces, marcadores }
}
