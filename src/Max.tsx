// Max, el compañero de Willay, como imagen del asistente. MaxCara es el icono pequeño; MaxAsesor, el de Soporte; MaxEnPC, el dibujo del panel.
// Parpadea y teclea; con `trabajando` todo va más rápido.
const linea = { stroke: '#2b2d42', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** La diadema con micrófono de quien atiende en Soporte. */
function Diadema() {
  return (
    <g {...linea} fill="none">
      <path d="M12 50C12 6 88 6 88 50" strokeWidth={9} />
      <path d="M12 50C12 6 88 6 88 50" stroke="#dfe3ee" strokeWidth={4} />
      <path d="M12 64C13 84 26 90 38 87" />
      <ellipse cx="41" cy="86" rx="6" ry="4.4" fill="#e02d2d" />
      <rect x="4" y="43" width="15" height="25" rx="7" fill="#e02d2d" />
      <rect x="81" y="43" width="15" height="25" rx="7" fill="#e02d2d" />
    </g>
  )
}

function Cabeza({ diadema }: { diadema?: boolean }) {
  return (
    <g className="maxCabeza">
      <g className="maxOreja izq">
        <path d="M20 46 16 10l30 18Z" fill="#e96839" {...linea} />
        <path d="M23 38 21 20l17 10Z" fill="#ffb4a8" />
      </g>
      <g className="maxOreja der">
        <path d="M80 46 84 10 54 28Z" fill="#e96839" {...linea} />
        <path d="M77 38l2-18-17 10Z" fill="#ffb4a8" />
      </g>
      <ellipse cx="50" cy="54" rx="37" ry="34" fill="#f0803c" {...linea} />
      <g className="maxOjos">
        <circle cx="36" cy="50" r="6" fill="#2b2d42" />
        <circle cx="64" cy="50" r="6" fill="#2b2d42" />
        <circle cx="38.2" cy="47.6" r="2.3" fill="#fff" />
        <circle cx="66.2" cy="47.6" r="2.3" fill="#fff" />
      </g>
      <g className="maxHocico">
        <ellipse cx="50" cy="71" rx="22" ry="16" fill="#fff1d6" />
        <ellipse cx="50" cy="62" rx="7" ry="5" fill="#2b2d42" />
        <path d="M50 66v4M40 73q10 8 20 0" fill="none" {...linea} strokeWidth={2.4} />
      </g>
      {diadema && <Diadema />}
    </g>
  )
}

export function MaxCara({ trabajando = false }: { trabajando?: boolean }) {
  return (
    <svg
      className={'max maxCara' + (trabajando ? ' trabajando' : '')}
      viewBox="10 5 80 87"
      aria-hidden="true"
    >
      <Cabeza />
    </svg>
  )
}

export function MaxAsesor({ trabajando = false }: { trabajando?: boolean }) {
  return (
    <svg className={'max' + (trabajando ? ' trabajando' : '')} viewBox="0 3 100 90" aria-hidden="true">
      <Cabeza diadema />
    </svg>
  )
}

export function MaxEnPC({ trabajando = false }: { trabajando?: boolean }) {
  return (
    <svg className={'max maxPC' + (trabajando ? ' trabajando' : '')} viewBox="0 0 200 150" aria-hidden="true">
      {/* cuerpo */}
      <path d="M58 132c0-34 16-52 42-52s42 18 42 52Z" fill="#e02d2d" {...linea} />
      <g transform="translate(50 6)">
        <Cabeza />
      </g>
      {/* laptop vista desde atrás */}
      <rect x="52" y="90" width="96" height="46" rx="7" fill="#dfe3ee" {...linea} />
      <g className="maxLuz" fill="#e02d2d">
        <circle cx="100" cy="105" r="3.6" />
        <circle cx="100" cy="121" r="3.6" />
        <circle cx="92" cy="113" r="3.6" />
        <circle cx="108" cy="113" r="3.6" />
      </g>
      <path d="M38 136h124l-6 8H44Z" fill="#b9c0d4" {...linea} />
      {/* patas sobre el teclado */}
      <ellipse className="maxMano uno" cx="46" cy="130" rx="11" ry="8" fill="#f0803c" {...linea} />
      <ellipse className="maxMano dos" cx="154" cy="130" rx="11" ry="8" fill="#f0803c" {...linea} />
    </svg>
  )
}
