// Dibujos propios de los accesos directos: una hoja en gris y, en rojo, lo que cambia en ella.
import type { ReactNode } from 'react'

// `x` corre el dibujo para que todos empiecen en la misma línea que el título
export const Dibujo = ({ x = 0, children }: { x?: number; children: ReactNode }) => (
  <svg className="dibujo" viewBox={x + ' 0 48 48'} aria-hidden="true">
    {children}
  </svg>
)
export const Hoja = () => (
  <>
    <path className="hoja" d="M12 4.5h15.5l8.5 8.5v28a2.5 2.5 0 0 1-2.5 2.5H12A2.5 2.5 0 0 1 9.5 41V7A2.5 2.5 0 0 1 12 4.5z" />
    <path className="trazo" d="M27.5 4.5V11a2 2 0 0 0 2 2H36" />
  </>
)

export const DibujoFirmar = () => (
  <Dibujo x={5}>
    <Hoja />
    <path className="renglon" d="M15.5 18.5h11M15.5 24h7" />
    <path className="rojo" d="M14.5 37c1.6-4.6 3.7-7 4.8-6 1.3 1.2-2.2 5.8-.4 6.1 1.7.3 2.5-3.2 4.1-3.1 1.3.1.4 2.8 2 2.8 1 0 1.5-.5 2-1" />
    <path className="hoja" d="m39.4 17.8 4.3 4.1-11.8 12.6-5.4 1.7 1.2-5.6z" />
    <path className="trazo" d="m36.4 21 4.3 4.1" />
  </Dibujo>
)
export const DibujoUnir = () => (
  <Dibujo>
    <path className="hoja fondo" d="M8 4.5h16a2.5 2.5 0 0 1 2.5 2.5v24a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 8 4.5z" />
    <path className="hoja" d="M17 12.5h12.5l8 8v19a2.5 2.5 0 0 1-2.5 2.5H17a2.5 2.5 0 0 1-2.5-2.5V15a2.5 2.5 0 0 1 2.5-2.5z" />
    <path className="trazo" d="M29.5 12.5v6a2 2 0 0 0 2 2h6" />
    <path className="renglon" d="M20 26h11M20 31.5h7" />
    <circle className="punto" cx="37" cy="37" r="7.5" />
    <path className="blanco" d="M37 33.5v7M33.5 37h7" />
  </Dibujo>
)
export const DibujoComprimir = () => (
  <Dibujo x={4}>
    <path className="hoja" d="M11 15.5h26a2.5 2.5 0 0 1 2.5 2.5v12a2.5 2.5 0 0 1-2.5 2.5H11A2.5 2.5 0 0 1 8.5 30V18a2.5 2.5 0 0 1 2.5-2.5z" />
    <path className="renglon" d="M15 21.5h18M15 26.5h11" />
    <path className="rojo" d="M24 3v8M20 7.5l4 4 4-4M24 45v-8M20 40.5l4-4 4 4" />
  </Dibujo>
)
export const DibujoLista = () => (
  <Dibujo>
    <path className="hoja" d="M7 6.5h21A2.5 2.5 0 0 1 30.5 9v20a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 29V9A2.5 2.5 0 0 1 7 6.5z" />
    <path className="trazo" d="M4.5 14h26M4.5 22.7h26M13.5 6.5v25" />
    <path className="hoja" d="M25 17.5h9.5l8 8V41a2.5 2.5 0 0 1-2.5 2.5H25a2.5 2.5 0 0 1-2.5-2.5V20a2.5 2.5 0 0 1 2.5-2.5z" />
    <path className="trazo" d="M34.5 17.5v6a2 2 0 0 0 2 2h6" />
    <path className="rojo" d="M27.5 31.5h10" />
    <path className="renglon" d="M27.5 37h6" />
  </Dibujo>
)
export const DibujoCensurar = () => (
  <Dibujo x={5}>
    <Hoja />
    <path className="renglon" d="M15.5 18h8M15.5 37h9" />
    <path className="barra" d="M16.5 24.5h13M16.5 31h7.5" />
  </Dibujo>
)
