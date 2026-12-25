import type { ReactNode } from 'react'

/** Los documentos que giran alrededor de Max. El color es el que deja cada uno en el agua. */
export const fichas: { tipo: string; color: string; dentro: ReactNode; letra: ReactNode }[] = [
  {
    tipo: 'word',
    color: '#2f7bff',
    dentro: (
      <>
        <path className="fuerte" d="M13 14.5h9" />
        <path d="M13 20.5h20M13 25.5h20M13 30.5h20M26 35.5h7M26 40.5h5" />
      </>
    ),
    letra: <path d="m5.6 6.6 2.7 10.8L11.5 8l3.2 9.4 2.7-10.8" />,
  },
  {
    tipo: 'pdf',
    color: '#ff3b34',
    dentro: (
      <>
        <rect className="cuadro" x="13" y="17" width="20" height="13" rx="2" />
        <path className="monte" d="m14 28.6 5.4-6 3.8 4 2.6-2.6 6.2 5.4H14Z" />
        <path d="M28 35.5h5M28 40.5h3" />
      </>
    ),
    letra: (
      <path d="M4.6 16.2V8h2.3a2.4 2.4 0 0 1 0 4.8H4.6M12.4 8v8.2h1.4a3.6 3.6 0 0 0 0-8.2h-1.4ZM20.6 16.2V8h4.2M20.6 12.2h3.4" />
    ),
  },
  {
    tipo: 'excel',
    color: '#16c172',
    dentro: (
      <>
        <rect className="cuadro" x="13" y="13" width="20" height="28" rx="2" />
        <path className="celda" d="M13 15a2 2 0 0 1 2-2h8v5.6H13ZM23 24.4h10v5.6H23Z" />
        <path className="reja" d="M13 18.7h20M13 24.3h20M13 29.9h20M13 35.5h20M23 13v28" />
      </>
    ),
    letra: <path d="m7.4 6.8 8.2 10.4M15.6 6.8 7.4 17.2" />,
  },
]

/** Una ficha con volumen: la tapa de atrás, el lomo que se ve de canto, la hoja y la placa con su letra. */
export function MaxFicha({ tipo, dentro, letra }: (typeof fichas)[number]) {
  const ancho = tipo === 'pdf' ? 29 : 23
  return (
    <div className={'maxFicha ' + tipo}>
      <div>
        <svg className="canto" viewBox="0 0 46 52">
          <path d="M12 3h17l10 10v30a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z" />
        </svg>
        <i className="lomo" />
        <svg className="hoja" viewBox="0 0 46 52">
          <defs>
            <linearGradient id={'hoja-' + tipo} x1="0" y1="0" x2=".7" y2="1">
              <stop offset=".25" stopColor="#fff" />
              <stop offset="1" className="tenue" />
            </linearGradient>
          </defs>
          <path
            fill={`url(#hoja-${tipo})`}
            d="M12 3h17l10 10v30a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z"
          />
          <g className="dentro">{dentro}</g>
          <path className="doblez" d="M29 3v6a4 4 0 0 0 4 4h6Z" />
        </svg>
        <svg className="placa" viewBox={`0 0 ${ancho} 24`} style={{ width: ancho }}>
          <defs>
            <linearGradient id={'placa-' + tipo} x1="0" y1="0" x2=".6" y2="1">
              <stop className="claro" />
              <stop offset="1" className="hondo" />
            </linearGradient>
          </defs>
          <rect fill={`url(#placa-${tipo})`} width={ancho} height="24" rx="6" />
          <rect className="borde" x=".5" y=".5" width={ancho - 1} height="23" rx="5.5" />
          <g className="letra">{letra}</g>
        </svg>
      </div>
    </div>
  )
}
