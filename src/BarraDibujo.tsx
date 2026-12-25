// Dibujar y elegir varios: las figuras y los ajustes de cada una. En el computador los ajustes viven en el panel
// de propiedades; en el celular, o con el panel cerrado, en la misma barra al pie que usan las imágenes.
import { useState, type ReactNode } from 'react'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  Check,
  Circle,
  Copy,
  Layers2,
  Minus,
  MoveUpRight,
  PaintBucket,
  Pencil,
  Square,
  Table2,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { GROSORES, TINTAS, tinta, type Pluma } from './dibujoModelo'
import { esLinea, esMarca, FIGURAS, type Figura } from './figuras'
import type { Eje, Lado } from './grupoModelo'
import type { Block } from './model'

export const NOMBRES: Record<Figura, [string, LucideIcon]> = {
  lapiz: ['Lápiz', Pencil],
  flecha: ['Flecha', MoveUpRight],
  linea: ['Línea', Minus],
  cuadro: ['Cuadro', Square],
  circulo: ['Círculo', Circle],
  check: ['Check', Check],
  equis: ['Equis', X],
  tabla: ['Tabla', Table2],
}
const RELLENOS = [
  [undefined, 'Vacío'],
  [0.18, 'Suave'],
  [1, 'Lleno'],
] as const
const conFondo = (figura?: Figura) => figura === 'cuadro' || figura === 'circulo'

function Tintas({ valor, poner }: { valor: string; poner: (color: string) => void }) {
  return (
    <div className="tintas" role="group" aria-label="Color">
      {TINTAS.map(([color, nombre]) => (
        <button
          key={color}
          title={nombre}
          aria-label={nombre}
          aria-pressed={valor.toLowerCase() === color}
          style={{ background: color }}
          onClick={() => poner(color)}
        />
      ))}
    </div>
  )
}
function Grosores({ valor, poner }: { valor: number; poner: (grosor: number) => void }) {
  return (
    <div className="segments grosores" role="group" aria-label="Grosor">
      {GROSORES.map(([grosor, nombre]) => (
        <button
          key={grosor}
          title={nombre}
          aria-label={nombre}
          aria-pressed={valor === grosor}
          onClick={() => poner(grosor)}
        >
          <i style={{ height: Math.max(1.5, grosor * 0.9) }} />
        </button>
      ))}
    </div>
  )
}
/** Barra que se transforma en un ajuste y vuelve, para no juntar todas las opciones a la vez. */
function Ajuste({ nombre, cerrar, children }: { nombre: string; cerrar: () => void; children: ReactNode }) {
  return (
    <div className="barraImagen ajuste" role="toolbar" aria-label={nombre}>
      {children}
      <button className="cerrar" title="Volver a las opciones" onClick={cerrar}>
        <X />
      </button>
    </div>
  )
}

/** Figuras para elegir mientras se dibuja. */
export function BarraDibujo({ pluma, cambiar }: { pluma: Pluma; cambiar: (delta: Partial<Pluma>) => void }) {
  const [ajuste, setAjuste] = useState(false),
    marca = esMarca(pluma.figura)
  if (ajuste)
    return (
      <Ajuste nombre="Color y grosor" cerrar={() => setAjuste(false)}>
        <Tintas valor={tinta(pluma)} poner={(color) => cambiar(marca ? { marca: color } : { color })} />
        {!marca && <Grosores valor={pluma.grosor} poner={(grosor) => cambiar({ grosor })} />}
      </Ajuste>
    )
  return (
    <div className="barraImagen figuras" role="toolbar" aria-label="Dibujar">
      {FIGURAS.map((figura, n) => {
        const [nombre, Icono] = NOMBRES[figura]
        return (
          <button
            key={figura}
            title={nombre + ' (' + (n + 1) + ')'}
            aria-pressed={pluma.figura === figura}
            onClick={() => cambiar({ figura })}
          >
            <Icono />
            {nombre}
          </button>
        )
      })}
      <button title={marca ? 'Color' : 'Color y grosor'} onClick={() => setAjuste(true)}>
        <i className="tono" style={{ background: tinta(pluma) }} />
        Color
      </button>
    </div>
  )
}

type Cambiar = (delta: Partial<Block>, group?: string) => void

/** Ajustes de la figura elegida en el panel de propiedades; el color usa el selector de siempre. */
export function PanelFigura({ b, change, children }: { b: Block; change: Cambiar; children: ReactNode }) {
  return (
    <div className="panelImagen">
      {conFondo(b.shape) && (
        <div className="segments capa parejo" role="group" aria-label="Relleno">
          {RELLENOS.map(([fill, nombre]) => (
            <button key={nombre} aria-pressed={b.fill === fill} onClick={() => change({ fill })}>
              {nombre}
            </button>
          ))}
        </div>
      )}
      {!esMarca(b.shape) && b.fill !== 1 && (
        <Grosores valor={b.stroke ?? 2} poner={(stroke) => change({ stroke })} />
      )}
      {b.fill === 1 && (
        <>
          <div className="segments capa parejo" role="group" aria-label="Posición respecto al texto">
            <button aria-pressed={!b.behind} onClick={() => change({ behind: false })}>
              Delante
            </button>
            <button aria-pressed={!!b.behind} onClick={() => change({ behind: true })}>
              Detrás
            </button>
          </div>
          {!b.behind && (
            <p className="imageTip">
              Tapa a la vista, pero no borra lo que hay debajo. Para ocultar datos usa Herramientas, Censurar
              datos
            </p>
          )}
        </>
      )}
      {children}
      {esLinea(b) && <p className="imageTip">Arrastra un extremo para cambiarla. Con Mayús queda recta</p>}
    </div>
  )
}

export function BarraFigura({
  b,
  change,
  duplicar,
  borrar,
}: {
  b: Block
  change: Cambiar
  duplicar: () => void
  borrar: () => void
}) {
  const [ajuste, setAjuste] = useState(false),
    marca = esMarca(b.shape)
  if (ajuste)
    return (
      <Ajuste nombre="Color y grosor" cerrar={() => setAjuste(false)}>
        <Tintas valor={b.color} poner={(color) => change({ color })} />
        {!marca && b.fill !== 1 && <Grosores valor={b.stroke ?? 2} poner={(stroke) => change({ stroke })} />}
      </Ajuste>
    )
  const siguiente = (RELLENOS.findIndex(([fill]) => fill === b.fill) + 1) % RELLENOS.length
  return (
    <div className="barraImagen" role="toolbar" aria-label="Opciones del dibujo">
      <button title={marca ? 'Color' : 'Color y grosor'} onClick={() => setAjuste(true)}>
        <i className="tono" style={{ background: b.color }} />
        Color
      </button>
      {conFondo(b.shape) && (
        <button
          title={'Cambiar a ' + RELLENOS[siguiente][1].toLowerCase()}
          onClick={() => change({ fill: RELLENOS[siguiente][0] })}
        >
          <PaintBucket />
          Relleno
        </button>
      )}
      {b.fill === 1 && (
        <button
          title={(b.behind ? 'Delante' : 'Detrás') + ' del texto'}
          onClick={() => change({ behind: !b.behind })}
        >
          <Layers2 />
          {b.behind ? 'Delante' : 'Detrás'}
        </button>
      )}
      <button title="Duplicar (Ctrl+D)" onClick={duplicar}>
        <Copy />
        Duplicar
      </button>
      <button title="Eliminar (Supr)" onClick={borrar}>
        <Trash2 />
        Borrar
      </button>
    </div>
  )
}

const LADOS: [Lado, string, LucideIcon][] = [
  ['izquierda', 'Alinear a la izquierda', AlignStartVertical],
  ['centro', 'Centrar de lado a lado', AlignCenterVertical],
  ['derecha', 'Alinear a la derecha', AlignEndVertical],
  ['arriba', 'Alinear arriba', AlignStartHorizontal],
  ['medio', 'Centrar de arriba abajo', AlignCenterHorizontal],
  ['abajo', 'Alinear abajo', AlignEndHorizontal],
]
type Varios = {
  cuantos: number
  alinear: (lado: Lado) => void
  repartir: (eje: Eje) => void
  duplicar: () => void
  borrar: () => void
}
const Lados = ({ alinear }: Pick<Varios, 'alinear'>) => (
  <div className="segments" role="group" aria-label="Alinear">
    {LADOS.map(([lado, nombre, Icono]) => (
      <button key={lado} title={nombre} aria-label={nombre} onClick={() => alinear(lado)}>
        <Icono />
      </button>
    ))}
  </div>
)

export function PanelVarios({ cuantos, alinear, repartir, duplicar, borrar }: Varios) {
  return (
    <div className="propScroll">
      <section>
        <h3>{cuantos} objetos elegidos</h3>
        <div className="panelImagen">
          <Lados alinear={alinear} />
          {cuantos > 2 && (
            <div className="orden" role="group" aria-label="Mismo espacio entre ellos">
              <small>Mismo espacio entre ellos</small>
              <button title="Mismo espacio de lado a lado" onClick={() => repartir('x')}>
                <AlignHorizontalSpaceBetween />A lo ancho
              </button>
              <button title="Mismo espacio de arriba abajo" onClick={() => repartir('y')}>
                <AlignVerticalSpaceBetween />A lo alto
              </button>
            </div>
          )}
          <p className="imageTip">Arrastra uno y se mueven todos. Con Mayús y clic sumas o quitas</p>
        </div>
      </section>
      <div className="objectActions">
        <button title="Duplicar (Ctrl+D)" onClick={duplicar}>
          <Copy />
          Duplicar
        </button>
        <button className="danger" title="Eliminar los elegidos (Supr)" onClick={borrar}>
          <Trash2 />
          Eliminar
        </button>
      </div>
    </div>
  )
}
export function BarraVarios({ cuantos, alinear, duplicar, borrar }: Omit<Varios, 'repartir'>) {
  const [ajuste, setAjuste] = useState(false)
  if (ajuste)
    return (
      <Ajuste nombre="Alinear" cerrar={() => setAjuste(false)}>
        <Lados alinear={alinear} />
      </Ajuste>
    )
  return (
    <div className="barraImagen" role="toolbar" aria-label="Opciones de los elegidos">
      <span className="pista">{cuantos} elegidos</span>
      <button title="Alinear" onClick={() => setAjuste(true)}>
        <AlignStartVertical />
        Alinear
      </button>
      <button title="Duplicar (Ctrl+D)" onClick={duplicar}>
        <Copy />
        Duplicar
      </button>
      <button title="Eliminar (Supr)" onClick={borrar}>
        <Trash2 />
        Borrar
      </button>
    </div>
  )
}
