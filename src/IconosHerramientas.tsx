// Iconos del menú Herramientas. Misma familia que los accesos directos: la hoja en gris y, en rojo, lo que hace
// cada herramienta. Todos usan una cuadrícula de 24 y el mismo grosor de trazo, que se define en islas.css.
import type { ReactNode } from 'react'

const Icono = ({ children }: { children: ReactNode }) => (
  <svg className="herramienta" viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
)
const Hoja = () => (
  <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8zv3.5A1.5 1.5 0 0 0 15.5 8H19" />
)
// La esquina inferior derecha queda libre para lo que va encima
const HojaAbierta = () => (
  <path d="M10.5 21h-4A1.5 1.5 0 0 1 5 19.5v-15A1.5 1.5 0 0 1 6.5 3H14l5 5v1.5M14 3v3.5A1.5 1.5 0 0 0 15.5 8H19" />
)

export const IconoUnir = () => (
  <Icono>
    <path d="M5.5 16A1.5 1.5 0 0 1 4 14.5v-10A1.5 1.5 0 0 1 5.5 3H12" />
    <path d="M9.5 7H15l5 5v7.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19.5v-11A1.5 1.5 0 0 1 9.5 7z" />
    <path className="rojo" d="M14 12v5.5M11.25 14.75h5.5" />
  </Icono>
)
export const IconoExtraer = () => (
  <Icono>
    <path d="M19 9.5V8l-5-5H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5M14 3v3.5A1.5 1.5 0 0 0 15.5 8H19" />
    <path className="rojo" d="M10.5 14.5h11M18.5 11.5l3 3-3 3" />
  </Icono>
)
export const IconoGirar = () => (
  <Icono>
    <path d="M9.75 7.5h4.5a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-4.5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z" />
    <path className="rojo" d="M21 12a9 9 0 1 1-2.65-6.35L21 8.3M21 3.5v4.8h-4.8" />
  </Icono>
)
export const IconoNumerar = () => (
  <Icono>
    <Hoja />
    <path className="rojo" d="M10.5 13.5 12.25 12v6M10.5 18H14" />
  </Icono>
)
export const IconoMarca = () => (
  <Icono>
    <Hoja />
    <path className="rojo" d="m8.25 14 3.25-3.25M8.25 18l7-7M12.5 17.75l2.75-2.75" />
  </Icono>
)
export const IconoProteger = () => (
  <Icono>
    <HojaAbierta />
    <path
      className="rojo"
      d="M14.5 15.5h5a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-3.5a1 1 0 0 1 1-1zM15 15.5V14a2 2 0 0 1 4 0v1.5"
    />
  </Icono>
)
export const IconoCensurar = () => (
  <Icono>
    <Hoja />
    <path className="rojo barra" d="M9 12.75h6M9 16.75h3" />
  </Icono>
)
export const IconoComprimir = () => (
  <Icono>
    <path d="M6 9h12a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 18 15H6a1.5 1.5 0 0 1-1.5-1.5v-3A1.5 1.5 0 0 1 6 9z" />
    <path className="rojo" d="M12 1.75V6M9.75 4 12 6.25 14.25 4M12 22.25V18M9.75 20 12 17.75 14.25 20" />
  </Icono>
)
export const IconoComparar = () => (
  <Icono>
    <path d="M4 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5.75 8.5h1.5M5.75 12h1.5M16.75 8.5h1.5" />
    <path className="rojo barra" d="M16.75 12.5h1.5" />
  </Icono>
)
export const IconoQr = () => (
  <Icono>
    <path d="M5 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 14h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" />
    <path className="rojo" d="M14 14.25h2.5v2.5M20 14v2.75M14 20v-1M17 20h3v-.75" />
  </Icono>
)
export const IconoTexto = () => (
  <Icono>
    <Hoja />
    <path className="rojo" d="M9 12.5h6M12 12.5v5.25" />
  </Icono>
)
export const IconoFlujo = () => (
  <Icono>
    <path d="M4.5 3.5h4A1.5 1.5 0 0 1 10 5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 3 9V5a1.5 1.5 0 0 1 1.5-1.5zM15.5 14.5h4A1.5 1.5 0 0 1 21 16v3a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 14 19v-3a1.5 1.5 0 0 1 1.5-1.5z" />
    <path className="rojo" d="M13 7h2.5a2 2 0 0 1 2 2v2.25M15.25 9.25l2.25 2.25 2.25-2.25" />
  </Icono>
)
export const IconoLista = () => (
  <Icono>
    <path d="M9.5 15.5h-5A1.5 1.5 0 0 1 3 14V5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 16 5v2.5M3 7.75h10M7.5 3.5v12" />
    <path d="M14 10.5h5a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 19 21h-5a1.5 1.5 0 0 1-1.5-1.5V12a1.5 1.5 0 0 1 1.5-1.5z" />
    <path className="rojo" d="M15.25 14.25h2.5M15.25 17.25h1.5" />
  </Icono>
)
