import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as PE,
} from 'react'
import { LoaderCircle } from 'lucide-react'
import {
  api,
  apoyo,
  clamp,
  layout,
  noteColors,
  round,
  spec,
  turn,
  keepOnPage,
  NOTE_PAD,
  type Area,
  type Block,
  type Sheet,
  type Mode,
} from './model'
import {
  alinear,
  ENTERA,
  esFoto,
  girar,
  guiasDe,
  ladoDeGiro,
  recortar,
  redimensionar,
  visible,
  type Guias,
} from './imagenModelo'
import { enSvg, esLinea, esMarca, trazosDe, trazosEnHoja } from './figuras'
import { esFigura, estirarFigura, figuraEn, figuraEntre, moverPunta, tinta, trazoLibre, type Pluma } from './dibujoModelo'
import { avance, enLazo, marcoDe, piezasDe } from './grupoModelo'

/** Hay un trazo o un arrastre en curso sobre la hoja. */
let enMano = false
export function Raster({
  p,
  session,
  scale,
  active,
  preview = false,
  thumb = false,
  espera = thumb ? 230 : 0,
  alt = thumb ? 'Miniatura' : 'Documento PDF',
  onPaint,
}: {
  p: Sheet
  session: string
  scale: number
  active?: string | string[]
  preview?: boolean
  thumb?: boolean
  /** Pausa antes de repintar, en milisegundos. Con pausa, también espera a que termine lo que se está dibujando. */
  espera?: number
  alt?: string
  onPaint?: (ids: string[]) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, show] = useState(!thumb)
  const [frame, setFrame] = useState<{ url: string; hidden: string[] }>()
  const url = frame?.url
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  /** Lo que ya está dibujado: no se repite si solo cambió la pausa. */
  const listo = useRef('')
  useEffect(() => {
    if (!thumb || !ref.current) return
    const obs = new IntersectionObserver((results) => show(results[0].isIntersecting), {
      rootMargin: '350px',
    })
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [thumb])
  const drawing = preview || thumb
  const payload =
    visible && (!p.blank || p.newFields?.length || (drawing && p.blocks.length))
      ? JSON.stringify({
          key: session,
          page: spec(p, active, drawing),
          preview: drawing,
          rapido: true,
          scale: Math.max(0.001, Math.min(10, round(scale * (thumb ? 2 : Math.max(1.7, devicePixelRatio))))),
        })
      : ''
  useEffect(() => {
    if (payload && payload === listo.current) return
    if (!payload) {
      listo.current = ''
      setFrame(undefined)
      setBusy(false)
      setError('')
      return
    }
    const controller = new AbortController()
    let timer = window.setTimeout(
      async function pintar() {
        // Mientras se dibuja o arrastra, la miniatura y las demás hojas esperan: repintarlas daría un tirón
        if (espera && enMano) {
          timer = window.setTimeout(pintar, espera)
          return
        }
        try {
          setBusy(true)
          const body = JSON.parse(payload)
          const result = await api('render', body, controller.signal)
          const blob = await result.blob()
          if (!controller.signal.aborted) {
            listo.current = payload
            setFrame({ url: URL.createObjectURL(blob), hidden: drawing ? [] : body.page.hidden })
            setError('')
          }
        } catch (e) {
          if (!controller.signal.aborted) setError((e as Error).message)
        } finally {
          if (!controller.signal.aborted) setBusy(false)
        }
      },
      espera,
    )
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [payload, thumb, espera])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  return (
    <div ref={ref} className="raster">
      {frame && (
        <img
          src={frame.url}
          onLoad={() => onPaint?.(frame.hidden)}
          alt={alt}
          draggable={false}
        />
      )}
      {!url && busy && <LoaderCircle className="spin" />}
      {error && <span role="alert">{thumb ? 'Sin vista previa' : error}</span>}
    </div>
  )
}
/** Hay un trazo o un arrastre a medias: no conviene cambiar de hoja. */
export const hojaOcupada = () => enMano
/** Solo se revisa si cambia su página: con un logo en todas, comparar cada una en cada clic costaría de más. */
export const Thumb = memo(function Thumb({
  p,
  session,
  espera,
}: {
  p: Sheet
  session: string
  espera?: number
}) {
  return (
    <div className="thumb" style={{ aspectRatio: p.w / p.h }}>
      <Raster p={p} session={session} scale={Math.min(150 / p.w, 220 / p.h)} thumb espera={espera} />
    </div>
  )
})
const volteo = (b: Block) =>
  b.flipX || b.flipY ? 'scale(' + (b.flipX ? -1 : 1) + ',' + (b.flipY ? -1 : 1) + ')' : undefined
/** Imagen añadida, tal como saldrá en el PDF: recorte, volteo y transparencia. */
function Foto({ b }: { b: Block }) {
  const [x, y, w, h] = b.crop ?? ENTERA
  return (
    <div className="foto" style={{ opacity: b.opacity, transform: volteo(b) }}>
      <img
        alt=""
        src={b.data}
        draggable={false}
        style={
          b.crop && {
            left: (-x / w) * 100 + '%',
            top: (-y / h) * 100 + '%',
            width: 100 / w + '%',
            height: 100 / h + '%',
          }
        }
      />
    </div>
  )
}
/** Figura dibujada. Solo se vuelve a pintar si cambia ella, no al mover otras. */
const Dibujo = memo(function Dibujo({ b }: { b: Block }) {
  const trazos = trazosDe(b)
  return (
    <svg className="trazos" aria-hidden="true">
      {trazos.map((t, n) => (
        <path
          key={n}
          d={enSvg(t.pasos)}
          fill={t.relleno ? t.color : 'none'}
          fillOpacity={t.relleno}
          stroke={t.grosor ? t.color : 'none'}
          strokeWidth={t.grosor}
        />
      ))}
      {/* Un trazo fino se toca igual de fácil; por dentro, un cuadro sin relleno deja pasar el clic al texto */}
      {/* Una tabla se agarra de cualquier parte, también de una celda vacía */}
      <path
        className={'toque' + (b.fill === 1 || b.shape === 'tabla' ? ' lleno' : '')}
        d={b.shape === 'tabla' ? `M0 0H${b.w}V${b.h}H0Z` : trazos.map((t) => enSvg(t.pasos)).join('')}
      />
    </svg>
  )
})
/** Imagen entera con la parte que se conserva a plena luz y sus controles. */
function Recortador({ b }: { b: Block }) {
  const [x, y, w, h] = visible(b)
  return (
    <>
      <div
        className="entera"
        style={{
          left: (-x / w) * 100 + '%',
          top: (-y / h) * 100 + '%',
          width: 100 / w + '%',
          height: 100 / h + '%',
        }}
      >
        <img alt="" src={b.data} draggable={false} style={{ transform: volteo(b) }} />
        <span
          className="ventana"
          data-handle="r-todo"
          style={{ left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }}
        />
      </div>
      {['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'].map((key) => (
        <span key={key} className={'corte ' + key} data-handle={'r-' + key} />
      ))}
    </>
  )
}
type Props = {
  p: Sheet
  session: string
  scale: number
  mode: Mode
  selected?: string
  editing: boolean
  select: (id?: string, edit?: boolean) => void
  change: (delta: Partial<Block>, group?: string) => void
  add: (x: number, y: number, w?: number, h?: number) => void
  matches: string[]
  /** La imagen elegida se está recortando. */
  recorte: boolean
  recortando: (si: boolean) => void
  /** Con qué se dibuja y qué hacer con la figura terminada. */
  pluma: Pluma
  dibujar: (b: Block) => void
  /** Objetos elegidos a la vez; vacío si hay uno o ninguno. */
  grupo: string[]
  elegir: (ids: string[]) => void
  moverVarios: (dx: number, dy: number) => void
}
type Drag = {
  b?: Block
  handle: string
  x: number
  y: number
  moved: boolean
  tap?: boolean
  /** Texto del PDF que hay bajo el dedo cuando se pulsa sobre la imagen elegida. */
  debajo?: Block
  guias?: Guias
  /** Dedo, lápiz o ratón que está dibujando, y sus puntos. */
  puntero?: number
  tipo?: string
  puntos?: number[][]
  /** Recuadro para elegir varios; `suma` los añade a los que ya estaban. */
  lazo?: boolean
  suma?: boolean
  /** Recuadro del grupo que se arrastra. */
  marco?: Area
}
export function Canvas({
  p,
  session,
  scale,
  mode,
  selected,
  editing,
  select,
  change,
  add,
  matches,
  recorte,
  recortando,
  pluma,
  dibujar,
  grupo,
  elegir,
  moverVarios,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const ghost = useRef<string | undefined>(undefined)
  const dedo = useRef(false)
  /** El trazo en curso se pinta aquí, sin pasar por React: así sigue a la mano también en equipos lentos. */
  const trazo = useRef<SVGPathElement>(null)
  const drag = useRef<Drag | null>(null)
  const [draft, setDraft] = useState<Block>()
  const [hidden, setHidden] = useState<string[]>([])
  const [mark, setMark] = useState<CSSProperties>()
  const [guia, setGuia] = useState<{ x?: number; y?: number }>()
  const [paso, setPaso] = useState<{ dx: number; dy: number }>()
  const cursor = useRef<number | undefined>(undefined)
  const preview = mode === 'preview',
    active = editing ? selected : undefined
  const elegida = draft?.id === selected ? draft : p.blocks.find((o) => o.id === selected),
    foto = !preview && esFoto(elegida) ? elegida : undefined,
    figura = !preview && esFigura(elegida) ? elegida : undefined,
    /** Imagen o figura elegida: lleva sus controles aparte. */
    suelta = foto ?? figura
  useLayoutEffect(() => {
    if (!active || !input.current) return
    const t = input.current
    t.focus({ preventScroll: true })
    if (cursor.current === undefined) t.select()
    else t.setSelectionRange(cursor.current, cursor.current)
    cursor.current = undefined
  }, [active])
  useEffect(
    () => () => {
      enMano = false
    },
    [],
  )
  // Al mantener el dedo se eligen objetos; sin esto el celular marcaría las letras de la hoja
  useEffect(() => {
    const hoja = ref.current!,
      evitar = (e: Event) => {
        if (dedo.current && e.target !== input.current) e.preventDefault()
      }
    hoja.addEventListener('selectstart', evitar)
    return () => hoja.removeEventListener('selectstart', evitar)
  }, [])
  // Al dibujar o arrastrar varios con rapidez, el navegador creería que la hoja se desliza y se comería el
  // siguiente toque
  useEffect(() => {
    const hoja = ref.current!,
      quieta = (e: TouchEvent) => {
        if (mode === 'draw' || (e.target as HTMLElement).closest('.elegido')) e.preventDefault()
      }
    hoja.addEventListener('touchstart', quieta, { passive: false })
    return () => hoja.removeEventListener('touchstart', quieta)
  }, [mode])
  function point(e: { clientX: number; clientY: number }) {
    const box = ref.current!.getBoundingClientRect()
    return {
      x: round(clamp((e.clientX - box.left) / scale, 0, p.w)),
      y: round(clamp((e.clientY - box.top) / scale, 0, p.h)),
    }
  }
  /** El punto cae dentro de la imagen o figura elegida, aunque otra cosa la tape. */
  function sobreElegida(x: number, y: number) {
    if (!suelta || mode !== 'edit') return false
    const local = turn(x - suelta.x, y - suelta.y, -(suelta.angle || 0))
    return local.x >= 0 && local.y >= 0 && local.x <= suelta.w && local.y <= suelta.h
  }
  function soltar() {
    enMano = false
    drag.current = null
    trazo.current?.setAttribute('d', '')
    setDraft(undefined)
    setMark(undefined)
    setGuia(undefined)
    setPaso(undefined)
  }
  /** Añade el objeto a los elegidos o lo quita. */
  function alternar(id: string) {
    const ids = grupo.length ? grupo : selected ? [selected] : []
    elegir(ids.includes(id) ? ids.filter((o) => o !== id) : [...ids, id])
  }
  function down(e: PE<HTMLDivElement>) {
    dedo.current = e.pointerType === 'touch'
    // Con el lápiz de una tableta, la palma apoyada no cuenta
    if (mode === 'draw' && drag.current?.tipo === 'pen') return
    if (e.pointerType === 'touch' && !e.isPrimary) return soltar()
    if (preview || mode === 'hand' || e.button !== 0 || e.target === input.current) return
    if (mode === 'draw') {
      e.preventDefault()
      ref.current?.setPointerCapture(e.pointerId)
      const { x, y } = point(e)
      drag.current = { x, y, handle: '', moved: false, puntero: e.pointerId, tipo: e.pointerType, puntos: [[x, y]] }
      return
    }
    const target = e.target as HTMLElement
    // La zona de agarre de una imagen que está detrás cubre lo que hay encima de ella: se mira qué es
    const tocado = target.classList.contains('agarre')
      ? document.elementsFromPoint(e.clientX, e.clientY).find((o) => o.closest('.object'))
      : target
    const id = tocado?.closest<HTMLElement>('[data-id]')?.dataset.id
    let b = mode === 'edit' ? p.blocks.find((o) => o.id === id) : undefined
    const handle = target.dataset.handle || ''
    if (recorte && foto) {
      e.preventDefault()
      // Tocar fuera del marco termina el recorte
      if (!handle.startsWith('r-')) return recortando(false)
      ref.current?.setPointerCapture(e.pointerId)
      drag.current = { ...point(e), b: foto, moved: false, handle }
      return
    }
    // Con Mayús se elige más de uno: un clic suma o quita, y arrastrar abre el recuadro desde cualquier parte
    if (mode === 'edit' && e.shiftKey && !handle && e.pointerType !== 'touch') {
      e.preventDefault()
      ref.current?.setPointerCapture(e.pointerId)
      drag.current = { ...point(e), debajo: b, handle, moved: false, lazo: true, suma: true }
      return
    }
    if (b && !handle && grupo.includes(b.id)) {
      e.preventDefault()
      ref.current?.setPointerCapture(e.pointerId)
      const marco = marcoDe(p.blocks.filter((o) => grupo.includes(o.id)))
      drag.current = { ...point(e), b, handle, moved: false, tipo: e.pointerType, marco }
      return
    }
    // Una imagen o figura elegida se arrastra desde cualquier parte, también sobre el texto del PDF que la
    // cruza; si solo fue un toque, le llega a ese texto
    let debajo: Block | undefined
    if (!handle && (b ? b.embedded || (b.kind === 'text' && b.native && !b.changed) : target.classList.contains('agarre'))) {
      const { x, y } = point(e)
      if (sobreElegida(x, y)) {
        debajo = b
        b = suelta
      }
    }
    // Una tabla se mueve con lo que lleva dentro
    const piezas =
      b?.shape === 'tabla' && !handle && (e.pointerType !== 'touch' || b.id === selected) ? piezasDe(p, b) : []
    if (piezas.length > 1) {
      e.preventDefault()
      ref.current?.setPointerCapture(e.pointerId)
      drag.current = { ...point(e), b, handle, moved: false, marco: marcoDe(piezas) }
      elegir(piezas.map((o) => o.id))
      return
    }
    // Con el dedo, arrastrar sobre lo que no está seleccionado desplaza la hoja; solo un toque lo elige.
    if (e.pointerType === 'touch' && mode === 'edit' && !handle && (!b || b.id !== selected)) {
      const toque: Drag = { ...point(e), b, moved: false, handle, tap: true }
      drag.current = toque
      // Mantener el dedo sobre un objeto lo suma a los elegidos, como en la galería del celular
      if (b)
        window.setTimeout(() => {
          if (drag.current !== toque || toque.moved) return
          soltar()
          navigator.vibrate?.(12)
          alternar(b!.id)
        }, 480)
      return
    }
    e.preventDefault()
    ref.current?.setPointerCapture(e.pointerId)
    ghost.current = undefined
    const raster = ref.current?.querySelector<HTMLImageElement>('.raster img')
    if (b?.embedded && raster?.naturalWidth) {
      const crop = document.createElement('canvas')
      const factor = Math.min(2, 1400 / Math.max(b.w, b.h))
      crop.width = Math.max(1, b.w * factor)
      crop.height = Math.max(1, b.h * factor)
      const sx = raster.naturalWidth / p.w,
        sy = raster.naturalHeight / p.h
      crop
        .getContext('2d')
        ?.drawImage(raster, b.x * sx, b.y * sy, b.w * sx, b.h * sy, 0, 0, crop.width, crop.height)
      ghost.current = crop.toDataURL()
    }
    drag.current = { ...point(e), b, moved: false, handle, debajo, lazo: !b && mode === 'edit' }
    if (b) select(b.id, false)
    else if (mode === 'edit') select()
  }
  function move(e: PE<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    enMano = true
    if (d.puntos) return pintar(e, d)
    const pt = point(e),
      dx = pt.x - d.x,
      dy = pt.y - d.y
    if (!d.moved && Math.hypot(dx, dy) * scale < 3) return
    d.moved = true
    if (d.tap) return
    const { b, handle } = d
    if (d.marco) {
      let libre = avance(d.marco, p, dx, dy)
      setGuia(undefined)
      if (b && !e.ctrlKey && !e.metaKey) {
        // El grupo se alinea como si fuera un solo objeto
        const uno = { ...b, ...d.marco, angle: 0, x: d.marco.x + libre.dx, y: d.marco.y + libre.dy }
        d.guias ??= guiasDe({ ...p, blocks: p.blocks.filter((o) => !grupo.includes(o.id)) }, uno)
        const pegado = alinear(uno, p, d.guias, 5 / scale)
        libre = { dx: pegado.b.x - d.marco.x, dy: pegado.b.y - d.marco.y }
        setGuia(pegado)
      }
      setPaso(libre)
      return
    }
    if (!b) {
      if (d.lazo || mode === 'mark' || mode === 'text' || mode === 'note')
        setMark({
          left: Math.min(pt.x, d.x),
          top: Math.min(pt.y, d.y),
          width: Math.abs(dx),
          height: Math.abs(dy),
        })
      return
    }
    if (!handle || handle === 'move') {
      const libre = keepOnPage({ ...b, x: round(b.x + dx), y: round(b.y + dy) }, p)
      // El texto que ya traía el PDF se mueve sin imán: tiene demasiados renglones a los que pegarse
      if ((b.native && !b.embedded) || e.ctrlKey || e.metaKey) {
        setGuia(undefined)
        setDraft(libre)
        return
      }
      const pegado = alinear(libre, p, (d.guias ??= guiasDe(p, b)), 5 / scale)
      setGuia(pegado)
      setDraft(pegado.b)
    } else if (handle.startsWith('r-')) {
      setDraft(recortar(b, handle.slice(2), dx, dy))
    } else if (handle.startsWith('p-')) {
      setDraft(moverPunta(b, p, Number(handle.slice(2)), pt, e.shiftKey))
    } else if (handle === 'girar') {
      const caja = ref.current!.getBoundingClientRect(),
        medio = turn(b.w / 2, b.h / 2, b.angle),
        x = (e.clientX - caja.left) / scale - b.x - medio.x,
        y = (e.clientY - caja.top) / scale - b.y - medio.y
      let angle = (Math.atan2(y, x) * 180) / Math.PI + (ladoDeGiro(b, p, 34 / scale) === 'abajo' ? -90 : 90)
      // Se detiene en los giros rectos y en diagonal; con Mayús va de 15 en 15
      const recto = Math.round(angle / 45) * 45
      if (e.shiftKey) angle = Math.round(angle / 15) * 15
      else angle = Math.abs(angle - recto) < 3 ? recto : Math.round(angle)
      setDraft(girar(b, p, angle))
    } else if (esFoto(b)) {
      setDraft(redimensionar(b, p, handle, dx, dy, e.shiftKey))
    } else if (esFigura(b)) {
      setDraft(estirarFigura(b, p, handle, dx, dy, e.shiftKey))
    } else {
      const left = handle.includes('w'),
        top = handle.includes('n')
      const local = turn(dx, dy, -(b.angle || 0))
      let w = clamp(
        b.w + local.x * (left ? -1 : 1),
        b.note ? 60 : Math.max(6, b.kind === 'text' ? b.size * 0.65 : 6),
        b.angle ? Math.hypot(p.w, p.h) : left ? b.x + b.w : p.w - b.x,
      )
      let h = handle.length === 2 ? clamp(b.h + dy * (top ? -1 : 1), 4, top ? b.y + b.h : p.h - b.y) : b.h
      if (b.kind === 'image' && handle.length === 2 && !e.shiftKey) {
        const limit = (top ? b.y + b.h : p.h - b.y) / b.h
        const ratio = Math.min(limit, w / b.w)
        w = b.w * ratio
        h = b.h * ratio
      }
      const size =
        b.kind === 'text' && !b.note && handle.length === 2 ? clamp(round((b.size * w) / b.w), 2, 600) : b.size
      // Las esquinas de una nota cambian el papel, no el tamaño de la letra
      const noteHeight = b.note && handle.length === 2 ? Math.max(40, h) : b.noteHeight
      const rect = layout({ ...b, x: left ? b.x + b.w - w : b.x, w, h, size, noteHeight, fixed: true }, p)
      const move = turn(left ? b.w - w : 0, top ? b.h - rect.h : 0, b.angle)
      setDraft({ ...rect, x: b.x + move.x, y: b.y + move.y })
    }
  }
  /** Sigue a la mano mientras se dibuja. */
  function pintar(e: PE<HTMLDivElement>, d: Drag) {
    if (e.pointerId !== d.puntero || !trazo.current) return
    if (pluma.figura !== 'lapiz') {
      const en = point(e)
      d.moved ||= Math.hypot(en.x - d.x, en.y - d.y) * scale >= 4
      if (!d.moved) return
      const trazos = trazosEnHoja(figuraEntre(pluma, d, en, e.shiftKey))
      trazo.current.setAttribute('stroke-width', String(trazos[0].grosor))
      trazo.current.setAttribute('d', trazos.map((t) => enSvg(t.pasos)).join(''))
      return
    }
    // El navegador junta varios movimientos en uno: se usan todos para que la curva no salga con picos
    const juntos = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const uno of juntos.length ? juntos : [e.nativeEvent]) {
      const { x, y } = point(uno),
        [ax, ay] = d.puntos!.at(-1)!
      if (Math.hypot(x - ax, y - ay) * scale >= 1) d.puntos!.push([x, y])
    }
    trazo.current.setAttribute('stroke-width', String(pluma.grosor))
    trazo.current.setAttribute('d', 'M' + d.puntos!.map((o) => o.join(' ')).join('L'))
  }
  function up(e: PE<HTMLDivElement>) {
    const d = drag.current
    if (!d || (d.puntos && e.pointerId !== d.puntero)) return
    const pt = point(e),
      b = (!d.moved && d.debajo) || d.b
    soltar()
    if (d.puntos) {
      dibujar(
        pluma.figura === 'lapiz'
          ? trazoLibre(pluma, d.puntos, 0.7 / Math.max(scale, 0.7))
          : d.moved
            ? figuraEntre(pluma, d, pt, e.shiftKey)
            : figuraEn(pluma, d, p),
      )
      return
    }
    if (d.marco) {
      const avanzo = paso
      if (d.moved) {
        if (avanzo) moverVarios(avanzo.dx, avanzo.dy)
      } else if (d.tipo === 'touch') alternar(b!.id)
      else select(b!.id, false)
      return
    }
    if (d.lazo) {
      if (d.moved) {
        const area = { x: Math.min(pt.x, d.x), y: Math.min(pt.y, d.y), w: Math.abs(pt.x - d.x), h: Math.abs(pt.y - d.y) },
          antes = !d.suma ? [] : grupo.length ? grupo : selected ? [selected] : []
        elegir([...new Set([...antes, ...enLazo(p, area).map((o) => o.id)])])
      } else if (d.debajo) alternar(d.debajo.id)
      return
    }
    if (d.tap && (d.moved || !b)) {
      if (!d.moved) select()
      return
    }
    // Con varios elegidos, cada toque suma o quita
    if (d.tap && b && grupo.length) return alternar(b.id)
    // Un toque sobre una firma, imagen, nota o resaltado lo selecciona para poder moverlo
    if (d.tap && b && (b.kind !== 'text' || b.note)) {
      select(b.id, false)
      return
    }
    if (draft && b && d.moved) change(d.handle.startsWith('r-') ? keepOnPage(draft, p) : draft)
    else if (b && !d.handle && !d.moved && b.kind === 'text') {
      // Place the insertion point at the nearest glyph on a single click.
      const mirror = ref.current!.querySelector<HTMLElement>(
        (d.debajo ? '[data-id="' + CSS.escape(b.id) + '"]' : '[data-current="true"]') + ' .mirror',
      )
      if (mirror) {
        const range = (
          document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }
        ).caretRangeFromPoint?.(e.clientX, e.clientY)
        if (range && mirror.contains(range.startContainer)) cursor.current = range.startOffset
      }
      select(b.id, true)
    } else if (!b && (mode === 'text' || mode === 'mark' || mode === 'note')) {
      const dx = Math.abs(pt.x - d.x),
        dy = Math.abs(pt.y - d.y)
      if (dx > 6) add(Math.min(pt.x, d.x), Math.min(pt.y, d.y), dx, dy)
      else add(d.x, d.y)
    }
  }
  const zoomVars = { '--inv': 1 / scale } as CSSProperties
  return (
    <div className="sheetFrame" style={{ width: p.w * scale, height: p.h * scale }}>
      <div
        className={'paper mode-' + mode}
        ref={ref}
        style={{ ...zoomVars, width: p.w, height: p.h, transform: 'scale(' + scale + ')' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={soltar}
        onDoubleClick={(e) => {
          // Por posición: al pulsar, la hoja captura el puntero y el clic ya no apunta a la imagen
          const { x, y } = point(e)
          if (foto && sobreElegida(x, y)) recortando(true)
        }}
      >
        <Raster
          p={p}
          session={session}
          scale={scale}
          active={paso ? grupo : draft?.id || active}
          preview={preview}
          onPaint={setHidden}
        />
        {!preview &&
          p.blocks.map((original) => {
            if (original.embedded && p.ocr) return null
            const junto = grupo.includes(original.id)
            const b =
              draft?.id === original.id
                ? draft
                : paso && junto
                  ? { ...original, x: original.x + paso.dx, y: original.y + paso.dy }
                  : original
            const chosen = selected === b.id,
              writing = active === b.id
            // Keep the printed glyphs visible until the replacement background is ready.
            const ready = !b.native || hidden.includes(b.id)
            const shown = ready && (b.changed || writing || b !== original)
            // El texto de la nota deja libre el borde del papel
            const inner: CSSProperties = {
              position: 'absolute',
              left: NOTE_PAD,
              top: NOTE_PAD,
              width: b.w - 2 * NOTE_PAD,
              height: b.h - 2 * NOTE_PAD,
            }
            const format: CSSProperties = {
              fontFamily: '"' + b.font + '"',
              fontWeight: b.bold ? 700 : 400,
              fontStyle: b.italic ? 'italic' : 'normal',
              fontSize: b.size,
              lineHeight: b.lineHeight,
              letterSpacing: b.letterSpacing,
              color: ready ? b.color : 'transparent',
              textAlign: b.align,
              textDecoration:
                [b.underline ? 'underline' : '', b.strike ? 'line-through' : ''].join(' ').trim() || 'none',
            }
            const corrido = b.kind === 'text' && (shown || writing) ? apoyo(b) : 0
            if (corrido) format.transform = `translateY(${corrido}px)`
            return (
              <div
                key={b.id}
                className={
                  'object ' +
                  b.kind +
                  (b.note ? ' note' : '') +
                  (b.embedded ? ' embedded' : '') +
                  (b.behind ? ' detras' : '') +
                  (chosen ? ' selected' : '') +
                  (junto ? ' elegido' : '') +
                  (matches.includes(b.id) ? ' match' : '')
                }
                data-current={chosen}
                data-id={b.id}
                aria-label={
                  b.note
                    ? ('Nota ' + b.text.slice(0, 90)).trim()
                    : b.kind === 'text'
                      ? b.text.slice(0, 96)
                      : b.kind === 'image'
                        ? 'Imagen'
                        : b.kind === 'shape'
                          ? b.shape === 'tabla'
                            ? 'Tabla'
                            : 'Dibujo'
                          : 'Resaltado'
                }
                style={{
                  left: b.x,
                  top: b.y,
                  width: b.w,
                  height: b.h,
                  transformOrigin: '0 0',
                  transform: b.angle ? 'rotate(' + b.angle + 'deg)' : undefined,
                }}
              >
                {b.note && (
                  <div className="papel" style={{ '--papel': b.note } as CSSProperties} />
                )}
                {b.kind === 'text' ? (
                  writing ? (
                    <textarea
                      ref={input}
                      aria-label="Editar contenido del texto"
                      value={b.text}
                      placeholder={b.note ? 'Escribe tu nota' : undefined}
                      style={b.note ? { ...format, ...inner } : format}
                      spellCheck={false}
                      onChange={(e) => change({ text: e.target.value }, 'typing')}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
                          e.preventDefault()
                          e.stopPropagation()
                          select(b.id, false)
                        }
                      }}
                    />
                  ) : (
                    <div className="mirror" style={{ ...format, ...(b.note ? inner : {}), opacity: shown ? 1 : 0 }}>
                      {b.text}
                    </div>
                  )
                ) : b.kind === 'image' ? (
                  b.embedded ? (
                    b === draft &&
                    ghost.current && (
                      <img alt="" src={ghost.current} style={{ opacity: 0.78 }} draggable={false} />
                    )
                  ) : (
                    <Foto b={b} />
                  )
                ) : b.kind === 'shape' ? (
                  <Dibujo b={paso && junto ? original : b} />
                ) : (
                  <div className="highlight" style={{ background: b.color }} />
                )}
                {chosen && !esFoto(b) && !esFigura(b) && (
                  <>
                    {['n', 's', 'w', 'e'].map((edge) => (
                      <span key={edge} data-handle="move" className={'edge ' + edge} />
                    ))}
                    {['nw', 'ne', 'w', 'e', 'sw', 'se'].map((key) => (
                      <span key={key} className={'handle ' + key} data-handle={key} />
                    ))}
                    {b.note && b !== draft && (
                      <div
                        className={'tonos' + ((p.h - b.y - b.h) * scale < 56 ? ' arriba' : '')}
                        role="group"
                        aria-label="Color de la nota"
                        onPointerDown={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                      >
                        {noteColors.map(([color, name]) => (
                          <button
                            key={color}
                            title={'Nota color ' + name.toLowerCase()}
                            aria-label={'Nota color ' + name.toLowerCase()}
                            aria-pressed={b.note === color}
                            style={{ background: color }}
                            onClick={() => change({ note: color })}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )
          })}
        {mark && <div className="dragShape" style={mark} />}
        {mode === 'draw' && (
          <svg className="tinta" aria-hidden="true">
            <path ref={trazo} stroke={tinta(pluma)} />
          </svg>
        )}
        {guia?.x !== undefined && <i className="guiaLinea v" style={{ left: guia.x }} />}
        {guia?.y !== undefined && <i className="guiaLinea h" style={{ top: guia.y }} />}
        {suelta && (
          // Los controles van aparte para que la imagen se vea en su capa real mientras se edita
          <div
            className={'marco' + (esLinea(suelta) ? ' linea' : '')}
            data-id={suelta.id}
            style={{
              left: suelta.x,
              top: suelta.y,
              width: suelta.w,
              height: suelta.h,
              transform: suelta.angle ? 'rotate(' + suelta.angle + 'deg)' : undefined,
            }}
          >
            {recorte && foto ? (
              <Recortador b={foto} />
            ) : esLinea(suelta) ? (
              [0, 1].map((cual) => (
                <span key={cual} className={'handle ' + (cual ? 'e' : 'w')} data-handle={'p-' + cual} />
              ))
            ) : (
              <>
                {(figura || suelta.behind) && mode === 'edit' && <span className="agarre" />}
                {suelta.shape !== 'tabla' &&
                  ['n', 's', 'w', 'e'].map((edge) => (
                    <span key={edge} data-handle="move" className={'edge ' + edge} />
                  ))}
                {(suelta.shape === 'tabla' ? [] : esMarca(suelta.shape) ? ['nw', 'ne', 'sw', 'se'] : ['nw', 'ne', 'w', 'e', 'sw', 'se']).map((key) => (
                  <span key={key} className={'handle ' + key} data-handle={key} />
                ))}
                {!esMarca(suelta.shape) && suelta.shape !== 'tabla' && (
                  <span
                    // Mientras gira se queda en el lado por el que se tomó
                    className={'girar ' + ladoDeGiro((draft && drag.current?.b) || suelta, p, 34 / scale)}
                    data-handle="girar"
                    title="Girar · Con Mayús, de 15 en 15 grados"
                  >
                    {suelta === draft && drag.current?.handle === 'girar' && (
                      <b style={{ transform: 'rotate(' + -(suelta.angle || 0) + 'deg)' }}>{suelta.angle}°</b>
                    )}
                  </span>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
