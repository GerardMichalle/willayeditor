// Controles que aparecen junto a la tabla o la imagen que se está tocando, y se van al soltarla.
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Columns3,
  Combine,
  Rows3,
  Split,
  Trash2,
} from 'lucide-react'
import { deleteSelection } from 'prosemirror-commands'
import type { Command, EditorState } from 'prosemirror-state'
import {
  addColumnAfter,
  CellSelection,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
  mergeCells,
  selectedRect,
  setCellAttr,
  splitCell,
} from 'prosemirror-tables'
import type { EditorView } from 'prosemirror-view'
import { agregarFila, alinear, conAnchos, ponerEnTabla, type Lectura } from './acciones'
import { pasarFigura } from './arrastre'
import { Boton } from './Barra'
import type { Lineas } from './esquema'

const LINEAS: [Lineas, string][] = [
  ['todas', 'Con líneas'],
  ['apa', 'Estilo APA'],
  ['ninguna', 'Sin líneas'],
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
}
export function Contexto({ view, state, l, superficie, vista, hacer }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const [donde, setDonde] = useState<{ x: number; y: number }>()
  const enTabla = isInTable(state)
  const rect = enTabla ? selectedRect(state) : undefined
  const pos = rect ? rect.tableStart - 1 : l.figura?.pos
  // Se coloca sobre la pieza; si no cabe arriba, se queda pegada al borde de la vista
  useLayoutEffect(() => {
    const zona = superficie.current
    if (pos == null || !zona || !caja.current) return
    const medir = () => {
      const el = view.nodeDOM(pos) as HTMLElement | null
      if (!el?.getBoundingClientRect || !caja.current) return
      const dentro = l.figura ? (el.querySelector('span') ?? el) : el
      const c = dentro.getBoundingClientRect()
      const z = zona.getBoundingClientRect()
      const w = caja.current.offsetWidth
      const visible = c.bottom > z.top + 60 && c.top < z.bottom - 30
      const arriba = z.top + 34
      // Arriba de una imagen que ya toca el borde la taparía: pasa debajo
      const debajo = !!l.figura && c.top - 48 < arriba && c.bottom + 54 < z.bottom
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
  /** Quitar la última fila o columna es quitar la tabla. */
  const borrarTabla: Command = (s, d) => deleteTable(s, d)
  return (
    <div
      ref={caja}
      className="escContexto"
      role="toolbar"
      aria-label={enTabla ? 'Tabla' : 'Imagen'}
      style={donde ? { left: donde.x, top: donde.y } : { visibility: 'hidden' }}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== 'SELECT') e.preventDefault()
      }}
    >
      {rect ? (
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
                {n}
              </option>
            ))}
          </select>
          <Boton titulo="Borrar la tabla" hacer={() => hacer(borrarTabla)}>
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
          <Boton titulo="Borrar la imagen" hacer={() => hacer(deleteSelection)}>
            <Trash2 />
          </Boton>
        </>
      )}
    </div>
  )
}
