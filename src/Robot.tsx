// Icono del asistente: un robot que teclea en una laptop. Parpadea, mueve las manos sobre el teclado,
// la antena late y la chispa de la tapa pulsa; con `trabajando` todo va más rápido.
export function Robot({ trabajando = false }: { trabajando?: boolean }) {
  return (
    <svg
      className={'robot' + (trabajando ? ' trabajando' : '')}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g className="cabeza">
        <path d="M12 4.1V2.4" />
        <circle className="antena" cx="12" cy="1.7" r="0.75" fill="currentColor" stroke="none" />
        <rect x="6.6" y="4.1" width="10.8" height="7.4" rx="2.7" className="relleno" />
        <g className="ojos" stroke="none" fill="currentColor">
          <circle cx="9.9" cy="7.8" r="1" />
          <circle cx="14.1" cy="7.8" r="1" />
        </g>
      </g>
      <path className="mano uno" d="M9 11.9v2.3" />
      <path className="mano dos" d="M15 11.9v2.3" />
      <rect x="4.2" y="14.1" width="15.6" height="6" rx="1.7" className="relleno" />
      <path
        className="chispa"
        d="M12 15.9l.75 1.15 1.15.75-1.15.75L12 19.7l-.75-1.15-1.15-.75 1.15-.75Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M2.4 21.9h19.2" />
    </svg>
  )
}
