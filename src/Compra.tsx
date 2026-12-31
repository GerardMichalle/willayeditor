import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Download, X } from 'lucide-react'
import { Captura } from './Captura'
import { EN_CELULAR, enlaceEnvio, MEDIO, persona } from './contacto'
import { Enviado, IconoEnvio } from './Envio'
import { DibujoPlus } from './IconosPlanes'
import { plusActivo, useLicencia } from './licencia'
import { disponibles } from './MediosPago'
import { AHORRO_PLUS, NOMBRE, PRECIO_PLUS, PRECIO_PLUS_ANUAL } from './producto'
import { guardarQr, qrPago, type Qr } from './qrPago'

type Props = { anual: boolean; volver: () => void; close: () => void }
/** Compra del plan Plus: se paga con el QR y luego se avisa con el número de operación. */
export function Compra({ anual, volver, close }: Props) {
  const licencia = useLicencia()
  const [qr, setQr] = useState<Qr>()
  const [falla, setFalla] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const [pagado, setPagado] = useState(false)
  const [nombre, setNombre] = useState(persona.nombre || licencia?.nombre || '')
  const [operacion, setOperacion] = useState('')
  const [revisar, setRevisar] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const cajaNombre = useRef<HTMLInputElement>(null),
    cajaOperacion = useRef<HTMLInputElement>(null)
  useEffect(() => {
    qrPago().then(setQr, () => setFalla(true))
  }, [])

  const plan = 'Plus ' + (anual ? 'anual' : 'mensual'),
    precio = anual ? PRECIO_PLUS_ANUAL : PRECIO_PLUS,
    monto = 'S/ ' + precio
  const sinNombre = !nombre.trim(),
    sinOperacion = operacion.replace(/\D/g, '').length < 4
  const asunto = 'Pago del plan ' + plan + ' de ' + NOMBRE
  const cuerpo = [
    'Hola, ya pagué ' + (licencia ? 'la renovación del' : 'el') + ' plan ' + plan,
    'Monto: ' + monto,
    'Número de operación: ' + operacion.trim(),
    'Nombre: ' + nombre.trim(),
    // Con la fecha, quien atiende suma los días que quedaban
    ...(licencia && plusActivo() ? ['Mi plan actual vence: ' + licencia.hasta] : []),
    '',
    'Envíenme el enlace para activarlo, por favor',
  ].join('\n')

  async function guardar() {
    try {
      await guardarQr(qr!, plan, monto)
      setGuardado(true)
    } catch {
      // Cerró el menú de compartir: el QR sigue en pantalla
    }
  }

  return (
    <>
      <div className="dialogTitle compraTitulo">
        <button
          title={pagado ? 'Volver al QR' : 'Ver todos los planes'}
          onClick={pagado ? () => setPagado(false) : volver}
        >
          <ArrowLeft />
        </button>
        <span>{pagado ? 'Confirma tu pago' : licencia ? 'Renovar Plus' : 'Plan Plus'}</span>
        <button title="Cerrar planes" onClick={close}>
          <X />
        </button>
      </div>
      <div className="compraResumen">
        <DibujoPlus />
        <span>
          <b>{plan}</b>
          <small>{anual ? '12 meses, ahorras S/\u00a0' + AHORRO_PLUS : 'Sin cobros automáticos'}</small>
        </span>
        <strong>{monto}</strong>
      </div>
      {pagado ? (
        <div className="compra" key="aviso">
          <Captura
            precio={precio}
            leida={(numero) => {
              setOperacion(numero)
              if (sinNombre) cajaNombre.current?.focus()
            }}
          />
          <label>
            Número de operación
            <input
              ref={cajaOperacion}
              className="field"
              autoComplete="off"
              maxLength={30}
              aria-invalid={revisar && sinOperacion}
              value={operacion}
              onChange={(e) => setOperacion(e.target.value)}
            />
            {revisar && sinOperacion ? (
              <small className="falta">Escribe el número que sale en tu constancia</small>
            ) : (
              <small>Está en la constancia de Yape o Plin</small>
            )}
          </label>
          <label>
            Tu nombre
            <input
              ref={cajaNombre}
              className="field"
              autoComplete="name"
              maxLength={40}
              aria-invalid={revisar && sinNombre}
              value={nombre}
              onChange={(e) => setNombre((persona.nombre = e.target.value))}
            />
            {revisar && sinNombre && <small className="falta">Escribe tu nombre</small>}
          </label>
          {enviado ? (
            <Enviado asunto={asunto} cuerpo={cuerpo} />
          ) : (
            <a
              className="primary compraEnviar"
              href={enlaceEnvio(asunto, cuerpo)}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (!sinNombre && !sinOperacion) return setEnviado(true)
                e.preventDefault()
                setRevisar(true)
                ;(sinOperacion ? cajaOperacion : cajaNombre).current?.focus()
              }}
            >
              <IconoEnvio /> Enviar con {MEDIO}
            </a>
          )}
          <small className="compraNota">Te respondemos con el enlace que activa tu plan</small>
        </div>
      ) : (
        <div className="compra" key="qr">
          <div className="compraQr">
            {qr && (
              <svg
                viewBox={`0 0 ${qr.lado} ${qr.lado}`}
                role="img"
                aria-label="QR para pagar con Yape o Plin"
              >
                <path d={qr.trazo} />
              </svg>
            )}
            {falla && (
              <small>No se pudo mostrar el QR. Revisa tu internet y vuelve a abrir esta ventana</small>
            )}
          </div>
          <div className="compraMedios">
            {disponibles.map(({ nombre: medio, logo }) => (
              <img key={medio} src={logo} alt="" />
            ))}
            {EN_CELULAR ? 'Guarda el QR y ábrelo en Yape o Plin' : 'Escanéalo con Yape o Plin'}
          </div>
          <div className="compraBotones">
            <button className="outline" disabled={!qr} onClick={guardar}>
              {guardado ? <Check /> : <Download />}
              {guardado ? 'Guardado' : 'Guardar QR'}
            </button>
            <button className="primary" onClick={() => setPagado(true)}>
              Ya pagué
            </button>
          </div>
        </div>
      )}
    </>
  )
}
