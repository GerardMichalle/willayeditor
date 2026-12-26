// La nube de la cabecera: dice si el trabajo ya quedó guardado en este equipo. No sube nada a internet.
import { useSyncExternalStore } from 'react'
import { Cloud, CloudAlert, CloudCheck, CloudOff } from 'lucide-react'
import './nube.css'

export type EstadoNube = '' | 'guardando' | 'guardado' | 'fallo' | 'protegido'
const NUBE: Record<EstadoNube, [icono: typeof Cloud, texto: string]> = {
  '': [Cloud, 'Tus cambios se guardan solos en este equipo'],
  guardando: [Cloud, 'Guardando…'],
  guardado: [CloudCheck, 'Guardado en este equipo'],
  fallo: [CloudAlert, 'No se pudo guardar. Descárgalo para no perderlo'],
  // No se hace una copia sin contraseña de algo que la tiene
  protegido: [CloudOff, 'Por su contraseña no se guarda solo. Descárgalo al terminar'],
}

type Props = { estado: EstadoNube; avisar: (texto: string, hecho?: boolean) => void; reintentar?: () => void }
export function Nube({ estado, avisar, reintentar }: Props) {
  const [Icono, texto] = NUBE[estado]
  return (
    <button
      className="nube"
      data-estado={estado}
      title={texto}
      aria-label={texto}
      onClick={() => {
        avisar(texto, estado === 'guardado')
        if (estado === 'fallo') reintentar?.()
      }}
    >
      <Icono key={estado} />
      {estado === 'fallo' && <span role="alert">{texto}</span>}
    </button>
  )
}

/** Se entera por su cuenta de cada guardado: así no se vuelve a dibujar el editor entero. */
export function NubeAuto({
  de,
  protegido,
  ...resto
}: Omit<Props, 'estado'> & {
  de: { seguir: (f: () => void) => () => void; leer: () => EstadoNube }
  protegido: boolean
}) {
  const estado = useSyncExternalStore(de.seguir, de.leer)
  return <Nube estado={protegido ? 'protegido' : estado} {...resto} />
}
