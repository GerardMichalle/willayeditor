// Sitios del documento que no se pierden mientras cambia: cada uno se corre con el texto que lo rodea.
import { Plugin, PluginKey } from 'prosemirror-state'
import type { Mappable } from 'prosemirror-transform'
import { Decoration, DecorationSet } from 'prosemirror-view'

/** Si `de` es igual a `a`, ese texto ya no existe. */
export type Rango = { de: number; a: number }
export const correr = (r: Rango, por: Mappable): Rango => {
  const de = por.map(r.de, 1)
  return { de, a: Math.max(de, por.map(r.a, -1)) }
}

type Estado = {
  rangos: Rango[]
  /** Lo que Max encontró: queda señalado hasta que se escriba o se toque otra parte. */
  hallado?: Rango
}
export const claveRangos = new PluginKey<Estado>('rangos')
export const rangosDe = (state: Parameters<typeof claveRangos.getState>[0]) =>
  claveRangos.getState(state)?.rangos ?? []

export const rangos = () =>
  new Plugin<Estado>({
    key: claveRangos,
    state: {
      init: () => ({ rangos: [] }),
      apply(tr, previo) {
        const puesto = tr.getMeta(claveRangos) as Estado | undefined
        if (puesto) return puesto
        if (!tr.docChanged && !(tr.selectionSet && previo.hallado)) return previo
        if (!previo.rangos.length && !previo.hallado) return previo
        return { rangos: previo.rangos.map((r) => correr(r, tr.mapping)) }
      },
    },
    props: {
      decorations(state) {
        const { hallado } = claveRangos.getState(state)!
        return (
          hallado &&
          DecorationSet.create(state.doc, [Decoration.inline(hallado.de, hallado.a, { class: 'escHallado' })])
        )
      },
    },
  })
