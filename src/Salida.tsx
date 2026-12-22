import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Mantiene en pantalla durante un instante lo que acaba de cerrarse, para que pueda desvanecerse en vez de desaparecer.
 *  Cada apertura nueva monta el contenido desde cero, aunque la anterior aún se estuviera desvaneciendo. */
export function Salida({ activo, children, ms = 170 }: { activo: boolean; children: ReactNode; ms?: number }) {
  const [vive, setVive] = useState(activo)
  const ultimo = useRef<ReactNode>(children)
  const previo = useRef(activo)
  const aperturas = useRef(0)
  if (activo) ultimo.current = children
  if (activo && !previo.current) aperturas.current++
  previo.current = activo
  useEffect(() => {
    if (activo) {
      setVive(true)
      return
    }
    const espera = window.setTimeout(() => setVive(false), ms)
    return () => clearTimeout(espera)
  }, [activo, ms])
  if (!activo && !vive) return null
  return (
    <div key={aperturas.current} className={'salida' + (activo ? '' : ' saliendo')}>
      {activo ? children : ultimo.current}
    </div>
  )
}
