// Controles que aparecen junto a la tabla, la imagen o la cita que se está tocando, y se van al soltarla.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Columns3,
  Combine,
  Pencil,
  Rows3,
  Split,
  Trash2,
} from 'lucide-react'
import { TextSelection, type Command, type EditorState } from 'prosemirror-state'
import {
  addColumnAfter,
  CellSelection,
  deleteColumn,
  deleteRow,
  isInTable,
  mergeCells,
  selectedRect,
  setCellAttr,
  splitCell,
} from 'prosemirror-tables'
import type { EditorView } from 'prosemirror-view'
import {
  agregarFila,
  alinear,
  borrarPieza,
  borrarTabla,
  cambiarIndice,
  conAnchos,
  ponerEnTabla,
  type Lectura,
} from './acciones'
import { pasarFigura } from './arrastre'
import type { Item } from './apa'
import { Boton } from './Barra'
import { borrarCita, cambiarCita, citaEn, fuentesDe, normaDe } from './citas'
import type { Lineas } from './esquema'
import { conNumeros, type IndiceDe } from './formatos'
import { FICHAS } from './fuentes'
import { NORMAS } from './normas'

const LINEAS: [Lineas, string][] = [
  ['todas', 'Con líneas'],
  ['apa', 'Estilo APA'],
  ['ninguna', 'Sin líneas'],
]
const INDICES: [IndiceDe, string][] = [
  ['titulos', 'De títulos'],
  ['tablas', 'De tablas'],
  ['figuras', 'De figuras'],
]
const FONDOS = [null, '#edeff2', '#fdebeb', '#fff1a3', '#d2efc4', '#cbe5fb']

type Props = {
  view: EditorView
  state: EditorState
  l: Lectura
  superficie: RefObject<HTMLDivElement | null>
  /** Cambia cuando la hoja se mueve de sitio: otro zoom, un panel que se abre… */
  vista: string
  hacer: (c: Command) => void
  /** Abre la cita elegida para cambiarla. */
  citar: () => void
}
export function Contexto({ view, state, l, superficie, vista, hacer, citar }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const [donde, setDonde] = useState<{ x: number; y: number }>()
  const enTabla = isInTable(state)
  const rect = enTabla ? selectedRect(state) : undefined
  // Una cita dentro de una tabla muestra lo suyo
  const { cita } = l
  const pos = cita?.pos ?? (rect ? rect.tableStart - 1 : (l.figura ?? l.indice)?.pos)
  const norma = normaDe(state.doc)
  // Se coloca sobre la pieza; si no cabe arriba, se queda pegada al borde de la vista
  useLayoutEffect(() => {
    const zona = superficie.current
    if (pos == null || !zona || !caja.current) return
    const medir = () => {
      const el = view.nodeDOM(pos) as HTMLElement | null
      if (!el?.getBoundingClientRect || !caja.current) return
      const dentro = l.figura ? (el.querySelector('span') ?? el) : el
      // Una cita partida en dos renglones se señala donde empieza
      const c = cita
        ? (dentro.getClientRects()[0] ?? el.getBoundingClientRect())
        : dentro.getBoundingClientRect()
      const z = zona.getBoundingClientRect()
      const w = caja.current.offsetWidth
      const visible = c.bottom > z.top + 60 && c.top < z.bottom - 30
      const arriba = z.top + 34
      // Arriba de una imagen que ya toca el borde la taparía: pasa debajo
      const debajo = (!!l.figura || !!cita) && c.top - 48 < arriba && c.bottom + 54 < z.bottom
      setDonde(
        visible
          ? {
              x: Math.max(z.left + 8, Math.min(z.right - w - 8, c.left + c.width / 2 - w / 2)),
              y: debajo ? c.bottom + 14 : Math.max(arriba, c.top - 48),
            }
          : undefined,
      )
    }
    medir()
    const cuadro = requestAnimationFrame(medir)
    zona.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => {
      cancelAnimationFrame(cuadro)
      zona.removeEventListener('scroll', medir)
      window.removeEventListener('resize', medir)
    }
  }, [pos, state.doc, vista])
  if (pos == null) return null
  const varias = state.selection instanceof CellSelection && state.selection.ranges.length > 1
  return (
    <div
      ref={caja}
      className="escContexto"
      role="toolbar"
      aria-label={cita ? 'Cita' : enTabla ? 'Tabla' : l.indice ? 'Índice' : 'Imagen'}
      style={donde ? { left: donde.x, top: donde.y } : { visibility: 'hidden' }}
      onMouseDown={(e) => {
        if (!/^(SELECT|INPUT)$/.test((e.target as HTMLElement).tagName)) e.preventDefault()
      }}
    >
      {cita ? (
        <>
          {(conNumeros(norma)
            ? ([
                ['parentesis', NORMAS[norma].ejemplo, 'Solo el número'],
                ['narrativa', 'Autor ' + NORMAS[norma].ejemplo, 'Con el autor'],
              ] as const)
            : ([
                ['parentesis', '(Autor, año)', 'Entre paréntesis'],
                ['narrativa', 'Autor (año)', 'Dentro de la oración'],
              ] as const)
          ).map(([id, n, titulo]) => (
            <Boton
              key={id}
              titulo={titulo}
              activo={cita.modo === id}
              hacer={() => hacer(cambiarCita(cita.pos, { modo: id }))}
            >
              {n}
            </Boton>
          ))}
          <i className="separator" />
          {cita.items.length === 1 && conPagina(state, cita.items[0]) && (
            <PaginaCita key={cita.pos} view={view} pos={cita.pos} item={cita.items[0]} />
          )}
          <Boton titulo="Cambiar la cita" tecla="Enter" hacer={citar}>
            <Pencil />
          </Boton>
          <Boton titulo="Borrar la cita" hacer={() => hacer(borrarCita(cita.pos))}>
            <Trash2 />
          </Boton>
        </>
      ) : rect ? (
        <>
          <button title="Agregar una fila debajo" onClick={() => hacer(agregarFila(rect.bottom))}>
            <Rows3 />
            Fila
          </button>
          <button
            title="Agregar una columna a la derecha"
            onClick={() => hacer(conAnchos(addColumnAfter, 'mas', 'right'))}
          >
            <Columns3 />
            Columna
          </button>
          <i className="separator" />
          <Boton titulo="Quitar la fila" hacer={() => hacer(rect.map.height === 1 ? borrarTabla : deleteRow)}>
            <Rows3 className="menos" />
          </Boton>
          <Boton
            titulo="Quitar la columna"
            hacer={() => hacer(rect.map.width === 1 ? borrarTabla : conAnchos(deleteColumn, 'menos', 'left'))}
          >
            <Columns3 className="menos" />
          </Boton>
          {varias && (
            <Boton titulo="Unir las celdas elegidas" hacer={() => hacer(mergeCells)}>
              <Combine />
            </Boton>
          )}
          {splitCell(state) && (
            <Boton titulo="Separar la celda" hacer={() => hacer(splitCell)}>
              <Split />
            </Boton>
          )}
          <i className="separator" />
          <div className="fondos" role="group" aria-label="Color de la celda">
            {FONDOS.map((c) => (
              <button
                key={c ?? 'no'}
                title={c ? 'Color de la celda' : 'Celda sin color'}
                aria-label={c ? 'Color ' + c : 'Sin color'}
                onClick={() => hacer(setCellAttr('fondo', c))}
              >
                <i style={{ background: c ?? 'var(--color-page)' }} className={c ? '' : 'nada'} />
              </button>
            ))}
          </div>
          <select
            aria-label="Líneas de la tabla"
            value={rect.table.attrs.lineas}
            onChange={(e) => hacer(ponerEnTabla('lineas', e.target.value))}
          >
            {LINEAS.map(([id, n]) => (
              <option key={id} value={id}>
                {id === 'apa' && conNumeros(norma) ? 'Solo horizontales' : n}
              </option>
            ))}
          </select>
          <Boton titulo="Borrar la tabla" hacer={() => hacer(borrarTabla)}>
            <Trash2 />
          </Boton>
        </>
      ) : l.indice ? (
        <>
          <select
            aria-label="Qué lista este índice"
            value={l.indice.de}
            onChange={(e) => hacer(cambiarIndice(l.indice!.pos, e.target.value as IndiceDe))}
          >
            {INDICES.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
          <Boton titulo="Borrar el índice" hacer={() => hacer(borrarPieza)}>
            <Trash2 />
          </Boton>
        </>
      ) : (
        <>
          {(
            [
              ['left', AlignLeft, 'A la izquierda'],
              ['center', AlignCenter, 'Al centro'],
              ['right', AlignRight, 'A la derecha'],
            ] as const
          ).map(([id, I, n]) => (
            <Boton
              key={id}
              titulo={n}
              activo={l.figura!.x == null && l.figura!.alinear === id}
              hacer={() => hacer(alinear(id))}
            >
              <I />
            </Boton>
          ))}
          <i className="separator" />
          <Boton titulo="Subir un párrafo" hacer={() => hacer(pasarFigura(-1))}>
            <ArrowUp />
          </Boton>
          <Boton titulo="Bajar un párrafo" hacer={() => hacer(pasarFigura(1))}>
            <ArrowDown />
          </Boton>
          <i className="separator" />
          <Boton titulo="Borrar la imagen" hacer={() => hacer(borrarPieza)}>
            <Trash2 />
          </Boton>
        </>
      )}
    </div>
  )
}

const conPagina = (state: EditorState, { id }: Item) => {
  const f = fuentesDe(state.doc).find((x) => x.id === id)
  return !!f && !FICHAS[f.tipo].soloTexto
}
/** La página se escribe aquí mismo y entra en la cita al terminar. */
function PaginaCita({ view, pos, item }: { view: EditorView; pos: number; item: Item }) {
  const [v, setV] = useState(item.pagina ?? '')
  useEffect(() => setV(item.pagina ?? ''), [item])
  const guardar = () => {
    const x = v.trim()
    const ahora = view.isDestroyed ? undefined : citaEn(view.state.doc, pos)?.items
    if (ahora?.[0]?.id !== item.id || (ahora[0].pagina ?? '') === x) return
    cambiarCita(pos, { items: [{ ...item, pagina: x || undefined }] })(view.state, view.dispatch)
  }
  const alIrse = useRef(guardar)
  alIrse.current = guardar
  useEffect(() => () => alIrse.current(), [])
  return (
    <label className="paginaCita">
      Página
      <input
        value={v}
        maxLength={30}
        placeholder="Nº"
        title="15, 15-20, párr. 3, cap. 2 o 1:25"
        onChange={(e) => setV(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return
          e.preventDefault()
          e.stopPropagation()
          if (e.key === 'Enter') guardar()
          view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + 1)))
          view.focus()
        }}
      />
    </label>
  )
}
