// Qué se va a escribir: cada formato muestra cómo queda su hoja.
import { useEffect, useRef, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { FORMATOS, GRUPOS, type FormatoId } from './formatos'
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
  ieee: [
    [18, 13, 36, 'rojo'],
    [26, 19, 20],
    [12, 27, 14, 'fuerte'],
    [29, 27, 31],
    ...parrafo(31.6, 2),
    [28, 44, 16, 'fuerte'],
    ...parrafo(49.5, 4),
    [12, 73, 4, 'rojo'],
    [20, 73, 38],
    [12, 78, 4, 'rojo'],
    [20, 78, 30],
    [12, 83, 4, 'rojo'],
    [20, 83, 34],
  ],
  vancouver: [
    [12, 13, 16, 'fuerte'],
    ...parrafo(18.5, 3),
    [12, 37, 20, 'fuerte'],
    ...parrafo(42.5, 4),
    [12, 66, 26, 'rojo'],
    [12, 73, 1.5, 'fuerte'],
    [18, 73, 42],
    [12, 78, 1.5, 'fuerte'],
    [18, 78, 34],
    [12, 83, 1.5, 'fuerte'],
    [18, 83, 38],
  ],
  tesis: [
    [22, 12, 28],
    [26, 17, 20],
    [16, 33, 40, 'rojo'],
    [21, 39, 30, 'rojo'],
    [22, 50, 28],
    [26, 60, 20, 'fuerte'],
    [28, 65, 16],
    [30, 81, 12],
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
  cronica: [
    [12, 13, 42, 'rojo'],
    [12, 20, 30],
    ...parrafo(29, 5),
    [18, 56, 36, 'fuerte'],
    [24, 61, 24, 'fuerte'],
    ...parrafo(70, 4),
  ],
  entrevista: [
    [12, 13, 48, 'rojo'],
    [12, 19, 28, 'rojo'],
    [12, 28, 34, 'fuerte'],
    ...parrafo(33.5, 3),
    [12, 50, 26, 'fuerte'],
    ...parrafo(55.5, 3),
    [12, 72, 38, 'fuerte'],
    ...parrafo(77.5, 2),
  ],
  reportaje: [
    [12, 13, 44, 'rojo'],
    [12, 19, 24, 'rojo'],
    ...parrafo(28, 2),
    [12, 40, 22, 'fuerte'],
    ...parrafo(45.5, 4, 12, 22),
    ...parrafo(45.5, 4, 38, 22),
    [12, 67, 18, 'fuerte'],
    ...parrafo(72.5, 3),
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
      const lado = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      const fila = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      const lista = [...document.querySelectorAll<HTMLElement>('.elegirFormatos button')]
      const i = lista.indexOf(document.activeElement as HTMLElement)
      if (!(lado || fila) || i < 0) return
      e.preventDefault()
      if (lado) return lista[i + lado]?.focus()
      // Arriba y abajo va a la tarjeta más cercana de la fila vecina, haya las columnas que haya
      const aqui = lista[i].getBoundingClientRect()
      const lejos = (b: HTMLElement) => {
        const r = b.getBoundingClientRect()
        return Math.abs(r.top - aqui.top) * 10 + Math.abs(r.left - aqui.left)
      }
      lista
        .filter((b) => (b.getBoundingClientRect().top - aqui.top) * fila! > 4)
        .sort((a, b) => lejos(a) - lejos(b))[0]
        ?.focus()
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
          {GRUPOS.map(([nombre, formatos], g) => (
            <section key={nombre} aria-label={nombre} style={{ '--n': formatos.length } as CSSProperties}>
              <h3>{nombre}</h3>
              <div>
                {formatos.map((id, i) => (
                  <button key={id} ref={g || i ? undefined : primera} onClick={() => escribir(id)}>
                    <Muestra id={id} />
                    <strong>{FORMATOS[id].nombre}</strong>
                    <small>{FORMATOS[id].detalle}</small>
                  </button>
                ))}
              </div>
            </section>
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
