// Lo que hace Max en el documento, sin pantalla: dónde queda cada texto en la hoja y cómo aplicar cada cambio.
// MaxManos.tsx lo muestra paso a paso con su cursor.
import { figuraEntre, PLUMA } from './dibujoModelo'
import {
  fitSuggestion,
  fresh,
  issue,
  layout,
  update,
  widthOf,
  type Area,
  type Block,
  type Sheet,
} from './model'
import type { Accion } from './ordenes'

/** Cómo está impreso un texto del PDF: cuánto más ancha es su letra que la que la imita y si llega parejo a los dos lados. */
function impreso(b: Block, lines: string[]) {
  if (!b.native || b.changed) return { k: 1, parejo: b.align === 'justify' }
  const k = b.w / Math.max(1, ...lines.map((l) => widthOf(l, b)))
  return {
    k: Math.max(0.85, Math.min(1.2, k)),
    parejo: b.align === 'justify' || (lines.length > 1 && k > 1.012),
  }
}

/** Rectángulos que ocupan las letras `at` a `at + largo` de un cuadro, uno por renglón, en puntos de la hoja. */
export function zonas(p: Sheet, b: Block, at: number, largo: number): Area[] {
  const { lines = [], text, w } = layout(b, p)
  const plano = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').length
  const desde = plano(b.text.slice(0, at))
  const hasta = plano(b.text.slice(0, at + largo))
  const { k, parejo } = impreso(b, lines)
  const alto = b.size * b.lineHeight
  const letra = Math.min(alto, b.size * 1.22)
  let sigue = 0
  return lines.flatMap((linea, n) => {
    const inicio = Math.max(sigue, text.indexOf(linea, sigue))
    sigue = inicio + linea.length
    const a = Math.max(desde, inicio)
    const z = Math.min(hasta, sigue)
    if (z <= a) return []
    const natural = widthOf(linea, b)
    const sobra = (w - natural) / Math.max(1, linea.split(' ').length - 1)
    // En un párrafo parejo cada renglón, menos el último, se estira abriendo sus espacios
    const estirado =
      parejo && n < lines.length - 1 && (!b.changed || text[sigue] !== '\n') && sobra < b.size * 0.6
    const hastaAqui = (s: string) =>
      estirado ? widthOf(s, b) + (s.split(' ').length - 1) * sobra : widthOf(s, b) * (parejo ? 1 : k)
    const ancho = hastaAqui(linea)
    const corre = b.align === 'center' ? (w - ancho) / 2 : b.align === 'right' ? w - ancho : 0
    const x = hastaAqui(linea.slice(0, a - inicio))
    return [
      {
        x: b.x + corre + x,
        y: b.y + n * alto + (alto - letra) / 2,
        w: hastaAqui(linea.slice(0, z - inicio)) - x,
        h: letra,
      },
    ]
  })
}

/**
 * El cuadro con un texto nuevo, sin que se note que cambió: las palabras se vuelven a repartir entre los renglones del párrafo
 * y lo que estaba centrado sigue centrado. `at` y `largo`: lo que se reemplaza.
 */
export function reescrito(b: Block, p: Sheet, text: string, at: number, largo: number): Partial<Block> {
  if (b.note || b.angle || !b.native) return { text }
  const viejas = b.text.split('\n')
  if (viejas.length === 1) {
    const centrado = Math.abs(b.x + b.w / 2 - p.w / 2) < 4 && b.w < p.w * 0.72 && b.align === 'left'
    if (!centrado || b.fixed) return { text }
    const w = Math.min(p.w - 10, widthOf(text, b) + 3)
    return { text, x: b.x + (b.w - w) / 2, w }
  }
  const { k, parejo } = impreso(b, viejas)
  /** ¿Bajó de renglón porque no cabía, o a propósito? */
  const porAncho = viejas.map((linea, n) => {
    const palabra = viejas[n + 1]?.trimStart().split(' ')[0]
    return !!palabra && !/\p{L}-$/u.test(linea) && widthOf(linea + ' ' + palabra, b) * k > b.w - 1
  })
  const donde = b.text.slice(0, at).split('\n').length - 1
  const hasta = b.text.slice(0, at + largo).split('\n').length - 1
  let desde = hasta
  // Para que siga parejo a los dos lados hace falta el párrafo entero
  const justo = parejo && porAncho.filter(Boolean).length > 1
  if (justo) for (desde = donde; desde > 0 && porAncho[desde - 1]; ) desde--
  let fin = hasta
  while (porAncho[fin]) fin++
  if (desde === fin) return { text }
  const crece = text.length - b.text.length
  const nuevo = text.split('')
  let q = -1
  viejas.forEach((linea, n) => {
    q += linea.length + 1
    if (n < desde || n >= fin || (n >= donde && n < hasta)) return
    nuevo[n < donde ? q : q + crece] = ' '
  })
  return { text: nuevo.join(''), fixed: true, ...(justo && { align: 'justify' as const }) }
}

/** Va aplicando las acciones y recuerda cuánto se corrió cada texto con los cambios anteriores. */
export function crearTrabajo(inicio: Sheet[]) {
  let hojas = inicio
  const corrido = new Map<string, { at: number; cuanto: number }[]>()
  const poner = (n: number, hoja: Sheet) => {
    hojas = hojas.map((h, i) => (i === n ? hoja : h))
    return hojas
  }
  return {
    get hojas() {
      return hojas
    },
    /** Dónde está ahora lo que hay que tocar; sin definir si ya no existe. */
    donde(a: Accion) {
      const p = hojas[a.pagina]
      const b = p?.blocks.find((o) => o.id === a.id)
      if (!b) return
      const at = (corrido.get(a.id) ?? []).reduce((s, c) => s + (c.at < a.at ? c.cuanto : 0), a.at)
      // Si acaba de cambiar, ahí está el texto nuevo
      const largo = a.hace !== 'cambia' && a.por !== undefined ? a.por.length : a.largo
      return at + largo <= b.text.length ? { p, b, at, largo } : undefined
    },
    /** Cambia o borra el texto. Con `letras`, escribe solo las primeras: así se ve teclear. */
    escribir(a: Accion, sitio: { b: Block; at: number; largo: number }, letras = Infinity) {
      const p = hojas[a.pagina]
      const { b, at, largo } = sitio
      let antes = b.text.slice(0, at)
      let luego = b.text.slice(at + largo)
      let renglon = false
      const nuevo = a.hace === 'borra' ? '' : (a.por ?? '').slice(0, letras)
      if (a.hace === 'borra') {
        // Que no queden dos espacios ni uno suelto antes de la coma
        if (/(^|\s)$/.test(antes)) luego = luego.replace(/^[^\S\n]+/, '')
        if (/^([\s.,;:)]|$)/.test(luego)) antes = antes.replace(/[^\S\n]+$/, '')
        if (!(antes + luego).trim()) return poner(a.pagina, update(p, b.id, null))
        renglon = /(^|\n)$/.test(antes) && luego.startsWith('\n')
        if (renglon) luego = luego.slice(1)
      }
      const junto = antes + nuevo + luego
      const cambio = renglon ? { text: junto } : reescrito(b, p, junto, at, largo)
      const text = cambio.text!
      let hoja = update(p, b.id, cambio)
      if (letras >= (a.por?.length ?? 0)) {
        corrido.set(a.id, [...(corrido.get(a.id) ?? []), { at: a.at, cuanto: text.length - b.text.length }])
        // Si el texto nuevo ya no cabe y basta con encoger un poco la letra, la encoge
        if (issue(hoja, hoja.blocks.find((o) => o.id === b.id)!) && !b.note) {
          const size = fitSuggestion(p, b, text)
          if (size && size < b.size && size >= b.size * 0.85)
            hoja = update(p, b.id, { ...cambio, x: b.x, w: b.w, size, fixed: true })
        }
      }
      return poner(a.pagina, hoja)
    },
    /** Resalta, subraya o tacha: una marca por renglón. */
    marcar(a: Accion, sitio: { p: Sheet; b: Block; at: number; largo: number }) {
      const { p, b, at, largo } = sitio
      const nuevos = zonas(p, b, at, largo).map(({ x, y, w, h }): Block => {
        if (a.hace === 'resalta')
          return { ...fresh(x - 1, y), kind: 'mark', color: '#ffe234', text: '', w: w + 2, h }
        const alto = y + h / 2 + b.size * (a.hace === 'subraya' ? 0.5 : 0.1)
        const color = a.hace === 'subraya' ? b.color : PLUMA.color
        const pluma = { ...PLUMA, figura: 'linea' as const, color, grosor: Math.max(0.8, b.size / 14) }
        return figuraEntre(pluma, { x, y: alto }, { x: x + w, y: alto }, false)
      })
      return poner(a.pagina, { ...p, blocks: [...p.blocks, ...nuevos] })
    },
  }
}
export type Trabajo = ReturnType<typeof crearTrabajo>
export const escribe = (a: Accion) => a.hace === 'cambia' || a.hace === 'borra'

/** Lo que Max cuenta al terminar. */
export function resumen(hechas: Accion[], total: number, detenido: boolean) {
  const n = hechas.length
  if (!n) return 'No cambié nada'
  if (hechas.every((a) => a.hace === 'busca')) return `Está en la página ${hechas[0].pagina + 1}`
  if (detenido && n < total) return `Me detuve. Alcancé a hacer ${n} de ${total} cambios`
  return n === 1 ? 'Listo, 1 cambio' : `Listo, ${n} cambios`
}
