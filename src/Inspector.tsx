import { scanCandidate } from './model'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeftRight,
  ArrowUpDown,
  Bold,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Italic,
  Minus,
  PanelRightClose,
  Plus,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  WrapText,
  TriangleAlert,
  TextCursorInput,
  Image as Photo,
  Highlighter,
  StickyNote,
  ScanText,
  MousePointer2,
  Type,
  RotateCcw,
} from 'lucide-react'
import { clamp, round, issue, fitSuggestion, noteColors, rotateCenter, type Block, type Sheet } from './model'
import { Cambiar, Orden, PanelImagen } from './BarraImagen'
import { EnTodas, type Serie } from './EnTodas'
import { esFoto, girar, type AccionImagen } from './imagenModelo'
import { NOMBRES, PanelFigura, PanelVarios } from './BarraDibujo'
import { esFigura } from './dibujoModelo'
import { esLinea, esMarca } from './figuras'
import { porCargar } from './letras'
import { OpcionesLetra } from './OpcionesLetra'

export function NumberBox({
  value,
  min,
  max,
  step = 1,
  onSet,
  title,
  prefix,
  suffix,
  buttons = false,
}: {
  value: number
  min: number
  max: number
  step?: number
  onSet: (n: number) => void
  title: string
  prefix?: ReactNode
  suffix?: string
  buttons?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  useEffect(() => setDraft(null), [value])
  const apply = (n: number) => {
    setDraft(null)
    if (Number.isFinite(n) && n !== value) onSet(round(clamp(n, min, max)))
  }
  return (
    <div className={'field number ' + (buttons ? 'stepper' : '')} title={title}>
      {prefix && <span>{prefix}</span>}
      {buttons && (
        <button title={'Reducir ' + title.toLowerCase()} onClick={() => apply(value - step)}>
          <Minus />
        </button>
      )}
      <input
        inputMode="decimal"
        aria-label={title}
        value={draft ?? round(value)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            apply(value + (e.key === 'ArrowUp' ? step : -step))
          }
          if (e.key === 'Escape') setDraft(null)
        }}
        onBlur={() => {
          if (draft?.trim()) apply(Number(draft.replace(',', '.')))
          else setDraft(null)
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
      {buttons && (
        <button title={'Aumentar ' + title.toLowerCase()} onClick={() => apply(value + step)}>
          <Plus />
        </button>
      )}
    </div>
  )
}
const colors = ['#1c242c', '#606979', '#ffffff', '#e54043', '#f58a21', '#19a66a', '#2964f5', '#8a52dc']
function Color({ b, change }: { b: Block; change: (delta: Partial<Block>, group?: string) => void }) {
  const [hex, setHex] = useState<string | null>(null)
  return (
    <div className="colorEditor">
      <div className="field hex">
        <label title="Elegir un color" style={{ background: b.color }}>
          <input
            type="color"
            aria-label="Elegir un color"
            value={b.color}
            onChange={(e) => change({ color: e.target.value }, 'color')}
          />
        </label>
        <input
          aria-label="Color hexadecimal"
          value={hex ?? b.color.toUpperCase()}
          maxLength={7}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setHex(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={() => {
            if (hex && /^#?[\da-f]{6}$/i.test(hex)) change({ color: '#' + hex.replace('#', '') })
            setHex(null)
          }}
        />
        <ChevronDown onClick={(e) => e.currentTarget.parentElement?.querySelector('input')?.click()} />
      </div>
      <div className="palette">
        {colors.map((c) => (
          <button
            key={c}
            title={c}
            aria-label={'Usar ' + c}
            className={b.color.toLowerCase() === c ? 'chosen' : ''}
            onClick={() => change({ color: c })}
            style={{ background: c, color: c === '#ffffff' ? '#333' : 'white' }}
          >
            {b.color.toLowerCase() === c && <Check />}
          </button>
        ))}
      </div>
    </div>
  )
}
type Props = {
  p: Sheet
  b?: Block
  selectImage: (id: string) => void
  fonts: string[]
  close: () => void
  duplicate: () => void
  remove: () => void
  change: (delta: Partial<Block>, group?: string) => void
  add: () => void
  ocr: () => void
  edit: () => void
  /** Abre Estructura en la tabla elegida. */
  editarTabla: () => void
  reset: () => void
  split: () => void
  fragment: boolean
  recorte: boolean
  serie?: Serie
  ajustarImagen: (accion: AccionImagen) => void
  /** Varios objetos elegidos a la vez. */
  varios: Parameters<typeof PanelVarios>[0]
}
export function Inspector({
  p,
  b,
  fonts,
  selectImage,
  close,
  change,
  duplicate,
  remove,
  add,
  ocr,
  edit,
  editarTabla,
  reset,
  split,
  fragment,
  recorte,
  serie,
  ajustarImagen,
  varios,
}: Props) {
  const [position, setPosition] = useState(false)
  // Una letra que se descarga se pone al llegar, porque los renglones se miden con ella
  const [porPoner, setPorPoner] = useState('')
  const vivo = useRef({ id: b?.id, change, font: '' })
  Object.assign(vivo.current, { id: b?.id, change })
  async function ponerLetra(font: string) {
    const { id } = vivo.current
    vivo.current.font = font
    setPorPoner(font)
    await porCargar([font])
    // Mientras llegaba se pudo elegir otra letra u otro texto
    if (vivo.current.font !== font) return
    setPorPoner('')
    if (vivo.current.id === id) vivo.current.change({ font })
  }
  const text = b?.kind === 'text',
    scan = scanCandidate(p) && !p.blocks.some((x) => x.kind === 'text')
  const ocrEdited = p.ocr && p.recognized?.some((item) => p.hidden.includes(item.id))
  const warn = b ? issue(p, b) : ''
  const Figura = esFigura(b) ? NOMBRES[b.shape][1] : Highlighter
  const fit = useMemo(() => (warn && text && b ? fitSuggestion(p, b, b.text) : null), [p, b, warn, text])
  const original = b?.originalFont?.replace(/^[A-Z]{6}\+/, '') || ''
  const fallback =
    original &&
    !original
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .startsWith(b?.font.toLowerCase().replaceAll(' ', '') || '')
  return (
    <aside className="inspector">
      <div className="sideTitle">
        Propiedades
        <button title="Ocultar propiedades" onClick={close}>
          <PanelRightClose />
        </button>
      </div>
      {!b && varios.cuantos ? (
        <PanelVarios {...varios} />
      ) : !b ? (
        <div className="nothing">
          {scan ? <ScanText /> : <MousePointer2 />}
          <h3>{scan ? 'Página sin texto digital' : 'Selecciona un elemento'}</h3>
          <p>
            {scan
              ? 'Reconoce el texto de la imagen para corregirlo'
              : 'Haz clic en un texto para editar su contenido y ajustar el formato'}
          </p>
          {scan && (
            <button className="primary" onClick={ocr}>
              <ScanText /> Reconocer texto
            </button>
          )}
          {p.ocr && p.blocks.some((item) => item.embedded) && (
            <p>
              {ocrEdited
                ? 'Para mover imágenes sin desalinear las correcciones, deshaz las ediciones de OCR'
                : 'Seleccionar una imagen desactiva el OCR de esta página. Puedes repetirlo después'}
            </p>
          )}
          {!ocrEdited && p.blocks.some((item) => item.embedded) && (
            <div className="imageList">
              {p.blocks
                .filter((item) => item.embedded)
                .map((item, n) => (
                  <button key={item.id} onClick={() => selectImage(item.id)}>
                    <Photo />
                    Imagen {n + 1} · {Math.round(item.w)} × {Math.round(item.h)} pt
                  </button>
                ))}
            </div>
          )}
          <button className="outline" onClick={add}>
            <Type /> Añadir texto
          </button>
        </div>
      ) : (
        <div className="propScroll" key={b.id}>
          {b.note && (
            <section>
              <h3 className="lineTitle">
                <StickyNote />
                Color de la nota
              </h3>
              <div className="palette notas">
                {noteColors.map(([color, name]) => (
                  <button
                    key={color}
                    title={name}
                    aria-label={'Papel ' + name.toLowerCase()}
                    className={b.note === color ? 'chosen' : ''}
                    onClick={() => change({ note: color })}
                    style={{ background: color, color: '#333' }}
                  >
                    {b.note === color && <Check />}
                  </button>
                ))}
                <label title="Otro color" style={{ background: b.note }}>
                  <Plus />
                  <input
                    type="color"
                    aria-label="Otro color para la nota"
                    value={b.note}
                    onChange={(e) => change({ note: e.target.value }, 'papel')}
                  />
                </label>
              </div>
            </section>
          )}
          {text ? (
            <section>
              {fragment && !b.note && (
                <button className="separate" onClick={split}>
                  Separar selección en otro cuadro
                </button>
              )}
              <h3>Tipografía</h3>
              <div className="select field family">
                <span>Aa</span>
                <select
                  aria-label="Fuente"
                  title={'Fuente original: ' + (original || b.font)}
                  value={porPoner || b.font}
                  onChange={(e) => ponerLetra(e.target.value)}
                >
                  <OpcionesLetra letras={fonts} />
                </select>
                <ChevronDown />
              </div>
              {b.ocr ? (
                <small>Texto reconocido por OCR. Revisa cada palabra</small>
              ) : fallback ? (
                <small>
                  Al editar, {b.font} sustituirá a {original}
                </small>
              ) : null}
              <div className="sizeStyle">
                <NumberBox
                  title="Tamaño"
                  value={b.size}
                  onSet={(n) => change({ size: n })}
                  min={2}
                  max={600}
                  suffix="pt"
                  buttons
                />
                <div className="select field weight">
                  <select
                    aria-label="Estilo"
                    value={Number(b.bold) + 2 * Number(b.italic)}
                    onChange={(e) =>
                      change({
                        bold: !!(+e.target.value & 1),
                        italic: !!(+e.target.value & 2),
                      })
                    }
                  >
                    <option value={0}>Normal</option>
                    <option value={1}>Negrita</option>
                    <option value={2}>Cursiva</option>
                    <option value={3}>Ambas</option>
                  </select>
                  <ChevronDown />
                </div>
              </div>
              <div className="segments">
                {(
                  [
                    ['bold', 'Negrita (Ctrl+B)', Bold],
                    ['italic', 'Cursiva (Ctrl+I)', Italic],
                    ['underline', 'Subrayado (Ctrl+U)', Underline],
                    ['strike', 'Tachado', Strikethrough],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    title={label}
                    aria-label={label}
                    aria-pressed={b[key]}
                    onClick={() => change({ [key]: !b[key] })}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section>
              <h3 className="lineTitle">
                {b.kind === 'image' ? (
                  <>
                    <Photo />
                    {b.embedded ? 'Imagen del PDF' : 'Imagen'}
                  </>
                ) : esFigura(b) ? (
                  <>
                    <Figura />
                    {NOMBRES[b.shape][0]}
                  </>
                ) : (
                  <>
                    <Highlighter />
                    Resaltado
                  </>
                )}
              </h3>
              {esFigura(b) ? (
                <PanelFigura b={b} change={change}>
                  {b.shape === 'tabla' ? (
                    <button className="outline" onClick={editarTabla}>
                      <Table2 />
                      Editar celdas y bordes
                    </button>
                  ) : (
                    <Orden p={p} b={b} hacer={ajustarImagen} />
                  )}
                </PanelFigura>
              ) : esFoto(b) ? (
                <PanelImagen
                  p={p}
                  b={b}
                  recorte={recorte}
                  serie={serie}
                  hacer={ajustarImagen}
                  change={change}
                />
              ) : (
                b.kind === 'image' && (
                  <>
                    <p className="imageTip">
                      Arrastra para mover. Usa las esquinas para cambiar el tamaño o Mayús para ajustar ancho y
                      alto por separado
                    </p>
                    <div className="opciones">
                      <Cambiar hacer={ajustarImagen} />
                    </div>
                  </>
                )
              )}
            </section>
          )}
          {b.kind !== 'image' && (
            <section>
              <h3>{text ? 'Color del texto' : 'Color'}</h3>
              <Color b={b} change={change} />
            </section>
          )}
          {text && (
            <section>
              <h3>Párrafo</h3>
              <div className="segments">
                {(
                  [
                    ['left', 'Izquierda', AlignLeft],
                    ['center', 'Centrar', AlignCenter],
                    ['right', 'Derecha', AlignRight],
                    ['justify', 'Justificar', AlignJustify],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    title={label}
                    aria-label={label}
                    aria-pressed={b.align === key}
                    onClick={() => change({ align: key })}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
              <div className="row metrics">
                <label>
                  Interlineado
                  <NumberBox
                    title="Interlineado"
                    min={0.5}
                    max={5}
                    step={0.1}
                    value={b.lineHeight}
                    prefix={<ArrowUpDown />}
                    onSet={(n) => change({ lineHeight: n })}
                  />
                </label>
                <label>
                  Espaciado
                  <NumberBox
                    title="Espaciado entre letras"
                    min={-5}
                    max={30}
                    step={0.1}
                    value={b.letterSpacing}
                    prefix={<ArrowLeftRight />}
                    onSet={(n) => change({ letterSpacing: n })}
                  />
                </label>
              </div>
              {b.text.includes('\n') && (
                <button
                  className="inlineAction"
                  onClick={() =>
                    change({
                      text: b.text.replace(/ *\n */g, ' '),
                      fixed: true,
                    })
                  }
                >
                  <WrapText />
                  Unir líneas del párrafo
                </button>
              )}
              {!fragment && !b.note && (b.lines?.length || b.text.split('\n').length) > 1 && (
                <button className="inlineAction" onClick={split}>
                  <TextCursorInput />
                  Separar por líneas
                </button>
              )}
            </section>
          )}
          <section className="coords">
            <button aria-expanded={position} onClick={() => setPosition(!position)}>
              <h3>Posición y tamaño</h3>
              {position ? <ChevronDown /> : <ChevronRight />}
            </button>
            {position && (
              <div className="row metrics">
                {(['x', 'y', 'w', 'h'] as const)
                  .filter((k) => k !== 'h' || !(text || esLinea(b)))
                  .filter((k) => b.shape !== 'tabla' || k === 'x' || k === 'y')
                  .map((k) => (
                    <NumberBox
                      key={k}
                      title={
                        {
                          x: 'Posición X',
                          y: 'Posición Y',
                          w: esLinea(b) ? 'Largo' : 'Ancho',
                          h: 'Alto',
                        }[k]
                      }
                      prefix={{ x: 'X', y: 'Y', w: 'An', h: 'Al' }[k]}
                      value={b[k]}
                      min={k === 'x' || k === 'y' ? 0 : 2}
                      max={k === 'x' || k === 'w' ? p.w : p.h}
                      suffix="pt"
                      onSet={(n) => change(k === 'w' ? { w: n, fixed: true } : { [k]: n })}
                    />
                  ))}
                {((text && !b.note) || esFoto(b) || (esFigura(b) && !esMarca(b.shape) && b.shape !== 'tabla')) && (
                  <NumberBox
                    title={'Rotación ' + (text ? 'del texto' : esFigura(b) ? 'del dibujo' : 'de la imagen')}
                    min={-360}
                    max={360}
                    value={b.angle || 0}
                    suffix="°"
                    prefix={<RotateCcw />}
                    onSet={(angle) => change(text ? rotateCenter(b, p, angle) : girar(b, p, angle))}
                  />
                )}
              </div>
            )}
          </section>
          {warn && (
            <p className="warn">
              <TriangleAlert />
              <span>
                {warn}
                {fit && fit < b.size && (
                  <button onClick={() => change({ size: fit, fixed: true })}>
                    Ajustar texto a {fit.toLocaleString('es-CO')} pt
                  </button>
                )}
              </span>
            </p>
          )}
          {!esFoto(b) && b.shape !== 'tabla' && serie && serie.paginas > 1 && (
            <section className="opciones">
              <EnTodas serie={serie} hacer={ajustarImagen} />
            </section>
          )}
          <div className="objectActions">
            {text && (
              <button title="Editar contenido" onClick={edit}>
                <TextCursorInput />
                Editar
              </button>
            )}
            {!b.embedded && (
              <button title="Duplicar (Ctrl+D)" onClick={duplicate}>
                <Copy />
                Duplicar
              </button>
            )}
            {(b.native || b.embedded) && b.changed && (
              <button
                title={b.embedded ? 'Restaurar imagen original' : 'Restaurar texto original'}
                onClick={reset}
              >
                <RotateCcw />
              </button>
            )}
            <button className="danger" title="Eliminar objeto (Supr)" onClick={remove}>
              <Trash2 />
              {b.embedded && 'Eliminar imagen'}
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}
