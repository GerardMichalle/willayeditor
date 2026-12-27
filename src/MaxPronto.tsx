import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { MaxCara } from './Max'
import { duracion, MaxDemo, muestras } from './MaxDemo'
import { MaxEscena } from './MaxEscena'
import { EN_ESTA_PC } from './producto'
import type { EnDocumento } from './MaxPrueba'

const MaxPrueba = lazy(() => import('./MaxPrueba').then((m) => ({ default: m.MaxPrueba })))

/** Ejemplos que pasan solos: dos vueltas y termina en el primero. */
const PASAN = muestras.length * 2
const MENOS = '(prefers-reduced-motion: reduce)'

/** Pedidos de verdad que se regalan mientras Max no está activo. */
const PRUEBAS = 2
const CLAVE = 'willay-max-pruebas'
const usadasAntes = () => {
  // En esta PC vuelven al recargar la página, para poder seguir probando
  if (EN_ESTA_PC) return 0
  try {
    return Number(localStorage.getItem(CLAVE)) || 0
  } catch {
    return 0
  }
}

type Props = { visible: boolean } & EnDocumento

/** El panel de Max AI mientras no está disponible, junto a un PDF o a la hoja que se está escribiendo. */
export function PanelPronto({ cerrar, ...resto }: Props & { cerrar: () => void }) {
  return (
    <aside
      className="assistant"
      style={{ display: resto.visible ? 'flex' : 'none' }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') cerrar()
      }}
    >
      <div className="sideTitle">
        <MaxCara />
        Max AI
        <div className="grow" />
        <button title="Cerrar asistente" onClick={cerrar}>
          <X />
        </button>
      </div>
      <div className="aiScroll maxEscena">
        <MaxPronto {...resto} />
      </div>
    </aside>
  )
}

/** Presentación de Max: ejemplos escritos a mano, y así lo dice, y dos pruebas de verdad. */
function MaxPronto({ visible, ...documento }: Props) {
  const [n, setN] = useState(0)
  /** Al tocar un botón se vuelve a ver su ejemplo, aunque sea el mismo */
  const [vez, setVez] = useState(0)
  /** Cuántos faltan por pasar solos; al elegir uno, ninguno */
  const [faltan, setFaltan] = useState(() => (matchMedia(MENOS).matches ? 0 : PASAN))
  const [teclea, setTeclea] = useState(false)
  const [probando, setProbando] = useState(false)
  const [usadas, setUsadas] = useState(usadasAntes)
  const quedan = Math.max(0, PRUEBAS - usadas)
  // Las pruebas son dos en total: pudo gastar alguna en el otro editor
  useEffect(() => {
    if (visible) setUsadas((u) => Math.max(u, usadasAntes()))
  }, [visible])
  const escena = useRef<{ trabajar: (si: boolean) => void }>(null)
  const alTrabajar = (si: boolean) => {
    setTeclea(si)
    escena.current?.trabajar(si)
  }
  return (
    <MaxEscena
      ref={escena}
      visible={visible}
      estado="Muy pronto"
      lema="Edita, crea y mejora tus documentos por ti"
      trabajando={teclea}
    >
      {probando ? (
        <Suspense fallback={<div className="maxPrueba" />}>
          <MaxPrueba
            {...documento}
            quedan={quedan}
            alTrabajar={alTrabajar}
            alUsar={() => {
              setUsadas(usadas + 1)
              try {
                if (!EN_ESTA_PC) localStorage.setItem(CLAVE, String(usadas + 1))
              } catch {
                // Sin almacenamiento, la cuenta dura lo que la página abierta
              }
            }}
            volver={() => {
              setProbando(false)
              setFaltan(0)
            }}
          />
        </Suspense>
      ) : (
        <>
          <MaxDemo
            n={n}
            vez={vez}
            visible={visible}
            alTrabajar={alTrabajar}
            alTerminar={() => {
              if (!faltan) return
              setN((n + 1) % muestras.length)
              setFaltan(faltan - 1)
            }}
          />
          <div
            className="maxPuede"
            role="group"
            aria-label="Lo que podrá hacer Max"
            style={{ '--n': n, '--dura': duracion(n) + 'ms' } as CSSProperties}
          >
            <i className="maxGota">
              <i key={`${n}-${vez}`}>{faltan > 0 && <i />}</i>
            </i>
            {muestras.map(({ nombre, icono: Icono }, i) => (
              <button
                key={nombre}
                aria-pressed={i === n}
                onClick={() => {
                  setN(i)
                  setVez(vez + 1)
                  setFaltan(0)
                }}
              >
                <Icono />
                {nombre}
              </button>
            ))}
          </div>
          <button className="maxProbar" onClick={() => setProbando(true)}>
            Pruébalo en tu documento
          </button>
        </>
      )}
    </MaxEscena>
  )
}
