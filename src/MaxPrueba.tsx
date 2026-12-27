import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ChevronLeft } from 'lucide-react'
import { charlaDe, MaxCharla, reversible, revertida, type Charla } from './MaxCharla'
import type { Hecho } from './MaxManos'
import type { Sheet } from './model'
import { entender, ideas, type Accion, type Lectura } from './ordenes'

/** El documento abierto y cómo pedirle a Max que lo cambie. */
export type EnDocumento = {
  /** Cambia cuando alguien toca el documento */
  version: unknown
  leer: () => Sheet[] | Lectura
  /** La página que se está viendo */
  pagina: () => number
  /** Qué decir para empezar */
  saludo?: string
  /** Max hace los cambios con su cursor, a la vista */
  manos: (acciones: Accion[]) => Promise<Hecho>
  deshacer: () => void
}
type Props = EnDocumento & {
  quedan: number
  alTrabajar: (si: boolean) => void
  alUsar: () => void
  volver: () => void
}

/** Una conversación corta en la que Max cumple pedidos sencillos en el documento abierto, sin IA. */
export function MaxPrueba({
  version,
  leer,
  pagina,
  saludo = 'Pídeme un cambio y mira cómo lo hago en tu documento',
  manos,
  deshacer,
  quedan,
  alTrabajar,
  alUsar,
  volver,
}: Props) {
  const [texto, setTexto] = useState('')
  const [charla, setCharla] = useState<Charla>()
  const [sugiere, setSugiere] = useState(() => ideas(leer()))
  const caja = useRef<HTMLInputElement>(null)
  const trabajando = !!charla && charla.dice === undefined

  // Las ideas siguen a lo que se va escribiendo, sin estorbar a quien escribe
  const sugerido = useRef(version)
  useEffect(() => {
    if (trabajando || sugerido.current === version) return
    const reloj = setTimeout(() => {
      sugerido.current = version
      setSugiere(ideas(leer()))
    }, 500)
    return () => clearTimeout(reloj)
  }, [version, trabajando])

  const fondo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // En el celular abriría el teclado encima de las sugerencias
    if (innerWidth > 860 && !trabajando) caja.current?.focus({ preventScroll: true })
    // En pantallas bajas lo último queda más abajo
    fondo.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [charla])

  async function pedir(pide: string) {
    pide = pide.trim()
    if (!pide || trabajando || !quedan) return
    const orden = entender(pide, leer(), pagina())
    if (!orden.acciones) return setCharla({ pide, dice: orden.error })
    setTexto('')
    setCharla({ pide })
    alTrabajar(true)
    const va = charlaDe(pide, await manos(orden.acciones))
    alTrabajar(false)
    if (va.version) alUsar()
    setCharla(va)
  }
  const elegir = (idea: string) => {
    if (!idea.endsWith(' ')) return void pedir(idea)
    setTexto(idea)
    caja.current?.focus()
  }
  const revertir = () => {
    deshacer()
    setCharla(revertida(charla!))
  }
  const restan = sugiere.filter((s) => s !== charla?.pide)
  return (
    <div className="maxPrueba">
      <MaxCharla
        charla={charla}
        saludo={saludo}
        deshacer={reversible(charla, version) ? revertir : undefined}
      />
      {quedan > 0 ? (
        <>
          {!trabajando && restan.length > 0 && (
            <div className="maxIdeas">
              {restan.map((idea) => (
                <button key={idea} onClick={() => elegir(idea)}>
                  {idea.endsWith(' ') ? idea + '…' : idea}
                </button>
              ))}
            </div>
          )}
          <form
            className="maxPide"
            onSubmit={(e) => {
              e.preventDefault()
              void pedir(texto)
            }}
          >
            <input
              ref={caja}
              aria-label="Pídele un cambio a Max"
              placeholder="Cambia Juan por Ana"
              maxLength={300}
              value={texto}
              disabled={trabajando}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                // Al terminar, el teclado queda aquí: Ctrl+Z tiene que deshacer lo que se acaba de ver
                if (
                  (e.ctrlKey || e.metaKey) &&
                  e.key.toLowerCase() === 'z' &&
                  !texto &&
                  reversible(charla, version)
                ) {
                  e.preventDefault()
                  revertir()
                }
              }}
            />
            <button title="Pedir" disabled={trabajando || !texto.trim()}>
              <ArrowUp />
            </button>
          </form>
        </>
      ) : (
        !trabajando && (
          <p className="maxFin">
            Esas eran tus 2 pruebas. Cuando Max AI esté disponible podrás pedirle mucho más
          </p>
        )
      )}
      <div className="maxPie" ref={fondo}>
        <button onClick={volver} disabled={trabajando}>
          <ChevronLeft />
          Ver los ejemplos
        </button>
        {quedan > 0 && <span>{quedan === 1 ? 'Te queda 1 prueba' : `Te quedan ${quedan} pruebas`}</span>}
      </div>
    </div>
  )
}
