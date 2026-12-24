import { useRef, useState } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { contactoValido, enlaceEnvio, MEDIO, persona } from './contacto'
import { Enviado, IconoEnvio } from './Envio'
import { plusActivo, useLicencia } from './licencia'
import { disponibles } from './MediosPago'
import { NOMBRE, PRECIO_PLUS, PRECIO_PLUS_ANUAL } from './producto'

type Props = { anual: boolean; volver: () => void }
/** Pedido del plan Plus: con qué se paga, dos datos y un botón. */
export function Compra({ anual: inicial, volver }: Props) {
  const licencia = useLicencia()
  const [anual, setAnual] = useState(inicial)
  const [pago, setPago] = useState(disponibles[0].nombre)
  const [nombre, setNombre] = useState(persona.nombre || licencia?.nombre || '')
  const [contacto, setContacto] = useState(persona.contacto)
  const [revisar, setRevisar] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const cajaNombre = useRef<HTMLInputElement>(null),
    cajaContacto = useRef<HTMLInputElement>(null)
  const sinNombre = !nombre.trim(),
    sinContacto = !contactoValido(contacto)
  const precio = 'S/ ' + (anual ? PRECIO_PLUS_ANUAL + ' al año' : PRECIO_PLUS + ' al mes')
  const asunto = 'Plan Plus ' + (anual ? 'anual' : 'mensual') + ' · ' + NOMBRE
  const cuerpo = [
    'Hola, quiero ' + (licencia ? 'renovar' : 'comprar') + ' el plan Plus ' + (anual ? 'anual' : 'mensual'),
    'Precio: ' + precio,
    'Pagaré con: ' + pago,
    'Nombre: ' + nombre.trim(),
    'Contacto: ' + contacto.trim(),
    // Con la fecha, quien atiende suma los días que quedaban
    ...(licencia && plusActivo() ? ['Mi plan actual vence: ' + licencia.hasta] : []),
    '',
    'Envíenme los datos para pagar, por favor',
  ].join('\n')

  return (
    <div className="compra">
      <button className="ghost compraVolver" onClick={volver}>
        <ArrowLeft /> Ver todos los planes
      </button>
      <div className="segments" role="group" aria-label="Cada cuánto pagas">
        <button aria-pressed={!anual} onClick={() => setAnual(false)}>
          Mensual
        </button>
        <button aria-pressed={anual} onClick={() => setAnual(true)}>
          Anual
        </button>
      </div>
      <p className="compraPrecio">
        <strong>{precio}</strong>
        <span>
          {anual
            ? 'Ahorras S/\u00a0' + (Number(PRECIO_PLUS) * 12 - Number(PRECIO_PLUS_ANUAL)).toFixed(2)
            : 'Sin cobros automáticos'}
        </span>
      </p>
      <div className="compraPago" role="group" aria-label="Con qué pagas">
        <span>Paga con</span>
        {disponibles.map(({ nombre: medio, logo }) => (
          <button key={medio} aria-pressed={pago === medio} onClick={() => setPago(medio)}>
            <img src={logo} alt="" />
            {medio}
            <Check />
          </button>
        ))}
        <small>Tarjeta y PayPal, muy pronto</small>
      </div>
      <label>
        Tu nombre
        <input
          ref={cajaNombre}
          className="field"
          autoFocus={!nombre}
          autoComplete="name"
          maxLength={40}
          aria-invalid={revisar && sinNombre}
          value={nombre}
          onChange={(e) => setNombre((persona.nombre = e.target.value))}
        />
        {revisar && sinNombre && <small className="falta">Escribe tu nombre</small>}
      </label>
      <label>
        Tu celular o correo
        <input
          ref={cajaContacto}
          className="field"
          autoFocus={!!nombre}
          maxLength={80}
          aria-invalid={revisar && sinContacto}
          value={contacto}
          onChange={(e) => setContacto((persona.contacto = e.target.value))}
        />
        {revisar && sinContacto ? (
          <small className="falta">Escribe un celular de 9 dígitos o un correo completo</small>
        ) : (
          <small>Ahí te enviamos el número de {pago} y el enlace que activa tu plan</small>
        )}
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
            if (!sinNombre && !sinContacto) return setEnviado(true)
            e.preventDefault()
            setRevisar(true)
            ;(sinNombre ? cajaNombre : cajaContacto).current?.focus()
          }}
        >
          <IconoEnvio /> Pedir mi plan por {MEDIO}
        </a>
      )}
    </div>
  )
}
