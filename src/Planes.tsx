import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, CircleAlert, X } from 'lucide-react'
import { Compra } from './Compra'
import { DibujoGratis, DibujoPlus, DibujoPro } from './IconosPlanes'
import { MaxTravieso } from './MaxTravieso'
import { MediosPago } from './MediosPago'
import { activar, diasDe, fechaCorta, useLicencia } from './licencia'
import { useRestantes } from './plan'
import {
  AHORRO_PLUS,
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

type Precio = { precio: string; nota: string }
type Plan = { nombre: string; Dibujo: () => ReactNode; mes: Precio; anual: Precio; incluye: string[] }
const gratis: Precio = { precio: '0', nota: 'Sin crear cuenta' }
// Lo de IA solo figura en los planes que se venden cuando la IA ya funciona: no se cobra por algo que todavía no existe
const planes: Plan[] = [
  {
    nombre: 'Gratis',
    Dibujo: DibujoGratis,
    mes: gratis,
    anual: gratis,
    incluye: [
      'Todas las herramientas',
      GRATIS_AL_MES + ' documentos al mes sin marca',
      ...(IA_PRONTO ? [] : [`Max AI: ${IA_GRATIS} preguntas y ${CREAR_GRATIS} archivo creado al mes`]),
      'Después, con marca de agua',
    ],
  },
  {
    nombre: 'Plus',
    Dibujo: DibujoPlus,
    mes: { precio: PRECIO_PLUS, nota: 'Sin cobros automáticos' },
    anual: { precio: PRECIO_PLUS_ANUAL, nota: 'Ahorras S/\u00a0' + AHORRO_PLUS },
    incluye: [
      'Todas las herramientas',
      'Documentos sin límite',
      'Sin marca de agua',
      ...(IA_PRONTO
        ? []
        : [
            'Max AI: ' + IA_PLUS + ' preguntas al mes',
            `Max crea ${CREAR_PLUS} documentos o libros de Excel al mes`,
          ]),
    ],
  },
  {
    nombre: 'Pro',
    Dibujo: DibujoPro,
    mes: { precio: '19.90', nota: 'Con Max AI' },
    anual: { precio: '189.90', nota: 'Ahorras S/\u00a048.90' },
    incluye: [
      'Todo lo de Plus',
      'Max AI: ' + IA_PRO + ' preguntas al mes',
      IA_PRONTO
        ? IA_AVANZADAS + ' preguntas para documentos difíciles'
        : `Max crea ${IA_AVANZADAS} documentos o libros de Excel al mes`,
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
  const [anual, setAnual] = useState(false)
  const [comprando, setComprando] = useState(false)
  /** Campo del código a la vista: casi todos activan su plan al abrir el enlace y no lo necesitan. */
  const [conCodigo, setConCodigo] = useState(false)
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
  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {comprando ? (
        <div
          key="compra"
          className="toolbox compraBox"
          role="dialog"
          aria-modal="true"
          aria-label="Comprar el plan Plus"
        >
          <Compra anual={anual} volver={() => setComprando(false)} close={close} />
        </div>
      ) : (
        <div key="planes" className="toolbox planesBox" role="dialog" aria-modal="true" aria-label="Planes">
          <div className="dialogTitle">
            Planes
            <button title="Cerrar planes" onClick={close}>
              <X />
            </button>
          </div>
          {aviso && !resultado && <Resultado {...aviso} />}
          <div className="planesEstado">
            <p role="status">
              {dias && licencia
                ? 'Plan Plus de ' +
                  licencia.nombre +
                  ', activo hasta el ' +
                  fechaCorta(licencia.hasta) +
                  (dias > 7 ? '' : dias === 1 ? '. Vence hoy' : '. Quedan ' + dias + ' días')
                : licencia
                  ? 'Tu plan Plus venció el ' +
                    fechaCorta(licencia.hasta) +
                    '. Puedes renovarlo cuando quieras'
                  : quedan
                    ? 'Te ' +
                      (quedan === 1 ? 'queda 1 documento' : 'quedan ' + quedan + ' documentos') +
                      ' sin marca este mes'
                    : 'Ya usaste tus documentos sin marca de este mes. Los nuevos saldrán con marca de agua'}
            </p>
            <div className="segments" role="group" aria-label="Cada cuánto pagas">
              <button aria-pressed={!anual} onClick={() => setAnual(false)}>
                Mensual
              </button>
              <button aria-pressed={anual} onClick={() => setAnual(true)}>
                Anual
              </button>
            </div>
          </div>
          <div className="planes">
            {planes.map(({ nombre, Dibujo, mes, anual: alAnio, incluye }) => {
              const plus = nombre === 'Plus',
                { precio, nota } = anual ? alAnio : mes
              return (
                <section key={nombre} className={'plan' + (plus ? ' destacado' : '')}>
                  <Dibujo />
                  <b>{nombre}</b>
                  <div className="planPrecio">
                    <strong>S/ {precio}</strong>
                    {precio !== '0' && (anual ? 'al año' : 'al mes')}
                  </div>
                  <small>{nota}</small>
                  <ul>
                    {incluye.map((linea) => (
                      <li key={linea}>
                        <Check />
                        {linea}
                      </li>
                    ))}
                  </ul>
                  {plus && VENTAS ? (
                    <button className="primary" onClick={() => setComprando(true)}>
                      {dias ? 'Renovar' : 'Elegir Plus'}
                    </button>
                  ) : (
                    <>
                      <span className="planEstado">
                        {nombre !== 'Gratis' ? 'Muy pronto' : dias ? 'Incluido en tu plan' : 'Tu plan actual'}
                      </span>
                      {nombre === 'Pro' && <MaxTravieso />}
                    </>
                  )}
                </section>
              )
            })}
          </div>
          <div className="planInstitucion">
            <span>
              <b>Instituciones</b>
              S/&nbsp;3.94 por usuario al mes, desde 10 usuarios, con {IA_INSTITUCION} preguntas a Max AI cada
              uno. Gratis con su cuenta si ya usan el sistema de asistencia de Willay
            </span>
            <span className="planEstado">Muy pronto</span>
          </div>
          {VENTAS ? (
            <>
              <div className="planesPie">
                <MediosPago />
                <button className="ghost" aria-expanded={conCodigo} onClick={() => setConCodigo(!conCodigo)}>
                  ¿Ya pagaste? Activa tu plan
                </button>
              </div>
              {/* Junto al campo: en el celular, arriba quedaría fuera de la vista */}
              {resultado && <Resultado {...resultado} />}
              {conCodigo && (
                <form className="planCodigo" onSubmit={canjear}>
                  <label>
                    Pega el enlace o el código que te enviamos
                    <input
                      className="field"
                      placeholder="WILLAY-…"
                      autoFocus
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
              )}
            </>
          ) : (
            <>
              <MediosPago />
              <p>Todavía no cobramos nada ni pedimos datos de pago. Los precios son referenciales</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
