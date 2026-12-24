// Medios de pago previstos. Yape y Plin usan sus logotipos (Yape: Wikimedia Commons; Plin: icono de plin.pe);
// las demás son versiones sencillas. Son marcas de terceros: al contratar la pasarela, usar los que entregue.
// Van incrustados (?inline) para que Android no tenga que servir archivos aparte.
import yape from './pagos/yape.svg?inline'
import plin from './pagos/plin-icono.png?inline'
import { VENTAS } from './producto'

/** Los que ya se pueden usar. */
export const disponibles = [
  { nombre: 'Yape', logo: yape },
  { nombre: 'Plin', logo: plin },
]

export function MediosPago() {
  if (VENTAS)
    return (
      <div className="medios venta">
        <span className="label-mono">Paga con</span>
        <ul>
          {disponibles.map(({ nombre, logo }) => (
            <li key={nombre} className="logo">
              <img src={logo} alt={nombre} />
            </li>
          ))}
        </ul>
        <small>Tarjeta y PayPal, muy pronto</small>
      </div>
    )
  return (
    <div className="medios">
      <span className="label-mono">Pronto podrás pagar con</span>
      <ul>
        <li className="visa">VISA</li>
        <li className="mastercard">
          <svg viewBox="0 0 32 20" role="img" aria-label="Mastercard">
            <circle cx="11" cy="10" r="9" fill="#eb001b" />
            <circle cx="21" cy="10" r="9" fill="#f79e1b" />
            <path d="M16 2.5a9 9 0 0 1 0 15 9 9 0 0 1 0-15z" fill="#ff5f00" />
          </svg>
        </li>
        <li className="paypal">
          Pay<b>Pal</b>
        </li>
        <li className="logo">
          <img src={yape} alt="Yape" />
        </li>
        <li className="logo">
          <img src={plin} alt="Plin" />
        </li>
      </ul>
    </div>
  )
}
