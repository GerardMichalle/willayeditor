import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Highlighter, Languages, MessageCircle, SpellCheck, SquarePen, Type } from 'lucide-react'
import { MaxCara } from './Max'
import { MaxCursor, moverCursor, ponerCursor, tocarCursor } from './MaxCursor'

/** Lo que ya pasó en la hoja; cada ejemplo usa sus propias claves. */
type Hecho = Record<string, number>
type Paso = {
  /** Lo que se lee debajo mientras tanto; si falta, sigue lo anterior */
  dice?: string
  /** A dónde va el cursor: el data-m de la hoja y qué parte de su ancho (0 a 1) */
  a?: [string, number]
  ms: number
  /** Hace clic al llegar */
  toca?: boolean
  /** Cambia al llegar */
  pone?: Hecho
  /** Cambia mientras el cursor se mueve, a la par, como al arrastrar */
  mientras?: Hecho
  /** Escribe este texto letra por letra */
  escribe?: string
}

/** Tiempo para leer el pedido antes de que Max empiece y para ver el resultado al final (ms). */
const LEER = 900
const MIRAR = 2800
const MENOS = '(prefers-reduced-motion: reduce)'
const FECHA = '31 de julio'
const errores = [
  ['ay', 'hay'],
  ['autorisación', 'autorización'],
  ['aqui', 'aquí'],
]
const lineas = [
  ['Constancia de estudios', 'Certificate of enrollment'],
  ['Se deja constancia de que', 'This is to certify that'],
  ['Ana Torres Vega', 'Ana Torres Vega'],
  ['cursa el quinto grado de primaria', 'is currently in fifth grade'],
  ['y asiste con regularidad', 'and attends regularly'],
  ['Lima, 4 de mayo', 'Lima, May 4'],
]
const entra: Paso = { dice: 'Max entra a tu documento', a: ['0', 0.55], ms: 850 }

/** Lo que podrá hacer Max. Son ejemplos escritos a mano: el guion mueve su cursor y dice qué cambia en la hoja. */
export const muestras: {
  nombre: string
  icono: typeof Type
  archivo: string
  pide: string
  responde: string
  guion: Paso[]
}[] = [
  {
    nombre: 'Edita',
    icono: SquarePen,
    archivo: 'contrato.pdf',
    pide: 'Cambia el plazo al 31 de julio y resáltalo',
    responde: 'Listo, 2 cambios',
    guion: [
      entra,
      { dice: 'Busca el plazo', a: ['2', 0.5], ms: 380 },
      { a: ['fecha', 0], ms: 460, toca: true },
      { dice: 'Selecciona la fecha', a: ['fecha', 1], ms: 460, mientras: { elige: 1 } },
      { dice: 'Escribe la nueva fecha', ms: 950, escribe: FECHA },
      { dice: 'Toma el resaltador', a: ['resaltador', 0.5], ms: 620, toca: true, pone: { usa: 2 } },
      { dice: 'Resalta la fecha', a: ['fecha', 0], ms: 560, toca: true },
      { a: ['fecha', 1], ms: 520, mientras: { marca: 1 } },
    ],
  },
  {
    nombre: 'Pregunta',
    icono: MessageCircle,
    archivo: 'contrato.pdf',
    pide: '¿Cuánto debo dejar de garantía?',
    responde: 'S/ 1,800, según la cláusula 5',
    guion: [
      entra,
      ...[1, 2, 3, 4].map(
        (n): Paso => ({
          dice: 'Lee el contrato',
          a: [String(n), 0.35 + (n % 2) * 0.3],
          ms: 330,
          pone: { lee: n },
        }),
      ),
      { dice: 'Encontró la garantía', a: ['garantia', 0], ms: 420, toca: true, pone: { lee: 5 } },
      { a: ['garantia', 1], ms: 520, mientras: { marca: 1, lee: 0 } },
    ],
  },
  {
    nombre: 'Corrige',
    icono: SpellCheck,
    archivo: 'comunicado.pdf',
    pide: 'Corrige este comunicado',
    responde: 'Listo, corregí 3 palabras',
    guion: [
      entra,
      {
        dice: 'Revisa la ortografía',
        a: ['ortografia', 0.5],
        ms: 560,
        toca: true,
        pone: { usa: 3, revisa: 1 },
      },
      ...errores.map(
        ([antes, despues], n): Paso => ({
          dice: `Cambia “${antes}” por “${despues}”`,
          a: ['error' + n, 0.6],
          ms: 760,
          toca: true,
          pone: { ['error' + n]: 1 },
        }),
      ),
      { ms: 420 },
    ],
  },
  {
    nombre: 'Traduce',
    icono: Languages,
    archivo: 'constancia.pdf',
    pide: 'Pásala al inglés',
    responde: 'Listo, con el mismo formato',
    guion: [
      entra,
      { dice: 'Elige el inglés', a: ['idioma', 0.5], ms: 560, toca: true, pone: { usa: 4 } },
      ...lineas.map(
        (_, n): Paso => ({
          dice: 'Traduce línea por línea',
          a: [String(n), n % 2 ? 0.45 : 0.7],
          ms: n ? 400 : 560,
          pone: { linea: n + 1 },
        }),
      ),
      { ms: 420 },
    ],
  },
]

/** Lo que dura un ejemplo completo (ms): marca el avance de la barra. */
export const duracion = (n: number) => LEER + MIRAR + muestras[n].guion.reduce((ms, p) => ms + p.ms, 0)
const final = (guion: Paso[]) =>
  Object.assign({}, ...guion.map((p) => ({ ...p.mientras, ...p.pone, ...(p.escribe && { letras: 99 }) })))

const herramientas = [
  ['texto', Type],
  ['resaltador', Highlighter],
  ['ortografia', SpellCheck],
  ['idioma', Languages],
] as const

function Contrato({ h, edita }: { h: Hecho; edita: boolean }) {
  const lee = (n: number) => (h.lee === n ? 'lee' : undefined)
  const fecha = h.letras ? FECHA.slice(0, h.letras) : '30 de junio'
  return (
    <>
      <b data-m="0">Contrato de alquiler</b>
      <p data-m="1" className={lee(1)}>
        1. El local se entrega en buen estado
      </p>
      <p data-m="2" className={lee(2)}>
        2. El inquilino lo usará como tienda
      </p>
      <p data-m="3" className={lee(3)}>
        3. El alquiler es de S/ 1,200 al mes
      </p>
      <p data-m="4" className={lee(4)}>
        4. El plazo vence el{' '}
        <span
          data-m="fecha"
          className={'tramo' + (edita && h.marca ? ' marca' : h.letras ? '' : h.elige ? ' elige' : '')}
        >
          {fecha}
          {h.letras > 0 && h.letras < FECHA.length && <i className="cursorTexto" />}
        </span>
      </p>
      <p data-m="5" className={lee(5)}>
        5. La garantía es de{' '}
        <span data-m="garantia" className={'tramo' + (!edita && h.marca ? ' marca' : '')}>
          S/ 1,800
        </span>
      </p>
      <p>6. Las llaves se entregan el primer día</p>
      <p>7. Ambas partes firman el acuerdo</p>
    </>
  )
}
function Comunicado({ h }: { h: Hecho }) {
  const palabra = (n: number) => (
    <span data-m={'error' + n} className={'cambia' + (h['error' + n] ? ' ya' : h.revisa ? ' mal' : '')}>
      <del>{errores[n][0]}</del>
      <ins>{errores[n][1]}</ins>
    </span>
  )
  return (
    <>
      <b data-m="0">Comunicado</b>
      <p>Estimadas familias:</p>
      <p>Mañana {palabra(0)} reunión a las 4 de la tarde</p>
      <p>Traigan firmada la {palabra(1)}</p>
      <p>Pueden descargarla {palabra(2)}</p>
      <p>Los esperamos en el patio del colegio</p>
      <p>La dirección</p>
    </>
  )
}
function Constancia({ h }: { h: Hecho }) {
  return lineas.map(([antes, despues], n) => {
    const Linea = n ? 'p' : 'b'
    return (
      <Linea key={n} data-m={n} className={'cambia' + (h.linea > n && antes !== despues ? ' ya' : '')}>
        <del>{antes}</del>
        <ins>{despues}</ins>
      </Linea>
    )
  })
}

type Props = {
  n: number
  vez: number
  visible: boolean
  /** Max se pone a trabajar o termina */
  alTrabajar: (si: boolean) => void
  /** Ya se vio el resultado */
  alTerminar: () => void
}

/** Una pantalla del editor en pequeño donde el cursor de Max hace lo que le piden. Sin animación queda el resultado. */
export function MaxDemo({ n, vez, visible, alTrabajar, alTerminar }: Props) {
  const { archivo, pide, responde, guion } = muestras[n]
  const clave = `${n}-${vez}`
  const papel = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const avisa = useRef({ alTrabajar, alTerminar })
  /** En celulares bajos la hoja queda más abajo: la primera vez la vista baja con el cursor */
  const seguido = useRef(false)
  avisa.current = { alTrabajar, alTerminar }
  const [va, setVa] = useState<{ clave: string; h: Hecho; dice?: string; activa?: boolean; baja: number }>()
  // Al cambiar de ejemplo la hoja empieza limpia desde el primer dibujo
  const { h, dice, activa, baja } = va?.clave === clave ? va : { h: {} as Hecho, baja: 0 }

  useEffect(() => {
    if (!visible) return
    const caja = papel.current!
    const puntero = cursor.current!
    let ahora = { clave, h: {} as Hecho, baja: 0 } as NonNullable<typeof va>
    const pon = (cambio: Partial<typeof ahora>) => setVa((ahora = { ...ahora, ...cambio }))

    /** Dónde queda una parte de la hoja, dentro de la ventana; si no se ve, baja la hoja hasta ella. */
    const sitio = ([nombre, parte]: [string, number]) => {
      const el = caja.querySelector<HTMLElement>(`[data-m="${nombre}"]`)!
      let x = el.offsetWidth * parte
      let y = el.offsetHeight * 0.62
      for (let e: HTMLElement | null = el; e && e !== caja; e = e.offsetParent as HTMLElement | null) {
        x += e.offsetLeft
        y += e.offsetTop
      }
      const vista = caja.querySelector<HTMLElement>('.maxVista')!
      if (!vista.contains(el)) return { x, y, baja: ahora.baja }
      const dentro = y - vista.offsetTop
      const tope = Math.max(0, (vista.firstElementChild as HTMLElement).offsetHeight - vista.offsetHeight)
      let baja = ahora.baja
      if (dentro - baja < 22 || dentro - baja > vista.offsetHeight - 34)
        baja = Math.round(Math.max(0, Math.min(tope, dentro - vista.offsetHeight / 2)))
      return { x, y: y - baja, baja }
    }
    if (matchMedia(MENOS).matches) {
      const h = { ...final(guion), usa: 0 }
      const ultimo = guion.findLast((p) => p.a)!
      pon({ h, baja: sitio(ultimo.a!).baja })
      return
    }

    let reloj = 0
    // Si se corta, la espera no termina nunca y el guion se queda ahí
    const espera = (ms: number) => new Promise<void>((sigue) => (reloj = window.setTimeout(sigue, ms)))
    const actuar = async () => {
      pon({ dice: 'Lee lo que pides' })
      await espera(LEER)
      // Sale de la laptop de Max
      const max = caja.closest('.maxPronto')!.querySelector('.maxPC')!.getBoundingClientRect()
      const hoja = caja.getBoundingClientRect()
      ponerCursor(puntero, max.left - hoja.left + max.width / 2, max.top - hoja.top + max.height * 0.66)
      const panel = caja.closest('.aiScroll')
      if (panel && !seguido.current) panel.scrollTo({ top: panel.scrollHeight, behavior: 'smooth' })
      seguido.current = true
      avisa.current.alTrabajar(true)
      for (const p of guion) {
        const meta = p.a && sitio(p.a)
        pon({
          activa: true,
          dice: p.dice ?? ahora.dice,
          h: { ...ahora.h, ...p.mientras },
          baja: meta ? meta.baja : ahora.baja,
        })
        caja.style.setProperty('--ms', p.ms + 'ms')
        if (meta) moverCursor(puntero, meta.x, meta.y, p.ms, !!p.mientras)
        if (p.escribe)
          for (let letras = 1; letras <= p.escribe.length; letras++) {
            await espera(p.ms / p.escribe.length)
            pon({ h: { ...ahora.h, letras } })
          }
        else await espera(p.ms)
        if (p.toca) tocarCursor(puntero)
        if (p.pone) pon({ h: { ...ahora.h, ...p.pone } })
      }
      puntero.classList.remove('esta')
      pon({ activa: false, dice: undefined, h: { ...ahora.h, usa: 0 } })
      avisa.current.alTrabajar(false)
      await espera(MIRAR)
      avisa.current.alTerminar()
    }
    void actuar()
    return () => {
      clearTimeout(reloj)
      puntero.classList.remove('esta')
      avisa.current.alTrabajar(false)
    }
  }, [clave, visible])

  return (
    <div className={'maxDemo' + (activa ? ' activa' : '')}>
      <span className="pide" key={clave}>
        {pide}
      </span>
      <div className="maxPapel" ref={papel} aria-hidden="true">
        <div className="maxVentana">
          <div className="maxBarra">
            <span>Ejemplo: {archivo}</span>
            {herramientas.map(([nombre, Icono], i) => (
              <i key={nombre} data-m={nombre} className={h.usa === i + 1 ? 'usa' : undefined}>
                <Icono />
              </i>
            ))}
          </div>
          <div className="maxVista">
            <div className="maxHoja" key={clave} style={{ '--baja': `${-baja}px` } as CSSProperties}>
              {n < 2 ? <Contrato h={h} edita={!n} /> : n === 2 ? <Comunicado h={h} /> : <Constancia h={h} />}
            </div>
          </div>
        </div>
        <MaxCursor ref={cursor} />
      </div>
      <div className="responde">
        <MaxCara />
        <span key={dice ?? responde}>{dice ?? responde}</span>
      </div>
    </div>
  )
}
