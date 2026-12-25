// Lista de letras: cada nombre se ve escrito con su propia letra, dibujado, sin descargar ninguna.
import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { adelantarLetra, EXTRAS, GRUPOS } from '../letras'
import { familia } from './esquema'
import { LETRAS } from './formatos'

type Muestras = Record<string, { w: number; d: string }>
let guardadas: Muestras | undefined

export function MenuLetras({ actual, elegir }: { actual: string; elegir: (letra: string) => void }) {
  const [muestras, setMuestras] = useState(guardadas)
  useEffect(() => {
    if (guardadas) return
    let vigente = true
    import('../../assets/fuentes/extra/muestras.json')
      .then((m) => {
        guardadas = m.default
        if (vigente) setMuestras(guardadas)
      })
      .catch(() => {})
    return () => void (vigente = false)
  }, [])
  // La letra que se está mirando se adelanta, para que al elegirla cambie al instante. Pasar de largo no descarga
  const espera = useRef(0)
  const mirar = (l?: string) => {
    clearTimeout(espera.current)
    if (l) espera.current = window.setTimeout(() => adelantarLetra(l), 140)
  }
  useEffect(() => () => clearTimeout(espera.current), [])
  const boton = (l: string, propia: boolean) => {
    const m = propia ? muestras?.[l] : undefined
    const traer = propia ? () => mirar(l) : undefined
    return (
      <button
        key={l}
        role="menuitemradio"
        aria-label={l}
        aria-checked={actual === l}
        style={propia ? undefined : { fontFamily: familia(l) }}
        onPointerEnter={traer}
        onPointerLeave={() => mirar()}
        onFocus={traer}
        onClick={() => elegir(l)}
      >
        {m ? (
          <svg className="muestra" viewBox={`-4 -96 ${m.w + 12} 134`} aria-hidden="true">
            <path d={m.d} />
          </svg>
        ) : (
          <span>{l}</span>
        )}
        {actual === l && <Check />}
      </button>
    )
  }
  return (
    <>
      {LETRAS.map((l) => boton(l, false))}
      {GRUPOS.map((g) => (
        <div key={g} role="group" aria-label={g}>
          <b>{g}</b>
          {EXTRAS.filter((e) => e.grupo === g).map((e) => boton(e.nombre, true))}
        </div>
      ))}
    </>
  )
}
