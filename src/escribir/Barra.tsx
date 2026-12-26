// Barra de herramientas del modo de escritura. Lo de tablas e imágenes solo aparece al tocar una.
import { memo, useState, type ReactNode } from 'react'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  CaseSensitive,
  Check,
  FilePlus,
  Highlighter,
  Image as ImageIcon,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Minus,
  Plus,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  TableOfContents,
  Quote,
  Type,
  Underline,
  Undo2,
  UnfoldVertical,
} from 'lucide-react'
import type { Command } from 'prosemirror-state'
import {
  alinear,
  alternar,
  alternarPeso,
  cambiarMayusculas,
  cambiarTamano,
  INDICES,
  insertarIndice,
  insertarTabla,
  limpiar,
  ponerEstilo,
  ponerLista,
  ponerMarca,
  ponerMedida,
  saltoDeHoja,
  sangrar,
  TECLAS,
  type Lectura,
} from './acciones'
import { esquema, familia } from './esquema'
import { estiloDe, FORMATOS, type Alinear, type EstiloId, type FormatoId, type IndiceDe } from './formatos'
import { Menu } from './Menu'
import { MenuLetras } from './MenuLetras'

const M = esquema.marks
const TINTAS = [
  ['', 'Automático'],
  ['#55575c', 'Gris'],
  ['#c51f1f', 'Rojo'],
  ['#c97a10', 'Naranja'],
  ['#16793f', 'Verde'],
  ['#1d4fc4', 'Azul'],
  ['#6b3fb5', 'Morado'],
] as const
const FONDOS = [
  ['', 'Sin resaltar'],
  ['#fff1a3', 'Amarillo'],
  ['#d2efc4', 'Verde'],
  ['#cbe5fb', 'Celeste'],
  ['#ffd3de', 'Rosado'],
  ['#ffdcb3', 'Naranja'],
] as const
const ALINEAR: [Alinear, string, typeof AlignLeft, string][] = [
  ['left', 'Alinear a la izquierda', AlignLeft, 'Ctrl+Mayús+L'],
  ['center', 'Centrar', AlignCenter, 'Ctrl+Mayús+E'],
  ['right', 'Alinear a la derecha', AlignRight, 'Ctrl+Mayús+R'],
  ['justify', 'Justificar', AlignJustify, 'Ctrl+Mayús+J'],
]
const INTERLINEAR = [1, 1.15, 1.5, 2, 2.5, 3]
// Se guardan ya armados: crear uno en cada tecla se nota en una computadora lenta
const CON = [0, 1, 2].map((dec) => new Intl.NumberFormat('es-PE', { maximumFractionDigits: dec }))
export const numero = (n: number, dec = 2) => CON[dec].format(n)

export const Boton = ({
  titulo,
  tecla,
  activo,
  children,
  hacer,
  disabled,
}: {
  titulo: string
  tecla?: string
  activo?: boolean
  children: ReactNode
  hacer: () => void
  disabled?: boolean
}) => (
  <button
    title={titulo + (tecla ? ` (${tecla})` : '')}
    aria-label={titulo}
    aria-pressed={activo}
    disabled={disabled}
    onClick={hacer}
  >
    {children}
  </button>
)

export type PropsBarra = {
  l: Lectura
  formato: FormatoId
  hacer: (c: Command) => void
  foto: () => void
  citar: () => void
  /** El índice que se puede agregar todavía. */
  indice?: IndiceDe
  zoom: number
  ponerZoom: (z: number | 'ancho' | 'auto') => void
}

/** Cuadrícula para elegir cuántas filas y columnas tendrá la tabla. */
function ElegirTabla({ elegir }: { elegir: (f: number, c: number) => void }) {
  const [t, setT] = useState<[number, number]>([3, 3])
  return (
    <div className="elegirTabla">
      <b>
        Tabla de {t[0]} × {t[1]}
      </b>
      <div role="group" aria-label="Filas y columnas">
        {Array.from({ length: 48 }, (_, i) => {
          const [f, c] = [Math.floor(i / 8) + 1, (i % 8) + 1]
          return (
            <button
              key={i}
              aria-label={`${f} filas y ${c} columnas`}
              className={f <= t[0] && c <= t[1] ? 'si' : ''}
              onPointerEnter={() => setT([f, c])}
              onFocus={() => setT([f, c])}
              onClick={() => elegir(f, c)}
            />
          )
        })}
      </div>
    </div>
  )
}

export const Barra = memo(function Barra({
  l,
  formato,
  hacer,
  foto,
  citar,
  indice,
  zoom,
  ponerZoom,
}: PropsBarra) {
  const [menu, setMenu] = useState('')
  const [tam, setTam] = useState<string>()
  const y = (c: Command) => () => {
    setMenu('')
    hacer(c)
  }
  const menuEstilos = FORMATOS[formato].menu
  const nombreEstilo = (id: EstiloId) => estiloDe(formato, id).nombre
  const props = { abierto: menu, abrir: setMenu }
  function ponerTam() {
    const n = Math.round(Number((tam ?? '').replace(',', '.')) * 2) / 2
    setTam(undefined)
    if (n >= 4 && n <= 200 && n !== l.tam) hacer(ponerMarca(M.tamano, { pt: n }))
  }
  return (
    <nav
      className="escBarra"
      aria-label="Herramientas de escritura"
      // El texto elegido sigue elegido al usar la barra
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('input')) e.preventDefault()
      }}
    >
      <div className="history">
        <Boton
          titulo="Deshacer"
          tecla="Ctrl+Z"
          disabled={!l.puedeDeshacer}
          hacer={() => hacer(TECLAS['Mod-z'])}
        >
          <Undo2 />
        </Boton>
        <Boton
          titulo="Rehacer"
          tecla="Ctrl+Y"
          disabled={!l.puedeRehacer}
          hacer={() => hacer(TECLAS['Mod-y'])}
        >
          <Redo2 />
        </Boton>
      </div>
      <div className="escTools">
        <div className="isla letraIsla">
          <Menu
            {...props}
            id="estilo"
            titulo="Estilo del párrafo"
            clase="estilos"
            boton={<span>{l.estilo ? nombreEstilo(l.estilo) : 'Varios'}</span>}
          >
            {menuEstilos.map((id) => {
              const e = estiloDe(formato, id)
              return (
                <button
                  key={id}
                  role="menuitemradio"
                  aria-checked={l.estilo === id}
                  onClick={y(ponerEstilo(id))}
                  style={{
                    fontFamily: familia(e.letra ?? FORMATOS[formato].ajustes.letra),
                    fontWeight: e.negrita ? 700 : 400,
                    fontStyle: e.cursiva ? 'italic' : undefined,
                    fontSize: Math.min(20, 14 + Math.max(0, e.mas) * 0.6),
                  }}
                >
                  <span>{e.nombre}</span>
                  {id[0] === 't' && id.length === 2 && <kbd>Ctrl+Alt+{id[1]}</kbd>}
                  {id === 'normal' && <kbd>Ctrl+Alt+0</kbd>}
                </button>
              )
            })}
          </Menu>
          <i className="separator" />
          <Menu {...props} id="letra" titulo="Tipo de letra" clase="letras" boton={<span>{l.letra}</span>}>
            <MenuLetras actual={l.letra} elegir={(x) => y(ponerMarca(M.letra, { familia: x }))()} />
          </Menu>
          <i className="separator" />
          <Boton titulo="Letra más pequeña" tecla="Ctrl+Mayús+," hacer={() => hacer(cambiarTamano(-1))}>
            <Minus />
          </Boton>
          <input
            className="tamano"
            aria-label="Tamaño de letra"
            title="Tamaño de letra"
            inputMode="decimal"
            value={tam ?? numero(l.tam, 1)}
            onFocus={(e) => {
              setTam(numero(l.tam, 1))
              requestAnimationFrame(() => e.target.select())
            }}
            onChange={(e) => setTam(e.target.value)}
            onBlur={() => setTam(undefined)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') ponerTam()
              else if (e.key === 'Escape') hacer(() => true)
            }}
          />
          <Boton titulo="Letra más grande" tecla="Ctrl+Mayús+." hacer={() => hacer(cambiarTamano(1))}>
            <Plus />
          </Boton>
        </div>
        <div className="isla">
          <Boton
            titulo="Negrita"
            tecla="Ctrl+B"
            activo={l.negrita}
            hacer={() => hacer(alternarPeso('negrita'))}
          >
            <Bold />
          </Boton>
          <Boton
            titulo="Cursiva"
            tecla="Ctrl+I"
            activo={l.cursiva}
            hacer={() => hacer(alternarPeso('cursiva'))}
          >
            <Italic />
          </Boton>
          <Boton
            titulo="Subrayado"
            tecla="Ctrl+U"
            activo={l.subrayado}
            hacer={() => hacer(alternar(M.subrayado))}
          >
            <Underline />
          </Boton>
          <Menu
            {...props}
            id="color"
            titulo="Color de la letra"
            clase="colores"
            flecha={false}
            boton={
              <Baseline
                className="conTinta"
                style={{ '--tinta': l.color || 'currentColor' } as React.CSSProperties}
              />
            }
          >
            {TINTAS.map(([c, n]) => (
              <button
                key={c}
                title={n}
                aria-label={n}
                aria-checked={l.color === c}
                role="menuitemradio"
                onClick={y(ponerMarca(M.color, c ? { valor: c } : undefined))}
              >
                <i style={{ background: c || 'var(--color-escrito)' }} />
              </button>
            ))}
          </Menu>
          <Menu
            {...props}
            id="fondo"
            titulo="Resaltar"
            clase="colores"
            flecha={false}
            boton={<Highlighter />}
          >
            {FONDOS.map(([c, n]) => (
              <button
                key={c}
                title={n}
                aria-label={n}
                aria-checked={l.resaltado === c}
                role="menuitemradio"
                onClick={y(ponerMarca(M.resaltado, c ? { valor: c } : undefined))}
              >
                <i style={{ background: c || 'var(--color-page)' }} className={c ? '' : 'nada'} />
              </button>
            ))}
          </Menu>
          <Menu {...props} id="mas" titulo="Más opciones de letra" boton={<Type />}>
            <button aria-pressed={l.tachado} onClick={y(alternar(M.tachado))}>
              <Strikethrough />
              Tachado
              <kbd>Ctrl+Mayús+X</kbd>
            </button>
            <button aria-pressed={l.sup} onClick={y(alternar(M.sup))}>
              <Superscript />
              Superíndice
              <kbd>Ctrl+.</kbd>
            </button>
            <button aria-pressed={l.sub} onClick={y(alternar(M.sub))}>
              <Subscript />
              Subíndice
              <kbd>Ctrl+,</kbd>
            </button>
            <button onClick={y(cambiarMayusculas)}>
              <CaseSensitive />
              Mayúsculas y minúsculas
              <kbd>Mayús+F3</kbd>
            </button>
            <hr />
            <button onClick={y(limpiar)}>
              <RemoveFormatting />
              Quitar formato
              <kbd>Ctrl+Espacio</kbd>
            </button>
          </Menu>
        </div>
        <div className="isla">
          <Menu
            {...props}
            id="alinear"
            titulo="Alineación"
            clase="alinear"
            boton={(() => {
              const I = ALINEAR.find(([id]) => id === l.alinear)?.[2] ?? AlignLeft
              return <I />
            })()}
          >
            {ALINEAR.map(([id, nombre, I, tecla]) => (
              <button key={id} role="menuitemradio" aria-checked={l.alinear === id} onClick={y(alinear(id))}>
                <I />
                {nombre}
                <kbd>{tecla}</kbd>
              </button>
            ))}
          </Menu>
          <Boton
            titulo="Lista con viñetas"
            tecla="Ctrl+Mayús+8"
            activo={l.lista === 'vineta'}
            hacer={() => hacer(ponerLista('vineta'))}
          >
            <List />
          </Boton>
          <Boton
            titulo="Lista numerada"
            tecla="Ctrl+Mayús+7"
            activo={l.lista === 'numero'}
            hacer={() => hacer(ponerLista('numero'))}
          >
            <ListOrdered />
          </Boton>
          <Menu
            {...props}
            id="parrafo"
            titulo="Espacio y sangría"
            clase="espacio"
            panel
            boton={<UnfoldVertical />}
          >
            <b>Interlineado</b>
            <div className="trozos">
              {INTERLINEAR.map((n) => (
                <button
                  key={n}
                  aria-pressed={Math.abs(l.inter - n) < 0.01}
                  onClick={() => hacer(ponerMedida({ inter: n }))}
                >
                  {numero(n)}
                </button>
              ))}
            </div>
            <b>Espacio después del párrafo</b>
            <div className="trozos">
              {[0, 6, 8, 12, 18].map((n) => (
                <button
                  key={n}
                  aria-pressed={Math.abs(l.despues - n) < 0.1}
                  onClick={() => hacer(ponerMedida({ despues: n }))}
                >
                  {n ? n + ' pt' : 'Sin'}
                </button>
              ))}
            </div>
            <b>Sangría</b>
            <div className="trozos">
              <button onClick={() => hacer(sangrar(-1))} title="Reducir sangría (Mayús+Tab)">
                <IndentDecrease />
              </button>
              <button onClick={() => hacer(sangrar(1))} title="Aumentar sangría (Tab)">
                <IndentIncrease />
              </button>
              <button
                aria-pressed={l.primera > 0}
                onClick={() =>
                  hacer(ponerMedida({ primera: l.primera > 0 ? 0 : 36, ...(l.primera < 0 && { izq: 0 }) }))
                }
                title="Mete la primera línea 1,27 cm"
              >
                Primera línea
              </button>
              <button
                aria-pressed={l.primera < 0}
                onClick={() =>
                  hacer(ponerMedida(l.primera < 0 ? { izq: 0, primera: 0 } : { izq: 36, primera: -36 }))
                }
                title="La primera línea sale y las demás entran, como en las referencias"
              >
                Francesa
              </button>
            </div>
          </Menu>
        </div>
        <div className="isla insertar">
          <Boton
            titulo={l.cita ? 'Cambiar la cita' : 'Citar una fuente'}
            tecla="Ctrl+Alt+C"
            activo={!!l.cita}
            hacer={citar}
          >
            <Quote />
            <span>Citar</span>
          </Boton>
          <i className="separator" />
          <Boton titulo="Insertar imagen" hacer={foto}>
            <ImageIcon />
          </Boton>
          <Menu
            {...props}
            id="tabla"
            titulo="Insertar tabla"
            flecha={false}
            disabled={l.enTabla}
            panel
            boton={<TableIcon />}
          >
            <ElegirTabla elegir={(f, c) => y(insertarTabla(f, c))()} />
          </Menu>
          <Boton
            titulo={indice ? 'Insertar ' + INDICES[indice].toLowerCase() : 'Tu documento ya tiene índice'}
            disabled={!indice || l.enTabla}
            hacer={() => hacer(insertarIndice)}
          >
            <TableOfContents />
          </Boton>
          <Boton
            titulo="Salto de página"
            tecla="Ctrl+Enter"
            disabled={l.enTabla}
            hacer={() => hacer(saltoDeHoja)}
          >
            <FilePlus />
          </Boton>
        </div>
      </div>
      <div className="zoom">
        <button title="Alejar" onClick={() => ponerZoom(Math.max(0.3, zoom - 0.1))}>
          <Minus />
        </button>
        <Menu
          {...props}
          id="zoom"
          titulo="Tamaño de la vista"
          fin
          boton={<span>{Math.round(zoom * 100)}%</span>}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
            <button
              key={n}
              onClick={() => {
                setMenu('')
                ponerZoom(n)
              }}
            >
              {n * 100}%
            </button>
          ))}
          <hr />
          <button
            onClick={() => {
              setMenu('')
              ponerZoom('ancho')
            }}
          >
            Ajustar al ancho
          </button>
        </Menu>
        <button title="Acercar" onClick={() => ponerZoom(Math.min(3, zoom + 0.1))}>
          <Plus />
        </button>
      </div>
    </nav>
  )
})
