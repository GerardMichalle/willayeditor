import { Undo2 } from 'lucide-react'
import { MaxCara } from './Max'
import type { Hecho } from './MaxManos'
import type { Sheet } from './model'

/** Un pedido y lo que contesta Max. Sin `dice`, todavía está trabajando en la hoja. */
export type Charla = { pide: string; dice?: string; hojas?: Sheet[]; deshecho?: boolean }
export const charlaDe = (pide: string, { hechas, texto, hojas }: Hecho): Charla => ({
  pide,
  dice: texto,
  hojas: hechas.some((a) => a.hace !== 'busca') ? hojas : undefined,
})
/** Mientras nadie toque nada más, lo último que se hizo en el documento es lo de Max y se puede deshacer desde aquí. */
export const reversible = (c: Charla | undefined, pages: Sheet[]) =>
  !!c?.hojas && !c.deshecho && c.hojas === pages
export const revertida = (c: Charla): Charla => ({ ...c, dice: 'Quedó como estaba', deshecho: true })

export function MaxCharla({
  charla,
  saludo,
  deshacer,
}: {
  charla?: Charla
  saludo?: string
  /** Sin definir si ya no se puede */
  deshacer?: () => void
}) {
  const trabajando = !!charla && charla.dice === undefined
  const dice = charla ? (charla.dice ?? 'Míralo en tu documento') : saludo
  return (
    <div className="maxCharla" aria-live="polite">
      {charla && (
        <span className="pide" key={charla.pide}>
          {charla.pide}
        </span>
      )}
      <div className="responde">
        <MaxCara trabajando={trabajando} />
        <span key={dice}>{dice}</span>
      </div>
      {deshacer && (
        <button className="maxDeshacer" onClick={deshacer}>
          <Undo2 />
          Deshacer
        </button>
      )}
    </div>
  )
}
