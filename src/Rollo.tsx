// Todas las páginas una debajo de otra, para recorrerlas con la rueda o el dedo. Se edita la que está a la vista; las
// vecinas son solo su imagen, y lo que queda lejos no existe: un PDF de mil páginas pesa lo mismo que uno de tres.
import {
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as PE,
  type ReactNode,
  type Ref,
} from 'react'
import { flushSync } from 'react-dom'
import { hojaOcupada, Raster } from './Canvas'
import { clamp, type Mode, type Sheet } from './model'
import './rollo.css'

const AIRE = 22
/** Con el desplazamiento quieto este rato, la página del centro pasa a ser la que se edita. */
const CALMA = 110

export type Manejo = {
  /** Muestra la página `n`; `x` e `y` son el punto de la hoja que queda arriba a la izquierda, en píxeles. */
  llevar: (n: number, lugar?: { x: number; y: number }) => void
  /** Lo que se ve de la página actual, para volver aquí después. */
  lugar: () => { x: number; y: number }
  /** Altura de la página actual, en puntos, que está a esa fracción de la vista. */
  altura: (fraccion: number) => number
  /** El próximo cambio de tamaño deja quieto este punto de la pantalla. */
  fijar: (x: number, y: number) => void
}
type Props = {
  ref: Ref<Manejo>
  pages: Sheet[]
  i: number
  session: string
  mode: Mode
  escalaDe: (p: Sheet) => number
  /** Cambia cada vez que se pide ir a una página, aunque sea la misma. */
  salto: number
  /** Hay algo elegido o escribiéndose: la página no se suelta mientras siga a la vista. */
  ocupada: boolean
  /** Hay una ventana abierta encima. */
  quieta: boolean
  activar: (n: number) => void
  /** La página que va pasando, antes de que el desplazamiento termine. */
  pasando: (n: number) => void
  children: ReactNode
}
type Sitio = { arriba: number; izq: number; w: number; h: number }

/** Imagen de una página. Queda siempre debajo, también de la que se edita, para que al cambiar de una a otra no parpadee. */
const Vecina = memo(
  function Vecina({
    p,
    n,
    s,
    scale,
    session,
    debajo,
  }: {
    p: Sheet
    n: number
    s: Sitio
    scale: number
    session: string
    debajo: boolean
  }) {
    return (
      <div className="vecina" data-hoja={n} style={{ top: s.arriba, left: s.izq, width: s.w, height: s.h }}>
        <Raster
          p={p}
          session={session}
          scale={scale}
          preview
          espera={debajo ? 420 : 30}
          alt={'Página ' + (n + 1)}
        />
      </div>
    )
  },
  (a, b) =>
    a.p === b.p &&
    a.n === b.n &&
    a.scale === b.scale &&
    a.session === b.session &&
    a.debajo === b.debajo &&
    a.s.arriba === b.s.arriba &&
    a.s.izq === b.s.izq,
)

export function Rollo(props: Props) {
  const { pages, i, session, mode, escalaDe, salto, children } = props
  const rollo = useRef<HTMLDivElement>(null)
  const superficie = () => rollo.current!.parentElement!
  const ahora = useRef(props)
  ahora.current = props
  const medida = pages.map((p) => Math.round(escalaDe(p) * 1e4) / 1e4 + '/' + p.w + '/' + p.h).join()
  const { sitios, ancho, alto } = useMemo(() => {
    let arriba = 0
    const medidas = pages.map((p) => ({ w: p.w * escalaDe(p), h: p.h * escalaDe(p) }))
    const ancho = medidas.reduce((m, o) => Math.max(m, o.w), 0)
    const sitios = medidas.map(({ w, h }): Sitio => {
      const s = { arriba, izq: (ancho - w) / 2, w, h }
      arriba += h + AIRE
      return s
    })
    return { sitios, ancho, alto: arriba - AIRE }
  }, [medida])
  const plano = useRef(sitios)
  plano.current = sitios

  const [vista, setVista] = useState<[number, number]>([i, i])
  /** Punto del documento que no se mueve al cambiar de tamaño: página, fracción de su alto y ancho, y dónde se ve. */
  const ancla = useRef<{ uid: string; fx: number; fy: number; x: number; y: number }>(undefined)
  const suelta = useRef(false)
  /** Posición a la que se llegó pidiendo una página: mientras nadie desplace, se queda en esa. */
  const pedida = useRef<number>(undefined)

  /** La página que cruza esa altura del rollo. */
  function en(y: number) {
    let a = 0,
      b = plano.current.length - 1
    while (a < b) {
      const m = (a + b + 1) >> 1
      if (plano.current[m].arriba <= y) a = m
      else b = m - 1
    }
    return a
  }
  const origen = () => ({ x: rollo.current!.offsetLeft, y: rollo.current!.offsetTop })
  function anclar(x: number, y: number) {
    const el = superficie(),
      o = origen(),
      n = en(el.scrollTop + y - o.y),
      s = plano.current[n]
    ancla.current = {
      uid: ahora.current.pages[n].uid,
      fx: (el.scrollLeft + x - o.x - s.izq) / s.w,
      fy: (el.scrollTop + y - o.y - s.arriba) / s.h,
      x,
      y,
    }
  }
  /** Punto que conviene dejar quieto: el borde de arriba de la página si se ve, o el centro de la vista. */
  function anclarVista() {
    const el = superficie(),
      s = plano.current[ahora.current.i],
      borde = s ? s.arriba + origen().y - el.scrollTop : -1
    anclar(el.clientWidth / 2, borde >= 0 && borde < el.clientHeight / 2 ? borde : el.clientHeight / 2)
  }
  function mirar() {
    const el = superficie(),
      y = el.scrollTop - origen().y,
      de = Math.max(0, en(y - el.clientHeight * 0.6)),
      a = en(y + el.clientHeight * 1.6)
    setVista((v) => (v[0] === de && v[1] === a ? v : [de, a]))
  }
  function delCentro() {
    const el = superficie()
    if (el.scrollTop <= 1) return 0
    if (el.scrollTop >= el.scrollHeight - el.clientHeight - 1) return ahora.current.pages.length - 1
    return en(el.scrollTop - origen().y + el.clientHeight / 2)
  }
  const seVe = (n: number) => {
    const el = superficie(),
      y = el.scrollTop - origen().y,
      s = plano.current[n]
    return Math.min(y + el.clientHeight, s.arriba + s.h) - Math.max(y, s.arriba)
  }
  function llevar(n: number, lugar?: { x: number; y: number }) {
    const el = superficie(),
      s = plano.current[n]
    if (!s) return
    const o = origen()
    el.scrollTo({
      // La primera deja su margen de siempre; las demás quedan justo arriba, sin restos de la anterior
      top: s.arriba + (lugar ? lugar.y : n ? o.y - 14 : 0),
      left: o.x + s.izq + (lugar ? lugar.x : Math.min(0, (s.w - el.clientWidth) / 2)),
      behavior: 'instant',
    })
    pedida.current = el.scrollTop
    mirar()
    anclarVista()
  }

  useImperativeHandle(props.ref, () => ({
    llevar,
    lugar() {
      const el = superficie(),
        s = plano.current[ahora.current.i]
      return { x: el.scrollLeft - origen().x - s.izq, y: el.scrollTop - s.arriba }
    },
    altura(fraccion) {
      const el = superficie(),
        s = plano.current[ahora.current.i],
        y = el.scrollTop - origen().y + el.clientHeight * fraccion - s.arriba
      return (clamp(y, 0, s.h) * ahora.current.pages[ahora.current.i].h) / s.h
    },
    fijar(x, y) {
      const caja = superficie().getBoundingClientRect()
      anclar(x - caja.left, y - caja.top)
      suelta.current = true
    },
  }))

  // Al acercar, alejar o cambiar el tamaño de la ventana se sigue viendo lo mismo
  useLayoutEffect(() => {
    const el = superficie(),
      a = ancla.current,
      n = a ? pages.findIndex((p) => p.uid === a.uid) : -1
    if (a && n >= 0) {
      const o = origen(),
        s = sitios[n]
      el.scrollTo({
        top: o.y + s.arriba + a.fy * s.h - a.y,
        left: o.x + s.izq + a.fx * s.w - a.x,
        behavior: 'instant',
      })
      if (pedida.current !== undefined) pedida.current = el.scrollTop
    }
    suelta.current = false
    mirar()
    anclarVista()
  }, [medida])

  const uid = pages[i]?.uid
  const antes = useRef({ salto: -1, uid: '' })
  const propia = useRef(false)
  useLayoutEffect(() => {
    const pidio = antes.current.salto !== salto
    antes.current = { salto, uid }
    // La que se eligió al desplazar o al tocarla ya está a la vista
    if (propia.current) propia.current = false
    else if (pidio || seVe(i) < Math.min(sitios[i].h, superficie().clientHeight) * 0.4) llevar(i)
  }, [uid, salto])

  useEffect(() => {
    const el = superficie()
    let cuadro = 0,
      calma = 0
    const asentar = () => {
      const { i, ocupada, quieta, pages, pasando } = ahora.current
      if (pages.length < 2 || quieta) return
      // Todavía se arrastra o se dibuja algo
      if (hojaOcupada()) return void (calma = window.setTimeout(asentar, CALMA))
      if (pedida.current !== undefined && Math.abs(el.scrollTop - pedida.current) < 2) return
      pedida.current = undefined
      const n = delCentro()
      if (n !== i && !(ocupada && seVe(i) > 24)) {
        propia.current = true
        ahora.current.activar(n)
      } else pasando(i)
    }
    const alMover = () => {
      clearTimeout(calma)
      calma = window.setTimeout(asentar, CALMA)
      cuadro ||= requestAnimationFrame(() => {
        cuadro = 0
        mirar()
        if (!suelta.current) anclarVista()
        if (pedida.current === undefined || Math.abs(el.scrollTop - pedida.current) >= 2)
          ahora.current.pasando(delCentro())
      })
    }
    el.addEventListener('scroll', alMover, { passive: true })
    return () => {
      el.removeEventListener('scroll', alMover)
      cancelAnimationFrame(cuadro)
      clearTimeout(calma)
    }
  }, [])

  // Tocar otra página la activa y hace ahí mismo lo que se iba a hacer: no hace falta un clic de más
  const toque = useRef<{ n: number; x: number; y: number }>(undefined)
  const deQuien = (e: PE) =>
    Number((e.target as HTMLElement).closest<HTMLElement>('.vecina')?.dataset.hoja ?? -1)
  function pasarle(e: PE, n: number, tipos: string[]) {
    propia.current = true
    pedida.current = superficie().scrollTop
    flushSync(() => ahora.current.activar(n))
    for (const tipo of tipos)
      document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(
        new PointerEvent(tipo, {
          bubbles: true,
          cancelable: true,
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          isPrimary: e.isPrimary,
          button: 0,
          buttons: 1,
          clientX: e.clientX,
          clientY: e.clientY,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
        }),
      )
  }
  const trabaja = mode !== 'hand' && mode !== 'preview'

  const [de, a] = vista
  const cerca: number[] = []
  for (let n = Math.max(0, de); n <= Math.min(a, pages.length - 1); n++) cerca.push(n)
  if (!cerca.includes(i) && pages[i]) cerca.push(i)
  return (
    <div
      ref={rollo}
      className="rollo"
      data-modo={mode}
      style={{ width: ancho, height: alto }}
      onPointerDown={(e) => {
        const n = deQuien(e)
        toque.current = undefined
        if (n < 0 || !trabaja || e.button !== 0 || !e.isPrimary) return
        // Con el dedo puede ser el comienzo de un desplazamiento: se espera a que lo levante
        if (e.pointerType === 'touch' && mode !== 'draw') toque.current = { n, x: e.clientX, y: e.clientY }
        else {
          e.stopPropagation()
          e.preventDefault()
          pasarle(e, n, ['pointerdown'])
        }
      }}
      onPointerCancel={() => (toque.current = undefined)}
      onPointerUp={(e) => {
        const t = toque.current
        toque.current = undefined
        if (t && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 8)
          pasarle(e, t.n, ['pointerdown', 'pointerup'])
      }}
    >
      {cerca
        .filter((n) => pages[n])
        .map((n) => (
          <Vecina
            key={pages[n].uid}
            p={pages[n]}
            n={n}
            s={sitios[n]}
            scale={escalaDe(pages[n])}
            session={session}
            debajo={n === i}
          />
        ))}
      {sitios[i] && (
        <div className="encima" style={{ top: sitios[i].arriba, left: sitios[i].izq }}>
          {children}
        </div>
      )}
    </div>
  )
}
