// “Ver como libro”: pantalla completa para leer el documento pasando las hojas con el dedo, el ratón, la rueda o el teclado.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Columns2, Maximize, Minimize, Minus, Plus, X } from 'lucide-react'
import { aperturaDe, aperturas, armar, hojasDe, partida, porMirar, type Zona } from './libroModelo'
import { Motor, ZOOM_MAX } from './libroMotor'
import { api, spec, type Sheet } from './model'
import './libro.css'

type Props = {
  nombre: string
  pages: Sheet[]
  session: string
  inicio: number
  /** Recibe la página que se estaba leyendo. */
  cerrar: (hoja: number) => void
}

async function dibujar(session: string, p: Sheet, scale: number) {
  const r = await api('render', {
    key: session,
    page: spec(p, undefined, true),
    preview: true,
    rapido: true,
    scale,
  })
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}
/** Un libro escaneado suele traer dos páginas por hoja: se miran unas pocas, en chico. */
async function esEscaneoDoble(session: string, pages: Sheet[]) {
  let dobles = 0
  for (const n of porMirar(pages)) {
    const img = await dibujar(session, pages[n], 300 / pages[n].h),
      lienzo = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }),
      pincel = lienzo.getContext('2d', { willReadFrequently: true })!
    pincel.drawImage(img, 0, 0)
    const va = partida(pincel.getImageData(0, 0, img.width, img.height))
    img.close()
    if (va === false) return false
    if (va) dobles++
  }
  return dobles > 0
}

export function Libro({ nombre, pages, session, inicio, cerrar }: Props) {
  const caja = useRef<HTMLDivElement>(null),
    lienzo = useRef<HTMLCanvasElement>(null),
    motor = useRef<Motor>(undefined)
  const [cortes, setCortes] = useState<(Zona | null)[]>(),
    [escaneo, setEscaneo] = useState(false),
    [separar, setSeparar] = useState<boolean>(),
    [una, setUna] = useState(false),
    [k, setK] = useState(0),
    [zoom, setZoom] = useState(1),
    [previa, setPrevia] = useState<number>(),
    [completa, setCompleta] = useState(false),
    [oculto, setOculto] = useState(false)
  const libro = useMemo(
    () => cortes && armar(pages, cortes, separar ?? (escaneo || undefined)),
    [cortes, escaneo, separar],
  )
  const lista = useMemo(() => (libro ? aperturas(libro, una) : []), [libro, una])
  /** Página que se está leyendo: con ella se vuelve al mismo lugar si cambia la forma del libro, y al editor al cerrar. */
  const leyendo = useRef(inicio)

  useEffect(() => {
    let vale = true
    void Promise.all([
      api('cortes', { key: session }).then(
        (r) => r.json(),
        () => [],
      ),
      esEscaneoDoble(session, pages).catch(() => false),
    ]).then(([l, doble]) => {
      if (!vale) return
      setEscaneo(doble)
      setCortes(l)
    })
    caja.current!.focus({ preventScroll: true })
    return () => {
      vale = false
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  useEffect(() => {
    const m = new Motor(lienzo.current!, pages, (hoja, escala) => dibujar(session, pages[hoja], escala), {
      cambio: setK,
      zoom: setZoom,
      tocar: () => setOculto((v) => !v),
    })
    motor.current = m
    return () => m.cerrar()
  }, [])

  useEffect(() => {
    if (!libro) return
    const acomodar = () => {
      const { clientWidth: w, clientHeight: h } = caja.current!,
        chica = w < 720,
        lado = chica ? 12 : 74,
        arriba = chica ? 58 : 64,
        espacio = { x: lado, y: arriba, w: w - lado * 2, h: Math.max(80, h - arriba - (chica ? 70 : 66)) }
      // Dos páginas a la vez, salvo que así queden demasiado chicas para leer
      const sola = Math.min(espacio.w / libro.forma, espacio.h),
        doble = Math.min(espacio.w / 2 / libro.forma, espacio.h),
        deUna = libro.suelto || doble < sola * 0.62,
        aps = aperturas(libro, deUna),
        en = aperturaDe(aps, leyendo.current)
      setUna(deUna)
      setK(en)
      motor.current!.acomodar(aps, en, deUna, libro.forma, espacio)
    }
    acomodar()
    let w = caja.current!.clientWidth,
      h = caja.current!.clientHeight
    const ob = new ResizeObserver(([{ contentRect: r }]) => {
      // Al cerrar, la caja se quita antes de dejar de observarla
      if (!caja.current || (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1)) return
      w = r.width
      h = r.height
      acomodar()
    })
    ob.observe(caja.current!)
    return () => ob.disconnect()
  }, [libro])

  const hojas = hojasDe(lista[previa ?? k])
  useEffect(() => {
    const vistas = hojasDe(lista[k])
    if (vistas.length && !vistas.includes(leyendo.current)) leyendo.current = vistas[0]
  }, [k, lista])

  const pasar = (n: number) => motor.current!.pasar(motor.current!.destino + n)
  const acercar = (n: number) => motor.current!.acercar(Math.round((zoom + n) * 4) / 4)
  function pantalla() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void caja.current!.requestFullscreen?.().catch(() => {})
  }
  const salir = () => cerrar(leyendo.current)

  // Con las teclas de siempre, y sin que ninguna llegue al documento que está debajo
  const tecla = useRef<(e: KeyboardEvent) => void>(undefined)
  tecla.current = (e) => {
    const t = e.key.toLowerCase(),
      ctrl = e.ctrlKey || e.metaKey,
      enBoton = (e.target as HTMLElement).closest?.('button') && (t === ' ' || t === 'enter')
    if (t === 'tab' || enBoton || e.altKey) return
    const hace = {
      arrowright: () => pasar(1),
      arrowdown: () => pasar(1),
      pagedown: () => pasar(1),
      ' ': () => pasar(e.shiftKey ? -1 : 1),
      arrowleft: () => pasar(-1),
      arrowup: () => pasar(-1),
      pageup: () => pasar(-1),
      home: () => motor.current!.pasar(0),
      end: () => motor.current!.pasar(lista.length - 1),
      '+': () => acercar(0.5),
      '=': () => acercar(0.5),
      '-': () => acercar(-0.5),
      '0': () => motor.current!.acercar(1),
      f: pantalla,
      b: () => !e.repeat && salir(),
      escape: () => (zoom > 1.02 ? motor.current!.acercar(1) : salir()),
    }[t]
    if (!hace || (ctrl && !['+', '=', '-', '0'].includes(t))) return
    e.preventDefault()
    e.stopPropagation()
    hace()
  }
  useEffect(() => {
    const oir = (e: KeyboardEvent) => tecla.current!(e),
      cambio = () => setCompleta(!!document.fullscreenElement)
    window.addEventListener('keydown', oir, true)
    document.addEventListener('fullscreenchange', cambio)
    return () => {
      window.removeEventListener('keydown', oir, true)
      document.removeEventListener('fullscreenchange', cambio)
    }
  }, [])

  // Los controles se apartan solos cuando nadie mueve el ratón
  const calma = useRef(0)
  function despertar(e?: { pointerType: string }) {
    if (e?.pointerType === 'touch') return
    clearTimeout(calma.current)
    setOculto(false)
    calma.current = window.setTimeout(() => setOculto(true), 3200)
  }
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) despertar()
    return () => clearTimeout(calma.current)
  }, [])

  const espera = useRef(0)
  function llevar(n: number) {
    setPrevia(n)
    clearTimeout(espera.current)
    espera.current = window.setTimeout(() => {
      setPrevia(undefined)
      motor.current!.pasar(n)
    }, 180)
  }
  useEffect(() => () => clearTimeout(espera.current), [])

  const numero = hojas.map((n) => n + 1).join('–')
  return (
    <div
      ref={caja}
      className={'libro' + (oculto ? ' sereno' : '') + (zoom > 1.02 ? ' cerca' : '')}
      role="dialog"
      aria-modal="true"
      aria-label="Ver como libro"
      tabIndex={-1}
      onPointerMove={despertar}
      onPointerDown={despertar}
      onFocus={(e) => e.target.matches(':focus-visible') && setOculto(false)}
    >
      <canvas ref={lienzo} tabIndex={-1} aria-label={numero ? 'Página ' + numero : 'Libro'} role="img" />
      <div className="arriba">
        <strong>{nombre.replace(/\.pdf$/i, '')}</strong>
        <div className="mandos">
          {libro?.separable && (
            <button
              className={libro.separadas ? 'activo' : ''}
              title={libro.separadas ? 'Ver las hojas enteras' : 'Separar cada hoja en dos páginas'}
              aria-pressed={libro.separadas}
              onClick={() => setSeparar(!libro.separadas)}
            >
              <Columns2 />
            </button>
          )}
          <button title="Alejar (−)" disabled={zoom < 1.02} onClick={() => acercar(-0.5)}>
            <Minus />
          </button>
          <button
            className="medida"
            title="Ver la página completa (0)"
            onClick={() => motor.current!.acercar(1)}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button title="Acercar (+)" disabled={zoom > ZOOM_MAX - 0.02} onClick={() => acercar(0.5)}>
            <Plus />
          </button>
          {document.fullscreenEnabled && (
            <button
              title={completa ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)'}
              onClick={pantalla}
            >
              {completa ? <Minimize /> : <Maximize />}
            </button>
          )}
          <button title="Cerrar el libro (Esc)" onClick={salir}>
            <X />
          </button>
        </div>
      </div>
      <button className="paso antes" title="Anterior (←)" disabled={k <= 0} onClick={() => pasar(-1)}>
        <ChevronLeft />
      </button>
      <button
        className="paso despues"
        title="Siguiente (→)"
        disabled={k >= lista.length - 1}
        onClick={() => pasar(1)}
      >
        <ChevronRight />
      </button>
      <div className="abajo">
        {lista.length > 1 && (
          <input
            type="range"
            aria-label="Recorrer el libro"
            aria-valuetext={'Página ' + numero}
            min={0}
            max={lista.length - 1}
            value={previa ?? k}
            style={{ '--va': ((previa ?? k) / (lista.length - 1)) * 100 + '%' } as React.CSSProperties}
            onChange={(e) => llevar(+e.target.value)}
          />
        )}
        <span aria-live="polite">
          <b>{numero || '–'}</b> de {pages.length}
        </span>
      </div>
    </div>
  )
}
