// Dibujos de los planes, en el mismo estilo que los accesos directos. La corona marca los que son de pago.
import { Dibujo, Hoja } from './IconosAtajos'

const trazoCorona = (
  <path
    className="corona"
    transform="translate(3 5.6) rotate(-16) scale(1.08)"
    d="M0 2l4.6 4L9-1l4.4 7L18 2l-1.8 10H1.8z"
  />
)
/** La corona sola, en el mismo sitio que en los dibujos: es la que Max se prueba. */
export const Corona = () => (
  <svg className="corona-suelta" viewBox="2 0 48 48">
    {trazoCorona}
  </svg>
)

/** El borde de la hoja se interrumpe donde va la corona. */
const HojaCoronada = () => (
  <>
    <path className="hoja" d="M25.4 10.5H28l8.5 8.5v22a2.5 2.5 0 0 1-2.5 2.5H13a2.5 2.5 0 0 1-2.5-2.5V21" />
    <path className="trazo" d="M28 10.5V17a2 2 0 0 0 2 2h6.5" />
    {trazoCorona}
  </>
)

/** La hoja con el sello de Willay en la esquina. */
export const DibujoGratis = () => (
  <Dibujo x={5}>
    <Hoja />
    <path className="renglon" d="M15.5 19h11M15.5 25h14" />
    <circle className="rojo" cx="29" cy="36" r="3.4" />
  </Dibujo>
)
export const DibujoPlus = () => (
  <Dibujo x={2}>
    <HojaCoronada />
    <path className="renglon" d="M16.5 26.5h13M16.5 32.5h8" />
  </Dibujo>
)
/** Con Max, que conversa. */
export const DibujoPro = () => (
  <Dibujo x={2}>
    <HojaCoronada />
    <path className="renglon" d="M16.5 26.5h4.5M16.5 32.5h4.5" />
    <path
      className="punto"
      d="M29 24h13a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-7.5l-4.5 4v-4h-1a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4z"
    />
    <path className="blanco" d="M30.5 28.7h10M30.5 32.3h6" />
  </Dibujo>
)
