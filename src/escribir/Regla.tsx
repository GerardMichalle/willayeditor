// Reglas en centímetros: márgenes de la hoja y sangrías del párrafo, con el mouse o con las flechas del teclado.
import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { CM, type Margenes } from './formatos'

const FORMATO = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const coma = (pt: number) => FORMATO.format(Math.round((pt / CM) * 100) / 100) + ' cm'
const PASO = CM / 4

type Agarre = {
  id: string
  nombre: string
  /** Posición en la regla, en puntos desde el borde de la hoja. */
  en: number
  /** Valor que se lee en voz alta y en la etiqueta, en puntos. */
  valor: (en: number) => number
  min: number
  max: number
  poner: (en: number) => void
  clase: string
}

function useArrastre(z: number, vertical: boolean) {
  const [vivo, setVivo] = useState<{ id: string; en: number }>()
  const caja = useRef<HTMLDivElement>(null)
  const ajustar = (a: Agarre, en: number, libre: boolean) => {
    // Salta de cuarto en cuarto de centímetro; con Alt se mueve libre
    const v = libre ? en : en - a.valor(en) + Math.round(a.valor(en) / PASO) * PASO
    return Math.max(a.min, Math.min(a.max, v))
  }
  const empezar = (a: Agarre) => (e: PointerEvent<HTMLElement>) => {
    if (e.button) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget
    const inicio = vertical ? e.clientY : e.clientX
    let en = a.en
    el.setPointerCapture(e.pointerId)
    const mover = (m: globalThis.PointerEvent) => {
      const d = (((vertical ? m.clientY : m.clientX) - inicio) / z) * 0.75
      en = ajustar(a, a.en + d, m.altKey)
      setVivo({ id: a.id, en })
    }
    const fin = (m: globalThis.PointerEvent) => {
      el.removeEventListener('pointermove', mover)
      el.removeEventListener('pointerup', fin)
      el.removeEventListener('pointercancel', fin)
      setVivo(undefined)
      if (m.type === 'pointerup' && Math.abs(en - a.en) > 0.05) a.poner(en)
    }
    setVivo({ id: a.id, en })
    el.addEventListener('pointermove', mover)
    el.addEventListener('pointerup', fin)
    el.addEventListener('pointercancel', fin)
  }
  const tecla = (a: Agarre) => (e: KeyboardEvent) => {
    const mas = vertical ? 'ArrowDown' : 'ArrowRight'
    const menos = vertical ? 'ArrowUp' : 'ArrowLeft'
    if (e.key !== mas && e.key !== menos) return
    e.preventDefault()
    const d = (e.key === mas ? 1 : -1) * (e.shiftKey ? CM : PASO)
    const en = ajustar(a, a.en + d, false)
    if (Math.abs(en - a.en) > 0.05) a.poner(en)
  }
  return { vivo, caja, empezar, tecla }
}

/** Rayitas y números. El cero está en el margen, como en Word. */
const Marcas = memo(function Marcas({
  largo,
  cero,
  fin,
  z,
  vertical,
}: {
  largo: number
  cero: number
  fin: number
  z: number
  vertical?: boolean
}) {
  const px = z / 0.75
  const cuarto = CM / 4
  const rayas = []
  // Muy de lejos las rayitas se tocarían: se dejan solo los centímetros
  const salto = cuarto * px < 5 ? (CM * px < 14 ? 8 : 4) : 1
  for (let n = Math.ceil(-cero / cuarto); cero + n * cuarto <= largo; n++) {
    if (n % salto) continue
    const en = (cero + n * cuarto) * px
    const cm = n / 4
    if (n % (salto === 8 ? 8 : 4) === 0) {
      if (n && en > 8 && en < largo * px - 8)
        rayas.push(
          <text
            key={n}
            x={vertical ? 12 : en}
            y={vertical ? en : 16}
            transform={vertical ? `rotate(-90 12 ${en})` : undefined}
          >
            {Math.abs(cm)}
          </text>,
        )
    } else {
      const l = n % 2 ? 2 : 4
      rayas.push(
        vertical ? (
          <path key={n} d={`M${12 - l} ${en}h${2 * l}`} />
        ) : (
          <path key={n} d={`M${en} ${12 - l}v${2 * l}`} />
        ),
      )
    }
  }
  const [a, b] = [cero * px, (largo - fin) * px]
  return (
    <svg aria-hidden="true" width={vertical ? 24 : largo * px} height={vertical ? largo * px : 24}>
      {vertical ? (
        <rect x="0" y={a} width="24" height={Math.max(0, b - a)} />
      ) : (
        <rect x={a} y="0" width={Math.max(0, b - a)} height="24" />
      )}
      {rayas}
    </svg>
  )
})

const Agarradera = ({
  a,
  z,
  vertical,
  vivo,
  empezar,
  tecla,
}: { a: Agarre; z: number; vertical?: boolean } & Pick<
  ReturnType<typeof useArrastre>,
  'vivo' | 'empezar' | 'tecla'
>) => {
  const en = vivo?.id === a.id ? vivo.en : a.en
  const donde: CSSProperties = vertical ? { top: (en * z) / 0.75 } : { left: (en * z) / 0.75 }
  return (
    <button
      className={'escAgarre ' + a.clase}
      style={donde}
      role="slider"
      title={a.nombre + ': ' + coma(a.valor(en))}
      aria-label={a.nombre}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuemin={Math.round(a.min)}
      aria-valuemax={Math.round(a.max)}
      aria-valuenow={Math.round(en)}
      aria-valuetext={coma(a.valor(en))}
      onPointerDown={empezar(a)}
      onKeyDown={tecla(a)}
    >
      {vivo?.id === a.id && <output>{coma(a.valor(en))}</output>}
    </button>
  )
}

type Props = {
  ancho: number
  z: number
  margenes: Margenes
  izq: number
  der: number
  primera: number
  /** Párrafo dentro de una tabla o imagen elegida: las sangrías no se muestran. */
  sinSangria: boolean
  ponerMargen: (i: number, v: number) => void
  ponerSangria: (x: { izq?: number; der?: number; primera?: number }) => void
}
export function ReglaHorizontal({
  ancho,
  z,
  margenes,
  izq,
  der,
  primera,
  sinSangria,
  ponerMargen,
  ponerSangria,
}: Props) {
  const { vivo, caja, empezar, tecla } = useArrastre(z, false)
  const [, md, , mi] = margenes
  const util = ancho - mi - md
  const agarres: Agarre[] = [
    {
      id: 'mi',
      nombre: 'Margen izquierdo',
      clase: 'margen',
      en: mi,
      valor: (n) => n,
      min: 14,
      max: ancho - md - 120,
      poner: (n) => ponerMargen(3, n),
    },
    {
      id: 'md',
      nombre: 'Margen derecho',
      clase: 'margen',
      en: ancho - md,
      valor: (n) => ancho - n,
      min: mi + 120,
      max: ancho - 14,
      poner: (n) => ponerMargen(1, ancho - n),
    },
  ]
  if (!sinSangria)
    agarres.push(
      {
        id: 'pl',
        nombre: 'Sangría de la primera línea',
        clase: 'primera',
        en: mi + izq + primera,
        valor: (n) => n - mi - izq,
        min: mi,
        max: ancho - md - 60,
        poner: (n) => ponerSangria({ primera: n - mi - izq }),
      },
      {
        id: 'iz',
        nombre: 'Sangría izquierda',
        clase: 'izquierda',
        en: mi + izq,
        valor: (n) => n - mi,
        min: mi + Math.max(0, -primera),
        max: ancho - md - der - 60,
        poner: (n) => ponerSangria({ izq: n - mi }),
      },
      {
        id: 'de',
        nombre: 'Sangría derecha',
        clase: 'derecha',
        en: ancho - md - der,
        valor: (n) => ancho - md - n,
        min: mi + izq + 60,
        max: ancho - md,
        poner: (n) => ponerSangria({ der: ancho - md - n }),
      },
    )
  const linea = vivo && (vivo.en * z) / 0.75
  return (
    <div
      className="escRegla"
      ref={caja}
      style={{ width: (ancho * z) / 0.75 }}
      aria-label="Regla"
      role="group"
      data-util={Math.round(util)}
    >
      <Marcas largo={ancho} cero={mi} fin={md} z={z} />
      {agarres.map((a) => (
        <Agarradera key={a.id} {...{ a, z, vivo, empezar, tecla }} />
      ))}
      {linea !== undefined && <i className="lineaGuia" style={{ left: linea }} />}
    </div>
  )
}

export function ReglaVertical({
  alto,
  z,
  margenes,
  ponerMargen,
}: Pick<Props, 'z' | 'margenes' | 'ponerMargen'> & { alto: number }) {
  const { vivo, caja, empezar, tecla } = useArrastre(z, true)
  const [mt, , mb] = margenes
  const agarres: Agarre[] = [
    {
      id: 'mt',
      nombre: 'Margen de arriba',
      clase: 'margen',
      en: mt,
      valor: (n) => n,
      min: 14,
      max: alto - mb - 120,
      poner: (n) => ponerMargen(0, n),
    },
    {
      id: 'mb',
      nombre: 'Margen de abajo',
      clase: 'margen',
      en: alto - mb,
      valor: (n) => alto - n,
      min: mt + 120,
      max: alto - 14,
      poner: (n) => ponerMargen(2, alto - n),
    },
  ]
  return (
    <div
      className="escRegla vertical"
      ref={caja}
      style={{ height: (alto * z) / 0.75 }}
      aria-label="Regla vertical"
      role="group"
    >
      <Marcas largo={alto} cero={mt} fin={mb} z={z} vertical />
      {agarres.map((a) => (
        <Agarradera key={a.id} vertical {...{ a, z, vivo, empezar, tecla }} />
      ))}
      {vivo && <i className="lineaGuia" style={{ top: (vivo.en * z) / 0.75 }} />}
    </div>
  )
}
