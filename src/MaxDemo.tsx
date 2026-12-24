import type { CSSProperties } from 'react'
import { FileText, Languages, MessageCircle, SpellCheck } from 'lucide-react'
import { MaxCara } from './Max'

/** Lo que podrá hacer Max. Son ejemplos escritos a mano: la hoja enseña qué cambia en el documento. */
export const muestras = [
  {
    nombre: 'Pregunta',
    icono: MessageCircle,
    pide: '¿Cuándo vence este contrato?',
    responde: 'El 30 de junio, según la cláusula 4',
  },
  {
    nombre: 'Resume',
    icono: FileText,
    pide: 'Resume este informe',
    responde: 'Listo, lo importante en dos líneas',
  },
  {
    nombre: 'Corrige',
    icono: SpellCheck,
    pide: 'Corrige este comunicado',
    responde: 'Corregí tres palabras',
  },
  { nombre: 'Traduce', icono: Languages, pide: 'Pásalo al inglés', responde: 'Listo, con el mismo formato' },
]

const Barra = ({ largo, n = 0 }: { largo: number; n?: number }) => (
  <i className="barra" style={{ width: largo + '%', '--n': n } as CSSProperties} />
)
/** Una palabra que se cambia por otra en su sitio. */
const Cambio = ({ antes, despues, n }: { antes: string; despues: string; n: number }) => (
  <span className="cambio" style={{ '--n': n } as CSSProperties}>
    <del>{antes}</del>
    <ins>{despues}</ins>
  </span>
)
/** Un texto cuyas letras se hunden mientras salen a flote las de otro. */
const Traducido = ({ antes, despues, n = 0 }: { antes: string; despues: string; n?: number }) => (
  <span className="traducido">
    {[antes, despues].map((texto, cual) => (
      <span key={texto} className={cual ? 'sube' : 'baja'}>
        {[...texto].map((letra, i) => (
          <i key={i} style={{ '--n': i + n } as CSSProperties}>
            {letra}
          </i>
        ))}
      </span>
    ))}
  </span>
)

const hojas = [
  <>
    <b>Contrato de alquiler</b>
    <Barra largo={96} />
    <span>
      4. El plazo vence el <mark>30 de junio</mark>
    </span>
    <Barra largo={64} />
  </>,
  <>
    <b>Informe de asistencia</b>
    <span className="resumen">
      <span className="sobra">
        {[98, 91, 96, 58].map((largo, n) => (
          <Barra key={n} largo={largo} n={n} />
        ))}
      </span>
      <span className="queda">La asistencia subió 8 %</span>
      <span className="queda">Faltan dos aulas por reportar</span>
    </span>
  </>,
  <>
    <b>Comunicado</b>
    <span>
      <Cambio antes="Ay" despues="Hay" n={0} /> que firmar <Cambio antes="aqui" despues="aquí" n={1} /> la{' '}
      <Cambio antes="autorisación" despues="autorización" n={2} />
    </span>
    <Barra largo={92} />
    <Barra largo={48} />
  </>,
  <>
    <b>
      <Traducido antes="Constancia de estudios" despues="Certificate of enrollment" />
    </b>
    <Barra largo={94} />
    <Traducido antes="Cursa el quinto grado" despues="Currently in fifth grade" n={9} />
    <Barra largo={56} />
  </>,
]

/** Lo que cambia con el ejemplo lleva key, y así su animación empieza de cero. Sin animación queda el resultado. */
export function MaxDemo({ n, vez }: { n: number; vez: number }) {
  const clave = `${n}-${vez}`
  return (
    <div className="maxDemo">
      <div className="pide">
        <small>Ejemplo</small>
        <span key={clave}>{muestras[n].pide}</span>
      </div>
      <div className="maxPapel" aria-hidden="true">
        <div key={clave}>
          {hojas[n]}
          <i className="barrido" />
        </div>
      </div>
      <div className="responde" key={clave}>
        <MaxCara />
        <span>{muestras[n].responde}</span>
      </div>
    </div>
  )
}
