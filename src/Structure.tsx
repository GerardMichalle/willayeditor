import { scanCandidate } from './model'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Columns2,
  Table2,
  ClipboardList,
  X,
  ArrowUp,
  ArrowDown,
  MousePointer2,
  Check,
  Download,
  ScanText,
  LoaderCircle,
  MoveRight,
  SquareCheck,
  TextCursorInput,
  Trash2,
  RotateCcw,
  SquareDashedMousePointer,
  ArrowDownUp,
  TriangleAlert,
  GripVertical,
} from 'lucide-react'
import { StructureView, type Hotspot } from './StructureView'
import {
  api,
  bounds,
  clamp,
  save,
  spec,
  uid,
  issue,
  type Area,
  type Field,
  type Doc,
  type Sheet,
} from './model'
import {
  readingOrder,
  shift,
  flowText,
  manualGrid,
  gridValues,
  editCells,
  csv,
  cellKey,
  moverPieza,
  piezas,
  ponerLineas,
  ponerPiezas,
  ponerRotulo,
  puedeMover,
  rotuloDe,
  tablasPropias,
  tapaTexto,
  trazadoDe,
  type Grid,
  type BoxRef,
  type Pieza,
  type Trazado,
} from './structureModel'
import type { LineasTabla } from './figuras'
export type Tab = 'flow' | 'tables' | 'forms'
type Drawing = 'text' | 'checkbox' | 'manual'
const tabs = [
  ['flow', 'Orden', ArrowDownUp],
  ['tables', 'Tablas', Table2],
  ['forms', 'Formularios', ClipboardList],
] as const
const LINEAS: [LineasTabla, string][] = [
  ['todas', 'Completos'],
  ['horizontales', 'Solo horizontales'],
  ['ninguna', 'Sin bordes'],
]
type Props = {
  /** Con qué pestaña se abre; si no, la que más sirve en esa hoja. */
  inicio?: Tab
  pages: Sheet[]
  index: number
  doc: Doc
  close: () => void
  onApply: (pages: Sheet[], n: number, info: string) => void
  scan: (n: number) => void
}
const label = (f: Field) => f.label || f.name
const cabe = (n: number, tope: number) => Number.isInteger(n) && n >= 1 && n <= tope
const fieldsOf = (p: Sheet) => [...(p.fields || []), ...(p.newFields || [])]
const focus = (id: string) => {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  el?.focus({ preventScroll: true })
}
function Entry({
  f,
  value,
  set,
  active,
  activate,
  nuevo,
}: {
  f: Field
  /** Campo creado aquí: su nombre ya se escribe arriba. */
  nuevo?: boolean
  value: string
  set: (s: string) => void
  active: boolean
  activate: () => void
}) {
  const attrs = {
    id: 'field-' + f.id,
    'aria-label': label(f),
    disabled: f.readOnly,
    value,
    onFocus: activate,
  }
  const name = nuevo ? 'Respuesta ya escrita, si quieres' : label(f)
  return (
    <div className={'formEntry' + (active ? ' current' : '')}>
      {!(nuevo && f.kind === 'checkbox') && (
        <label htmlFor={attrs.id}>
          {name}
          {f.required && !nuevo && <em>Obligatorio</em>}
          {f.readOnly && <em>Solo lectura</em>}
        </label>
      )}
      {f.kind === 'checkbox' ? (
        <label className="tick">
          <input
            {...attrs}
            type="checkbox"
            checked={value !== '' && value !== 'Off'}
            onChange={(e) => set(e.target.checked ? f.options.find((v) => v !== 'Off') || 'Yes' : 'Off')}
          />
          {nuevo ? 'Sale ya marcada' : 'Marcar casilla'}
        </label>
      ) : f.kind === 'radio' ? (
        <div className="radioList">
          {f.options.map((o, k) => (
            <label key={o} className="tick">
              <input
                {...attrs}
                id={k ? attrs.id + '-' + k : attrs.id}
                aria-label={o}
                type="radio"
                name={f.id}
                checked={value === o}
                value={o}
                onChange={() => set(o)}
              />
              {o}
            </label>
          ))}
        </div>
      ) : (f.kind === 'list' || f.kind === 'combo') && !f.editable ? (
        <select {...attrs} onChange={(e) => set(e.target.value)}>
          {!f.options.includes(value) && (
            <option value={value} disabled>
              {value || 'Seleccionar…'}
            </option>
          )}
          {f.options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      ) : f.multiline ? (
        <textarea
          {...attrs}
          rows={3}
          maxLength={f.maxLength || undefined}
          onChange={(e) => set(e.target.value)}
        />
      ) : (
        <>
          <input
            {...attrs}
            list={f.editable ? 'options-' + f.id : undefined}
            maxLength={f.maxLength || undefined}
            onChange={(e) => set(e.target.value)}
          />
          {f.editable && (
            <datalist id={'options-' + f.id}>
              {f.options.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </datalist>
          )}
        </>
      )}
      {f.reason && <small>{f.reason}</small>}
    </div>
  )
}
export function Structure({ inicio, pages, index, doc, close, onApply, scan }: Props) {
  const [n, setN] = useState(index)
  const page = pages[n]
  const [tab, setTab] = useState<Tab>(inicio ?? (fieldsOf(page).length ? 'forms' : 'flow'))
  const [leer, setLeer] = useState(false)
  const [lista, setLista] = useState<Pieza[]>()
  const [draw, setDraw] = useState<Drawing>()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [discard, setDiscard] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState('')
  const [custom, setCustom] = useState<string[]>()
  const [group, setGroup] = useState<BoxRef[]>([])
  const [source, setSource] = useState<string>(),
    [ratio, setRatio] = useState(100)
  const [grids, setGrids] = useState<Grid[]>([]),
    [which, setWhich] = useState(0),
    [loading, setLoading] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [nr, setNr] = useState(4),
    [nc, setNc] = useState(3)
  const [updates, setUpdates] = useState<Record<string, string>>({})
  const [added, setAdded] = useState<Field[]>([])
  const [editedNew, setEditedNew] = useState<Field[]>()
  /** Lo que se lee en la hoja junto a cada campo creado. */
  const [rotulos, setRotulos] = useState<Record<string, string>>({})
  const [trazos, setTrazos] = useState<Record<string, Trazado>>({})
  /** La casilla recién creada donde se empieza a escribir. */
  const alCrear = useRef('')
  useLayoutEffect(() => {
    if (alCrear.current) focus(alCrear.current)
    alCrear.current = ''
  })
  const needOcr = scanCandidate(page)
  const ordered = useMemo(() => readingOrder(custom ? { ...page, order: custom } : page), [page, custom])
  const grid = useMemo(() => grids[which] && gridValues(grids[which], page), [grids, which, page])
  const trazoAntes = useMemo(() => grid && trazadoDe(page, grid), [page, grid])
  const trazado = (grid && trazos[grid.id]) ?? trazoAntes
  const otrasLineas =
    !!trazado && (trazado.lineas !== trazoAntes!.lineas || trazado.cabecera !== trazoAntes!.cabecera)
  const cellChanges = useMemo(() => {
    if (!grid) return
    const c = editCells(page, grid, values, trazado!.cabecera)
    return otrasLineas && !c.error ? { ...c, result: ponerLineas(c.result, grid, trazado!) } : c
  }, [page, grid, values, trazado, otrasLineas])
  const base = useMemo(() => (tab === 'flow' ? piezas(page) : []), [page, tab])
  const orden = lista ?? base
  const movida = useMemo(() => (lista ? ponerPiezas(page, base, lista) : page), [page, base, lista])
  const modified = !!Object.keys(updates).length || !!added.length || !!editedNew
  const formPage = useMemo(() => {
    if (!modified) return page
    const newFields = [...(editedNew || page.newFields || []), ...added]
    let hoja: Sheet = { ...page, fieldUpdates: { ...page.fieldUpdates, ...updates }, newFields }
    for (const f of page.newFields || [])
      if (!newFields.some((o) => o.id === f.id)) hoja = ponerRotulo(hoja, f, '')
    for (const f of newFields)
      if (rotulos[f.id] !== undefined || !page.newFields?.includes(f))
        hoja = ponerRotulo(hoja, f, rotulos[f.id] ?? rotuloDe(page, f)?.text ?? '')
    return hoja
  }, [page, updates, added, editedNew, modified, rotulos])
  const fields = fieldsOf(formPage)
  const invalidName = useMemo(() => {
    if (!modified) return ''
    const normalize = (s: string) => s.trim().normalize('NFC').toLowerCase()
    const names = new Set(
      pages
        .flatMap((sheet, i) => (i === n ? sheet.fields || [] : fieldsOf(sheet)))
        .map((f) => normalize(f.name)),
    )
    for (const f of formPage.newFields || []) {
      const name = normalize(f.name)
      if (!name || /[.\x00-\x1f]/.test(name))
        return 'El campo necesita un nombre sin puntos ni saltos de línea'
      if (names.has(name)) return 'El nombre de cada campo debe ser único en todo el documento'
      names.add(name)
    }
    return ''
  }, [pages, n, formPage, modified])
  const flow = useMemo(
    () => (source !== undefined ? flowText(pages, group, source, ratio / 100) : undefined),
    [source, group, pages, ratio],
  )
  const flowWarning =
    flow &&
    group.some(({ page: i, block }) => {
      const dest = flow.next[i].blocks.find((b) => b.id === block.id)
      return !!dest && !!issue(flow.next[i], dest)
    })
  const view =
    tab === 'forms'
      ? invalidName
        ? page
        : formPage
      : tab === 'tables' && cellChanges && !cellChanges.error
        ? cellChanges.result
        : (flow?.next[n] ?? movida)
  const pending =
    tab === 'flow'
      ? source !== undefined || !!custom || !!lista
      : tab === 'tables'
        ? !!cellChanges?.changes || !!cellChanges?.error || otrasLineas
        : modified
  const attention =
    tab === 'forms'
      ? invalidName
      : tab === 'tables'
        ? cellChanges?.error
        : tab === 'flow' && flow?.rest
          ? 'No cabe todo el texto. ' +
            (flow.rest.length === 1 ? 'Sobra 1 carácter' : `Sobran ${flow.rest.length} caracteres`) +
            '. Reduce el tamaño o añade cuadros'
          : ''
  const canSave = !!pending && !attention && (tab !== 'flow' || !flow || !!source?.trim())
  const editingFlow = tab === 'flow' && !!flow
  function reset() {
    setError('')
    setDraw(undefined)
    setDiscard(false)
    setActive('')
    setValues({})
    setCustom(undefined)
    setLista(undefined)
    setRotulos({})
    setTrazos({})
    if (grids.some((g) => g.method === 'manual')) {
      setGrids(grids.filter((g) => g.method !== 'manual'))
      setWhich(0)
    }
    setUpdates({})
    setAdded([])
    setEditedNew(undefined)
    setSource(undefined)
    setRatio(100)
    setGroup([])
  }
  function leave() {
    if (busy) return
    if (draw) {
      setDraw(undefined)
      return
    }
    if (discard) {
      setDiscard(false)
      return
    }
    if (pending) {
      setDiscard(true)
      return
    }
    close()
  }
  function step(i: number) {
    if (pending && !editingFlow) {
      setError('Aplica los cambios de esta página o pulsa Restablecer antes de cambiar de hoja')
      return
    }
    setDraw(undefined)
    setN(i)
    setActive('')
    setError('')
    setWhich(0)
    setValues({})
    setGrids([])
  }
  function changeTab(t: Tab) {
    if (t === tab) return
    if (pending) {
      setError('Aplica los cambios o pulsa Restablecer antes de cambiar de herramienta')
      return
    }
    reset()
    setTab(t)
  }
  useEffect(() => {
    root.current?.focus()
  }, [])
  useEffect(() => {
    if (tab !== 'tables') return
    const c = new AbortController()
    const propias = tablasPropias(page)
    setWhich(0)
    setGrids(propias)
    setLoading(false)
    if (page.src === null) return
    setLoading(true)
    api('tables', { key: doc.key, src: page.src, ocr: page.ocr, ocrMode: page.ocrMode }, c.signal)
      .then((r) => r.json())
      .then((data) => {
        if (c.signal.aborted) return
        // Si ya se le pusieron bordes, es la misma tabla
        const repetida = (g: Grid) =>
          propias.some(
            (o) =>
              Math.min(o.x + o.w, g.x + g.w) - Math.max(o.x, g.x) > g.w * 0.6 &&
              Math.min(o.y + o.h, g.y + g.h) - Math.max(o.y, g.y) > g.h * 0.6,
          )
        const halladas = (data.tables as Grid[]).filter((g) => !repetida(g))
        // Mientras se buscaba, se pudo dibujar una nueva
        setGrids((ya) => [...ya, ...halladas])
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message)
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false)
      })
    return () => c.abort()
  }, [page, tab])
  async function submit() {
    if (!canSave || busy) return
    setError('')
    setBusy(true)
    try {
      const next = [...(flow?.next || pages)]
      const changed =
        tab === 'forms'
          ? formPage
          : tab === 'tables'
            ? cellChanges!.result
            : custom
              ? { ...page, order: custom }
              : lista
                ? movida
                : undefined
      if (changed) next[n] = changed
      for (const [idx, pg] of next.entries()) {
        if (pg === pages[idx] || custom) continue
        await api('render', { key: doc.key, page: spec(pg), preview: true, scale: 0.36 })
      }
      const msg =
        tab === 'forms'
          ? 'Formulario listo'
          : tab === 'tables'
            ? 'Tabla lista'
            : custom
              ? 'Orden de lectura guardado'
              : lista
                ? 'Contenido movido'
                : 'Texto redistribuido'
      onApply(next, n, msg)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  /** Nombre interno del campo: sale de lo que se lee junto a él y nunca se repite. */
  function nombreLibre(texto: string, id = '') {
    const usados = new Set(
      [...pages.flatMap((h, i) => (i === n ? h.fields || [] : fieldsOf(h))), ...(formPage.newFields || [])]
        .filter((f) => f.id !== id)
        .map((f) => f.name.trim().toLowerCase()),
    )
    const raiz = texto
      .replace(/[.\x00-\x1f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 110)
    let k = 2
    let nombre = raiz
    while (usados.has(nombre.toLowerCase())) nombre = raiz + ' ' + k++
    return nombre
  }
  function create(r: Area) {
    // Con un solo toque aparece del tamaño de siempre
    const toque = r.w < 8 || r.h < 8
    const medida = (w: number, h: number): Area => {
      if (!toque) return r
      const ancho = Math.min(w, page.w - 16)
      const alto = Math.min(h, page.h - 16)
      return { x: clamp(r.x, 8, page.w - ancho - 8), y: clamp(r.y, 8, page.h - alto - 8), w: ancho, h: alto }
    }
    if (draw === 'manual') {
      const area = medida(nc * 110, nr * 24)
      const nueva = grids[which]?.method === 'manual' ? grids[which] : undefined
      const g = manualGrid(area, nr, nc, nueva?.id ?? uid())
      if (nueva) setGrids(grids.map((o) => (o === nueva ? g : o)))
      else {
        setGrids([...grids, g])
        setWhich(grids.length)
        setValues({})
        setTrazos({ [g.id]: { lineas: 'todas', cabecera: true } })
      }
      alCrear.current = 'cell-0-0'
    } else if (draw) {
      const prefix = draw === 'text' ? 'Texto ' : 'Casilla '
      let k = 1
      while (nombreLibre(prefix + k) !== prefix + k) k++
      const name = prefix + k,
        id = uid()
      const f: Field = {
        ...(draw === 'text' ? medida(170, 20) : medida(13, 13)),
        id,
        kind: draw,
        name,
        label: name,
        value: draw === 'text' ? '' : 'Off',
        readOnly: false,
        required: false,
        multiline: false,
        maxLength: 0,
        options: draw === 'text' ? [] : ['Off', 'Yes'],
      }
      setAdded([...added, f])
      setActive(id)
      alCrear.current = 'name-' + id
    }
    setDraw(undefined)
  }
  /** Otro número de filas o columnas se ve enseguida en la tabla que se está creando. */
  function medidas(filas: number, columnas: number) {
    setNr(filas)
    setNc(columnas)
    const g = grids[which]
    if (g?.method !== 'manual' || !cabe(filas, 80) || !cabe(columnas, 24)) return
    setGrids(grids.map((o) => (o === g ? manualGrid(g, filas, columnas, g.id) : o)))
  }
  function editNew(id: string, delta: Partial<Field> | null) {
    const change = (fs: Field[]) =>
      delta ? fs.map((f) => (f.id === id ? { ...f, ...delta } : f)) : fs.filter((f) => f.id !== id)
    if (added.some((f) => f.id === id)) setAdded(change(added))
    else setEditedNew(change(editedNew || page.newFields || []))
  }
  function mover(k: number, hacia: number) {
    const otra = moverPieza(orden, k, hacia)
    setError('')
    setActive(orden[k].ids[0])
    // De vuelta en su sitio, no queda nada por aplicar
    setLista(otra.every((x, i) => x.ids[0] === base[i].ids[0]) ? undefined : otra)
  }
  /** Al arrastrar una pieza, pasa por encima de cada vecina cuando supera su mitad. */
  function soltar(k: number, dy: number) {
    const hacia = dy < 0 ? -1 : 1
    let otra = orden
    let en = k
    const y = orden[k].y + (hacia > 0 ? orden[k].h : 0) + dy
    while (puedeMover(otra, en, hacia)) {
      const vecina = otra[en + hacia]
      const medio = vecina.y + vecina.h / 2
      if (hacia < 0 ? y > medio : y < medio) break
      otra = moverPieza(otra, en, hacia)
      en += hacia
    }
    setActive(orden[k].ids[0])
    if (otra !== orden) setLista(otra.every((x, i) => x.ids[0] === base[i].ids[0]) ? undefined : otra)
  }
  const spots: Hotspot[] = []
  let pane: ReactNode
  const ocrLink = (
    <div className="structEmpty">
      <ScanText />
      <b>Esta página necesita reconocimiento</b>
      <p>Reconoce las palabras del escaneo para editar su contenido</p>
      <button className="outline" onClick={() => scan(n)}>
        Abrir OCR
      </button>
    </div>
  )
  if (tab === 'forms') {
    for (const f of fields) {
      const boxes = f.boxes?.length ? f.boxes : [{ ...f, option: '' }]
      const isNew = !page.fields?.some((o) => o.id === f.id)
      boxes.forEach((r, k) =>
        spots.push({
          ...r,
          key: f.id + k,
          active: f.id === active,
          title: 'Ir al campo ' + label(f) + (r.option ? ' · ' + r.option : ''),
          choose: () => {
            setActive(f.id)
            focus('field-' + f.id + (k ? '-' + k : ''))
          },
          mover: isNew
            ? (dx, dy) => {
                setActive(f.id)
                editNew(f.id, { x: clamp(f.x + dx, 0, page.w - f.w), y: clamp(f.y + dy, 0, page.h - f.h) })
              }
            : undefined,
        }),
      )
    }
    const count = fields.filter(
      (f) => f.required && !f.readOnly && ['', 'Off'].includes(formPage.fieldUpdates?.[f.id] ?? f.value),
    ).length
    const propios = !!formPage.newFields?.length
    pane = (
      <>
        <h3>Campos de la página {fields.length > 0 && <span>{fields.length}</span>}</h3>
        <p>
          {propios
            ? 'Quien abra el PDF podrá escribir o marcar aquí. Arrástralos en la hoja para acomodarlos'
            : fields.length
              ? 'Rellena aquí los campos del PDF. También puedes tocarlos en la hoja'
              : 'Deja espacios para que otra persona escriba o marque en el PDF. Elige uno y tócalo en la hoja'}
        </p>
        <div className="structRow">
          <button
            className="outline"
            aria-pressed={draw === 'text'}
            onClick={() => setDraw(draw === 'text' ? undefined : 'text')}
          >
            <TextCursorInput />
            Espacio para escribir
          </button>
          <button
            className="outline"
            aria-pressed={draw === 'checkbox'}
            onClick={() => setDraw(draw === 'checkbox' ? undefined : 'checkbox')}
          >
            <SquareCheck />
            Casilla para marcar
          </button>
        </div>
        {count > 0 && !propios && (
          <p className="noteAmber">
            {count === 1 ? 'Falta 1 obligatorio' : `Faltan ${count} obligatorios`}. Puedes guardar y seguir
            luego
          </p>
        )}
        {fields.map((f) => {
          const isNew = !page.fields?.some((o) => o.id === f.id)
          return (
            <div className={isNew ? 'newField' : 'fieldGroup'} key={f.id}>
              {isNew && (
                <>
                  <label className="nombreCampo" htmlFor={'name-' + f.id}>
                    {f.kind === 'checkbox' ? 'Texto al lado de la casilla' : 'Texto junto al espacio'}
                  </label>
                  <div className="structRow">
                    <input
                      id={'name-' + f.id}
                      aria-label="Texto junto al campo"
                      placeholder={
                        f.kind === 'checkbox' ? 'Ej. Acepto las condiciones' : 'Ej. Nombre completo:'
                      }
                      maxLength={110}
                      value={rotulos[f.id] ?? rotuloDe(page, f)?.text ?? ''}
                      onFocus={() => setActive(f.id)}
                      onChange={(e) => {
                        const texto = e.target.value
                        const name = nombreLibre(texto.replace(/[:\s]+$/, ''), f.id) || f.name
                        setRotulos({ ...rotulos, [f.id]: texto })
                        editNew(f.id, { name, label: name })
                      }}
                    />
                    <button
                      className="danger"
                      title="Quitar campo creado"
                      onClick={() => editNew(f.id, null)}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <div className="structRow">
                    <label className="tick">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) => editNew(f.id, { required: e.target.checked })}
                      />
                      Obligatorio
                    </label>
                    {f.kind === 'text' && (
                      <label className="tick">
                        <input
                          type="checkbox"
                          checked={f.multiline}
                          onChange={(e) => editNew(f.id, { multiline: e.target.checked })}
                        />
                        Varias líneas
                      </label>
                    )}
                  </div>
                </>
              )}
              <Entry
                f={f}
                nuevo={isNew}
                value={formPage.fieldUpdates?.[f.id] ?? f.value}
                active={active === f.id}
                activate={() => setActive(f.id)}
                set={(value) =>
                  isNew ? editNew(f.id, { value }) : setUpdates({ ...updates, [f.id]: value })
                }
              />
            </div>
          )
        })}
      </>
    )
  }

  if (tab === 'tables') {
    const activate = (id: string) => {
      setActive(id)
      focus('cell-' + id)
    }
    if (grid)
      for (const c of grid.cells) {
        const id = cellKey(c)
        spots.push({
          ...c,
          key: id,
          active: active === id,
          title: 'Ir a celda ' + (c.row + 1) + ', ' + (c.col + 1),
          choose: () => activate(id),
          juntas: true,
          mover:
            grid.method === 'manual'
              ? (dx, dy) => {
                  const g = grids[which]
                  const x = clamp(g.x + dx, 0, page.w - g.w) - g.x
                  const y = clamp(g.y + dy, 0, page.h - g.h) - g.y
                  setGrids(
                    grids.map((o) =>
                      o === g ? manualGrid({ ...g, x: g.x + x, y: g.y + y }, g.rows, g.cols, g.id) : o,
                    ),
                  )
                }
              : undefined,
        })
      }
    const enCreacion = grid?.method === 'manual'
    // En una tabla con celdas unidas, o que ya trae sus líneas, los bordes son los del PDF
    const conBordes =
      !!grid && grid.method !== 'lines' && grid.cells.every((c) => c.colSpan === 1 && c.rowSpan === 1)
    const ponerTrazado = (x: Partial<Trazado>) => setTrazos({ ...trazos, [grid!.id]: { ...trazado!, ...x } })
    const selectedCell = grid?.cells.find((c) => cellKey(c) === active)
    pane =
      needOcr && !loading && !grid ? (
        ocrLink
      ) : (
        <>
          {(loading || grid) && (
            <h3>
              {enCreacion ? 'Tabla nueva' : 'Tablas de la página'}{' '}
              {!enCreacion && <span>{grids.length}</span>}
            </h3>
          )}
          {loading && !grid ? (
            <p>
              <LoaderCircle className="spin" /> Buscando líneas y columnas de texto…
            </p>
          ) : grid ? (
            <>
              <p>
                {enCreacion
                  ? 'Llena las celdas. Arrástrala en la hoja para acomodarla'
                  : 'Cambia las celdas y mira el resultado en la hoja'}
              </p>
              {enCreacion && tapaTexto(grid, page) && (
                <p className="noteAmber">Está encima de un texto. Arrástrala a un espacio libre</p>
              )}
              <select
                aria-label="Tabla activa"
                hidden={grids.length < 2}
                disabled={pending}
                value={which}
                onChange={(e) => {
                  setWhich(+e.target.value)
                  setActive('')
                  setValues({})
                }}
              >
                {grids.map((g, j) => (
                  <option key={g.id} value={j}>
                    Tabla {j + 1} · {g.rows} × {g.cols} ·{' '}
                    {(
                      {
                        lines: 'Bordes',
                        text: 'Sin bordes',
                        ocr: 'Escaneo',
                        manual: 'Nueva',
                        propia: 'Creada aquí',
                      } as Record<string, string>
                    )[g.method] || 'Detectada'}
                  </option>
                ))}
              </select>
              <div className="gridScroll">
                <table className="gridData">
                  <tbody>
                    {Array.from({ length: grid.rows }, (_, row) => (
                      <tr key={row}>
                        <th>{row + 1}</th>
                        {grid.cells
                          .filter((c) => c.row === row)
                          .sort((a, b) => a.col - b.col)
                          .map((c) => {
                            const id = cellKey(c)
                            return (
                              <td
                                key={id}
                                colSpan={c.colSpan}
                                rowSpan={c.rowSpan}
                                className={
                                  (id === active ? 'chosen ' : '') +
                                  (values[id] !== undefined && values[id] !== c.text ? 'modified' : '')
                                }
                              >
                                <input
                                  id={'cell-' + id}
                                  readOnly={!!c.locked}
                                  placeholder={c.locked ? 'Bloqueada' : '—'}
                                  maxLength={2200}
                                  title={
                                    c.locked
                                      ? 'El texto cruza los límites de la celda'
                                      : (values[id] ?? c.text)
                                  }
                                  aria-label={'Fila ' + (row + 1) + ', columna ' + (c.col + 1)}
                                  onFocus={() => setActive(id)}
                                  onKeyDown={(e) => {
                                    if (e.key !== 'Enter') return
                                    e.preventDefault()
                                    focus('cell-' + (row + (e.shiftKey ? -1 : 1)) + '-' + c.col)
                                  }}
                                  value={values[id] ?? c.text.replace(/\n/g, ' ')}
                                  onChange={(e) => setValues({ ...values, [id]: e.target.value })}
                                />
                              </td>
                            )
                          })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {conBordes && (
                <div className="structRow bordes">
                  <label>
                    Bordes
                    <select
                      aria-label="Bordes de la tabla"
                      value={trazado!.lineas}
                      onChange={(e) => ponerTrazado({ lineas: e.target.value as LineasTabla })}
                    >
                      {LINEAS.map(([id, nombre]) => (
                        <option key={id} value={id}>
                          {nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={trazado!.cabecera}
                      onChange={(e) => ponerTrazado({ cabecera: e.target.checked })}
                    />
                    Resaltar la primera fila
                  </label>
                </div>
              )}
              {selectedCell && (
                <div className="selectedCell">
                  <label>
                    Fila {selectedCell.row + 1} · Columna {selectedCell.col + 1}
                  </label>
                  {selectedCell.locked ? (
                    <small>Contenido ambiguo. Revisa los cuadros individuales de la página</small>
                  ) : (
                    <textarea
                      aria-label="Texto de la celda"
                      rows={2}
                      maxLength={2200}
                      value={values[active] ?? selectedCell.text}
                      onChange={(e) => setValues({ ...values, [active]: e.target.value })}
                    />
                  )}
                </div>
              )}
              <div className="structRow">
                <button
                  className="outline"
                  onClick={() =>
                    save(
                      new Blob([csv(grid, values)], { type: 'text/csv;charset=utf-8' }),
                      doc.name.replace(/\.pdf$/i, '') +
                        ' - tabla ' +
                        (which + 1) +
                        ' pág ' +
                        (n + 1) +
                        '.csv',
                    ).catch((e) => setError(e.message))
                  }
                >
                  <Download />
                  Descargar CSV
                </button>
                <small>
                  {cellChanges!.changes === 1 ? '1 celda editada' : `${cellChanges!.changes} celdas editadas`}
                </small>
              </div>
            </>
          ) : null}
          <div className={'manualGrid' + (grid ? '' : ' primera')}>
            {grid ? (
              <h4>{enCreacion ? 'Tamaño' : 'Crear otra tabla'}</h4>
            ) : (
              <>
                <h3>Crear una tabla</h3>
                <p>Elige el tamaño, pulsa el botón y toca la hoja donde irá</p>
              </>
            )}
            <div className="structRow">
              <label>
                Filas
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={nr || ''}
                  disabled={pending && !enCreacion}
                  onChange={(e) => medidas(+e.target.value, nc)}
                />
              </label>
              <label>
                Columnas
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={nc || ''}
                  disabled={pending && !enCreacion}
                  onChange={(e) => medidas(nr, +e.target.value)}
                />
              </label>
              <button
                className="outline"
                aria-pressed={draw === 'manual'}
                disabled={(pending && !enCreacion) || !cabe(nr, 80) || !cabe(nc, 24)}
                onClick={() => setDraw(draw ? undefined : 'manual')}
              >
                <SquareDashedMousePointer />
                {enCreacion ? 'Dibujar de nuevo' : 'Poner en la hoja'}
              </button>
            </div>
          </div>
        </>
      )
  }
  if (tab === 'flow') {
    function pick(ref: BoxRef) {
      const old = group.findIndex((r) => r.block.id === ref.block.id && r.page === ref.page)
      setGroup(old >= 0 ? group.filter((_, i) => i !== old) : [...group, ref])
    }
    const marked = (id: string) => group.findIndex((ref) => ref.page === n && ref.block.id === id)
    const mudando = !leer && source === undefined
    if (mudando)
      orden.forEach((x, k) =>
        spots.push({
          ...x,
          key: x.ids[0],
          badge: k + 1,
          active: active === x.ids[0],
          title: 'Mover · ' + x.texto.slice(0, 50),
          choose: () => {
            setActive(x.ids[0])
            focus('pieza-' + x.ids[0])
          },
          mover: (_, dy) => soltar(k, dy),
        }),
      )
    else
      ordered.forEach((b, j) => {
        const selected = marked(b.id)
        spots.push({
          ...bounds(b),
          key: b.id,
          title: 'Cuadro ' + (j + 1) + ' · ' + b.text.slice(0, 50),
          active: selected >= 0,
          badge: selected < 0 && !group.length ? j + 1 : selected >= 0 ? selected + 1 : undefined,
          choose: () => {
            if (source === undefined && !custom) pick({ block: b, page: n })
            else if (source !== undefined && selected < 0) {
              setGroup([...group, { block: b, page: n }])
              setSource((source + ' ' + b.text).trim())
            } else focus('flow-text')
          },
        })
      })
    pane =
      needOcr && !flow ? (
        ocrLink
      ) : (
        <>
          {source === undefined ? (
            <>
              <div className="structTabs modo" role="group" aria-label="Qué cambiar">
                {[false, true].map((x) => (
                  <button
                    key={String(x)}
                    aria-pressed={leer === x}
                    onClick={() => {
                      if (leer === x) return
                      if (pending) return setError('Aplica los cambios o pulsa Restablecer antes de seguir')
                      reset()
                      setLeer(x)
                    }}
                  >
                    {x ? 'Orden de lectura' : 'Mover en la hoja'}
                  </button>
                ))}
              </div>
              {mudando ? (
                <>
                  <p>Sube o baja cada parte con las flechas, o arrástrala en la hoja</p>
                  <div className="flowOrders mover">
                    {orden.map((x, k) => (
                      <div key={x.ids[0]} className={active === x.ids[0] ? 'picked' : ''}>
                        <button
                          id={'pieza-' + x.ids[0]}
                          title={x.texto.slice(0, 120)}
                          className="pickRow"
                          onClick={() => setActive(x.ids[0])}
                          onKeyDown={(e) => {
                            const hacia = { ArrowUp: -1, ArrowDown: 1 }[e.key]
                            if (!hacia) return
                            e.preventDefault()
                            if (puedeMover(orden, k, hacia)) mover(k, hacia)
                          }}
                        >
                          <b>{k + 1}</b>
                          <span>{x.texto}</span>
                        </button>
                        {[-1, 1].map((d) => (
                          <button
                            key={d}
                            title={(d < 0 ? 'Subir' : 'Bajar') + ' en la hoja, parte ' + (k + 1)}
                            disabled={!puedeMover(orden, k, d)}
                            onClick={() => mover(k, d)}
                          >
                            {d < 0 ? <ArrowUp /> : <ArrowDown />}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                  {!!lista && (
                    <small>Las líneas y los fondos que ya traía el PDF se quedan en su sitio</small>
                  )}
                </>
              ) : (
                <>
                  <h3>
                    Orden de lectura{' '}
                    <span>{ordered.length === 1 ? '1 cuadro' : `${ordered.length} cuadros`}</span>
                  </h3>
                  <p>
                    No cambia la hoja. Es el orden en que se lee y se copia el texto, y en que sale el archivo
                    TXT
                  </p>
                  <div className="structRow">
                    <button
                      className="outline"
                      disabled={!!group.length}
                      onClick={() => setCustom(readingOrder(page, 'auto').map((b) => b.id))}
                    >
                      <Columns2 />
                      Por columnas
                    </button>
                    <button
                      className="outline"
                      disabled={!!group.length}
                      onClick={() => setCustom(readingOrder(page, 'rows').map((b) => b.id))}
                    >
                      Por filas
                    </button>
                  </div>
                  <div className="flowOrders">
                    {ordered.map((b, j) => {
                      const k = marked(b.id)
                      return (
                        <div key={b.id} className={k >= 0 ? 'picked' : ''}>
                          <button
                            title={'Seleccionar cuadro ' + (j + 1)}
                            className="pickRow"
                            disabled={!!custom}
                            onClick={() => pick({ block: b, page: n })}
                          >
                            <b>{k >= 0 ? <Check /> : j + 1}</b>
                            <span>{b.text}</span>
                          </button>
                          {[-1, 1].map((d) => (
                            <button
                              key={d}
                              title={(d < 0 ? 'Subir' : 'Bajar') + ' cuadro ' + (j + 1)}
                              disabled={!!group.length || !ordered[j + d]}
                              onClick={() => setCustom(shift(ordered, j, d).map((o) => o.id))}
                            >
                              {d < 0 ? <ArrowUp /> : <ArrowDown />}
                            </button>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                  {!custom && (
                    <>
                      <h4>Redistribuir texto</h4>
                      <p>
                        Selecciona cuadros en el orden de lectura, incluso en otras páginas. Cada uno
                        conservará su tipografía y posición
                      </p>
                      {group.length > 0 && (
                        <div className="chain">
                          {group.map(({ page: i, block: b }, j) => (
                            <button key={i + b.id} onClick={() => pick({ page: i, block: b })} title={b.text}>
                              {j + 1} · pág. {i + 1}
                              <X />
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        className="outline"
                        disabled={group.length < 2}
                        onClick={() => {
                          setSource(
                            group
                              .map((g) => g.block.text)
                              .join(' ')
                              .replace(/\s+/g, ' ')
                              .trim(),
                          )
                          setError('')
                        }}
                      >
                        <MoveRight />
                        Editar en conjunto ({group.length})
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <h3>Texto entre cuadros</h3>
              <p>
                El párrafo se ajusta al ancho de cada cuadro. Pulsa otro cuadro en la página para añadirlo al
                final con su contenido
              </p>
              <textarea
                id="flow-text"
                aria-label="Texto enlazado"
                value={source}
                rows={8}
                onChange={(e) => setSource(e.target.value)}
              />
              <div className="sizeFlow">
                <label htmlFor="ratio">Tamaño relativo</label>
                <input
                  id="ratio"
                  type="range"
                  min="65"
                  max="100"
                  value={ratio}
                  onChange={(e) => setRatio(+e.target.value)}
                />
                <b>{ratio}%</b>
              </div>
              <div className="chain">
                {group.map(({ page: i, block: b }, j) => (
                  <button key={i + b.id} title={b.text} onClick={() => step(i)}>
                    {j + 1} · pág. {i + 1} · {flow?.count[j]} lín
                  </button>
                ))}
              </div>
              <button
                className="outline"
                onClick={() => {
                  setSource(undefined)
                  setRatio(100)
                }}
              >
                <MousePointer2 />
                Descartar texto y volver
              </button>
              {flowWarning && (
                <p className="noteAmber">
                  Hay cuadros superpuestos. Comprueba las posiciones en la vista previa
                </p>
              )}
            </>
          )}
        </>
      )
  }
  return (
    <div className="shade structureShade">
      <div
        className="structure"
        role="dialog"
        aria-modal="true"
        aria-label="Estructura del documento"
        tabIndex={-1}
        ref={root}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            leave()
          }
          if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault()
            submit()
          }
          if (e.key === 'Tab') {
            const all = Array.from(
              root.current!.querySelectorAll<HTMLElement>(
                'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)',
              ),
            )
            if (e.shiftKey && e.target === all[0]) {
              e.preventDefault()
              all.at(-1)?.focus()
            } else if (!e.shiftKey && e.target === all.at(-1)) {
              e.preventDefault()
              all[0]?.focus()
            }
          }
        }}
      >
        <div className="structHead">
          <strong>
            <GripVertical />
            Estructura
          </strong>
          <div className="structTabs">
            {tabs.map(([id, name, Icon]) => (
              <button key={id} aria-pressed={tab === id} onClick={() => changeTab(id)} disabled={busy}>
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <button title="Cerrar estructura" onClick={leave} disabled={busy}>
            <X />
          </button>
        </div>
        <div className="structMain" inert={busy || discard}>
          <StructureView
            session={doc.key}
            p={view}
            spots={spots}
            index={n}
            count={pages.length}
            jump={step}
            finish={create}
            draw={
              draw
                ? draw === 'manual'
                  ? 'Toca donde irá la tabla, o arrastra para darle tamaño'
                  : 'Toca donde irá, o arrastra para darle tamaño'
                : undefined
            }
          />
          <div className="structPane">
            <div className="structBody" key={tab}>
              {pane}
            </div>
            <div className="structSave">
              {(error || attention) && (
                <div role="alert">
                  <TriangleAlert />
                  {attention || error}
                </div>
              )}
              <div className="structRow">
                <button
                  onClick={reset}
                  disabled={!pending && !group.length && !error && !draw}
                  title="Restablecer"
                >
                  <RotateCcw />
                  Restablecer
                </button>
                <button className="primary" onClick={submit} disabled={!canSave || busy}>
                  {busy ? <LoaderCircle className="spin" /> : <Check />}
                  {custom ? 'Guardar orden' : 'Aplicar cambios'}
                </button>
              </div>
            </div>
          </div>
        </div>
        {discard && (
          <div className="structConfirm">
            <div>
              <h3>Hay cambios sin aplicar</h3>
              <p>Si cierras esta ventana se perderán</p>
              <div className="structRow">
                <button className="outline" onClick={() => setDiscard(false)}>
                  Seguir editando
                </button>
                <button className="danger" onClick={close}>
                  Descartar cambios
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
