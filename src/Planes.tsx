import { useEffect } from 'react'
import { Check, Crown, X } from 'lucide-react'
import { MediosPago } from './MediosPago'
import { useRestantes } from './plan'
import { GRATIS_AL_MES } from './producto'

const planes = [
  {
    nombre: 'Gratis',
    precio: 'S/ 0',
    nota: '',
    incluye: [
      GRATIS_AL_MES + ' documentos al mes sin marca',
      'Después sigue funcionando, con marca de agua de Willay',
    ],
  },
  { nombre: 'Mensual', precio: 'S/ 9.90', nota: 'al mes', incluye: ['Sin marca de agua', 'Sin límite'] },
  {
    nombre: 'Anual',
    precio: 'S/ 89',
    nota: 'al año',
    incluye: ['Todo lo del plan mensual', 'Ahorras cerca de 3 meses'],
  },
  {
    nombre: 'Instituciones',
    precio: 'S/ 39',
    nota: 'al mes',
    incluye: ['Varios usuarios', 'Gratis con su cuenta si ya usan el sistema de asistencia de Willay'],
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
            ? 'Te ' + (quedan === 1 ? 'queda 1 documento' : 'quedan ' + quedan + ' documentos') + ' sin marca este mes.'
            : 'Ya usaste tus documentos sin marca de este mes. Los nuevos saldrán con marca de agua.'}
        </p>
        <div className="planes">
          {planes.map((plan) => (
            <section key={plan.nombre} className={'plan' + (plan.nombre === 'Gratis' ? ' actual' : '')}>
              <span className="label-mono">{plan.nombre}</span>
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
        <p>Todavía no cobramos nada ni pedimos datos de pago. Los precios son referenciales.</p>
      </div>
    </div>
  )
}
