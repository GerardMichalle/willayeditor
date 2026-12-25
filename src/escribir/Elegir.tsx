// Qué se va a escribir: cada formato muestra cómo queda su hoja.
import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { FORMATOS, ORDEN, type FormatoId } from './formatos'
import './elegir.css'

/** Renglones de cada hoja de muestra: x, y, ancho y clase. Se dibujan con el mismo trazo que los iconos del panel. */
type Raya = [x: number, y: number, w: number, clase?: 'rojo' | 'fuerte']
const parrafo = (y: number, n: number, x = 12, w = 48): Raya[] =>
  Array.from({ length: n }, (_, i) => [x, y + i * 4.6, i === n - 1 ? w * 0.6 : w])
const MUESTRAS: Record<FormatoId, Raya[]> = {
  libre: [],
  apa7: [
    [55, 9, 5],
    [22, 28, 28, 'rojo'],
    [26, 38, 20],
    [22, 44, 28],
    [28, 50, 16],
    [25, 56, 22],
    [29, 62, 14],
  ],
  ensayo: [
    [20, 13, 32, 'rojo'],
    [28, 19, 16],
    [12, 28, 16, 'fuerte'],
    ...parrafo(33.5, 4),
    [12, 56, 18, 'fuerte'],
    ...parrafo(61.5, 4),
  ],
  argumentativo: [
    [16, 13, 40, 'rojo'],
    ...parrafo(21, 3),
    [12, 39, 14, 'fuerte'],
    ...parrafo(44.5, 2, 18, 42),
    [12, 57, 14, 'fuerte'],
    ...parrafo(62.5, 2, 18, 42),
    ...parrafo(75, 2),
  ],
  informe: [
    [12, 13, 34, 'rojo'],
    [12, 22, 9, 'fuerte'],
    [26, 22, 24],
    [12, 27, 9, 'fuerte'],
    [26, 27, 30],
    [12, 32, 9, 'fuerte'],
    [26, 32, 18],
    [12, 42, 22, 'fuerte'],
    ...parrafo(47.5, 3),
    [12, 65, 18, 'fuerte'],
    ...parrafo(70.5, 3),
  ],
  periodistico: [
    [12, 13, 48, 'rojo'],
    [12, 19, 36, 'rojo'],
    [12, 27, 44],
    [12, 34, 18],
    [12, 43, 48, 'fuerte'],
    [12, 48, 30, 'fuerte'],
    ...parrafo(56, 3),
    ...parrafo(73.5, 2),
  ],
}

function Muestra({ id }: { id: FormatoId }) {
  return (
    <svg viewBox="0 0 72 94" aria-hidden="true">
      <rect x="0.7" y="0.7" width="70.6" height="92.6" rx="3" />
      {MUESTRAS[id].map(([x, y, w, clase], i) => (
        <path key={i} className={clase} d={`M${x} ${y}h${w}`} />
      ))}
      {id === 'libre' && <path className="cursor" d="M13 13v11" />}
    </svg>
  )
}

export function Elegir({
  close,
  escribir,
  lienzo,
}: {
  close: () => void
  escribir: (f: FormatoId) => void
  lienzo: () => void
}) {
  const primera = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    primera.current?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      // Con las flechas se pasa de un formato a otro
      const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key]
      const lista = [...document.querySelectorAll<HTMLElement>('.elegirFormatos button')]
      const i = lista.indexOf(document.activeElement as HTMLElement)
      if (!paso || i < 0) return
      e.preventDefault()
      lista[Math.max(0, Math.min(lista.length - 1, i + paso))].focus()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  return (
    <div className="shade" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog elegirBox" role="dialog" aria-modal="true" aria-label="Documento en blanco">
        <div className="dialogTitle">
          ¿Qué vas a escribir?
          <button title="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        <div className="elegirFormatos">
          {ORDEN.map((id, i) => (
            <button key={id} ref={i ? undefined : primera} onClick={() => escribir(id)}>
              <Muestra id={id} />
              <strong>{FORMATOS[id].nombre}</strong>
              <small>{FORMATOS[id].detalle}</small>
            </button>
          ))}
        </div>
        <p className="elegirLienzo">
          ¿Solo quieres acomodar imágenes, firmas o cuadros de texto?
          <button onClick={lienzo}>Abrir lienzo libre</button>
        </p>
      </div>
    </div>
  )
}
