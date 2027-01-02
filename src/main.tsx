import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Undo2,
  Redo2,
  FolderOpen,
  FilePlus2,
  Type,
  Image as ImageIcon,
  Hand,
  Highlighter,
  StickyNote,
  ScanText,
  Search,
  Minus,
  Plus,
  Maximize,
  Pencil,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Eye,
  ChevronUp,
  Ellipsis,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Check,
  ShieldCheck,
  X,
  BookOpen,
  Save,
  LoaderCircle,
  TextCursorInput,
  ArrowLeft,
  Replace,
  Crown,
  Headset,
  HelpCircle,
  Compass,
  FileDown,
  PenLine,
  LayoutGrid,
  PanelsTopLeft,
  FileText,
  Sheet as SheetIcon,
  FileType,
  Signature as SignatureIcon,
  House,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './theme.css'
import './letras.css'
import './letrasExtra.css'
import './notas.css'
import './style.css'
import './imagen.css'
import './dibujo.css'
import './studio.css'
import { Assistant } from './Assistant'
import { Toolbox, ToolMenu, type Action } from './Toolbox'
import { readingOrder } from './structureModel'
import { Structure, type Tab } from './Structure'
import { Firma } from './Firma'
import { Censura } from './Censura'
import { Lote } from './Lote'
import { Flujos } from './Flujos'
import { Soporte } from './Soporte'
import type { Accion } from './soporteModelo'
import type { Hecho } from './MaxManos'
import type { Accion as Cambio } from './ordenes'
import { Planes } from './Planes'
import { InsigniaPro } from './InsigniaPro'
import { Guia, guiaPendiente } from './Guia'
import { Inicio, abrirEjemploDirecto, type Atajo } from './Inicio'
import { Elegir } from './escribir/Elegir'
import type { Pedido } from './escribir/Escribir'
import { leerBorrador, useAutoguardado } from './borradores'
import {
  anotarLugar,
  anotarUltimo,
  hayQueVolver,
  olvidar,
  retomar,
  seAbrio,
  seEscribe,
  seGuardo,
  type Lugar,
  type Vuelta,
} from './sesion'
import { iniciarLicencia, plusActivo, useLicencia } from './licencia'
import { contarExportacion, marcaPendiente, usarDocumento, useRestantes } from './plan'
import './structure.css'
import './acabado.css'
import './firma.css'
import './censura.css'
import './lote.css'
import './flujos.css'
import './compara.css'
import './soporte.css'
import './planes.css'
import './islas.css'
import './movimiento.css'
import { chunks, contextOf, responsePages, replacedText, type Target } from './assistantText'
import { LETRAS, ListaAtajos, PieAyuda } from './Atajos'
import { Marca } from './Marca'
import { NubeAuto } from './Nube'
import { CREAR, NOMBRE, PRIVACIDAD, VERSION, WEB, SIN_IA } from './producto'
import { Salida } from './Salida'
import { MaxCara } from './Max'
import './max.css'
import { Canvas, Thumb } from './Canvas'
import { Rollo, type Manejo } from './Rollo'
import { Inspector } from './Inspector'
import { BarraImagen } from './BarraImagen'
import {
  abrirFoto,
  aligerar,
  cambiarPor,
  devolverFondo,
  esFoto,
  ordenar as ordenarCapa,
  prepararFoto,
  reemplazarDelPdf,
  retocar,
  type AccionImagen,
} from './imagenModelo'
import { quitarFondo } from './fondo'
import { estadoDeSerie, igualar, repetible, repetir, soloAqui } from './serieModelo'
import { CodigoQR } from './CodigoQR'
import { BarraDibujo, BarraFigura, BarraVarios } from './BarraDibujo'
import { ajustarFigura, esFigura, PLUMA, seguida } from './dibujoModelo'
import { esMarca, FIGURAS } from './figuras'
import { alinearVarios, anadidos, avance, cambiarVarios, marcoDe, piezasDe, repartir } from './grupoModelo'
import { ThemeToggle } from './ThemeToggle'
import {
  api,
  ApiError,
  clamp,
  fresh,
  freshNote,
  issue,
  layout,
  native,
  openFile,
  prepareDoc,
  scanCandidate,
  hasNewImage,
  imageEdits,
  hasDigitalText,
  project,
  cambiosDe,
  widthOf,
  turn,
  keepOnPage,
  save,
  spec,
  uid,
  update,
  type Cambios,
  type Doc,
  type Block,
  type Sheet,
  type Snapshot,
  type Source,
  type Mode,
} from './model'

const exportFormats = {
  png: 'Imagen PNG',
  jpg: 'Imagen JPG',
  docx: 'Word (.docx)',
  xlsx: 'Excel (.xlsx)',
  txt: 'Texto (.txt)',
}
type ExportKind = keyof typeof exportFormats
type Modal = 'convert' | 'password' | 'rename' | 'ocr' | 'help' | 'discard' | 'warning' | 'error'
const labels = {
  convert: 'Exportar el documento',
  password: 'PDF protegido',
  rename: 'Nombre del documento',
  ocr: 'Reconocer texto',
  help: 'Ayuda y atajos',
  discard: 'Cambiar de documento',
  warning: 'Revisar antes de exportar',
  error: 'No se pudo completar la operación',
}
const message = (err: unknown) =>
  err instanceof TypeError && err.message === 'Failed to fetch'
    ? 'No se pudo conectar con el editor. Abre de nuevo el programa'
    : (err as Error).message
const basename = (name: string) => name.replace(/\.pdf$/i, '')
// Crear con Max: se descarga solo al usarlo. Mientras no se publique, su carpeta puede faltar y el botón no aparece.
type CrearConMax = ComponentType<{ close: () => void; abrir: (pdf: File) => void; material?: () => string }>
const traerCrea = Object.values(import.meta.glob<{ MaxCrea: CrearConMax }>('./crea/MaxCrea.tsx'))[0]
const HAY_CREA = CREAR && !!traerCrea
const MaxCrea = lazy(() => traerCrea().then((m) => ({ default: m.MaxCrea })))
// Escribir desde cero: se descarga solo al usarlo
const Escribir = lazy(() => import('./escribir/Escribir').then((m) => ({ default: m.Escribir })))
const Libro = lazy(() => import('./Libro').then((m) => ({ default: m.Libro })))
const MaxEnPdf = lazy(() => import('./MaxEnPdf').then((m) => ({ default: m.MaxEnPdf })))
function App() {
  const [format, setFormat] = useState<ExportKind>('png')
  const [wordView, setWordView] = useState('editable')
  const [exportScope, setExportScope] = useState('all')
  const [exportRange, setExportRange] = useState('')
  const [dpi, setDpi] = useState(150)
  const toImage = format === 'png' || format === 'jpg'
  const [doc, setDoc] = useState<Doc>()
  const [studio, setStudio] = useState(false),
    [tools, setTools] = useState<Action>()
  const [comparison, setComparison] = useState<{ text: string }>()
  const [wholeScan, setWholeScan] = useState(false)
  const [scanMode, setScanMode] = useState('auto')
  /** Con qué pestaña se abre Estructura; `true` deja que elija ella. */
  const [structure, setStructure] = useState<boolean | Tab>(false)
  const [state, setState] = useState<Snapshot>({ pages: [], i: 0 })
  const { pages, i, selected } = state
  const p = pages[i],
    b = p?.blocks.find((o) => o.id === selected)
  const [editing, setEditing] = useState(false),
    [mode, setMode] = useState<Mode>('edit')
  /** Imagen que se está recortando; deja de contar en cuanto se elige otra cosa. */
  const [corte, setCorte] = useState<string>(),
    foto = mode === 'edit' && esFoto(b) ? b : undefined,
    recorte = !!foto && corte === foto.id
  useEffect(() => {
    if (corte && !recorte) setCorte(undefined)
  }, [corte, recorte])
  const [pluma, setPluma] = useState(PLUMA),
    figura = mode === 'edit' && esFigura(b) ? b : undefined
  const serie =
    mode === 'edit' && repetible(b) ? { paginas: pages.length, ...estadoDeSerie(pages, i, b) } : undefined
  /** Objetos elegidos a la vez. Con uno solo se usa `selected`, como siempre. */
  const [grupo, setGrupo] = useState<{ hoja: string; ids: string[] }>(),
    enGrupo = mode === 'edit' && p && grupo?.hoja === p.uid ? p.blocks.filter((o) => grupo.ids.includes(o.id)) : [],
    // Al deshacer puede volver a quedar uno solo elegido: ese manda
    varios = !selected && enGrupo.length > 1 ? enGrupo : []
  const [range, setRange] = useState({ id: '', start: 0, end: 0 })
  const fragment = !!(
    editing &&
    b &&
    range.id === b.id &&
    range.end > range.start &&
    range.end - range.start < b.text.length &&
    b.text.slice(range.start, range.end).trim()
  )
  const [left, setLeft] = useState(innerWidth > 860),
    [right, setRight] = useState(innerWidth > 860)
  const [menu, setMenu] = useState(''),
    [modal, setModal] = useState<Modal>(),
    [sign, setSign] = useState(false),
    [redact, setRedact] = useState(false),
    [lote, setLote] = useState(false),
    [libro, setLibro] = useState(false),
    [flujos, setFlujos] = useState(false),
    [crea, setCrea] = useState(false),
    [soporte, setSoporte] = useState(false),
    [planes, setPlanes] = useState(false),
    [avisoPlan, setAvisoPlan] = useState<{ texto: string; bien: boolean }>(),
    [guia, setGuia] = useState(false),
    [atajo, setAtajo] = useState<Atajo>(),
    /** Eligiendo qué se va a escribir. */
    [formatos, setFormatos] = useState(false),
    /** Documento que se está escribiendo desde cero. */
    [escrito, setEscrito] = useState<Pedido>()
  /** Cada documento nuevo empieza con su propia hoja, aunque haya otro abierto. */
  const turno = useRef(0)
  /** Dónde estaba la persona en el PDF antes de recargar la página, y lo que estaba escribiendo. */
  const donde = useRef<Lugar>(undefined),
    escribia = useRef<Vuelta>(undefined)
  const empezarAEscribir = (p: Pedido, vuelta?: Vuelta) => {
    turno.current++
    escribia.current = vuelta
    seEscribe(p)
    setEscrito(p)
  }
  /** Lo que se va a escribir al cerrar el PDF que está abierto. */
  const alCerrar = useRef<Pedido>(undefined)
  /** Max trabajando en el documento: qué le pidieron y a quién avisar cuando acabe. */
  const [manos, setManos] = useState<{ acciones: Cambio[]; listo: (h: Hecho) => void }>()
  /** Ventana del código QR; con `id`, el que se está cambiando. */
  const [qr, setQr] = useState<{ id?: string; texto: string }>()
  const restantes = useRestantes()
  useLicencia()
  const plus = plusActivo()
  const [busy, setBusy] = useState(
      hayQueVolver || (import.meta.env.MODE !== 'android' && abrirEjemploDirecto()) ? 'Abriendo documento…' : '',
    ),
    [toast, setToast] = useState<{ texto: string; hecho: boolean }>()
  const [incomingPdf, setIncomingPdf] = useState(import.meta.env.MODE === 'android')
  const [dirty, setDirty] = useState(false),
    [dragging, setDragging] = useState(false)
  const autoguardado = useAutoguardado(
    doc,
    pages,
    dirty,
    () => notify('No se pudo guardar. Descárgalo para no perderlo'),
    seGuardo,
  )
  const [zoom, setZoom] = useState<number | 'auto' | 'page' | 'width'>('auto')
  const [size, setSize] = useState({
    w: innerWidth - 485,
    h: innerHeight - 150,
  })
  const [find, setFind] = useState(false),
    [query, setQuery] = useState(''),
    [replace, setReplace] = useState('')
  const [matchCase, setMatchCase] = useState(false),
    [current, setCurrent] = useState(0)
  const [input, setInput] = useState(''),
    [error, setError] = useState(''),
    [lang, setLang] = useState('spa+eng')
  type Revision = Snapshot & { doc: Doc }
  const sessions = useRef(new Set<string>())
  const workspace = useRef('')
  const volver = useRef(false)
  const apertura = useRef(0)
  const source = useRef<Source>('demo'),
    undo = useRef<Revision[]>([]),
    redo = useRef<Revision[]>([])
  const group = useRef({ name: '', time: 0 })
  const file = useRef<HTMLInputElement>(null),
    picture = useRef<HTMLInputElement>(null),
    /** Imagen que dejará su lugar a la que se elija; vacío si se añade una nueva. */
    porCambiar = useRef(''),
    /** Herramienta a la que se vuelve al soltar la barra espaciadora. */
    manoAntes = useRef<Mode>(undefined),
    copiado = useRef<{ marca: string; bloques: Block[] }>(undefined)
  const surface = useRef<HTMLDivElement>(null),
    rollo = useRef<Manejo>(null),
    numero = useRef<HTMLInputElement>(null),
    notice = useRef(0),
    dragPage = useRef(-1)
  const preview = mode === 'preview',
    mobile = innerWidth <= 860
  const pad = size.w < 580 ? 30 : 84
  /** Cada página se ajusta por su cuenta: así el tamaño no salta al pasar de una vertical a una apaisada. */
  function zoomDe(hoja: Sheet) {
    if (typeof zoom === 'number') return zoom
    const ancho = Math.max(0.5, ((size.w - pad) * 75) / hoja.w)
    if (zoom === 'page') return Math.min(ancho, ((size.h - 52) * 75) / hoja.h)
    return zoom === 'width' ? ancho : Math.min(100, ancho)
  }
  const escalaDe = (hoja: Sheet) => Math.max(0.004, zoomDe(hoja) / 75)
  const percent = p ? zoomDe(p) : 100
  const scale = p ? escalaDe(p) : 1
  const normalized = (s: string) => (matchCase ? s : s.toLocaleLowerCase('es'))
  const results: { idx: number; block: Block; at: number }[] = []
  if (find && query)
    pages.forEach((page, idx) =>
      page.blocks.forEach((block) => {
        if (block.kind !== 'text') return
        const t = normalized(block.text),
          needle = normalized(query)
        for (let at = t.indexOf(needle); at >= 0; at = t.indexOf(needle, at + needle.length))
          results.push({ idx, block, at })
      }),
    )
  /** Aviso breve al pie. `hecho`: algo salió bien, y se marca con un visto verde. */
  const notify = (texto: string, hecho = false) => {
    setToast({ texto, hecho })
    clearTimeout(notice.current)
    notice.current = window.setTimeout(() => setToast(undefined), Math.max(2200, 900 + texto.length * 55))
  }
  function fail(err: unknown) {
    setError(message(err))
    setModal('error')
  }
  function select(id?: string, edit = false) {
    group.current.name = ''
    setState((prev) => ({ ...prev, selected: id }))
    setGrupo(undefined)
    setEditing(edit)
    if (id && !mobile) setRight(true)
    setMenu('')
  }
  function apply(next: Snapshot, key = '') {
    const now = Date.now()
    if (!key || group.current.name !== key || now - group.current.time > 850) {
      undo.current.push({ ...state, doc: doc! })
      if (undo.current.length > 120) undo.current.shift()
    }
    redo.current = []
    group.current = { name: key, time: now }
    setState(next)
    if (next.selected) setGrupo(undefined)
    setDirty(true)
    setMenu('')
  }
  function modify(page: Sheet, id = selected, key = '') {
    const list = [...pages]
    list[i] = page
    apply({ pages: list, i, selected: id }, key)
  }
  function change(delta: Partial<Block>, key = '') {
    if (!b) return
    // Una tabla va siempre con lo que lleva dentro
    if (b.shape === 'tabla' && (delta.x ?? delta.y) !== undefined) {
      const suyas = piezasDe(p, b)
      const paso = avance(marcoDe(suyas), p, (delta.x ?? b.x) - b.x, (delta.y ?? b.y) - b.y)
      return modify(
        cambiarVarios(p, suyas, (o) => ({ x: o.x + paso.dx, y: o.y + paso.dy })),
        b.id,
        key,
      )
    }
    if (b.kind === 'shape' && b.shape !== 'tabla') {
      // La siguiente figura sale con el último color y grosor que se eligió
      const { color, stroke } = delta
      if (color !== undefined && color !== b.color)
        setPluma((o) => ({ ...o, [esMarca(b.shape) ? 'marca' : 'color']: color }))
      if (stroke !== undefined && stroke !== b.stroke) {
        setPluma((o) => ({ ...o, grosor: stroke }))
        delta = ajustarFigura(b, p, delta)
      }
    }
    modify(update(p, b.id, delta), b.id, key)
  }
  /** Elige varios objetos; con uno solo o ninguno vuelve a lo de siempre. */
  function elegir(ids: string[]) {
    if (ids.length < 2) return select(ids[0])
    select()
    setGrupo({ hoja: p.uid, ids })
    if (!mobile) setRight(true)
  }
  function cambiarElegidos(hoja: Sheet, key = '') {
    const list = [...pages]
    list[i] = hoja
    apply({ pages: list, i }, key)
  }
  function moverVarios(dx: number, dy: number, key = '') {
    const paso = avance(marcoDe(varios), p, dx, dy)
    cambiarElegidos(
      cambiarVarios(p, varios, (o) => ({ x: o.x + paso.dx, y: o.y + paso.dy })),
      key,
    )
  }
  const borrarVarios = () => cambiarElegidos(cambiarVarios(p, varios, () => null))
  /** Pega copias de varios objetos y las deja elegidas. */
  function pegarVarios(objetos: Block[], dx: number, dy: number) {
    const paso = avance(marcoDe(objetos), p, dx, dy),
      copias = objetos.map((o) => ({ ...copia(o), x: o.x + paso.dx, y: o.y + paso.dy }))
    if (!copias.length) return
    cambiarElegidos({ ...p, blocks: [...p.blocks, ...copias] })
    elegir(copias.map((o) => o.id))
  }
  const duplicarVarios = () => pegarVarios(varios.filter((o) => !o.embedded), 12, 12)
  const opcionesVarios = {
    cuantos: varios.length,
    alinear: (lado: Parameters<typeof alinearVarios>[2]) => cambiarElegidos(alinearVarios(p, varios, lado)),
    repartir: (eje: Parameters<typeof repartir>[2]) => cambiarElegidos(repartir(p, varios, eje)),
    duplicar: duplicarVarios,
    borrar: borrarVarios,
  }
  function ajustarImagen(accion: AccionImagen) {
    const uno = foto ?? figura
    if (accion === 'todas' || accion === 'igualar' || accion === 'soloaqui') enTodas(accion)
    else if (accion === 'cambiar') {
      if (b?.qr !== undefined) abrirQr(b)
      else if (b?.kind === 'image') elegirFoto(b.id)
    } else if (accion === 'fondo') alternarFondo()
    else if (uno && (accion === 'subir' || accion === 'bajar')) {
      const hoja = ordenarCapa(p, uno, accion === 'subir')
      if (hoja) modify(hoja, uno.id)
    } else if (!foto) return
    else if (accion === 'recortar') {
      setMenu('')
      setCorte(recorte ? undefined : foto.id)
    } else change(retocar(accion, foto, p)!)
  }
  /** Un logo, un encabezado o un pie en todas las páginas, o sus copias iguales a esta. */
  async function enTodas(accion: 'todas' | 'igualar' | 'soloaqui') {
    if (!repetible(b)) return
    if (accion === 'soloaqui') {
      apply({ pages: soloAqui(pages, i, b), i, selected: b.id })
      return notify('Quitado de las demás páginas', true)
    }
    if (b.kind === 'image') setBusy('Preparando la imagen…')
    try {
      const modelo = await aligerar(b)
      const base = modelo === b ? pages : pages.map((o) => (o === p ? update(p, b.id, { data: modelo.data }) : o))
      apply({ pages: (accion === 'todas' ? repetir : igualar)(base, i, modelo), i, selected: b.id })
      notify(accion === 'todas' ? 'Puesto en las ' + pages.length + ' páginas' : 'Igual en todas las páginas', true)
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }
  async function alternarFondo() {
    if (!foto || foto.qr !== undefined) return
    if (foto.conFondo) return change(devolverFondo(foto))
    setBusy('Quitando el fondo…')
    // Deja que el aviso se dibuje antes de empezar
    await new Promise((listo) => setTimeout(listo, 40))
    try {
      const { data, crop } = foto
      change({ data: await quitarFondo(data!, crop), crop: undefined, conFondo: { data: data!, crop } })
      notify('Fondo quitado', true)
    } catch (e) {
      notify(message(e))
    } finally {
      setBusy('')
    }
  }
  function abrirQr(o?: Block) {
    setMenu('')
    setEditing(false)
    setToast(undefined)
    setQr({ id: o?.id, texto: o?.qr ?? '' })
  }
  function colocarQr(texto: string, data: string, lado: number) {
    const id = qr?.id
    setQr(undefined)
    if (id) return modify(update(p, id, { data, qr: texto, crop: undefined }), id)
    const w = Math.min(lado, p.w * 0.6, p.h * 0.6)
    addBlock({ ...fresh((p.w - w) / 2, alCentro(w)), kind: 'image', w, h: w, data, text: '', qr: texto })
  }
  function openStudio(show: boolean) {
    if (show && SIN_IA) return
    setStudio(show)
    setMenu('')
    setFind(false)
    setMode('edit')
    if (mobile) {
      setLeft(false)
      setRight(false)
    } else if (!show) setRight(true)
  }
  /** Max hace los cambios con su cursor. En el celular el panel se aparta para que se vea la hoja. */
  function conManos(acciones: Cambio[]) {
    select()
    setMode('edit')
    setFind(false)
    setCorte(undefined)
    if (mobile) {
      setStudio(false)
      setLeft(false)
      setRight(false)
    }
    return new Promise<Hecho>((listo) => setManos({ acciones, listo }))
  }
  function acceptSuggestion(target: Target, text: string, size?: number) {
    const n = pages.findIndex((o) => o.uid === target.pageId)
    const original = pages[n]?.blocks.find((o) => o.id === target.id)
    if (!original || original.text !== target.before) {
      notify('El texto cambió. Genera otra propuesta')
      return
    }
    const list = [...pages]
    list[n] = update(pages[n], original.id, {
      text: replacedText(target, text),
      ...(size ? { size, fixed: true } : {}),
    })
    apply({ pages: list, i: n, selected: original.id })
    setEditing(false)
    openStudio(false)
    requestAnimationFrame(() =>
      surface.current
        ?.querySelector('.object.selected')
        ?.scrollIntoView({ block: 'center', inline: 'nearest' }),
    )
    notify('Cambio aplicado', true)
  }
  function insertResponse(text: string, title: string) {
    const extra = responsePages(text, title)
    if (!extra.length) return
    const list = [...pages]
    list.splice(i + 1, 0, ...extra)
    apply({ pages: list, i: i + 1, selected: extra[0].blocks[1].id })
    setEditing(false)
    openStudio(false)
    notify('Respuesta insertada', true)
  }
  function reset() {
    if (!b || p.src === null) return
    const old = (b.ocr ? p.recognized : doc?.sourcePages?.[p.src]?.blocks)?.find((v) => v.id === b.id)
    if (old)
      modify({
        ...p,
        blocks: p.blocks.map((o) => (o.id === b.id ? old : o)),
        hidden: p.hidden.filter((id) => id !== b.id),
      })
    setEditing(false)
  }
  function split() {
    if (!b || b.kind !== 'text') return
    const lines = b.lines || b.text.split('\n'),
      parts: Block[] = []
    let selectedPart = '',
      pos = 0
    for (const [lineNo, line] of lines.entries()) {
      const offset = b.text.indexOf(line, pos)
      if (offset < 0) continue
      pos = offset + line.length
      const start = clamp(range.start - offset, 0, line.length),
        end = clamp(range.end - offset, 0, line.length)
      const cut = fragment && end > start
      const pieces = cut ? [line.slice(0, start), line.slice(start, end), line.slice(end)] : [line]
      const factor = b.align === 'center' ? 0.5 : b.align === 'right' ? 1 : 0
      const left = b.x + (b.w - widthOf(line, b)) * factor
      let prefix = ''
      for (const [index, raw] of pieces.entries()) {
        const text = raw.trim(),
          id = uid()
        if (text) {
          const { x, y } = turn(
            left - b.x + widthOf(prefix + raw.slice(0, raw.indexOf(text)), b),
            lineNo * b.lineHeight * b.size,
            b.angle,
          )
          const item: Block = {
            ...b,
            id,
            x: b.x + x,
            y: b.y + y,
            text,
            w: Math.max(2, widthOf(text, b) + 0.75),
            align: 'left',
            native: false,
            fixed: false,
            changed: true,
            originalFont: undefined,
            ocr: false,
            serie: undefined,
          }
          parts.push(layout(item, p))
          if (cut && index === 1 && !selectedPart) selectedPart = id
        }
        prefix += raw
      }
    }
    if (parts.length < 2) {
      notify('Selecciona una parte del texto dentro de una línea')
      return
    }
    const next = update(p, b.id, null)
    modify({ ...next, blocks: [...next.blocks, ...parts] }, selectedPart || parts[0].id)
    setEditing(false)
    notify('Texto separado', true)
  }
  function back(forward = false) {
    const from = forward ? redo : undo,
      to = forward ? undo : redo
    if (!from.current.length) return
    to.current.push({ ...state, doc: doc! })
    const { doc: version, ...snapshot } = from.current.pop()!
    if (version.key !== doc?.key) {
      setDoc({ ...version, name: doc!.name })
      setStudio(false)
      setComparison(undefined)
      setFind(false)
    }
    setState(snapshot)
    setEditing(false)
    setDirty(true)
    group.current.name = ''
    setMenu('')
  }
  function tool(next: Mode) {
    manoAntes.current = undefined
    setStudio(false)
    select()
    setMode(next)
    if (next !== 'edit') setFind(false)
    if (mobile) {
      setLeft(false)
      setRight(false)
    }
  }
  function firmar() {
    setMenu('')
    setEditing(false)
    setSign(true)
  }
  function ordenar(tab?: Tab) {
    setEditing(false)
    setStructure(tab ?? true)
    setToast(undefined)
    setMenu('')
  }
  function addBlock(o: Block, edit = false) {
    const item = keepOnPage(layout(o, p), p)
    setStudio(false)
    modify({ ...p, blocks: [...p.blocks, item] }, item.id)
    setMode('edit')
    setEditing(edit)
    if (!mobile) setRight(true)
  }
  function dibujar(o: Block) {
    // Con el lápiz y las marcas se sigue dibujando; lo demás queda elegido para ajustarlo
    if (seguida(o.shape)) modify({ ...p, blocks: [...p.blocks, keepOnPage(o, p)] })
    else addBlock(o)
  }
  function add(x: number, y: number, w?: number, h?: number) {
    const item = fresh(x, y)
    if (mode === 'note') addBlock(freshNote(x, y, w, w ? h : undefined), true)
    else if (mode === 'mark')
      addBlock({
        ...item,
        kind: 'mark',
        color: '#ffe234',
        text: '',
        w: w || 120,
        h: h && h > 3 ? h : 18,
      })
    else
      addBlock(
        {
          ...item,
          w: w || Math.min(p.w, Math.max(95, Math.min(p.w - x, 180))),
          fixed: !!w,
        },
        true,
      )
  }
  /** Un objeto nuevo igual a otro, ya sin vínculo con el PDF original. */
  const copia = (o: Block): Block => ({
    ...o,
    id: uid(),
    native: false,
    originalFont: undefined,
    ocr: false,
    changed: true,
    serie: undefined,
  })
  function duplicate() {
    if (!b || b.embedded) return
    if (b.shape === 'tabla') return pegarVarios(piezasDe(p, b), 0, b.h + 6)
    addBlock({ ...copia(b), x: b.x + 12, y: b.y + b.h + 6 })
  }
  function remove() {
    if (!b) return
    const list = [...pages]
    list[i] = cambiarVarios(p, b.shape === 'tabla' ? piezasDe(p, b) : [b], () => null)
    apply({ pages: list, i })
    setEditing(false)
  }
  function elegirFoto(cambiar = '') {
    porCambiar.current = cambiar
    picture.current?.click()
  }
  /** Añade una foto; con `cambiar`, la deja en el lugar de esa otra imagen. */
  async function image(f: File, cambiar = '') {
    try {
      if (!['image/png', 'image/jpeg'].includes(f.type)) throw Error('Elige una imagen JPG o PNG')
      if (f.size > 20 * 1024 ** 2) throw Error('Elige una imagen de hasta 20 MB')
      // En un equipo lento una foto grande tarda un momento
      const pesada = f.size > 2 * 1024 ** 2
      if (pesada) notify('Preparando la foto…')
      await place(await prepararFoto(f), 0.45, cambiar)
      if (pesada) setToast(undefined)
    } catch (e) {
      fail(e)
    }
  }
  /** Altura a la que un objeto de alto `h` queda en el centro de lo que se está viendo. */
  const alCentro = (h: number) => rollo.current!.altura(0.5) - h / 2
  // Coloca una imagen (PNG o JPG en data URL) en el centro de la vista; `share` es la fracción de la página que ocupa.
  async function place(data: string, share = 0.45, cambiar = '') {
    const img = await abrirFoto(data)
    colocar.current(data, img, share, cambiar)
  }
  function ponerFoto(data: string, img: { width: number; height: number }, share: number, cambiar: string) {
    if (!doc) return
    const tiene = (h: Sheet) => h.blocks.some((o) => o.id === cambiar),
      n = tiene(p) ? i : pages.findIndex(tiene),
      antes = pages[n]?.blocks.find((o) => o.id === cambiar)
    if (antes) {
      const list = [...pages]
      let id = antes.id
      if (antes.embedded) ({ hoja: list[n], id } = reemplazarDelPdf(list[n], antes, data, img.width, img.height))
      else list[n] = update(list[n], id, cambiarPor(antes, data, img.width, img.height))
      return apply({ pages: list, i: n, selected: id })
    }
    const factor = Math.min((p.w * share) / img.width, (p.h * share) / img.height, 1)
    const w = img.width * factor,
      h = img.height * factor
    addBlock({
      ...fresh((p.w - w) / 2, alCentro(h)),
      kind: 'image',
      w,
      h,
      data,
      text: '',
    })
  }

  // Preparar una foto tarda: al llegar se pone sobre el documento como esté en ese momento, sin perder lo hecho entretanto
  const colocar = useRef(ponerFoto)
  useLayoutEffect(() => {
    colocar.current = ponerFoto
  })

  const [salto, setSalto] = useState(0)
  function go(n: number, id?: string) {
    if (n < 0 || n >= pages.length) return
    setSalto((veces) => veces + 1)
    setState({ ...state, i: n, selected: id })
    setGrupo(undefined)
    setEditing(false)
    setMenu('')
    if (mobile) setLeft(false)
  }
  /** Pasa a editar la página que se alcanzó al desplazar o que se tocó, sin mover la vista. */
  function activar(n: number) {
    setState((antes) => ({ ...antes, i: Math.min(n, antes.pages.length - 1), selected: undefined }))
    setGrupo(undefined)
    setEditing(false)
    setMenu('')
  }
  function abrirLibro() {
    setEditing(false)
    setMenu('')
    setLibro(true)
  }
  function arrange(action: 'add' | 'remove' | 'copy' | 'move', index = i, to = i + 1) {
    const list = [...pages],
      at = list[index]
    let n = index + 1
    if (
      (action === 'copy' || action === 'remove') &&
      (at.fields?.length || (action === 'copy' && at.newFields?.length))
    ) {
      notify('Tiene un formulario: solo se puede mover')
      return
    }
    if (action === 'add')
      list.splice(n, 0, {
        uid: uid(),
        src: null,
        w: at.w,
        h: at.h,
        blocks: [],
        hidden: [],
        blank: true,
      })
    if (action === 'copy') list.splice(n, 0, { ...at, uid: uid() })
    if (action === 'remove') {
      if (list.length === 1) return
      list.splice(index, 1)
      n = Math.min(index, list.length - 1)
    }
    if (action === 'move') {
      if (to < 0 || to >= list.length || index === to) return
      list.splice(index, 1)
      list.splice(to, 0, at)
      n = to
    }
    apply({ pages: list, i: n })
    setEditing(false)
    setMode('edit')
    if (mobile) setLeft(false)
  }
  async function load(
    src: Source,
    password = '',
    borrador?: { id: string; origen: string },
    ultimos?: Cambios,
  ) {
    // Si se pide abrir otro archivo antes de que este termine, manda el último
    const turno = ++apertura.current
    setBusy('Abriendo documento…')
    setModal(undefined)
    setMenu('')
    setError('')
    source.current = src
    try {
      const next = await openFile(src, password, ultimos)
      if (turno !== apertura.current) return
      workspace.current = next.key
      const origen =
        borrador?.origen ??
        (src instanceof File ? [src.name, src.size, src.lastModified].join('|') : src + '|' + next.name)
      usarDocumento(origen)
      autoguardado.empezar(next, borrador?.id, origen)
      seAbrio(src, origen, next.key, borrador?.id)
      const lugar = donde.current
      setDoc(next)
      setEscrito(undefined)
      setStudio(false)
      setComparison(undefined)
      setTools(undefined)
      setStructure(false)
      setState({
        // Una lista nueva es un cambio por guardar
        pages: ultimos ? [...next.pages] : next.pages,
        i: clamp(lugar?.hoja ?? 0, 0, next.pages.length - 1),
        selected: next.demo && !lugar ? next.pages[0].blocks.find((o) => o.text === 'Casa del Valle')?.id : undefined,
      })
      setInput('')
      setDirty(!!ultimos)
      setZoom(lugar?.zoom && lugar.zoom !== 'ancho' ? lugar.zoom : 'auto')
      setFind(false)
      setMode('edit')
      setEditing(false)
      undo.current = []
      redo.current = []
      document.title = next.name + ' · ' + NOMBRE
      if (!mobile) setRight(true)
    } catch (e) {
      if (turno !== apertura.current) return
      if (e instanceof ApiError && e.status === 401) {
        setInput('')
        setModal('password')
        setError(password ? 'Contraseña incorrecta. ' + e.message : e.message)
      } else fail(e)
    } finally {
      if (turno === apertura.current) setBusy('')
    }
  }
  async function requestOpen(src: Source) {
    setMenu('')
    volver.current = false
    donde.current = undefined
    // Los cambios quedan en «Mis borradores»; solo se pregunta si no se pudieron guardar
    const guardado = await autoguardado.guardarYa()
    if (dirty && (doc?.protected || !guardado)) {
      source.current = src
      setModal('discard')
    } else load(src)
  }
  function salir() {
    autoguardado.empezar()
    setDoc(undefined)
    setState({ pages: [], i: 0, selected: undefined })
    setDirty(false)
    setModal(undefined)
    setMenu('')
    setEditing(false)
    setStudio(false)
    setComparison(undefined)
    setTools(undefined)
    setStructure(false)
    setSign(false)
    setRedact(false)
    setLote(false)
    setFlujos(false)
    setQr(undefined)
    setFind(false)
    setAtajo(undefined)
    undo.current = []
    redo.current = []
    document.title = NOMBRE
    if (alCerrar.current) empezarAEscribir(alCerrar.current)
    alCerrar.current = undefined
  }
  async function irAlInicio(escribir?: Pedido) {
    alCerrar.current = escribir
    setMenu('')
    setEditing(false)
    const guardado = await autoguardado.guardarYa()
    if (dirty && (doc?.protected || !guardado)) {
      volver.current = true
      setModal('discard')
    } else salir()
  }
  const continuar = () => (volver.current ? salir() : load(source.current))
  async function abrirBorrador(id: string, deEscribir = false) {
    if (deEscribir) return empezarAEscribir({ id })
    try {
      const { archivo, origen } = await leerBorrador(id)
      await load(archivo, '', { id, origen })
    } catch (e) {
      fail(e)
    }
  }
  async function openIncomingPdf() {
    setIncomingPdf(false)
    setBusy('Leyendo el PDF de Android…')
    let pdf: File
    try {
      const response = await fetch('/incoming.pdf', { cache: 'no-store' })
      if (response.status === 204) return
      if (!response.ok) throw Error('PDF inaccesible')
      const blob = await response.blob()
      const name =
        decodeURIComponent(response.headers.get('X-Pliego-Name') || '')
          .replace(/[\\/\x00-\x1f]/g, '-')
          .trim() || 'Documento.pdf'
      const pdfName = /\.pdf$/i.test(name) ? name : name + '.pdf'
      pdf = new File([blob], pdfName, { type: 'application/pdf' })
    } catch {
      fail(new Error('Android no pudo leer el PDF. Descárgalo y ábrelo con el botón de carpeta del editor'))
      return
    } finally {
      setBusy('')
    }
    requestOpen(pdf)
  }
  function chooseFormat(kind: ExportKind) {
    setMenu('')
    setEditing(false)
    setError('')
    setFormat(kind)
    setExportScope('all')
    setExportRange('')
    setModal('convert')
  }
  async function convert() {
    if (!doc || busy) return
    if (exportScope === 'custom' && !exportRange.trim()) {
      setError('Escribe las páginas que quieres exportar')
      return
    }
    setBusy('Exportando ' + exportFormats[format] + '…')
    setModal(undefined)
    const marca = format === 'txt' ? '' : marcaPendiente()
    try {
      const result = await api('convert', {
        key: doc.key,
        marca,
        format,
        wordView,
        range: exportScope === 'all' ? '' : exportScope === 'current' ? String(i + 1) : exportRange,
        dpi,
        pages: pages.map((p) => spec(p)),
        content: toImage
          ? []
          : pages.map((page) =>
              readingOrder(page).map(({ id, text, angle, size, x, y, w, h, color, bold, italic, ocr }) => ({
                id,
                text,
                angle,
                size,
                x,
                y,
                w,
                h,
                color,
                bold,
                italic,
                ocr,
              })),
            ),
      })
      const blob = await result.blob()
      const ext = blob.type.includes('zip') ? 'zip' : format
      const name = basename(doc.name) + '.' + ext
      if (!(await save(blob, name))) return
      if (format !== 'txt') contarExportacion(marca)
      notify('Descargado' + (marca ? ' con marca de agua' : ''), true)
    } catch (err) {
      setError(message(err))
      setModal('convert')
    } finally {
      setBusy('')
    }
  }
  async function download(asProject = false, confirmed = false) {
    if (!doc) return
    setMenu('')
    setEditing(false)
    if (!confirmed && !asProject) {
      const warnings = pages
        .map((page, idx) => (page.blocks.some((o) => issue(page, o)) ? idx + 1 : null))
        .filter(Boolean)
      if (warnings.length) {
        setError(
          'Hay cuadros que se superponen o salen del papel en las páginas ' +
            warnings.join(', ') +
            '. Puedes revisarlos en Vista previa antes de exportar',
        )
        setModal('warning')
        return
      }
    }
    setModal(undefined)
    setBusy(asProject ? 'Guardando proyecto…' : 'Preparando PDF…')
    const marca = asProject ? '' : marcaPendiente()
    try {
      const blob = asProject
        ? await project({ ...doc, pages })
        : await (
            await api('export', {
              key: doc.key,
              pages: pages.map((page) => spec(page)),
              marca,
            })
          ).blob()
      const name = basename(doc.name) + (asProject ? '.pliego' : ' - editado.pdf')
      const continueOpening = import.meta.env.MODE === 'android' && modal === 'discard' && asProject
      if (!(await save(blob, name))) {
        if (continueOpening) setModal('discard')
        return
      }
      if (!asProject) contarExportacion(marca)
      setDirty(false)
      if (continueOpening) {
        await continuar()
        return
      }
      notify('Descargado' + (marca ? ' con marca de agua' : ''), true)
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }
  function commitRevision(next: Doc, snapshot: Snapshot, info: string) {
    apply(snapshot)
    // Bound the memory retained by complete PDF revisions, keeping at least
    // the last step reversible even for a very large file.
    const seen = new Set<string>()
    let bytes = 0
    for (let n = undo.current.length - 1; n >= 0; n--) {
      const prior = undo.current[n].doc
      if (seen.has(prior.key)) continue
      if (seen.size && (seen.size >= 10 || bytes + prior.bytes > 200 * 1024 ** 2)) {
        undo.current.splice(0, n + 1)
        break
      }
      seen.add(prior.key)
      bytes += prior.bytes
    }
    setDoc({ ...next, name: doc!.name })
    setTools(undefined)
    setStudio(false)
    setComparison(undefined)
    setEditing(false)
    setMode('edit')
    setFind(false)
    notify(info, true)
  }
  const scans = pages.filter(scanCandidate).length
  const mixedScan = !!(
    p &&
    !p.ocr &&
    p.src !== null &&
    (p.hasImages || hasNewImage(p)) &&
    ((doc?.sourcePages && hasDigitalText(doc.sourcePages[p.src])) || p.fields?.length)
  )
  // Max no solo explica: abre la herramienta de la que está hablando
  function abrirDesdeSoporte(accion: Accion) {
    setSoporte(false)
    setMenu('')
    setAtajo(undefined)
    if (accion === 'planes') return setPlanes(true)
    if (accion === 'abrir') return file.current?.click()
    if (accion === 'blanco') return setFormatos(true)
    if (accion === 'atajos') return setModal('help')
    if (!doc) return
    setEditing(false)
    setToast(undefined)
    const abrir: Partial<Record<Accion, () => void>> = {
      texto: () => tool('text'),
      imagen: () => elegirFoto(),
      qr: () => abrirQr(),
      resaltar: () => tool('mark'),
      dibujar: () => tool('draw'),
      nota: () => tool('note'),
      mano: () => tool('hand'),
      libro: abrirLibro,
      buscar: () => !find && search(),
      ocr: askOcr,
      firma: () => setSign(true),
      estructura: () => setStructure(true),
      unir: () => setTools('merge'),
      extraer: () => setTools('extract'),
      girar: () => setTools('rotate'),
      numerar: () => setTools('number'),
      marca: () => setTools('watermark'),
      comprimir: () => setTools('compress'),
      proteger: () => setTools('protect'),
      comparar: () => setTools('compare'),
      txt: () => setTools('txt'),
      lista: () => setLote(true),
      censurar: () => setRedact(true),
      flujos: () => setFlujos(true),
      exportar: () => download(),
      proyecto: () => download(true),
      word: () => chooseFormat('docx'),
      excel: () => chooseFormat('xlsx'),
      png: () => chooseFormat('png'),
      renombrar: () => {
        setInput(basename(doc.name))
        setModal('rename')
      },
      atajos: () => setModal('help'),
      guia: () => setGuia(true),
    }
    abrir[accion]?.()
  }
  function askOcr() {
    setToast(undefined)
    setMenu('')
    setEditing(false)
    setStudio(false)
    if (scans || mixedScan) {
      setWholeScan(!scanCandidate(p) && !mixedScan)
      setModal('ocr')
    } else if (p.ocr) {
      notify('Esta página ya tiene OCR')
    } else if (p.blocks.some((o) => o.kind === 'text') || p.hidden.length) {
      notify('Haz clic en el texto para cambiarlo')
    } else if (p.fields?.length || p.newFields?.length) {
      notify('Usa Estructura → Formularios para editar los campos')
    } else {
      notify('Añade una imagen o abre un PDF escaneado para reconocer texto')
    }
  }
  async function recognize() {
    setModal(undefined)
    setBusy('Reconociendo texto en este equipo…')
    let staged: Doc | undefined
    try {
      const list = [...pages]
      const targets = pages.map((_, n) => n).filter((n) => (wholeScan ? scanCandidate(pages[n]) : n === i))
      const pending = targets.filter((n) => hasNewImage(pages[n]))
      if (pending.length) {
        const data = await (
          await api('ocr-images', {
            key: doc!.key,
            pages: pending.map((n) => {
              const sheet = pages[n]
              return {
                src: sheet.src,
                w: sheet.w,
                h: sheet.h,
                // In a batch, a page with no OCR hits must keep its independent,
                // movable image even when another page's recognition succeeds.
                duplicate:
                  sheet.src !== null &&
                  (targets.length > 1 || pages.some((other, j) => j !== n && other.src === sheet.src)),
                imageEdits: imageEdits(sheet),
                items: sheet.blocks.filter((b) => b.kind === 'image' && !b.embedded),
              }
            }),
          })
        ).json()
        const prepared = prepareDoc(data.document)
        staged = prepared
        pending.forEach((n, index) => {
          const base = prepared.pages[data.sources[index]]
          list[n] = {
            ...pages[n],
            src: base.src,
            blank: false,
            hasImages: true,
            images: base.images,
            blocks: [
              ...base.blocks.filter((b) => b.embedded),
              ...pages[n].blocks.filter((b) => b.kind !== 'image'),
            ],
          }
        })
      }
      const activeDoc = staged ?? doc!
      let count = 0,
        first = -1,
        processed = 0,
        empty = 0
      for (const n of targets) {
        const page = list[n]
        setBusy('Reconociendo página ' + ++processed + ' de ' + targets.length + '…')
        const data = await (
          await api('ocr', {
            key: activeDoc.key,
            src: page.src,
            lang,
            mode: scanMode,
            mixed: hasDigitalText(activeDoc.sourcePages![page.src!]),
          })
        ).json()
        const blocks: Block[] = data.blocks.map(native)
        if (!blocks.length) {
          list[n] = pages[n]
          empty++
          continue
        }
        list[n] = {
          ...page,
          recognized: blocks,
          blocks: [...blocks, ...page.blocks],
          ocr: lang,
          ocrMode: scanMode,
        }
        count += blocks.length
        if (first < 0) first = n
      }
      if (first < 0)
        throw Error(
          'No se detectó texto nuevo en las imágenes. Comprueba el idioma, el fondo y la nitidez del escaneo',
        )
      const snapshot = {
        pages: list,
        i: first,
        selected: list[first].blocks[0].id,
      }
      const info =
        count +
        (count === 1 ? ' línea reconocida' : ' líneas reconocidas') +
        (empty ? ' · ' + empty + ' pág. sin resultados' : '')
      if (staged) {
        commitRevision(staged, snapshot, info)
        staged = undefined
      } else {
        apply(snapshot)
        setMode('edit')
        notify(info, true)
      }
    } catch (e) {
      fail(e)
    } finally {
      if (staged) api('close', { key: staged.key }).catch(() => {})
      setBusy('')
    }
  }
  function jump(n: number) {
    if (!results.length) return
    n = (n + results.length) % results.length
    const hit = results[n]
    setCurrent(n)
    go(hit.idx, hit.block.id)
    requestAnimationFrame(() =>
      surface.current
        ?.querySelector('.object.selected')
        ?.scrollIntoView({ block: 'center', inline: 'nearest' }),
    )
  }
  useEffect(() => {
    if (find && results.length) jump(0)
    else setCurrent(0)
  }, [query, matchCase, find])
  function substitute(all = false) {
    if (!results.length) return
    const list = [...pages],
      hits = all ? [...results].reverse() : [results[current] || results[0]]
    for (const { idx, block, at } of hits) {
      const text = list[idx].blocks.find((o) => o.id === block.id)!.text
      list[idx] = update(list[idx], block.id, {
        text: text.slice(0, at) + replace + text.slice(at + query.length),
      })
    }
    const hit = hits[hits.length - 1]
    apply({ pages: list, i: hit.idx, selected: hit.block.id })
    setEditing(false)
    setCurrent(0)
    notify(all && hits.length > 1 ? hits.length + ' cambios hechos' : 'Texto reemplazado', true)
  }
  const toggle = (id: string) => setMenu(menu === id ? '' : id)
  function search() {
    tool('edit')
    setFind(!find)
    setQuery('')
    setReplace('')
  }
  function setPercent(n: number) {
    setZoom(clamp(n, 10, 400))
    setMenu('')
  }
  // El plan pagado: el que ya estaba en este equipo o el del enlace con el que se entró
  useEffect(() => {
    const entrar = () =>
      void iniciarLicencia().then((aviso) => {
        if (!aviso) return
        setAvisoPlan(aviso)
        setPlanes(true)
      })
    entrar()
    window.addEventListener('hashchange', entrar)
    return () => window.removeEventListener('hashchange', entrar)
  }, [])
  // Al recargar la página se vuelve al documento que estaba abierto
  async function volverAlDocumento() {
    const v = await retomar().catch(() => undefined)
    if (v?.src) {
      donde.current = v.lugar
      return load(v.src, '', v.borrador, v.ultimos)
    }
    setBusy('')
    if (v?.escribir) empezarAEscribir(v.escribir, v)
  }
  useEffect(() => {
    if (import.meta.env.MODE !== 'android') {
      if (hayQueVolver) volverAlDocumento()
      else if (abrirEjemploDirecto())
        load(new URLSearchParams(location.search).get('ejemplo') === 'estructura' ? 'structure' : 'demo')
      return
    }
    const receivePdf = () => setIncomingPdf(true)
    window.addEventListener('pliego-pdf', receivePdf)
    return () => window.removeEventListener('pliego-pdf', receivePdf)
  }, [])
  // Defer external opens until the current operation or confirmation finishes.
  useEffect(() => {
    if (import.meta.env.MODE !== 'android' || busy || modal || structure || tools || sign || redact || lote || flujos || crea || qr || soporte || planes)
      return
    if (incomingPdf) openIncomingPdf()
    else if (!doc && abrirEjemploDirecto()) load('structure')
  }, [busy, modal, structure, tools, sign, redact, lote, flujos, crea, qr, soporte, planes, incomingPdf, doc])
  // Si se entró por un acceso directo del inicio, se abre esa herramienta al cargar el documento.
  useEffect(() => {
    if (!doc || !atajo) return
    if (atajo === 'sign') setSign(true)
    else if (atajo === 'batch') setLote(true)
    else if (atajo === 'redact') setRedact(true)
    else setTools(atajo)
    setAtajo(undefined)
  }, [doc?.key])
  // La primera vez, la guía aparece cuando ya hay un documento en pantalla y los botones existen.
  useEffect(() => {
    if (doc && guiaPendiente()) setGuia(true)
  }, [!!doc])
  useEffect(() => {
    const narrow = matchMedia('(max-width:860px)')
    const updatePanels = () => {
      setLeft(!narrow.matches)
      setRight(!narrow.matches)
    }
    narrow.addEventListener('change', updatePanels)
    return () => narrow.removeEventListener('change', updatePanels)
  }, [])
  useEffect(() => {
    if (!doc) return
    const live = new Set([
      doc.key,
      ...undo.current.map((v) => v.doc.key),
      ...redo.current.map((v) => v.doc.key),
    ])
    const unused = [...sessions.current].filter((key) => !live.has(key))
    sessions.current = live
    if (unused.length) api('close', { keys: unused }).catch(() => {})
  }, [state, doc])
  useEffect(() => {
    // Sin servidor no hay sesiones que mantener ni cerrar.
    if (import.meta.env.MODE === 'android' || WEB) return
    const id = setInterval(() => api('ping', { keys: [...sessions.current] }).catch(() => {}), 30000)
    const end = (e: PageTransitionEvent) => {
      if (!e.persisted)
        fetch('/api/close', {
          method: 'POST',
          headers: { 'X-Pliego': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys: [...sessions.current] }),
          keepalive: true,
        }).catch(() => {})
    }
    window.addEventListener('pagehide', end)
    return () => {
      clearInterval(id)
      window.removeEventListener('pagehide', end)
    }
  }, [])
  useLayoutEffect(() => {
    const el = surface.current
    if (!el) return
    const medir = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    // La primera medida, antes de que se vea nada
    medir()
    const ob = new ResizeObserver(() => {
      medir()
      if (import.meta.env.MODE === 'android') {
        const field = el.querySelector('textarea:focus')
        field?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    })
    ob.observe(el)
    return () => ob.disconnect()
  }, [!!doc])
  // Preview the pinch with the current bitmap and render only once on release.
  useEffect(() => {
    const el = surface.current
    if (!el) return
    const frame = el.querySelector<HTMLElement>('.rollo')
    if (!frame) return
    let start = 0,
      ratio = 1,
      left = 0,
      top = 0
    const distance = ([a, b]: TouchList) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    function begin(e: TouchEvent) {
      if (e.touches.length !== 2) return
      e.preventDefault()
      const [a, b] = e.touches,
        box = frame!.getBoundingClientRect()
      start = distance(e.touches)
      ratio = 1
      left = (a.clientX + b.clientX) / 2
      top = (a.clientY + b.clientY) / 2
      frame!.style.transformOrigin = left - box.left + 'px ' + (top - box.top) + 'px'
    }
    function move(e: TouchEvent) {
      if (!start || e.touches.length !== 2) return
      e.preventDefault()
      ratio = clamp((percent * distance(e.touches)) / start, 10, 400) / percent
      frame!.style.transform = 'scale(' + ratio + ')'
    }
    function reset() {
      start = 0
      frame!.style.transform = ''
      frame!.style.transformOrigin = ''
    }
    function finish() {
      if (!start) return
      reset()
      if (Math.abs(1 - ratio) < 0.02) return
      // Lo que estaba entre los dedos se queda entre los dedos
      rollo.current?.fijar(left, top)
      setZoom(Math.round(percent * ratio))
    }
    el.addEventListener('touchstart', begin, { passive: false })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', finish)
    el.addEventListener('touchcancel', reset)
    return () => {
      reset()
      el.removeEventListener('touchstart', begin)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', finish)
      el.removeEventListener('touchcancel', reset)
    }
  }, [p?.uid, percent])
  useEffect(() => {
    const lugar = p && donde.current
    if (p) donde.current = undefined
    document.querySelector('.pageItem.current')?.scrollIntoView({ block: 'nearest' })
    if (!lugar) return
    const volver = () => rollo.current?.llevar(i, lugar)
    volver()
    // La hoja toma su medida definitiva un instante después
    requestAnimationFrame(volver)
  }, [p?.uid])
  // Para volver aquí si se recarga la página
  useEffect(() => {
    if (!doc) return
    const anotar = () => {
      const r = rollo.current
      if (r) anotarLugar({ hoja: i, zoom, ...r.lugar() })
    }
    const alSalir = () => {
      anotar()
      // Lo que se cambió hace un instante y todavía va camino a los borradores
      const falta = !doc.protected && /guardando|fallo/.test(autoguardado.leer())
      anotarUltimo(falta ? { pdf: { clave: doc.key, cambios: cambiosDe(doc.name, pages) } } : undefined)
    }
    window.addEventListener('pagehide', alSalir)
    document.addEventListener('visibilitychange', anotar)
    return () => {
      window.removeEventListener('pagehide', alSalir)
      document.removeEventListener('visibilitychange', anotar)
    }
  }, [doc, pages, i, zoom])
  useEffect(() => {
    if (doc || escrito || busy || modal) return
    olvidar()
    donde.current = undefined
  }, [!!doc, escrito, busy, modal])
  useEffect(() => {
    const exit = (e: BeforeUnloadEvent) => {
      // Solo avisa si algo todavía no llegó a los borradores
      const sinGuardar = autoguardado.pendiente() || (dirty && doc?.protected)
      autoguardado.guardarYa()
      if (sinGuardar) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', exit)
    return () => window.removeEventListener('beforeunload', exit)
  }, [dirty, doc])
  const ventana = !!(
    tools || structure || sign || redact || lote || libro || flujos || crea || manos || qr || soporte || planes || guia || formatos || modal
  )
  // Antes de mostrar cada cambio: así ninguna tecla llega a trabajar con el documento anterior
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing) return
      const k = e.key.toLowerCase(),
        // AltGr llega como Ctrl+Alt y sirve para escribir @, [ o €
        ctrl = (e.ctrlKey || e.metaKey) && !e.altKey
      // El navegador guardaría, imprimiría o marcaría la página del editor, no el PDF
      if (ctrl && ['s', 'o', 'p', 'd', 'u'].includes(k)) e.preventDefault()
      if (ventana) {
        if (modal && k === 'escape') setModal(undefined)
        return
      }
      if (busy) return
      if (!doc) {
        if (ctrl && k === 'o' && !escrito) {
          setAtajo(undefined)
          file.current?.click()
        } else if (k === 'f1' && escrito) {
          e.preventDefault()
          setModal('help')
        }
        return
      }
      const target = e.target as HTMLElement,
        campo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName),
        // Una casilla o un control deslizante no reciben texto: las letras y Ctrl siguen funcionando
        typing =
          campo && !['checkbox', 'radio', 'range', 'color', 'file'].includes((target as HTMLInputElement).type),
        // Un botón al que se llegó con el teclado conserva Enter y Espacio
        enBoton = !!target.closest?.('button, a') && target.matches(':focus-visible')
      if (target.closest?.('.assistant')) return
      if (ctrl && e.shiftKey && k === 'a') {
        e.preventDefault()
        openStudio(!studio)
        return
      }
      if (ctrl && k === 's') {
        download(e.shiftKey)
        return
      }
      if (ctrl && k === 'o') {
        file.current?.click()
        return
      }
      if (ctrl && k === 'p') {
        notify('Para imprimir, exporta tu PDF con Ctrl+S y ábrelo')
        return
      }
      if (ctrl && k === 'f') {
        e.preventDefault()
        const caja = document.querySelector<HTMLInputElement>('.findBar input')
        if (find && caja) {
          caja.focus()
          caja.select()
        } else search()
        return
      }
      if (k === 'f3' || (ctrl && k === 'g')) {
        e.preventDefault()
        if (find) jump(current + (e.shiftKey ? -1 : 1))
        else search()
        return
      }
      if (k === 'f1' || (k === '?' && !typing)) {
        e.preventDefault()
        setMenu('')
        setModal('help')
        return
      }
      if (k === 'escape') {
        if (menu) setMenu('')
        else if (studio) openStudio(false)
        else if (find) setFind(false)
        else if (recorte) setCorte(undefined)
        else tool('edit')
        return
      }
      if (ctrl && ['+', '=', '-', '0'].includes(k)) {
        e.preventDefault()
        if (k === '0') setZoom('auto')
        else setPercent(Math.round(percent) + (k === '-' ? -10 : 10))
        return
      }
      // Sin esto se pintaría de azul toda la pantalla del editor
      if (ctrl && k === 'a' && !typing) {
        e.preventDefault()
        if (preview) return
        const todo = anadidos(p)
        if (!todo.length) return notify('Aún no has añadido nada en esta página')
        if (mode !== 'edit') tool('edit')
        elegir(todo.map((o) => o.id))
        return
      }
      if (menu && !typing && (k === 'arrowdown' || k === 'arrowup')) {
        e.preventDefault()
        const opciones = [
          ...document.querySelectorAll<HTMLButtonElement>('.toolsMenu button, .menu button:not(:disabled)'),
        ]
        const n = opciones.indexOf(document.activeElement as HTMLButtonElement)
        opciones.at(k === 'arrowdown' ? (n + 1) % opciones.length : n < 0 ? -1 : n - 1)?.focus()
        return
      }
      if (varios.length && !campo && !e.altKey) {
        const n = e.shiftKey ? 10 : 1,
          paso = { arrowleft: [-n, 0], arrowright: [n, 0], arrowup: [0, -n], arrowdown: [0, n] }[k]
        if (paso || k === 'delete' || k === 'backspace' || (ctrl && k === 'd')) {
          e.preventDefault()
          if (paso) moverVarios(paso[0], paso[1], 'mover')
          else if (ctrl) duplicarVarios()
          else borrarVarios()
          return
        }
      }
      if (mode === 'draw' && !typing && !ctrl && !e.altKey && FIGURAS[Number(k) - 1]) {
        setPluma({ ...pluma, figura: FIGURAS[Number(k) - 1] })
        return
      }
      const directo = !ctrl && !e.altKey && !typing ? LETRAS[k] : undefined
      if (directo === 'preview') {
        if (!e.repeat) tool(preview ? 'edit' : 'preview')
        return
      }
      // Con una imagen elegida, la B sigue siendo la de su fondo
      if (directo === 'libro' && !foto) {
        e.preventDefault()
        if (!e.repeat) abrirLibro()
        return
      }
      if (!campo && !e.shiftKey && !b && !ctrl && !e.altKey) {
        const paso = { arrowup: -60, arrowdown: 60 }[k]
        if (paso) {
          e.preventDefault()
          surface.current?.scrollBy({ top: paso })
          return
        }
        if (k === 'arrowleft' || k === 'arrowright') {
          e.preventDefault()
          go(i + (k === 'arrowleft' ? -1 : 1))
          return
        }
      }
      if (!campo && !ctrl && ['pageup', 'pagedown', 'home', 'end'].includes(k)) {
        e.preventDefault()
        go({ pageup: i - 1, pagedown: i + 1, home: 0, end: pages.length - 1 }[k]!)
        return
      }
      if (preview) return
      if (typing && target.tagName !== 'TEXTAREA') return
      if (ctrl && (k === 'z' || k === 'y')) {
        e.preventDefault()
        back(k === 'y' || e.shiftKey)
        return
      }
      if (ctrl && b && ['b', 'i', 'u'].includes(k)) {
        e.preventDefault()
        const prop = k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline'
        change({ [prop]: !b[prop] })
        return
      }
      if (typing) return
      if ((foto || (figura && ctrl)) && !e.altKey) {
        const accion: AccionImagen | undefined = ctrl
          ? ({ arrowup: 'subir', arrowdown: 'bajar' } as const)[k]
          : e.shiftKey
            ? ({ g: 'izquierda', h: 'horizontal', v: 'vertical' } as const)[k]
            : ({ c: 'recortar', d: 'capa', g: 'derecha', b: 'fondo', s: 'cambiar' } as const)[k]
        if (accion || (foto && k === 'enter' && !enBoton && !campo && !ctrl)) {
          e.preventDefault()
          if (!e.repeat) ajustarImagen(accion || (foto?.qr === undefined ? 'recortar' : 'cambiar'))
          return
        }
      }
      if (b && !ctrl && !e.altKey && !e.shiftKey && ((k === 's' && b.embedded) || (k === 'a' && serie))) {
        e.preventDefault()
        if (e.repeat) return
        if (k === 's') ajustarImagen('cambiar')
        else if (pages.length < 2) notify('El documento tiene una sola página')
        else if (serie!.distinto) ajustarImagen('igualar')
        else if (serie!.veces < pages.length) ajustarImagen('todas')
        else notify('Ya está igual en todas las páginas')
        return
      }
      if (directo) {
        // Que la letra no se escriba en la ventana que se acaba de abrir
        e.preventDefault()
        if (e.repeat) return
        if (directo === 'image') elegirFoto()
        else if (directo === 'qr') abrirQr()
        else if (directo === 'sign') firmar()
        else if (directo === 'ocr') askOcr()
        else if (directo === 'structure') ordenar()
        else if (directo === 'tools') {
          setEditing(false)
          toggle('tools')
          if (menu !== 'tools')
            requestAnimationFrame(() => document.querySelector<HTMLElement>('.toolsMenu button')?.focus())
        } else if (directo !== 'libro') tool(directo)
        return
      }
      if (campo || (enBoton && (k === ' ' || k === 'enter'))) return
      if (k === ' ') {
        e.preventDefault()
        if (!e.repeat && mode !== 'hand') {
          manoAntes.current = mode
          setMode('hand')
        }
        return
      }
      if (!b) return
      if (k === 'tab' && document.activeElement === document.body) {
        e.preventDefault()
        const orden = [...p.blocks].sort((x, y) => x.y - y.y || x.x - y.x),
          n = orden.findIndex((o) => o.id === b.id)
        select(orden.at(e.shiftKey ? n - 1 : (n + 1) % orden.length)!.id)
        requestAnimationFrame(() =>
          surface.current?.querySelector('.object.selected')?.scrollIntoView({ block: 'nearest' }),
        )
        return
      }
      if (ctrl && k === 'd') duplicate()
      if (k === 'delete' || k === 'backspace') {
        e.preventDefault()
        remove()
      }
      if (k === 'enter' && b.kind === 'text') {
        e.preventDefault()
        select(b.id, true)
      }
      if (k.startsWith('arrow')) {
        e.preventDefault()
        const n = e.shiftKey ? 10 : 1
        const pos = keepOnPage(
          {
            ...b,
            x: b.x + (k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0),
            y: b.y + (k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0),
          },
          p,
        )
        change({ x: pos.x, y: pos.y }, 'move')
      }
    }
    // Al soltar Espacio vuelve la herramienta que había; también si se cambió de ventana con la tecla pulsada
    const soltar = (e: Event) => {
      if (!manoAntes.current || (e.type === 'keyup' && (e as KeyboardEvent).key !== ' ')) return
      e.preventDefault()
      setMode(manoAntes.current)
      manoAntes.current = undefined
    }
    const libre = (e: ClipboardEvent) =>
      doc &&
      !busy &&
      !ventana &&
      !preview &&
      !(e.target as HTMLElement).closest?.('input, textarea, select, .assistant')
    const copiar = (e: ClipboardEvent) => {
      // Si hay texto de la pantalla seleccionado, manda la copia normal del navegador
      const objetos = !b ? varios : b.shape === 'tabla' ? piezasDe(p, b) : [b]
      if (!objetos.length || !libre(e) || !e.clipboardData || getSelection()?.toString()) return
      e.preventDefault()
      const bloques = objetos.filter((o) => !o.embedded)
      if (!bloques.length) return notify('Las imágenes que ya trae el PDF no se pueden copiar')
      copiado.current = { marca: uid(), bloques }
      e.clipboardData.setData('application/x-willay', copiado.current.marca)
      e.clipboardData.setData(
        'text/plain',
        bloques
          .map((o) => o.text)
          .filter(Boolean)
          .join('\n'),
      )
      if (e.type === 'cut') b ? remove() : borrarVarios()
      notify(e.type === 'cut' ? 'Cortado' : 'Copiado', true)
    }
    const pegar = (e: ClipboardEvent) => {
      const datos = e.clipboardData
      if (!datos || !libre(e)) return
      const propio = copiado.current
      if (propio && datos.getData('application/x-willay') === propio.marca) {
        e.preventDefault()
        const [primero] = propio.bloques
        let { x, y } = primero
        // Encima de otro igual no se vería: cada copia baja un poco
        while (p.blocks.some((o) => Math.abs(o.x - x) < 1 && Math.abs(o.y - y) < 1)) {
          x += 12
          y += 12
        }
        if (propio.bloques.length > 1) {
          if (mode !== 'edit') tool('edit')
          pegarVarios(propio.bloques, x - primero.x, y - primero.y)
        } else addBlock({ ...copia(primero), x, y })
        return
      }
      const texto = datos.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\t/g, '  ').trim()
      const foto = [...datos.files].find((f) => f.type.startsWith('image/'))
      if (texto) {
        e.preventDefault()
        const largo = texto.length > 40 || texto.includes('\n'),
          w = Math.min(p.w * 0.7, largo ? 380 : 260)
        addBlock({
          ...fresh((p.w - w) / 2, rollo.current!.altura(0.3)),
          text: texto.slice(0, 5000),
          size: largo ? 12 : 18,
          w,
          fixed: largo,
        })
      } else if (foto) {
        e.preventDefault()
        image(foto)
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', soltar)
    window.addEventListener('blur', soltar)
    window.addEventListener('copy', copiar)
    window.addEventListener('cut', copiar)
    window.addEventListener('paste', pegar)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', soltar)
      window.removeEventListener('blur', soltar)
      window.removeEventListener('copy', copiar)
      window.removeEventListener('cut', copiar)
      window.removeEventListener('paste', pegar)
    }
  })
  // Con una ventana abierta, Tab recorre solo lo que hay en ella
  useEffect(() => {
    const tab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return
      const caja = [...document.querySelectorAll('[role=dialog][aria-modal=true]')].at(-1)
      if (!caja) return
      const lista = [
        ...caja.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex="0"]'),
      ].filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent)
      const actual = document.activeElement as HTMLElement
      if (!lista.length || (caja.contains(actual) && actual !== (e.shiftKey ? lista[0] : lista.at(-1)))) return
      e.preventDefault()
      lista.at(e.shiftKey ? -1 : 0)!.focus()
    }
    window.addEventListener('keydown', tab)
    return () => window.removeEventListener('keydown', tab)
  }, [])
  const dialog = (children: ReactNode) => (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setModal(undefined)
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true">
        <div className="dialogTitle">
          {modal && labels[modal]}
          <button title="Cerrar" onClick={() => setModal(undefined)}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
  const cancel = (
    <button type="button" className="outline" onClick={() => setModal(undefined)}>
      Cancelar
    </button>
  )
  return (
    <div
      className="app"
      // Tras pulsar un botón con el ratón, el teclado vuelve al documento: Espacio y Enter no lo repiten
      onClick={(e) => {
        const boton = (e.target as HTMLElement).closest<HTMLElement>('button')
        if (e.detail && boton === document.activeElement && !boton?.closest('[role=dialog], .assistant'))
          boton?.blur()
      }}
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('.popover')) setMenu('')
      }}
      onSelect={(e) => {
        const el = e.target
        if (el instanceof HTMLTextAreaElement && selected && el.closest('.paper'))
          setRange({
            id: selected,
            start: el.selectionStart,
            end: el.selectionEnd,
          })
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const f = e.dataTransfer.files[0]
        if (f && !busy && !tools && !modal && !structure && !soporte && !planes && !crea && !manos) requestOpen(f)
      }}
    >
      <input
        hidden
        ref={file}
        type="file"
        accept=".pdf,.pliego"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) requestOpen(f)
          e.target.value = ''
        }}
      />
      <input
        hidden
        ref={picture}
        type="file"
        accept="image/png,image/jpeg"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) image(f, porCambiar.current)
          e.target.value = ''
        }}
      />
      {!doc && !busy && !escrito && (
        <Inicio
          abrir={(a) => {
            setAtajo(a)
            file.current?.click()
          }}
          nuevo={() => setFormatos(true)}
          ejemplo={() => {
            setAtajo(undefined)
            load('demo')
          }}
          planes={() => setPlanes(true)}
          soporte={() => setSoporte(true)}
          crear={HAY_CREA ? () => setCrea(true) : undefined}
          continuar={abrirBorrador}
        />
      )}
      {escrito && !doc && (
        <Suspense fallback={null}>
          <Escribir
            key={turno.current}
            pedido={escrito}
            vuelta={escribia.current}
            salir={() => setEscrito(undefined)}
            abrirPdf={requestOpen}
            soporte={() => setSoporte(true)}
            planes={() => setPlanes(true)}
            atajos={() => setModal('help')}
            avisar={notify}
            fallo={fail}
            ocupado={ventana || !!busy}
          />
        </Suspense>
      )}
      {doc && p && (
        <>
          <header>
            <div className="brand" title={NOMBRE + ' ' + VERSION}>
              <Marca ocupado={!!busy} />
              <span>{NOMBRE}</span>
            </div>
            <button className="alInicio" onClick={() => irAlInicio()} title="Volver al inicio" aria-label="Inicio">
              <House />
              <span>Inicio</span>
            </button>
            <i className="separator" />
            <div className="popover filename">
              <button onClick={() => toggle('file')} title="Archivo y proyecto">
                {doc.protected && <ShieldCheck aria-label="PDF protegido" />}
                <span>{doc.name}</span>
                <ChevronDown />
              </button>
              {menu === 'file' && (
                <div className="menu">
                  <button
                    onClick={() => {
                      setInput(basename(doc.name))
                      setModal('rename')
                      setMenu('')
                    }}
                  >
                    <PenLine />
                    Cambiar nombre
                  </button>
                  <button
                    onClick={() => {
                      setMenu('')
                      setFormatos(true)
                    }}
                  >
                    <FilePlus2 />
                    Documento en blanco
                  </button>
                  <button onClick={() => requestOpen('demo')}>
                    <BookOpen />
                    Abrir ejemplo
                  </button>
                  <button onClick={() => requestOpen('structure')}>
                    <PanelsTopLeft />
                    Ejemplo de estructura
                  </button>
                  <hr />
                  <button onClick={() => download(true)}>
                    <Save />
                    Guardar proyecto
                    <kbd aria-hidden="true">Ctrl+Mayús+S</kbd>
                  </button>
                  <button
                    onClick={() => {
                      setModal('help')
                      setMenu('')
                    }}
                  >
                    <HelpCircle />
                    Ayuda y atajos
                  </button>
                  <button
                    onClick={() => {
                      setGuia(true)
                      setMenu('')
                    }}
                  >
                    <Compass />
                    Ver guía
                  </button>
                  <button
                    onClick={() => {
                      setSoporte(true)
                      setMenu('')
                    }}
                  >
                    <Headset />
                    Soporte
                  </button>
                  <button
                    onClick={() => {
                      setPlanes(true)
                      setMenu('')
                    }}
                  >
                    <Crown />
                    Planes
                  </button>
                </div>
              )}
            </div>
            <NubeAuto
              de={autoguardado}
              protegido={dirty && !!doc.protected}
              avisar={notify}
              reintentar={autoguardado.guardarYa}
            />
            <div className="grow" />
            {!SIN_IA && (
              <button
                className="aiLaunch"
                aria-pressed={studio}
                title="Max AI"
                onClick={() => openStudio(!studio)}
              >
                <MaxCara />
                <span>Max AI</span>
              </button>
            )}
            <button
              className={'preview ' + (preview ? 'selectedTool' : '')}
              title="Vista previa (P)"
              onClick={() => tool(preview ? 'edit' : 'preview')}
            >
              {preview ? (
                <>
                  <ArrowLeft />
                  <span>Volver a editar</span>
                </>
              ) : (
                <>
                  <Eye />
                  <span>Vista previa</span>
                </>
              )}
            </button>
            <button
              className="outline open"
              title="Abrir PDF o proyecto (Ctrl+O)"
              onClick={() => file.current?.click()}
            >
              <FolderOpen />
              <span>Abrir PDF</span>
            </button>
            <div className="popover export">
              <button className="primary" title="Exportar PDF (Ctrl+S)" onClick={() => download()}>
                <Download />
                <span>Exportar PDF</span>
              </button>
              <button className="primary" title="Otras opciones de guardado" onClick={() => toggle('save')}>
                <ChevronDown />
              </button>
              {menu === 'save' && (
                <div className="menu end">
                  <button onClick={() => download()}>
                    <FileDown />
                    Descargar PDF
                    <kbd aria-hidden="true">Ctrl+S</kbd>
                  </button>
                  <hr />
                  <button onClick={() => chooseFormat('png')}>
                    <ImageIcon />
                    Imágenes PNG o JPG
                  </button>
                  <button onClick={() => chooseFormat('docx')}>
                    <FileType />
                    Word (.docx)
                  </button>
                  <button onClick={() => chooseFormat('xlsx')}>
                    <SheetIcon />
                    Excel (.xlsx)
                  </button>
                  <button onClick={() => chooseFormat('txt')}>
                    <FileText />
                    Texto (.txt)
                  </button>
                  <hr />
                  <button onClick={() => download(true)}>
                    <Save />
                    Guardar proyecto editable
                    <kbd aria-hidden="true">Ctrl+Mayús+S</kbd>
                  </button>
                </div>
              )}
            </div>
          </header>
          <nav>
            <div className="history">
              {(!left || mobile) && (
                <button
                  title="Mostrar páginas"
                  onClick={() => {
                    setLeft(!left)
                    if (mobile) setStudio(false)
                    if (mobile) setRight(false)
                  }}
                >
                  <PanelLeftOpen />
                </button>
              )}
              <button
                title="Deshacer (Ctrl+Z)"
                disabled={preview || !undo.current.length}
                onClick={() => back()}
              >
                <Undo2 />
              </button>
              <button
                title="Rehacer (Ctrl+Y)"
                disabled={preview || !redo.current.length}
                onClick={() => back(true)}
              >
                <Redo2 />
              </button>
            </div>
            {!preview ? (
              <div className="tools">
                <div className="isla">
                  <button
                    title="Mover por el documento sin cambiar nada (H)"
                    className={mode === 'hand' ? 'selectedTool' : ''}
                    onClick={() => tool('hand')}
                  >
                    <Hand />
                    <span>Mano</span>
                  </button>
                  <button
                    title="Editar texto (V)"
                    className={mode === 'edit' && !find ? 'selectedTool' : ''}
                    onClick={() => tool('edit')}
                  >
                    <TextCursorInput />
                    <span>Editar texto</span>
                  </button>
                  <button
                    title="Añadir texto (T)"
                    className={mode === 'text' ? 'selectedTool' : ''}
                    onClick={() => tool('text')}
                  >
                    <Type />
                    <span>Añadir texto</span>
                  </button>
                  <button title="Insertar imagen (I)" onClick={() => elegirFoto()}>
                    <ImageIcon />
                    <span>Imagen</span>
                  </button>
                  <button
                    title="Firma y sellos (F)"
                    onClick={firmar}
                  >
                    <SignatureIcon />
                    <span>Firma</span>
                  </button>
                  <button
                    title="Resaltar (R)"
                    className={mode === 'mark' ? 'selectedTool' : ''}
                    onClick={() => tool('mark')}
                  >
                    <Highlighter />
                    <span>Resaltar</span>
                  </button>
                  <button
                    title="Dibujar flechas, figuras y marcas (L)"
                    className={mode === 'draw' ? 'selectedTool' : ''}
                    onClick={() => tool('draw')}
                  >
                    <Pencil />
                    <span>Dibujar</span>
                  </button>
                  <button
                    title="Añadir nota (N)"
                    className={mode === 'note' ? 'selectedTool' : ''}
                    onClick={() => tool('note')}
                  >
                    <StickyNote />
                    <span>Nota</span>
                  </button>
                </div>
                <div className="isla">
                  <button title="Reconocimiento de texto en escaneos (O)" onClick={askOcr}>
                    <ScanText />
                    <span>OCR</span>
                  </button>
                  <button
                    title="Buscar y reemplazar (Ctrl+F)"
                    className={find ? 'selectedTool' : ''}
                    onClick={search}
                  >
                    <Search />
                    <span>Buscar</span>
                  </button>
                  <button
                    title="Estructura, tablas y formularios (E)"
                    className="structureLaunch"
                    onClick={() => ordenar()}
                  >
                    <PanelsTopLeft />
                    <span>Estructura</span>
                  </button>
                  <div className="popover toolsPop">
                    <button
                      title="Herramientas PDF (M)"
                      className="toolsLaunch"
                      aria-expanded={menu === 'tools'}
                      aria-controls="documentToolbar"
                      onClick={() => {
                        setEditing(false)
                        toggle('tools')
                      }}
                    >
                      <LayoutGrid />
                      <span>Herramientas</span>
                      <ChevronDown className="toolsCaret" />
                    </button>
                    {menu === 'tools' && (
                      <ToolMenu
                        pick={(action) => {
                          setMenu('')
                          setEditing(false)
                          setToast(undefined)
                          if (action === 'redact') setRedact(true)
                          else if (action === 'batch') setLote(true)
                          else if (action === 'flow') setFlujos(true)
                          else if (action === 'qr') abrirQr()
                          else setTools(action)
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="tools previewMode">
                <Eye />
                Vista previa del PDF
                <button title="Ver como libro (B)" onClick={abrirLibro}>
                  <BookOpen />
                  <span>Ver como libro</span>
                </button>
              </div>
            )}
            <div className="zoom">
              <button title="Alejar (Ctrl y −)" onClick={() => setPercent(Math.round(percent) - 10)}>
                <Minus />
              </button>
              <div className="popover">
                <button title="Nivel de zoom" onClick={() => toggle('zoom')}>
                  {Math.round(percent)}% <ChevronDown />
                </button>
                {menu === 'zoom' && (
                  <div className="menu end">
                    <button
                      onClick={() => {
                        setZoom('width')
                        setMenu('')
                      }}
                    >
                      Ajustar al ancho
                    </button>
                    <button
                      onClick={() => {
                        setZoom('page')
                        setMenu('')
                      }}
                    >
                      Página completa
                    </button>
                    {[50, 75, 100, 125, 150, 200, 300].map((v) => (
                      <button key={v} onClick={() => setPercent(v)}>
                        {v}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button title="Acercar (Ctrl y +)" onClick={() => setPercent(Math.round(percent) + 10)}>
                <Plus />
              </button>
              <i className="separator" />
              <button title="Ajustar página" onClick={() => setZoom(zoom === 'page' ? 'auto' : 'page')}>
                <Maximize />
              </button>
              {!preview && (!right || mobile) && (
                <button
                  title="Mostrar propiedades"
                  onClick={() => {
                    setStudio(false)
                    setRight(!right)
                    if (mobile) setLeft(false)
                  }}
                >
                  <PanelRightOpen />
                </button>
              )}
            </div>
          </nav>
          <main>
            {left && (
              <aside className="pages">
                <div className="sideTitle">
                  Páginas<span className="badge">{pages.length}</span>
                  <button className="verLibro" title="Ver como libro (B)" onClick={abrirLibro}>
                    <BookOpen />
                  </button>
                  <button title="Ocultar páginas" onClick={() => setLeft(false)}>
                    <PanelLeftClose />
                  </button>
                </div>
                <div className="pageList">
                  {pages.map((page, j) => (
                    <div
                      key={page.uid}
                      className={'pageItem' + (j === i ? ' current' : '')}
                      draggable={!preview}
                      onDragStart={() => (dragPage.current = j)}
                      onDragEnd={() => (dragPage.current = -1)}
                      onDragOver={(e) => {
                        if (dragPage.current >= 0) e.preventDefault()
                      }}
                      onDrop={(e) => {
                        if (dragPage.current >= 0) {
                          e.preventDefault()
                          arrange('move', dragPage.current, j)
                          dragPage.current = -1
                        }
                      }}
                    >
                      <button className="pageLink" title={'Página ' + (j + 1)} onClick={() => go(j)}>
                        {/* Entre un trazo y otro no se repinta, para que el lápiz no dé tirones */}
                        <Thumb p={page} session={doc.key} espera={mode === 'draw' ? 1200 : undefined} />
                        <span>{j + 1}</span>
                      </button>
                      {!preview && (
                        <div className="popover pageMore">
                          <button title={'Opciones página ' + (j + 1)} onClick={() => toggle('page' + j)}>
                            <Ellipsis />
                          </button>
                          {menu === 'page' + j && (
                            <div className={'menu ' + (j === pages.length - 1 && j > 1 ? 'above' : '')}>
                              <button disabled={!j} onClick={() => arrange('move', j, j - 1)}>
                                <ArrowUp />
                                Subir
                              </button>
                              <button
                                disabled={j === pages.length - 1}
                                onClick={() => arrange('move', j, j + 1)}
                              >
                                <ArrowDown />
                                Bajar
                              </button>
                              <button onClick={() => arrange('copy', j)}>
                                <Copy />
                                Duplicar
                              </button>
                              <button
                                className="danger"
                                disabled={pages.length < 2}
                                onClick={() => arrange('remove', j)}
                              >
                                <Trash2 />
                                Eliminar
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {!preview && (
                  <div className="addPage">
                    <button className="outline" onClick={() => arrange('add')}>
                      <Plus />
                      Añadir página
                    </button>
                  </div>
                )}
              </aside>
            )}
            <div className="center">
              {find && (
                <div className="findBar">
                  <div>
                    <Search />
                    <input
                      autoFocus
                      aria-label="Buscar texto"
                      placeholder="Buscar texto"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') jump(current + (e.shiftKey ? -1 : 1))
                      }}
                    />
                    <button
                      title="Distinguir mayúsculas"
                      aria-pressed={matchCase}
                      onClick={() => setMatchCase(!matchCase)}
                    >
                      Aa
                    </button>
                    <small>
                      {results.length ? Math.min(current + 1, results.length) : 0} de {results.length}
                    </small>
                    <button title="Anterior" onClick={() => jump(current - 1)}>
                      <ChevronUp />
                    </button>
                    <button title="Siguiente" onClick={() => jump(current + 1)}>
                      <ChevronDown />
                    </button>
                    <button title="Cerrar búsqueda" onClick={() => setFind(false)}>
                      <X />
                    </button>
                  </div>
                  <div>
                    <Replace />
                    <input
                      placeholder="Reemplazar por"
                      value={replace}
                      onChange={(e) => setReplace(e.target.value)}
                    />
                    <button disabled={!results.length} onClick={() => substitute()}>
                      Reemplazar
                    </button>
                    <button disabled={!results.length} onClick={() => substitute(true)}>
                      Todos
                    </button>
                  </div>
                </div>
              )}
              <div
                className="surface"
                ref={surface}
                onMouseDown={(e) => {
                  if (e.target === e.currentTarget || (e.target as HTMLElement).className === 'rollo') select()
                }}
                // Con el dedo desplaza el navegador; la mano añade el arrastre con ratón.
                onPointerDown={(e) => {
                  if (mode !== 'hand' || e.pointerType !== 'mouse' || e.button !== 0) return
                  e.preventDefault()
                  e.currentTarget.setPointerCapture(e.pointerId)
                }}
                onPointerMove={(e) => {
                  if (mode === 'hand' && e.currentTarget.hasPointerCapture(e.pointerId))
                    e.currentTarget.scrollBy(-e.movementX, -e.movementY)
                }}
              >
                <Rollo
                  ref={rollo}
                  pages={pages}
                  i={i}
                  session={doc.key}
                  mode={mode}
                  escalaDe={escalaDe}
                  salto={salto}
                  ocupada={editing || recorte || !!b || varios.length > 0}
                  quieta={ventana}
                  activar={activar}
                  pasando={(n) => {
                    const campo = numero.current
                    if (campo && campo !== document.activeElement) campo.value = String(n + 1)
                  }}
                >
                  <Canvas
                    key={p.uid}
                    p={p}
                    session={doc.key}
                    scale={scale}
                    selected={selected}
                    editing={editing}
                    select={select}
                    mode={mode}
                    change={change}
                    add={add}
                    matches={results.filter((hit) => hit.idx === i).map((hit) => hit.block.id)}
                    recorte={recorte}
                    recortando={(si) => (si && foto?.qr !== undefined ? abrirQr(foto) : setCorte(si ? selected : undefined))}
                    pluma={pluma}
                    dibujar={dibujar}
                    grupo={varios.map((o) => o.id)}
                    elegir={elegir}
                    moverVarios={moverVarios}
                  />
                </Rollo>
              </div>
              {foto && !studio && (recorte || mobile || !right) && (
                <BarraImagen
                  key={foto.id}
                  p={p}
                  b={foto}
                  recorte={recorte}
                  serie={serie}
                  hacer={ajustarImagen}
                  change={change}
                />
              )}
              {mode === 'draw' && !studio && (
                <BarraDibujo pluma={pluma} cambiar={(delta) => setPluma({ ...pluma, ...delta })} />
              )}
              {figura && !studio && (mobile || !right) && (
                <BarraFigura key={figura.id} b={figura} change={change} duplicar={duplicate} borrar={remove} />
              )}
              {varios.length > 0 && !studio && (mobile || !right) && <BarraVarios {...opcionesVarios} />}
            </div>
            <Assistant
              key={workspace.current}
              visible={studio && !preview}
              session={doc.key}
              pages={pages}
              i={i}
              b={b}
              fragment={fragment ? [range.start, range.end] : undefined}
              close={() => openStudio(false)}
              go={(n) => {
                go(n)
                if (mobile) setStudio(false)
              }}
              insert={insertResponse}
              replace={acceptSuggestion}
              notify={notify}
              diff={comparison}
              crear={HAY_CREA ? () => setCrea(true) : undefined}
              manos={conManos}
              deshacer={() => back()}
            />
            {right && !preview && !studio && (
              <Inspector
                p={p}
                b={b}
                varios={opcionesVarios}
                recorte={recorte}
                serie={serie}
                ajustarImagen={ajustarImagen}
                fonts={doc.fonts}
                selectImage={(id) => {
                  if (!p.ocr) return select(id)
                  modify(
                    {
                      ...p,
                      recognized: undefined,
                      ocr: undefined,
                      ocrMode: undefined,
                      blocks: p.blocks.filter((item) => !item.ocr),
                    },
                    id,
                  )
                  notify('OCR desactivado en esta página')
                }}
                close={() => setRight(false)}
                change={change}
                split={split}
                fragment={fragment}
                duplicate={duplicate}
                remove={remove}
                add={() => tool('text')}
                ocr={askOcr}
                edit={() => select(b?.id, true)}
                editarTabla={() => ordenar('tables')}
                reset={reset}
              />
            )}
          </main>
          <footer>
            <div className="pager">
              <button title="Página anterior" disabled={!i} onClick={() => go(i - 1)}>
                <ChevronLeft />
              </button>
              <span>Página</span>
              <input
                ref={numero}
                aria-label="Número de página"
                key={i}
                defaultValue={i + 1}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => {
                  go(clamp(Math.round(+e.target.value || i + 1), 1, pages.length) - 1)
                  e.target.value = String(i + 1)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
              de {pages.length}
              <button title="Página siguiente" disabled={i === pages.length - 1} onClick={() => go(i + 1)}>
                <ChevronRight />
              </button>
            </div>
            <span className="hint">
              {preview
                ? 'Vista previa de la copia final'
                : mode === 'hand'
                  ? 'Arrastra para moverte por el documento'
                  : mode === 'text'
                  ? 'Haz clic o arrastra para crear un cuadro de texto'
                  : mode === 'mark'
                    ? 'Arrastra sobre la zona que quieres resaltar'
                    : mode === 'draw'
                    ? seguida(pluma.figura) && pluma.figura !== 'lapiz'
                      ? 'Haz clic en cada casilla · Esc para terminar'
                      : pluma.figura === 'lapiz'
                        ? 'Dibuja sobre la hoja · Esc para terminar'
                        : 'Arrastra para dibujar · Con Mayús sale recta o pareja'
                    : varios.length
                    ? 'Arrastra uno y se mueven todos'
                    : mode === 'note'
                    ? 'Haz clic donde quieres pegar la nota'
                    : editing
                      ? 'Esc para terminar de editar'
                      : b
                        ? 'Arrastra para mover · Usa los controles para cambiar el tamaño'
                        : 'Haz clic en el texto que quieres editar'}
            </span>
            <div className="local">
              <button
                className="privado"
                title={'Procesamiento local seguro: ' + PRIVACIDAD.toLowerCase()}
                onClick={() => notify(PRIVACIDAD, true)}
              >
                <ShieldCheck />
                <span>Procesamiento local seguro</span>
              </button>
              <i className="separator" />
              <button
                className={'cupo' + (restantes || plus ? '' : ' agotado')}
                title={plus ? 'Tu plan Plus' : 'Ver planes'}
                onClick={() => setPlanes(true)}
              >
                <InsigniaPro texto={plus ? 'PLUS' : 'PRO'} />
                {!restantes && !plus && <span>Con marca de agua</span>}
              </button>
              <ThemeToggle />
              <button title="Soporte" aria-label="Soporte" onClick={() => setSoporte(true)}>
                <Headset />
              </button>
              <button title="Ayuda y atajos" onClick={() => setModal('help')}>
                <HelpCircle />
              </button>
            </div>
          </footer>
        </>
      )}
      <Salida activo={!!(tools && doc)}>
        {tools && doc && (
          <Toolbox
            action={tools}
            commit={(next, index, info) => commitRevision(next, { pages: next.pages, i: index }, info)}
            doc={doc}
            pages={pages}
            current={i}
            close={() => setTools(undefined)}
            go={go}
            discuss={(text) => {
              setTools(undefined)
              setComparison({ text })
              openStudio(true)
            }}
          />
        )}
      </Salida>
      <Salida activo={!!(libro && doc)}>
        {libro && doc && (
          <Suspense fallback={null}>
            <Libro
              nombre={doc.name}
              pages={pages}
              session={doc.key}
              inicio={i}
              cerrar={(hoja) => {
                setLibro(false)
                if (hoja !== i) go(hoja)
              }}
            />
          </Suspense>
        )}
      </Salida>
      <Salida activo={!!(lote && doc)}>
        {lote && doc && <Lote doc={doc} pages={pages} current={i} close={() => setLote(false)} />}
      </Salida>
      <Salida activo={!!(flujos && doc)}>
        {flujos && doc && <Flujos doc={doc} pages={pages} close={() => setFlujos(false)} />}
      </Salida>
      <Salida activo={crea}>
        {crea && (
          <Suspense fallback={<div className="shade" />}>
            <MaxCrea
              close={() => setCrea(false)}
              abrir={(pdf) => {
                setCrea(false)
                requestOpen(pdf)
              }}
              material={
                doc && pages.some((s) => s.blocks.some((o) => o.kind === 'text' && o.text.trim()))
                  ? () => contextOf(chunks(pages, [...pages.keys()]), 78000).context
                  : undefined
              }
            />
          </Suspense>
        )}
      </Salida>
      {manos && (
        <Suspense fallback={null}>
          <MaxEnPdf
            acciones={manos.acciones}
            pages={pages}
            // Todo lo que hace Max se deshace de una vez
            poner={(hojas, n) => {
              apply({ pages: hojas, i: n }, 'max')
              group.current.time = Infinity
            }}
            ver={(n) => setState((prev) => ({ ...prev, i: n, selected: undefined }))}
            terminar={(hecho) => {
              const ultima = hecho.hechas.at(-1)
              select(ultima?.hace === 'busca' ? ultima.id : undefined)
              setManos(undefined)
              if (mobile) notify(hecho.texto, true)
              manos.listo(hecho)
            }}
          />
        </Suspense>
      )}
      <Salida activo={!!(redact && doc)}>
        {redact && doc && (
          <Censura
            doc={doc}
            pages={pages}
            current={i}
            commit={(next, index, info) => {
              setRedact(false)
              commitRevision(next, { pages: next.pages, i: index }, info)
            }}
            close={() => setRedact(false)}
          />
        )}
      </Salida>
      <Salida activo={!!(sign && doc && p)}>
        {sign && doc && p && (
          <Firma
            colocar={async (png, share) => {
              await place(png, share)
              notify('Arrástralo hasta su lugar')
            }}
            close={() => setSign(false)}
          />
        )}
      </Salida>
      <Salida activo={!!qr}>
        {qr && doc && p && <CodigoQR inicial={qr.texto} colocar={colocarQr} close={() => setQr(undefined)} />}
      </Salida>
      <Salida activo={!!(structure && doc)}>
        {structure && doc && (
          <Structure
            inicio={structure === true ? undefined : structure}
            pages={pages}
            index={i}
            doc={doc}
            close={() => setStructure(false)}
            onApply={(next, n, info) => {
              apply({ pages: next, i: n })
              setStructure(false)
              setStudio(false)
              setEditing(false)
              setMode('edit')
              setFind(false)
              notify(info, true)
            }}
            scan={(n) => {
              setStructure(false)
              go(n)
              setWholeScan(false)
              setModal('ocr')
            }}
          />
        )}
      </Salida>
      {guia && doc && !busy && !modal && <Guia close={() => setGuia(false)} />}
      <Salida activo={planes}>{
        planes && (
          <Planes
            aviso={avisoPlan}
            close={() => {
              setPlanes(false)
              setAvisoPlan(undefined)
            }}
          />
        )
      }</Salida>
      <Salida activo={formatos}>
        {formatos && (
          <Elegir
            close={() => setFormatos(false)}
            escribir={(formato) => {
              setFormatos(false)
              if (doc) irAlInicio({ formato })
              else empezarAEscribir({ formato })
            }}
            lienzo={() => {
              setFormatos(false)
              setAtajo(undefined)
              requestOpen('blank')
            }}
          />
        )}
      </Salida>
      <Salida activo={soporte}>
        {soporte && <Soporte close={() => setSoporte(false)} documento={doc?.name} hacer={abrirDesdeSoporte} />}
      </Salida>
      <Salida activo={!!busy}>
        {busy && (
          <div className="shade busy">
            <div>
              <LoaderCircle className="spin" />
              {busy}
            </div>
          </div>
        )}
      </Salida>
      {dragging && (
        <div className="shade drop">
          <div>
            <FolderOpen />
            Suelta tu PDF o proyecto aquí
          </div>
        </div>
      )}
      <Salida activo={!!toast}>
        {toast && (
          <div role="status" className="toast">
            {toast.hecho && <Check />}
            {toast.texto}
          </div>
        )}
      </Salida>
      <Salida activo={!!modal}>
        {modal &&
          dialog(
            <>
              {modal === 'help' && escrito && (
                <>
                  <ListaAtajos escribir />
                  <PieAyuda cerrar={() => setModal(undefined)} />
                </>
              )}
              {modal === 'help' && !escrito && (
                <>
                  <ListaAtajos />
                  <p>
                    Haz clic sobre el texto para escribir. Pulsa Esc para salir del cuadro y arrástralo para
                    moverlo. Los controles laterales cambian el ancho y las esquinas ajustan el tamaño de
                    letra
                  </p>
                  <p>
                    El formato se aplica al cuadro completo. Para dar otro estilo a una palabra, selecciónala
                    y pulsa <b>Separar selección en otro cuadro</b>. Usa <b>Unir líneas</b> para redistribuir
                    el párrafo al cambiar su ancho
                  </p>
                  <p>
                    En <b>Estructura</b> subes o bajas párrafos, creas tablas con bordes y pones campos para rellenar.
                    Abre <b>Ejemplo de estructura</b> desde el menú del archivo. En la cuarta página, prueba{' '}
                    <b>OCR</b> para cambiar el título de la foto
                  </p>
                  <p>
                    Exporta una copia PDF o guarda un proyecto con el original y tus cambios para retomarlo
                    con <b>Abrir PDF</b>. El proyecto incluye contenido previo a la edición. No lo uses para
                    ocultar datos sensibles
                  </p>
                  <PieAyuda cerrar={() => setModal(undefined)} />
                </>
              )}
              {(modal === 'rename' || modal === 'password') && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (modal === 'rename' && doc) {
                      const name = basename(input.trim().replace(/[\\/:*?"<>|]/g, '-')) + '.pdf'
                      setDoc({ ...doc, name })
                      document.title = name + ' · ' + NOMBRE
                      setModal(undefined)
                    } else load(source.current, input)
                  }}
                >
                  {modal === 'password' && <p>{error}</p>}
                  <input
                    autoFocus
                    className="field"
                    aria-label={labels[modal]}
                    type={modal === 'password' ? 'password' : 'text'}
                    value={input}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setInput(e.target.value)}
                  />
                  <div className="buttons">
                    {cancel}
                    <button disabled={!input.trim()} className="primary">
                      {modal === 'password' ? 'Abrir PDF' : 'Aplicar'}
                    </button>
                  </div>
                </form>
              )}
              {modal === 'convert' && (
                <form
                  className="formatDialog"
                  onSubmit={(e) => {
                    e.preventDefault()
                    convert()
                  }}
                >
                  <label>
                    Formato
                    <select
                      className="field"
                      aria-label="Formato de exportación"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as ExportKind)}
                    >
                      {Object.entries(exportFormats).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Páginas
                    <select
                      className="field"
                      aria-label="Páginas para exportar"
                      value={exportScope}
                      onChange={(e) => {
                        setError('')
                        setExportScope(e.target.value)
                      }}
                    >
                      <option value="all">Todo el documento ({pages.length})</option>
                      <option value="current">Página actual ({i + 1})</option>
                      <option value="custom">Páginas específicas</option>
                    </select>
                  </label>
                  {exportScope === 'custom' && (
                    <label>
                      Números o intervalos
                      <input
                        autoFocus
                        className="field"
                        placeholder="Ej. 1-3, 5"
                        value={exportRange}
                        onChange={(e) => {
                          setError('')
                          setExportRange(e.target.value)
                        }}
                      />
                    </label>
                  )}
                  {format === 'docx' && (
                    <label>
                      Contenido de Word
                      <select
                        className="field"
                        aria-label="Contenido de Word"
                        value={wordView}
                        onChange={(e) => setWordView(e.target.value)}
                      >
                        <option value="editable">Texto y tablas editables</option>
                        <option value="layout">Conservar diseño de cada página</option>
                      </select>
                    </label>
                  )}
                  {toImage && (
                    <label>
                      Resolución
                      <select
                        className="field"
                        aria-label="Resolución"
                        value={dpi}
                        onChange={(e) => setDpi(Number(e.target.value))}
                      >
                        {[96, 150, 300].map((n) => (
                          <option value={n} key={n}>
                            {n} ppp
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <p>
                    {toImage
                      ? 'Cada página se guarda como imagen. Cuando hay varias, se agrupan en un ZIP'
                      : format === 'docx'
                        ? wordView === 'layout'
                          ? 'Cada página se inserta como imagen completa. El texto queda dentro de la imagen'
                          : 'Word reorganiza el texto, las tablas y las imágenes. La distribución puede variar'
                        : format === 'xlsx'
                          ? 'Cada hoja incluye el texto, las tablas detectadas en celdas y una vista de la página completa'
                          : 'Texto en UTF-8 con las columnas de las tablas separadas por tabulaciones'}
                  </p>
                  {!toImage &&
                    !(format === 'docx' && wordView === 'layout') &&
                    pages.some(
                      (page) => !page.ocr && (page.hasImages || hasNewImage(page) || scanCandidate(page)),
                    ) && (
                      <p>
                        Se usará OCR local en los escaneos. Puede tardar. Revisa las palabras reconocidas
                      </p>
                    )}
                  {doc?.protected && <p>Este formato se guarda sin la contraseña del PDF</p>}
                  {error && (
                    <div className="error2" role="alert">
                      {error}
                    </div>
                  )}
                  <div className="buttons">
                    {cancel}
                    <button className="primary" type="submit">
                      <Download />
                      Exportar
                    </button>
                  </div>
                </form>
              )}
              {modal === 'ocr' && (
                <>
                  <p>
                    El reconocimiento se realiza en este equipo. Revisa las palabras detectadas antes de
                    editar.
                    {wholeScan && !scanCandidate(p) && ' Se omitirá la página actual'}
                    {' Ajusta las imágenes antes de corregir el texto reconocido'}
                  </p>
                  <select
                    className="field scanScope"
                    aria-label="Páginas para OCR"
                    value={wholeScan ? 'all' : 'page'}
                    onChange={(e) => setWholeScan(e.target.value === 'all')}
                  >
                    {scanCandidate(p) && !mixedScan && <option value="page">Página actual · {i + 1}</option>}
                    {mixedScan && <option value="page">Imágenes de la página {i + 1}</option>}
                    {!!scans && <option value="all">Todas las páginas escaneadas ({scans})</option>}
                  </select>
                  <select className="field" value={lang} onChange={(e) => setLang(e.target.value)}>
                    <option value="spa+eng">Español e inglés</option>
                    <option value="spa">Español</option>
                    <option value="eng">Inglés</option>
                  </select>
                  <p>Fondo del escaneo</p>
                  <select
                    className="field"
                    aria-label="Fondo del escaneo"
                    value={scanMode}
                    onChange={(e) => setScanMode(e.target.value)}
                  >
                    <option value="auto">Detección automática</option>
                    <option value="foto">Fotografía o textura</option>
                    <option value="papel">Papel o degradado</option>
                  </select>
                  <p>
                    Al editar una línea se reconstruye el fondo de forma aproximada. La imagen original sigue
                    siendo recuperable
                  </p>
                  <div className="buttons">
                    {cancel}
                    <button className="primary" onClick={recognize}>
                      Reconocer texto
                    </button>
                  </div>
                </>
              )}
              {modal === 'discard' && (
                <>
                  <p>
                    Hay cambios sin guardar. Si continúas, se descartarán.{' '}
                    {doc?.protected
                      ? 'Para conservarlos, pulsa Cancelar y exporta una copia del PDF protegido'
                      : 'Guarda un proyecto si quieres continuar después'}
                  </p>
                  <div className="buttons">
                    {cancel}
                    <button onClick={continuar}>
                      {volver.current ? 'Descartar y salir' : 'Descartar y abrir'}
                    </button>
                    {!doc?.protected && (
                      <button className="primary" onClick={() => download(true)}>
                        Guardar proyecto
                      </button>
                    )}
                  </div>
                </>
              )}
              {(modal === 'warning' || modal === 'error') && (
                <>
                  <p>{error}</p>
                  <div className="buttons">
                    {modal === 'warning' ? (
                      <>
                        {cancel}
                        <button className="primary" onClick={() => download(false, true)}>
                          Exportar de todos modos
                        </button>
                      </>
                    ) : (
                      <button className="primary" onClick={() => setModal(undefined)}>
                        Entendido
                      </button>
                    )}
                  </div>
                </>
              )}
            </>,
          )}
      </Salida>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
