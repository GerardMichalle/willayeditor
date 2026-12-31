import { useEffect, useRef } from 'react'
import { Corona } from './IconosPlanes'
import { MaxCara } from './Max'
import { MaxCursor } from './MaxCursor'
import { travesuras } from './maxTravesuras'
import './maxTravieso.css'

/** Lo que juega seguido cada vez que se abre la ventana; después descansa hasta que pasen el mouse por la tarjeta. */
const JUEGA = 120000
/** Lo que tarda en aparecer y en volver. */
const VUELVE = 1000
/** Al volver a abrir la ventana sigue con la visita que toca, no con la misma. */
let toca = 0

/** Max se mete en la tarjeta donde se dibuja, cambia cosas y las deja como estaban. Si no se ve, no hace nada. */
export function MaxTravieso() {
  const capa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const tarjeta = capa.current!.parentElement!
    const { visitas, espera, cortar } = travesuras(capa.current!)
    const fin = new AbortController()
    let seVe = false
    let avisar = () => {}
    const vista = new IntersectionObserver(
      ([e]) => {
        seVe = e.isIntersecting
        if (seVe) avisar()
      },
      { threshold: 0.7 },
    )
    vista.observe(tarjeta)
    const aLaVista = () => new Promise<void>((sigue) => (seVe ? sigue() : (avisar = sigue)))
    const alPasar = () =>
      new Promise<void>((sigue) =>
        tarjeta.addEventListener('pointerenter', () => sigue(), { once: true, signal: fin.signal }),
      )
    const jugar = async () => {
      const inicio = Date.now()
      for (;;) {
        if (Date.now() - inicio < JUEGA) {
          await aLaVista()
          await espera(VUELVE)
          // Mientras esperaba pudo deslizarse hasta otra parte
          await aLaVista()
        } else await alPasar()
        await visitas[toca++ % visitas.length]()
      }
    }
    void jugar()
    return () => {
      fin.abort()
      vista.disconnect()
      cortar()
    }
  }, [])

  return (
    <div className="maxTravieso" ref={capa} aria-hidden="true">
      <i className="elegido" />
      <svg className="aro">
        <path pathLength={1} />
      </svg>
      <div className="sello">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="46" />
          <circle cx="50" cy="50" r="39" strokeWidth={1.6} />
          <path d="M20 39h60M20 65h60" strokeWidth={1.6} />
          <text x="50" y="58" fontSize="16.5">
            MAX AI
          </text>
          <text x="50" y="32" fontSize="9.5">
            VISTO
          </text>
          <text x="50" y="77" fontSize="9.5">
            BUENO
          </text>
        </svg>
      </div>
      <div className="retrato">
        <div>
          <MaxCara />
          <svg className="bigote" viewBox="10 5 80 87">
            <path pathLength={1} d="M25 60c0 13 17 13 25 5 8 8 25 8 25-5" />
          </svg>
        </div>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="gigante">
        <MaxCara />
      </div>
      <div className="asomado">
        <MaxCara />
      </div>
      <Corona />
      <span className="globo" />
      <MaxCursor ref={null} />
    </div>
  )
}
