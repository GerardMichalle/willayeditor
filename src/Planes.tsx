import { useEffect, useState, type FormEvent } from 'react'
import { Check, CircleAlert, Crown, X } from 'lucide-react'
import { Compra } from './Compra'
import { MediosPago } from './MediosPago'
import { InsigniaPro } from './InsigniaPro'
import { activar, diasDe, fechaCorta, useLicencia } from './licencia'
import { useRestantes } from './plan'
import {
  CREAR_GRATIS,
  CREAR_PLUS,
  GRATIS_AL_MES,
  IA_AVANZADAS,
  IA_GRATIS,
  IA_INSTITUCION,
  IA_PLUS,
  IA_PRO,
  IA_PRONTO,
  PRECIO_PLUS,
  PRECIO_PLUS_ANUAL,
  VENTAS,
} from './producto'

const ahorro = (Number(PRECIO_PLUS) * 12 - Number(PRECIO_PLUS_ANUAL)).toFixed(2)
// Lo de IA solo figura en los planes que se venden cuando la IA ya funciona: no se cobra por algo que todavía no existe
const planes: { nombre: string; precio: string; nota: string; vende?: boolean; incluye: string[] }[] = [
  {
    nombre: 'Gratis',
    precio: 'S/ 0',
    nota: 'al mes',
    incluye: [
      'Todas las herramientas',
      GRATIS_AL_MES + ' documentos al mes sin marca',
      ...(IA_PRONTO ? [] : [`Max AI: ${IA_GRATIS} preguntas y ${CREAR_GRATIS} archivo creado al mes`]),
      'Después sigue funcionando, con marca de agua de Willay',
    ],
  },
  {
    nombre: 'Plus',
    precio: 'S/ ' + PRECIO_PLUS,
    nota: 'al mes',
    vende: true,
    incluye: [
      'Sin marca de agua',
      'Documentos sin límite',
      ...(IA_PRONTO
        ? ['Pagas solo cuando quieras renovar']
        : [
            'Max AI: ' + IA_PLUS + ' preguntas al mes',
            `Max crea ${CREAR_PLUS} documentos o libros de Excel al mes`,
          ]),
    ],
  },
  {
    nombre: 'Plus anual',
    precio: 'S/ ' + PRECIO_PLUS_ANUAL,
    nota: 'al año',
    vende: true,
    incluye: ['Todo lo de Plus', 'Un solo pago por 12 meses', 'Ahorras S/\u00a0' + ahorro + ' al año'],
  },
  {
    nombre: 'Pro',
    precio: 'S/ 19.90',
    nota: 'al mes',
    incluye: [
      'Todo lo de Plus',
      'Max AI: ' + IA_PRO + ' preguntas al mes',
      IA_PRONTO
        ? IA_AVANZADAS + ' preguntas avanzadas para documentos difíciles'
        : `Max crea ${IA_AVANZADAS} documentos o libros de Excel al mes`,
      'O S/\u00a0189.90 al año',
    ],
  },
  {
    nombre: 'Instituciones',
    precio: 'S/ 3.94',
    nota: 'por usuario al mes',
    incluye: [
      'Mínimo 10 usuarios (S/\u00a039.40 al mes)',
      'Max AI: ' + IA_INSTITUCION + ' preguntas por usuario',
      'Gratis con su cuenta si ya usan el sistema de asistencia de Willay',
    ],
  },
]

type Aviso = { texto: string; bien: boolean }
const Resultado = ({ texto, bien }: Aviso) => (
  <div className={'planAviso' + (bien ? '' : ' mal')} role="alert">
    {bien ? <Check /> : <CircleAlert />}
    {texto}
  </div>
)
type Props = {
  close: () => void
  /** Resultado de activar el plan al entrar con un enlace. */
  aviso?: Aviso
}
export function Planes({ close, aviso }: Props) {
  const quedan = useRestantes()
  const licencia = useLicencia()
  const dias = licencia ? diasDe(licencia) : 0
  const [codigo, setCodigo] = useState('')
  /** Plan que se está comprando. */
  const [compra, setCompra] = useState<string>()
  const [resultado, setResultado] = useState<Aviso>()
  async function canjear(e: FormEvent) {
    e.preventDefault()
    try {
      const l = await activar(codigo)
      setCodigo('')
      setResultado({
        texto: '¡Listo, ' + l.nombre + '! Tu plan Plus está activo hasta el ' + fechaCorta(l.hasta),
        bien: true,
      })
    } catch (error) {
      setResultado({ texto: (error as Error).message, bien: false })
    }
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  if (compra)
    return (
      <div
        className="shade toolboxShade"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <div className="toolbox compraBox" role="dialog" aria-modal="true" aria-label="Comprar el plan Plus">
          <div className="dialogTitle">
            <Crown />
            {dias ? 'Renovar Plus' : 'Plan Plus'}
            <button title="Cerrar planes" onClick={close}>
              <X />
            </button>
          </div>
          <Compra anual={compra === 'Plus anual'} volver={() => setCompra(undefined)} />
        </div>
      </div>
    )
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
        {aviso && !resultado && <Resultado {...aviso} />}
        <p role="status">
          {dias && licencia
            ? 'Plan Plus de ' +
              licencia.nombre +
              ', activo hasta el ' +
              fechaCorta(licencia.hasta) +
              (dias > 7 ? '' : dias === 1 ? '. Vence hoy' : '. Quedan ' + dias + ' días')
            : licencia
              ? 'Tu plan Plus venció el ' + fechaCorta(licencia.hasta) + '. Puedes renovarlo cuando quieras'
              : quedan
                ? 'Te ' +
                  (quedan === 1 ? 'queda 1 documento' : 'quedan ' + quedan + ' documentos') +
                  ' sin marca este mes'
                : 'Ya usaste tus documentos sin marca de este mes. Los nuevos saldrán con marca de agua'}
        </p>
        <div className="planes">
          {planes.map((plan) => (
            <section
              key={plan.nombre}
              className={'plan' + ((dias ? plan.vende : plan.nombre === 'Gratis') ? ' actual' : '')}
            >
              <span className="label-mono">
                {plan.nombre}
                {plan.nombre !== 'Gratis' && <InsigniaPro texto={plan.vende ? 'PLUS' : 'PRO'} />}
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
              {plan.vende && VENTAS ? (
                <button className="primary" onClick={() => setCompra(plan.nombre)}>
                  {dias ? 'Renovar' : 'Quiero este plan'}
                </button>
              ) : (
                <button className="outline" disabled>
                  {plan.nombre !== 'Gratis' ? 'Muy pronto' : dias ? 'Incluido en tu plan' : 'Tu plan actual'}
                </button>
              )}
            </section>
          ))}
        </div>
        <MediosPago />
        {VENTAS ? (
          <>
            <ol className="planPasos">
              <li>Elige tu plan y envía tu pedido</li>
              <li>Paga con Yape o Plin al número que te dará un asesor</li>
              <li>Recibe un enlace, ábrelo y listo</li>
            </ol>
            {/* Junto al campo: en el celular, arriba quedaría fuera de la vista */}
            {resultado && <Resultado {...resultado} />}
            <form className="planCodigo" onSubmit={canjear}>
              <label>
                ¿Ya pagaste? Pega aquí el enlace o el código que te enviamos
                <input
                  className="field"
                  placeholder="WILLAY-…"
                  autoComplete="off"
                  spellCheck={false}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                />
              </label>
              <button className="outline" disabled={!codigo.trim()}>
                Activar
              </button>
            </form>
          </>
        ) : (
          <p>Todavía no cobramos nada ni pedimos datos de pago. Los precios son referenciales</p>
        )}
        {IA_PRONTO && <p>Los planes con Max AI estarán disponibles muy pronto</p>}
      </div>
    </div>
  )
}
