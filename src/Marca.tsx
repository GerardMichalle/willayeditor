// Marca de Pliego: la cruz de cuatro círculos de Willay y, en el centro, el cursor de texto de un editor.
// Los círculos se juntan al cargar, el cursor parpadea, la cruz gira al pasar el ratón y mientras hay un trabajo en curso.
const puntos = [
  [16, 7, 0, 9],
  [25, 16, -9, 0],
  [16, 25, 0, -9],
  [7, 16, 9, 0],
]

export function Marca({ ocupado = false }: { ocupado?: boolean }) {
  return (
    <svg className={'marca' + (ocupado ? ' ocupada' : '')} viewBox="0 0 32 32" aria-hidden="true">
      <g className="cruz">
        {puntos.map(([cx, cy, dx, dy], n) => (
          <circle
            key={n}
            cx={cx}
            cy={cy}
            r="4.2"
            style={{ '--dx': dx + 'px', '--dy': dy + 'px', '--n': n } as React.CSSProperties}
          />
        ))}
      </g>
      <rect className="cursor" x="14.9" y="11.2" width="2.2" height="9.6" rx="1.1" />
    </svg>
  )
}
