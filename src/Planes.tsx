import { useEffect } from 'react'
import { Check, Crown, X } from 'lucide-react'
import { MediosPago } from './MediosPago'
import { InsigniaPro } from './InsigniaPro'
import { useRestantes } from './plan'
import { GRATIS_AL_MES, IA_AVANZADAS, IA_GRATIS, IA_INSTITUCION, IA_PLUS, IA_PRO, IA_PRONTO } from './producto'

const planes = [
  {
    nombre: 'Gratis',
    precio: 'S/ 0',
    nota: '',
    incluye: [
      GRATIS_AL_MES + ' documentos al mes sin marca',
      IA_GRATIS + ' preguntas de IA a Max al mes',
      'Después sigue funcionando, con marca de agua de Willay',
    ],
  },
  {
    nombre: 'Plus',
    precio: 'S/ 9.90',
    nota: 'al mes',
    incluye: ['Sin marca de agua', 'Documentos sin límite', 'IA Max: ' + IA_PLUS + ' preguntas al mes'],
  },
  {
    nombre: 'Pro',
    precio: 'S/ 19.90',
    nota: 'al mes',
    incluye: [
      'Todo lo de Plus',
      'IA Max: ' + IA_PRO + ' preguntas al mes',
      IA_AVANZADAS + ' preguntas avanzadas para documentos difíciles',
    ],
  },
  {
    nombre: 'Pro anual',
    precio: 'S/ 189.90',
    nota: 'al año',
    incluye: ['Todo lo de Pro', 'Ahorras S/ 48.90 al año'],
  },
  {
    nombre: 'Instituciones',
    precio: 'S/ 3.94',
    nota: 'por usuario al mes',
    incluye: [
      'Mínimo 10 usuarios (S/\u00a039.40 al mes)',
      'IA Max: ' + IA_INSTITUCION + ' preguntas por usuario',
      'Gratis con su cuenta si ya usan el sistema de asistencia de Willay',
    ],
  },
]

export function Planes({ close }: { close: () => void }) {
  const quedan = useRestantes()
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox planesBox" role="dialog" aria-modal="true" aria-label="Planes">
        <div className="dialogTitle">
          <Crown />
          Planes
          <button title="Cerrar planes" onClick={close}>
            <X />
          </button>
        </div>
        <p role="status">
          {quedan
            ? 'Te ' + (quedan === 1 ? 'queda 1 documento' : 'quedan ' + quedan + ' documentos') + ' sin marca este mes'
            : 'Ya usaste tus documentos sin marca de este mes. Los nuevos saldrán con marca de agua'}
        </p>
        <div className="planes">
          {planes.map((plan) => (
            <section key={plan.nombre} className={'plan' + (plan.nombre === 'Gratis' ? ' actual' : '')}>
              <span className="label-mono">
                {plan.nombre}
                {plan.nombre !== 'Gratis' && <InsigniaPro texto={plan.nombre === 'Plus' ? 'PLUS' : 'PRO'} />}
              </span>
              <strong>
                {plan.precio} <small>{plan.nota}</small>
              </strong>
              <ul>
                {plan.incluye.map((linea) => (
                  <li key={linea}>
                    <Check />
                    {linea}
                  </li>
                ))}
              </ul>
              <button className="outline" disabled>
                {plan.nombre === 'Gratis' ? 'Tu plan actual' : 'Disponible pronto'}
              </button>
            </section>
          ))}
        </div>
        <MediosPago />
        {IA_PRONTO && <p>El asistente de IA Max estará disponible muy pronto</p>}
        <p>Todavía no cobramos nada ni pedimos datos de pago. Los precios son referenciales</p>
      </div>
    </div>
  )
}
