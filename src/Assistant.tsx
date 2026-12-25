import { useEffect, useRef, useState, useMemo, type CSSProperties } from 'react'
import { MaxCara } from './Max'
import { charlaDe, MaxCharla, reversible, revertida, type Charla } from './MaxCharla'
import { MaxEscena } from './MaxEscena'
import { MaxPronto } from './MaxPronto'
import type { Hecho } from './MaxManos'
import type { Accion } from './ordenes'
import './max.css'
import './maxChat.css'
import {
  X,
  Settings2,
  RefreshCw,
  ChevronDown,
  ChevronLeft,
  ArrowUp,
  Cloud,
  Monitor,
  MousePointer2,
  FileText,
  Languages,
  SpellCheck,
  Minimize2,
  ScanSearch,
  ListChecks,
  PencilLine,
  MessageCircle,
  TableProperties,
  Clipboard,
  FilePlus2,
  Replace,
  FileDiff,
  ExternalLink,
  ShieldCheck,
  Square,
  Eye,
  History,
  Trash2,
  ArrowRight,
} from 'lucide-react'
import { api, fitSuggestion, type Sheet, type Block } from './model'
import {
  chunks,
  contextOf,
  pageRange,
  replacedText,
  changedNumbers,
  type Segment,
  type Target,
} from './assistantText'

type Provider = {
  id: string
  name: string
  models: { id: string; cloud: boolean }[]
  configured: boolean
  env: string
}
type Catalog = { providers: Provider[]; ollamaError?: string; embeddings: string[] }
const actions = [
  ['ask', 'Preguntar', MessageCircle, '¿Qué quieres saber del documento?'],
  ['summarize', 'Resumir', FileText, 'Ej. Resume en cinco puntos principales'],
  ['rewrite', 'Reescribir', PencilLine, 'Ej. Usa un tono formal y directo'],
  ['proofread', 'Corregir', SpellCheck, 'Ej. Corrige ortografía y puntuación'],
  ['translate', 'Traducir', Languages, 'Indicaciones de traducción (opcional)'],
  ['shorten', 'Abreviar', Minimize2, 'Ej. Conserva los datos y reduce a la mitad'],
  ['extract', 'Extraer datos', TableProperties, 'Ej. Extrae fechas, importes y responsables'],
  ['review', 'Revisar', ListChecks, 'Ej. Busca inconsistencias en cifras y fechas'],
  ['semantic', 'Buscar por significado', ScanSearch, 'Ej. ¿Dónde se habla de materiales sostenibles?'],
  ['compare', 'Analizar cambios', FileDiff, 'Ej. ¿Qué diferencias modifican el alcance?'],
] as const
type Task = (typeof actions)[number][0]
/** Lo que más se pide en cada acción: un toque y listo. */
const frecuentes: Partial<Record<Task, string[]>> = {
  ask: ['¿De qué trata?', '¿Qué fechas hay?'],
  summarize: ['En cinco puntos', 'En un párrafo'],
  rewrite: ['Más formal', 'Más claro', 'Más amable'],
  shorten: ['A la mitad', 'En dos oraciones'],
  extract: ['Fechas y montos', 'Nombres y cargos'],
  review: ['Cifras que no cuadran', 'Datos que faltan'],
}
/** Trabajan sobre un cuadro o una página; las demás, sobre todo el documento. */
const ESCRIBEN: Task[] = ['rewrite', 'proofread', 'translate', 'shorten']
type Scope = 'document' | 'page' | 'block' | 'range' | 'hits' | 'compare'
type Result = {
  pageIds: string[]
  text: string
  question: string
  title: string
  model: string
  target?: Target
  pages: number[]
  partial: boolean
}
type Props = {
  visible: boolean
  session: string
  pages: Sheet[]
  i: number
  b?: Block
  fragment?: [number, number]
  close: () => void
  go: (n: number) => void
  insert: (text: string, title: string) => void
  replace: (target: Target, text: string, size?: number) => void
  diff?: { text: string }
  notify: (s: string, hecho?: boolean) => void
  /** Abre «Crear con Max»; sin definir mientras no esté activo. */
  crear?: () => void
  /** Max hace estos cambios en el documento, con su cursor */
  manos: (acciones: Accion[]) => Promise<Hecho>
  deshacer: () => void
}
type Pending = {
  ollamaHost?: string
  searchParts?: Segment[]
  cloud: boolean
  pageIds: string[]
  provider: string
  model: string
  task: Task
  instruction: string
  context: string
  pages: number[]
  partial: boolean
  target?: Target
  title: string
}
import { IA_PRONTO, WEB } from './producto'
const android = import.meta.env.MODE === 'android'
const msg = (e: unknown) => (e as Error).message
const names: Record<string, string> = {
  anthropic: 'Claude · Anthropic',
  gemini: 'Google Gemini',
  ollama: 'Ollama',
  openai: 'OpenAI',
  openrouter: 'OpenRouter',
  willay: 'Max AI',
  deepseek: 'DeepSeek',
}
export function Assistant({
  visible,
  session,
  pages,
  i,
  b,
  fragment,
  close,
  go,
  insert,
  replace,
  diff,
  notify,
  crear,
  manos,
  deshacer,
}: Props) {
  const [catalog, setCatalog] = useState<Catalog>(),
    [loading, setLoading] = useState(false)
  const [hostInput, setHostInput] = useState('')
  const ollamaHost = android ? hostInput.trim() || '127.0.0.1' : undefined
  const lan = !!ollamaHost && ollamaHost !== '127.0.0.1' && ollamaHost !== 'localhost'
  const [provider, setProvider] = useState(WEB ? 'willay' : 'ollama'),
    [models, setModels] = useState<Record<string, string>>({})
  const [keys, setKeys] = useState<Record<string, string>>({}),
    [embedding, setEmbedding] = useState('')
  const [settings, setSettings] = useState(false),
    [task, setTask] = useState<Task>('ask')
  const [scope, setScope] = useState<Scope>('document'),
    [range, setRange] = useState(''),
    [language, setLanguage] = useState('Inglés')
  const [prompt, setPrompt] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<Result[]>([]),
    [historyView, setHistoryView] = useState(false)
  const [result, setResult] = useState<Result>(),
    [hits, setHits] = useState<Segment[]>([])
  const [pending, setPending] = useState<Pending>(),
    [showText, setShowText] = useState(false)
  const [editingResponse, setEditingResponse] = useState(false)
  const [fitText, setFitText] = useState(false)
  /** Ya revisó un envío y pidió no volver a preguntar mientras el documento siga abierto */
  const [confia, setConfia] = useState(false),
    [quedan, setQuedan] = useState<number>()
  /** Un cambio que Max hizo él mismo en la hoja, sin consultar a la IA */
  const [charla, setCharla] = useState<Charla>()
  /** «Editar por ti»: Max hace los cambios con su cursor. Guarda lo que sugiere para este documento */
  const [edita, setEdita] = useState<string[]>()
  useEffect(() => setFitText(false), [result])
  const abort = useRef<AbortController | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLTextAreaElement>(null)
  const previous = useRef<{ text: string } | undefined>(undefined)
  const isSearch = task === 'semantic'
  const selected = catalog?.providers.find((p) => p.id === provider)
  const choices = selected?.models || []
  const model = models[provider] ?? choices[0]?.id ?? ''
  const cloud = !isSearch && (provider !== 'ollama' || !!choices.find((m) => m.id === model)?.cloud)
  const viaNetwork = lan && (isSearch || provider === 'ollama')
  const review = cloud || viaNetwork
  const embed = embedding || catalog?.embeddings?.[0] || ''
  const available = !!(b?.kind === 'text' && b.text.trim())
  const [start, end] = fragment || [0, b?.text.length || 0]
  const focus = available && b ? b.text.slice(start, end) : ''
  const action = actions.find((a) => a[0] === task)!
  const indices = useMemo(
    () =>
      scope === 'page' || scope === 'block' ? [i] : pageRange(scope === 'range' ? range : '', pages.length),
    [scope, i, range, pages.length],
  )
  const parts = useMemo(
    () =>
      scope === 'block'
        ? focus
          ? [{ page: i + 1, text: focus }]
          : []
        : scope === 'hits'
          ? hits
          : scope === 'compare'
            ? []
            : chunks(pages, indices),
    [pages, indices, scope, hits, focus, i],
  )
  const budget = cloud ? 70000 : 8000
  const content = useMemo(
    () =>
      scope === 'compare'
        ? {
            context: diff?.text.slice(0, budget) || '',
            partial: (diff?.text.length || 0) > budget,
            parts: [],
          }
        : scope === 'block' && ESCRIBEN.includes(task)
          ? { context: focus.slice(0, budget), partial: focus.length > budget, parts }
          : contextOf(parts, budget, task === 'ask' ? prompt : ''),
    [parts, scope, diff, budget, task, prompt, focus],
  )
  const originalPage = result?.target && pages.find((p) => p.uid === result.target?.pageId)
  const originalBox = originalPage?.blocks.find((o) => o.id === result?.target?.id)
  const stale = result?.target && originalBox?.text !== result.target.before
  const proposedSize = useMemo(() => {
    if (!result?.target || !originalBox || !originalPage || stale) return
    return fitSuggestion(originalPage, originalBox, replacedText(result.target, result.text.trim()))
  }, [result, originalBox, originalPage, stale])
  const pageIndex = (entry: Result, n: number) =>
    pages.findIndex((p) => p.uid === entry.pageIds[entry.pages.indexOf(n)])
  const scroll = () =>
    requestAnimationFrame(() => {
      if (scroller.current) scroller.current.scrollTop = 0
    })
  // Cuando Max termina un cambio, «Deshacer» queda a la vista y el teclado vuelve a la caja
  useEffect(() => {
    if (charla?.dice === undefined) return
    if (innerWidth > 860) caja.current?.focus({ preventScroll: true })
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [charla])
  function revertir() {
    if (!charla) return
    deshacer()
    setCharla(revertida(charla))
  }
  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const data: Catalog = await (await api('ai/catalog', { key: session, ollamaHost })).json()
      setCatalog(data)
      const ol = data.providers.find((p) => p.id === 'ollama')
      setModels((m) => ({
        ...m,
        ollama:
          ol?.models.find((x) => x.id === m.ollama && !x.cloud)?.id ||
          ol?.models.find((x) => !x.cloud)?.id ||
          '',
      }))
      if (!data.embeddings.includes(embedding)) setEmbedding('')
    } catch (e) {
      setError(msg(e))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!IA_PRONTO && visible && !catalog && !loading) refresh()
  }, [visible])
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    if (diff && diff !== previous.current) {
      previous.current = diff
      abort.current?.abort()
      choose('compare')
      setSettings(false)
    }
  }, [diff])
  useEffect(() => {
    if (!visible) setPending(undefined)
  }, [visible])
  useEffect(() => {
    if (!available && scope === 'block') setScope('page')
  }, [available])
  useEffect(() => {
    setHits([])
    if (scope === 'hits') setScope('document')
  }, [pages])
  function choose(next: Task) {
    setTask(next)
    setCharla(undefined)
    setEdita(undefined)
    setPrompt('')
    setError('')
    setResult(undefined)
    setPending(undefined)
    setHistoryView(false)
    setEditingResponse(false)
    setShowText(false)
    if (ESCRIBEN.includes(next)) setScope(available ? 'block' : 'page')
    else if (next === 'compare') setScope('compare')
    else if (
      next === 'semantic' ||
      scope === 'compare' ||
      scope === 'hits' ||
      (ESCRIBEN.includes(task) && scope !== 'range')
    )
      setScope('document')
    scroll()
  }
  function stop() {
    abort.current?.abort()
    abort.current = null
    setBusy(false)
  }
  async function run(p: Pending, confirmed = false) {
    setPending(undefined)
    setCharla(undefined)
    setBusy(true)
    setError('')
    setResult(undefined)
    setEditingResponse(false)
    setShowText(false)
    scroll()
    const ctl = new AbortController()
    abort.current = ctl
    try {
      if (p.task === 'semantic') {
        setHits([])
        const texts = p.searchParts || parts
        const data = await (
          await api(
            'ai/search',
            {
              key: session,
              model: p.model,
              query: p.instruction,
              chunks: texts.map((x) => x.text),
              ollamaHost: p.ollamaHost,
              allowLan: android ? confirmed : undefined,
            },
            ctl.signal,
          )
        ).json()
        if (!ctl.signal.aborted) setHits(data.hits.map((h: { index: number }) => texts[h.index]))
      } else {
        const payload = {
          key: session,
          provider: p.provider,
          model: p.model,
          apiKey: keys[p.provider]?.trim() || '',
          task: p.task,
          instruction: p.instruction,
          context: p.context,
          allowCloud: confirmed && p.cloud,
          ollamaHost: p.ollamaHost,
          allowLan: android ? confirmed : undefined,
        }
        const r = await (await api('ai/generate', payload, ctl.signal)).json()
        if (ctl.signal.aborted) return
        if (typeof r.restantes === 'number') setQuedan(r.restantes)
        setPrompt('')
        const entry: Result = {
          text: r.text,
          question: p.instruction,
          title: p.title,
          model: r.model,
          target: p.target,
          pages: p.pages,
          pageIds: p.pageIds,
          partial: p.partial,
        }
        setResult(entry)
        setHistory((old) => [entry, ...old].slice(0, 20))
      }
    } catch (e) {
      if (!ctl.signal.aborted) setError(msg(e))
    } finally {
      if (abort.current === ctl) {
        setBusy(false)
        abort.current = null
        scroll()
      }
    }
  }
  /** Cambios sencillos («cambia X por Y», «resalta las fechas»): los hace Max con su cursor, al instante y sin gastar IA. */
  async function hacerlo(pide: string) {
    const { entender } = await import('./ordenes')
    const { acciones, error } = entender(pide, pages, i)
    if (edita && error) {
      setCharla({ pide, dice: error })
      return true
    }
    if (!acciones || (!edita && acciones.some((a) => a.hace === 'busca'))) return false
    setPrompt('')
    setResult(undefined)
    setCharla({ pide })
    setCharla(charlaDe(pide, await manos(acciones)))
    return true
  }
  async function editar() {
    const { ideas } = await import('./ordenes')
    choose('ask')
    setEdita(ideas(pages))
    if (innerWidth > 860) caja.current?.focus({ preventScroll: true })
  }
  async function submit(texto = prompt) {
    if (charla && charla.dice === undefined) return
    setError('')
    if (task === 'ask' && texto.trim() && (await hacerlo(texto.trim()))) return
    if (!indices.length) {
      setError('Indica un intervalo válido, por ejemplo 1-3, 5')
      return
    }
    if (!content.context.trim()) {
      setError('No hay texto en este ámbito. Para escaneos, ejecuta OCR primero')
      return
    }
    if ((task === 'ask' || isSearch) && !texto.trim()) {
      setError(edita ? 'Escribe qué quieres cambiar' : 'Escribe una pregunta para continuar')
      return
    }
    if (isSearch && parts.length > 160) {
      setError('Elige un intervalo de páginas con hasta 160 fragmentos')
      return
    }
    if (
      !isSearch &&
      (!model.trim() || (provider !== 'ollama' && !keys[provider]?.trim() && !selected?.configured))
    ) {
      setSettings(true)
      setError('Selecciona el modelo y configura la conexión')
      return
    }
    if (isSearch && !embed) {
      setSettings(true)
      setError('Selecciona un modelo local de embeddings')
      return
    }
    const target =
      scope === 'block' && b && !content.partial
        ? { pageId: pages[i].uid, id: b.id, before: b.text, start, end }
        : undefined
    const consulted = scope === 'compare' ? [] : [...new Set(content.parts.map((p) => p.page))]
    const input: Pending = {
      provider: isSearch ? 'ollama' : provider,
      model: isSearch ? embed : model.trim(),
      ollamaHost: isSearch || provider === 'ollama' ? ollamaHost : undefined,
      cloud,
      searchParts: isSearch ? parts : undefined,
      task,
      title: action[1],
      context: content.context,
      partial: content.partial,
      pages: consulted,
      pageIds: consulted.map((n) => pages[n - 1].uid),
      target,
      instruction: (task === 'translate' ? 'Idioma de destino: ' + language + '. ' : '') + texto.trim(),
    }
    if (review && !confia) {
      setPending(input)
      scroll()
    } else run(input, review)
  }
  function answerText(entry: Result) {
    // El signo que sigue a una referencia va pegado a ella: suelto caería solo al otro renglón
    return entry.text.split(/(\[p\.\s*\d+\][.,;:)]*)/gi).map((part, idx) => {
      const match = part.match(/^(\[p\.\s*(\d+)\])(.*)$/i)
      if (!match || !entry.pages.includes(+match[2])) return part
      const destino = pageIndex(entry, +match[2])
      return (
        <span key={idx} className="conSigno">
          <button className="refLink" disabled={destino < 0} onClick={() => go(destino)}>
            {match[1]}
            <ExternalLink />
          </button>
          {match[3]}
        </span>
      )
    })
  }
  const privacy = cloud ? (
    <>
      <Cloud />
      Nube
    </>
  ) : (
    <>
      <Monitor />
      {viaNetwork ? 'Red local' : 'Local'}
    </>
  )
  // En la web no hay nada que configurar: la conexión la pone Willay
  const connect = WEB ? null : (
    <div className="aiConnection">
      <button
        className="modelTrigger"
        disabled={busy || loading}
        onClick={() => {
          setSettings(true)
          setPending(undefined)
          setError('')
          scroll()
        }}
        title="Configurar proveedor y modelo"
      >
        <span className={cloud ? 'isCloud' : 'isLocal'}>{privacy}</span>
        <span>{loading ? 'Detectando modelos…' : (isSearch ? embed : model) || 'Configurar modelo'}</span>
        <ChevronDown />
      </button>
    </div>
  )
  const warning = error && (
    <p className="error2" role="alert">
      {error}
    </p>
  )
  const compose = !settings && !pending && !historyView && !busy
  const hallazgos = isSearch && hits.length > 0
  /** La portada, con Max a la vista; lo demás es para leer */
  const inicio = compose && !result && !hallazgos
  /** Max pregunta antes de leer el documento */
  const permiso = WEB && !!pending
  const trabajando = !!charla && charla.dice === undefined
  // La búsqueda por significado necesita un modelo local; en la web no existe
  const opciones = actions.filter((a) => (a[0] !== 'compare' || diff) && !(WEB && a[0] === 'semantic'))
  const elegida = opciones.findIndex((a) => a[0] === task)
  const sinTexto = !isSearch && scope !== 'compare' && new Set(parts.map((p) => p.page)).size < indices.length
  /** Lo que haga falta precisar antes de enviar; casi siempre, nada */
  const detalles = (scope === 'range' ||
    scope === 'block' ||
    task === 'translate' ||
    showText ||
    isSearch ||
    content.partial ||
    sinTexto) && (
    <div className="aiSource">
      {scope === 'range' && (
        <input
          aria-label="Páginas"
          placeholder="Páginas, ej. 1-4, 7"
          value={range}
          onChange={(e) => setRange(e.target.value)}
        />
      )}
      {!indices.length && <small>Indica páginas del 1 al {pages.length}</small>}
      {task === 'translate' && (
        <label>
          Idioma de destino
          <input value={language} onChange={(e) => setLanguage(e.target.value)} maxLength={80} />
        </label>
      )}
      {scope === 'block' && (
        <div className="excerpt">
          {focus.slice(0, 165)}
          {focus.length > 165 ? '…' : ''}
        </div>
      )}
      {showText && <pre>{isSearch ? parts.map((p) => p.text).join('\n\n') : content.context}</pre>}
      {!isSearch && content.partial && (
        <small className="caution">
          Contenido parcial. Se seleccionaron fragmentos por longitud. Reduce el intervalo para leer el texto
          completo
        </small>
      )}
      {sinTexto && <small>Hay páginas sin texto editable. Usa OCR para incluirlas</small>}
      {isSearch && (
        <small>
          {viaNetwork
            ? 'Ollama buscará en los fragmentos que envíes al equipo de la red local'
            : 'Busca conceptos con Ollama aunque se expresen con otras palabras. Solo se usa el modelo local de embeddings'}
        </small>
      )}
    </div>
  )
  if (IA_PRONTO)
    return (
      <aside
        className="assistant"
        style={{ display: visible ? 'flex' : 'none' }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') close()
        }}
      >
        <div className="sideTitle">
          <MaxCara />
          Max AI
          <div className="grow" />
          <button title="Cerrar asistente" onClick={close}>
            <X />
          </button>
        </div>
        <div className="aiScroll maxEscena">
          <MaxPronto visible={visible} pages={pages} i={i} manos={manos} deshacer={deshacer} />
        </div>
      </aside>
    )
  return (
    <aside
      className="assistant"
      style={{ display: visible ? 'flex' : 'none' }}
      onKeyDown={(e) => {
        e.stopPropagation()
        // Con la lista de páginas abierta, Escape solo la cierra
        const enLista =
          CSS.supports('selector(:open)') && !!(e.target as Element).closest('select')?.matches(':open')
        if (e.key === 'Escape' && !enLista) {
          if (pending) setPending(undefined)
          else if (settings) setSettings(false)
          else if (historyView) setHistoryView(false)
          else close()
        }
      }}
    >
      <div className="sideTitle">
        <MaxCara trabajando={busy} />
        Max AI
        <div className="grow" />
        <button
          title="Historial de esta sesión"
          disabled={busy}
          onClick={() => {
            setHistoryView(!historyView)
            setSettings(false)
            setPending(undefined)
          }}
        >
          <History />
        </button>
        {/* En la web la conexión la pone Willay */}
        {!WEB && (
          <button
            title="Configurar IA"
            disabled={busy}
            onClick={() => {
              setSettings(!settings)
              setHistoryView(false)
              setPending(undefined)
              setError('')
            }}
          >
            <Settings2 />
          </button>
        )}
        <button title="Cerrar asistente" onClick={close}>
          <X />
        </button>
      </div>
      <div className="maxMarcoChat">
        <MaxEscena
          visible={visible}
          className="maxChat nocturno"
          serena
          estado={busy ? (isSearch ? 'Buscando en tu documento' : 'Leyendo tu documento') : 'Hola, soy Max'}
          lema={
            busy
              ? cloud
                ? 'Un momento, ya casi'
                : 'La primera vez puede tardar un poco más'
              : cloud || model
                ? 'Pregúntame o pídeme un cambio'
                : 'Falta conectar el modelo'
          }
          sinHeroe={!inicio && !busy && !permiso}
          trabajando={trabajando}
          piensa={busy}
          calma={!inicio && !busy}
        >
          {inicio && connect}
          <div className="aiScroll" ref={scroller}>
            {settings ? (
              <div className="aiSettings maxLee diurno">
                <h3>
                  <button
                    title="Volver al asistente"
                    onClick={() => {
                      setSettings(false)
                      setError('')
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  Conexión de IA
                </h3>
                {warning}
                <label>
                  Proveedor
                  <select
                    aria-label="Proveedor IA"
                    value={provider}
                    onChange={(e) => {
                      setProvider(e.target.value)
                      setConfia(false)
                      setError('')
                      if (isSearch) choose('ask')
                    }}
                  >
                    {catalog?.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {names[p.id] || p.name}
                      </option>
                    ))}
                  </select>
                </label>
                {provider === 'ollama' ? (
                  <>
                    {android && (
                      <label>
                        IP de Ollama
                        <input
                          aria-label="IP de Ollama"
                          placeholder="127.0.0.1"
                          value={hostInput}
                          disabled={loading}
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={15}
                          onChange={(e) => {
                            setHostInput(e.target.value)
                            setError('')
                            setModels((m) => ({ ...m, ollama: '' }))
                            setEmbedding('')
                            setCatalog(
                              (current) =>
                                current && {
                                  ...current,
                                  embeddings: [],
                                  ollamaError: 'Pulsa Actualizar modelos para conectar',
                                  providers: current.providers.map((p) =>
                                    p.id === 'ollama' ? { ...p, models: [] } : p,
                                  ),
                                },
                            )
                          }}
                        />
                        <small>
                          Deja el campo vacío para usar este teléfono o escribe la IP privada del equipo en tu
                          red. Ollama debe aceptar conexiones en el puerto 11434
                        </small>
                      </label>
                    )}
                    <label>
                      Modelo de conversación
                      <select
                        aria-label="Modelo Ollama"
                        value={model}
                        onChange={(e) => setModels({ ...models, ollama: e.target.value })}
                      >
                        {!model && <option value="">Seleccionar modelo</option>}
                        <optgroup label={lan ? 'Equipo de la red local' : 'En este equipo'}>
                          {choices
                            .filter((m) => !m.cloud)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id}
                              </option>
                            ))}
                        </optgroup>
                        <optgroup label="Ollama Cloud · remoto">
                          {choices
                            .filter((m) => m.cloud)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id}
                              </option>
                            ))}
                        </optgroup>
                      </select>
                    </label>
                    {catalog?.ollamaError ? (
                      <p className="error2">{catalog.ollamaError}</p>
                    ) : (
                      <small>
                        Se detectaron {choices.filter((m) => !m.cloud).length} modelos de conversación locales
                        y {choices.filter((m) => m.cloud).length} remotos
                      </small>
                    )}
                    <button className="outline refresh" disabled={loading} onClick={refresh}>
                      <RefreshCw className={loading ? 'spin' : ''} />
                      {android ? 'Actualizar modelos' : 'Volver a detectar'}
                    </button>
                  </>
                ) : (
                  <>
                    <label>
                      Modelo
                      <input
                        list="modelNames"
                        aria-label="Modelo de API"
                        value={model}
                        onChange={(e) => setModels({ ...models, [provider]: e.target.value })}
                      />
                    </label>
                    <datalist id="modelNames">
                      {choices.map((m) => (
                        <option value={m.id} key={m.id} />
                      ))}
                    </datalist>
                    <label>
                      Clave de API
                      <input
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={
                          selected?.configured ? 'Variable de entorno disponible' : 'Introduce tu clave'
                        }
                        value={keys[provider] || ''}
                        onChange={(e) => setKeys({ ...keys, [provider]: e.target.value })}
                      />
                    </label>
                    <small>
                      La clave que escribas se usa solo en esta sesión del documento.
                      {!android && (
                        <>
                          {' '}
                          También se admite la variable <b>{selected?.env}</b>
                        </>
                      )}
                    </small>
                    {keys[provider] && (
                      <button className="inlineAction" onClick={() => setKeys({ ...keys, [provider]: '' })}>
                        Borrar clave de sesión
                      </button>
                    )}
                  </>
                )}
                <label>
                  {lan ? 'Búsqueda semántica en la red local' : 'Búsqueda semántica local'}
                  <select
                    aria-label="Modelo de búsqueda semántica"
                    value={embed}
                    onChange={(e) => setEmbedding(e.target.value)}
                  >
                    {!catalog?.embeddings.length && <option value="">Sin modelo de embeddings</option>}
                    {catalog?.embeddings.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <p className="privacyNote">
                  <ShieldCheck />
                  Antes de usar un modelo remoto, podrás revisar el contenido y confirmar el envío. El
                  proveedor puede cobrar por el uso
                </p>
                <button
                  className="primary aiRun"
                  onClick={() => {
                    setSettings(false)
                    setError('')
                    scroll()
                  }}
                >
                  Volver al asistente
                </button>
              </div>
            ) : permiso ? (
              <div className="maxPermiso">
                <span className="pide">{prompt.trim() || pending.title}</span>
                <div className="maxCharla">
                  <div className="responde">
                    <MaxCara />
                    <span>
                      <b>¿Me dejas leer tu documento?</b>
                      Leo su texto con inteligencia artificial en internet para responderte. El archivo se
                      queda en tu equipo
                    </span>
                  </div>
                </div>
                <div className="opciones">
                  <button
                    className="primary"
                    autoFocus
                    onClick={() => {
                      // Se pregunta una vez por documento: al abrir otro, el asistente empieza de nuevo
                      setConfia(true)
                      run(pending, true)
                    }}
                  >
                    Sí, léelo
                  </button>
                  <button onClick={() => setPending(undefined)}>Ahora no</button>
                </div>
                <details>
                  <summary>Ver qué recibe</summary>
                  <pre tabIndex={0}>{pending.context}</pre>
                </details>
              </div>
            ) : pending ? (
              <div className="remoteCheck maxLee diurno">
                <h3>
                  <Cloud />
                  {pending.cloud ? 'Confirmar envío a la nube' : 'Confirmar envío por la red local'}
                </h3>
                <p>
                  Proveedor: <b>{names[pending.provider]}</b>
                  <br />
                  Modelo: <b>{pending.model}</b>
                </p>
                {viaNetwork && (
                  <p>
                    Se enviará el texto por HTTP sin cifrar a <b>{pending.ollamaHost}:11434</b>. Usa una red
                    de confianza
                  </p>
                )}
                <p>
                  Se compartirán la instrucción de {pending.title.toLowerCase()} y estos textos. Revisa que
                  tengas permiso para enviarlos. {pending.cloud && 'Puede haber costes de API'}
                </p>
                <pre>
                  {pending.instruction}
                  {'\n\n'}
                  {pending.searchParts?.map((p) => p.text).join('\n\n') ?? pending.context}
                </pre>
                <label className="maxConfia">
                  <input type="checkbox" checked={confia} onChange={(e) => setConfia(e.target.checked)} />
                  No volver a preguntar mientras este documento esté abierto
                </label>
                <div className="buttons">
                  <button
                    className="outline"
                    onClick={() => {
                      setPending(undefined)
                      setConfia(false)
                    }}
                  >
                    Cancelar
                  </button>
                  <button className="primary" onClick={() => run(pending, true)}>
                    Confirmar y enviar
                  </button>
                </div>
              </div>
            ) : historyView ? (
              <div className="aiHistory maxLee diurno">
                <h3>
                  Historial del documento
                  <button
                    title="Borrar historial"
                    onClick={() => {
                      setHistory([])
                      setResult(undefined)
                    }}
                  >
                    <Trash2 />
                  </button>
                </h3>
                {!history.length && <p>Aquí aparecerán las respuestas de esta sesión</p>}
                {history.map((entry, j) => (
                  <button
                    key={j}
                    onClick={() => {
                      setResult(entry)
                      setEditingResponse(false)
                      setHistoryView(false)
                      scroll()
                    }}
                  >
                    <strong>{entry.question || entry.title}</strong>
                    <span>{entry.text.slice(0, 94)}…</span>
                  </button>
                ))}
                <button className="inlineAction" onClick={() => setHistoryView(false)}>
                  Volver al asistente
                </button>
              </div>
            ) : busy ? (
              <div className="aiBusy">
                {prompt.trim() && <span className="pide">{prompt.trim()}</span>}
                <div className="maxEscribe" aria-hidden="true">
                  {[92, 100, 74, 88, 46].map((ancho, n) => (
                    <i key={n} style={{ width: ancho + '%' }} />
                  ))}
                </div>
                <p role="status">{isSearch ? 'Buscando fragmentos…' : 'Preparando respuesta…'}</p>
                <button className="outline" onClick={stop}>
                  <Square />
                  Dejar de esperar
                </button>
              </div>
            ) : result ? (
              <div className="aiAnswer">
                <button
                  className="inlineAction"
                  onClick={() => {
                    setResult(undefined)
                    setEditingResponse(false)
                    setPrompt('')
                    scroll()
                  }}
                >
                  <ChevronLeft />
                  Nueva consulta
                </button>
                <span className="pide">{result.question || result.title}</span>
                <div className="maxLee diurno">
                  <h3>
                    <MaxCara />
                    {result.title}
                  </h3>
                  {(!WEB || result.partial) && (
                    <small>
                      {[!WEB && result.model, result.partial && 'Contexto parcial']
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  )}
                  {editingResponse ? (
                    <textarea
                      aria-label="Revisar propuesta"
                      value={result.text}
                      onChange={(e) => setResult({ ...result, text: e.target.value })}
                    />
                  ) : (
                    <div className="answerText">{answerText(result)}</div>
                  )}
                  {result.pages.length > 0 && (
                    <div className="sourceList">
                      Páginas consultadas
                      <div>
                        {result.pages.slice(0, 24).map((n) => (
                          <button
                            key={n}
                            disabled={pageIndex(result, n) < 0}
                            title={
                              pageIndex(result, n) < 0
                                ? 'Página eliminada'
                                : 'Ir a página ' + (pageIndex(result, n) + 1)
                            }
                            onClick={() => go(pageIndex(result, n))}
                          >
                            {n}
                          </button>
                        ))}
                        {result.pages.length > 24 && <span>+{result.pages.length - 24}</span>}
                      </div>
                    </div>
                  )}
                  <div className="answerActions">
                    <button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(result.text)
                          notify('Copiado', true)
                        } catch {
                          setError('Selecciona la respuesta y usa Ctrl+C')
                        }
                      }}
                    >
                      <Clipboard />
                      Copiar
                    </button>
                    <button onClick={() => setEditingResponse(!editingResponse)}>
                      {editingResponse ? 'Ver propuesta' : 'Editar propuesta'}
                    </button>
                  </div>
                  {result.target && (
                    <>
                      <details>
                        <summary>Texto original</summary>
                        <pre>{result.target.before.slice(result.target.start, result.target.end)}</pre>
                      </details>
                      {changedNumbers(
                        result.target.before.slice(result.target.start, result.target.end),
                        result.text,
                      ) && (
                        <small className="caution" role="status">
                          La propuesta cambia cifras o su orden. Revisa fechas, importes y cantidades antes de
                          aplicarla
                        </small>
                      )}
                      {proposedSize === null && (
                        <small className="caution">
                          El texto podría desbordar el cuadro. Puedes abreviarlo o insertarlo en otra página
                        </small>
                      )}
                      {proposedSize && originalBox && proposedSize < originalBox.size && (
                        <label className="fitProposal">
                          <input
                            type="checkbox"
                            checked={fitText}
                            onChange={(e) => setFitText(e.target.checked)}
                          />
                          Ajustar al cuadro original con letra de {proposedSize.toLocaleString('es-CO')} pt
                        </label>
                      )}
                      {stale ? (
                        <p>El texto original cambió. Vuelve a generar la propuesta</p>
                      ) : (
                        <button
                          className="primary aiRun"
                          disabled={!result.text.trim()}
                          onClick={() =>
                            replace(
                              result.target!,
                              result.text.trim(),
                              fitText && proposedSize ? proposedSize : undefined,
                            )
                          }
                        >
                          <Replace />
                          Aplicar al texto original
                        </button>
                      )}
                    </>
                  )}
                  <button
                    className="outline aiRun"
                    disabled={!result.text.trim()}
                    onClick={() => insert(result.text, result.title)}
                  >
                    <FilePlus2 />
                    Insertar en página nueva
                  </button>
                  <small>Comprueba las respuestas y referencias con el documento original</small>
                </div>
                {warning}
              </div>
            ) : hallazgos ? (
              <div className="aiAnswer">
                <button
                  className="inlineAction"
                  onClick={() => {
                    setHits([])
                    scroll()
                  }}
                >
                  <ChevronLeft />
                  Nueva búsqueda
                </button>
                <div className="maxLee diurno">
                  <h3>Fragmentos relacionados</h3>
                  <button
                    className="primary aiRun"
                    onClick={() => {
                      setTask('ask')
                      setScope('hits')
                      scroll()
                    }}
                  >
                    Preguntar sobre estos resultados
                    <ArrowRight />
                  </button>
                  {hits.map((hit, j) => (
                    <button key={j} className="hit" onClick={() => go(hit.page - 1)}>
                      <strong>
                        Página {hit.page} <ExternalLink />
                      </strong>
                      <span>
                        {hit.text.slice(0, 310)}
                        {hit.text.length > 310 ? '…' : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {charla || edita ? (
                  <>
                    <MaxCharla
                      charla={charla}
                      saludo="Pídeme un cambio y mira cómo lo hago en tu documento"
                      deshacer={reversible(charla, pages) ? revertir : undefined}
                    />
                    {edita && !trabajando && (
                      <div className="maxIdeas">
                        {edita
                          .filter((idea) => idea !== charla?.pide)
                          .map((idea) => (
                            <button
                              key={idea}
                              onClick={() => {
                                if (!idea.endsWith(' ')) return void submit(idea)
                                // Falta la otra mitad («Cambia Ana por …»): la completa quien pide
                                setPrompt(idea)
                                caja.current?.focus()
                              }}
                            >
                              {idea.endsWith(' ') ? idea + '…' : idea}
                            </button>
                          ))}
                      </div>
                    )}
                    {!trabajando && (
                      <button
                        className="inlineAction"
                        onClick={() => {
                          setCharla(undefined)
                          setEdita(undefined)
                          setPrompt('')
                          scroll()
                        }}
                      >
                        <ChevronLeft />
                        {edita ? 'Volver' : 'Nueva consulta'}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="maxGrandes">
                      <button className="maxCrear" onClick={editar}>
                        <MousePointer2 />
                        Editar por ti
                      </button>
                      {crear && (
                        <button className="maxCrear" onClick={crear}>
                          <FilePlus2 />
                          Crear Word o Excel
                        </button>
                      )}
                    </div>
                    <div
                      className="maxPuede actionTiles"
                      role="group"
                      aria-label="Qué quieres hacer"
                      style={{ '--col': elegida % 4, '--fila': Math.floor(elegida / 4) } as CSSProperties}
                    >
                      <i className="maxGota">
                        <i key={task} />
                      </i>
                      {opciones.map(([id, label, Icon]) => (
                        <button key={id} aria-pressed={task === id} onClick={() => choose(id)}>
                          <Icon />
                          {label}
                        </button>
                      ))}
                    </div>
                    {frecuentes[task] && (
                      <div className="maxIdeas">
                        {frecuentes[task].map((idea) => (
                          <button
                            key={idea}
                            disabled={loading}
                            onClick={() => {
                              setPrompt(idea)
                              submit(idea)
                            }}
                          >
                            {idea}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
                {warning}
              </>
            )}
          </div>
          {compose && !hallazgos && (
            <div className="aiCompose">
              {!edita && detalles}
              <div>
                <textarea
                  ref={caja}
                  aria-label="Instrucciones para la IA"
                  rows={2}
                  maxLength={isSearch ? 1800 : 3600}
                  value={prompt}
                  placeholder={edita ? 'Ej. Cambia Juan por Ana' : result ? 'Pregunta otra cosa' : action[3]}
                  disabled={trabajando}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      submit()
                    }
                    // Con la caja vacía, Ctrl+Z deshace lo que Max acaba de cambiar
                    if (
                      (e.ctrlKey || e.metaKey) &&
                      e.key.toLowerCase() === 'z' &&
                      !prompt &&
                      charla &&
                      reversible(charla, pages)
                    ) {
                      e.preventDefault()
                      revertir()
                    }
                  }}
                />
                <div className="maxAbajo">
                  <select
                    hidden={!!edita}
                    value={scope}
                    disabled={task === 'compare'}
                    aria-label="Contenido de la consulta"
                    title="Qué parte del documento lee Max"
                    onChange={(e) => setScope(e.target.value as Scope)}
                  >
                    <option value="document">Todo el documento</option>
                    <option value="page">Solo esta página</option>
                    {available && (
                      <option value="block">
                        {fragment ? 'Fragmento seleccionado' : 'Cuadro seleccionado'}
                      </option>
                    )}
                    <option value="range">Elegir páginas</option>
                    {hits.length > 0 && <option value="hits">Resultados de búsqueda</option>}
                    {diff && task === 'compare' && <option value="compare">Informe de diferencias</option>}
                  </select>
                  {!WEB && (
                    <button
                      className="reviewSource"
                      aria-pressed={showText}
                      title={
                        'Ver el texto que lee Max · ' +
                        (isSearch
                          ? parts.length + ' fragmentos'
                          : content.context.length.toLocaleString('es-CO') + ' caracteres')
                      }
                      onClick={() => setShowText(!showText)}
                    >
                      <Eye />
                    </button>
                  )}
                  <button
                    className="primary"
                    disabled={loading || trabajando}
                    title={WEB ? 'Enviar' : review && !confia ? 'Revisar envío' : 'Ejecutar consulta'}
                    onClick={() => submit()}
                  >
                    <ArrowUp />
                  </button>
                </div>
              </div>
              <small>
                {edita
                  ? WEB && 'Estos cambios no gastan tus preguntas'
                  : quedan !== undefined
                    ? quedan === 1
                      ? 'Te queda 1 pregunta este mes'
                      : `Te quedan ${quedan} preguntas este mes`
                    : cloud
                      ? WEB
                        ? null
                        : confia
                          ? 'Se envía a ' + (names[provider] ?? provider)
                          : 'Antes de enviar verás qué se comparte'
                      : viaNetwork
                        ? 'Ollama en ' + ollamaHost + ':11434'
                        : 'Procesamiento local con Ollama'}
              </small>
            </div>
          )}
        </MaxEscena>
      </div>
    </aside>
  )
}
