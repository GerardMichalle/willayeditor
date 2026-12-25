// Poner un objeto en todas las páginas y mantener iguales sus copias. Solo aparece con más de una página.
import { Files, RefreshCw } from 'lucide-react'
import type { AccionImagen } from './imagenModelo'

export type Serie = { veces: number; paginas: number; distinto: boolean }

export function EnTodas({ serie, hacer }: { serie?: Serie; hacer: (accion: AccionImagen) => void }) {
  if (!serie || serie.paginas < 2) return null
  const { veces, paginas, distinto } = serie
  if (veces < 2)
    return (
      <button className="opcion" title="Poner en todas las páginas (A)" onClick={() => hacer('todas')}>
        <Files />
        Poner en todas las páginas
      </button>
    )
  return (
    <div className="enTodas">
      <span>
        <Files />
        {veces === paginas ? 'Está en todas las páginas' : `Está en ${veces} de ${paginas} páginas`}
      </span>
      {distinto && (
        <button className="opcion" title="Dejar todas como esta (A)" onClick={() => hacer('igualar')}>
          <RefreshCw />
          Igualar en todas
        </button>
      )}
      <div>
        {veces < paginas && <button onClick={() => hacer('todas')}>Poner en las que faltan</button>}
        <button onClick={() => hacer('soloaqui')}>Dejar solo aquí</button>
      </div>
    </div>
  )
}
