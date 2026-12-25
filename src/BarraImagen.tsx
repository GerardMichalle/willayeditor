// Opciones de la imagen elegida. En el computador viven en el panel de propiedades; en el celular, o con ese
// panel cerrado, en una barra al pie de la hoja que solo existe mientras hay una imagen elegida.
import { useState } from 'react'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Blend,
  Check,
  Crop,
  Ellipsis,
  Eraser,
  Files,
  FlipHorizontal2,
  FlipVertical2,
  Layers2,
  PencilLine,
  RefreshCw,
  Replace,
  RotateCcw,
  RotateCw,
  Undo2,
  X,
} from 'lucide-react'
import { EnTodas, type Serie } from './EnTodas'
import { retocada, vecinos, type AccionImagen } from './imagenModelo'
import type { Block, Sheet } from './model'

type Props = {
  p: Sheet
  b: Block
  recorte: boolean
  serie?: Serie
  hacer: (accion: AccionImagen) => void
  change: (delta: Partial<Block>, group?: string) => void
}

function Transparencia({ b, change }: Pick<Props, 'b' | 'change'>) {
  const valor = Math.round((1 - (b.opacity ?? 1)) * 100)
  return (
    <label className="transparencia">
      <span>Transparencia</span>
      <output>{valor}%</output>
      <input
        type="range"
        aria-label="Transparencia de la imagen"
        min={0}
        max={90}
        step={5}
        value={valor}
        onChange={(e) => change({ opacity: (100 - Number(e.target.value)) / 100 }, 'transparencia')}
        // Con el ratón suelta el teclado al terminar, para que Supr o Ctrl+D vuelvan a ser de la imagen
        onPointerUp={(e) => e.currentTarget.blur()}
      />
    </label>
  )
}

/** Solo aparece si algo se cruza con el objeto elegido. */
export function Orden({ p, b, hacer }: Pick<Props, 'p' | 'b' | 'hacer'>) {
  const { encima, debajo } = vecinos(p, b)
  if (!encima && !debajo) return null
  return (
    <div className="orden">
      <button title="Subir una capa (Ctrl+↑)" disabled={!encima} onClick={() => hacer('subir')}>
        <ArrowUpToLine />
        Subir
      </button>
      <button title="Bajar una capa (Ctrl+↓)" disabled={!debajo} onClick={() => hacer('bajar')}>
        <ArrowDownToLine />
        Bajar
      </button>
    </div>
  )
}

/** Cambiar una imagen por otra vale también para las que ya traía el PDF. */
export const Cambiar = ({ hacer }: Pick<Props, 'hacer'>) => (
  <button className="opcion" title="Cambiar por otra imagen (S)" onClick={() => hacer('cambiar')}>
    <Replace />
    Cambiar por otra imagen
  </button>
)

export function PanelImagen({ p, b, recorte, serie, hacer, change }: Props) {
  return (
    <div className="panelImagen">
      <div className="segments capa" role="group" aria-label="Posición respecto al texto">
        <button
          title="Delante del texto (D)"
          aria-pressed={!b.behind}
          onClick={() => b.behind && hacer('capa')}
        >
          Delante del texto
        </button>
        <button
          title="Detrás del texto (D)"
          aria-pressed={!!b.behind}
          onClick={() => b.behind || hacer('capa')}
        >
          Detrás
        </button>
      </div>
      <Orden p={p} b={b} hacer={hacer} />
      <div className="segments" role="group" aria-label="Ajustar la imagen">
        {(
          [
            ['recortar', 'Recortar (C)', Crop],
            ['izquierda', 'Girar a la izquierda (Mayús+G)', RotateCcw],
            ['derecha', 'Girar a la derecha (G)', RotateCw],
            ['horizontal', 'Voltear de lado (Mayús+H)', FlipHorizontal2],
            ['vertical', 'Voltear de arriba abajo (Mayús+V)', FlipVertical2],
          ] as const
        ).map(([accion, nombre, Icono]) => (
          <button
            key={accion}
            title={nombre}
            aria-label={nombre}
            aria-pressed={accion === 'recortar' ? recorte : undefined}
            onClick={() => hacer(accion)}
          >
            <Icono />
          </button>
        ))}
      </div>
      <Transparencia b={b} change={change} />
      <div className="opciones">
        {b.qr ? (
          <button
            className="opcion"
            title="Cambiar lo que dice el código (S)"
            onClick={() => hacer('cambiar')}
          >
            <PencilLine />
            Cambiar lo que dice
          </button>
        ) : (
          <>
            <button
              className="opcion"
              title={(b.conFondo ? 'Devolver el fondo' : 'Quitar el fondo blanco') + ' (B)'}
              onClick={() => hacer('fondo')}
            >
              {b.conFondo ? <Undo2 /> : <Eraser />}
              {b.conFondo ? 'Devolver el fondo' : 'Quitar el fondo blanco'}
            </button>
            <Cambiar hacer={hacer} />
          </>
        )}
        <EnTodas serie={serie} hacer={hacer} />
      </div>
      {retocada(b) && (
        <button className="inlineAction" onClick={() => hacer('original')}>
          <Undo2 />
          Volver a la imagen original
        </button>
      )}
    </div>
  )
}

export function BarraImagen({ p, b, recorte, serie, hacer, change }: Props) {
  /** Lo que muestra la barra: lo de siempre, más opciones o la transparencia. */
  const [vista, setVista] = useState<'' | 'mas' | 'ajuste'>('')
  const { encima, debajo } = vecinos(p, b)
  if (recorte)
    return (
      <div className="barraImagen" role="toolbar" aria-label="Recortar la imagen">
        <span className="pista">Arrastra los bordes</span>
        {b.crop && (
          <button className="suelto" onClick={() => hacer('entera')}>
            Ver completa
          </button>
        )}
        <button className="listo" title="Terminar el recorte (Enter)" onClick={() => hacer('recortar')}>
          <Check />
          Listo
        </button>
      </div>
    )
  if (vista === 'ajuste')
    return (
      <div className="barraImagen" role="toolbar" aria-label="Transparencia">
        <Transparencia b={b} change={change} />
        <button className="cerrar" title="Volver a las opciones" onClick={() => setVista('mas')}>
          <X />
        </button>
      </div>
    )
  if (vista === 'mas')
    return (
      <div className="barraImagen mas" role="toolbar" aria-label="Más opciones de la imagen">
        <button title="Voltear de lado (Mayús+H)" onClick={() => hacer('horizontal')}>
          <FlipHorizontal2 />
          Voltear
        </button>
        <button title="Transparencia" onClick={() => setVista('ajuste')}>
          <Blend />
          Transparencia
        </button>
        {!b.qr && (
          <button
            title={(b.conFondo ? 'Devolver el fondo' : 'Quitar el fondo blanco') + ' (B)'}
            onClick={() => hacer('fondo')}
          >
            {b.conFondo ? <Undo2 /> : <Eraser />}
            {b.conFondo ? 'Devolver fondo' : 'Quitar fondo'}
          </button>
        )}
        <button
          title={b.qr ? 'Cambiar lo que dice el código (S)' : 'Cambiar por otra imagen (S)'}
          onClick={() => hacer('cambiar')}
        >
          {b.qr ? <PencilLine /> : <Replace />}
          Cambiar
        </button>
        {serie && serie.paginas > 1 && (
          <button
            title={serie.veces > 1 ? 'Quitar de las demás páginas' : 'Poner en todas las páginas (A)'}
            onClick={() => hacer(serie.veces > 1 ? 'soloaqui' : 'todas')}
          >
            <Files />
            {serie.veces > 1 ? 'Solo aquí' : 'En todas'}
          </button>
        )}
        <button className="cerrar" title="Volver a las opciones" onClick={() => setVista('')}>
          <X />
        </button>
      </div>
    )
  return (
    <div className="barraImagen" role="toolbar" aria-label="Opciones de la imagen">
      <button title={(b.behind ? 'Delante' : 'Detrás') + ' del texto (D)'} onClick={() => hacer('capa')}>
        <Layers2 />
        {b.behind ? 'Delante' : 'Detrás'}
      </button>
      {encima && (
        <button title="Subir una capa (Ctrl+↑)" onClick={() => hacer('subir')}>
          <ArrowUpToLine />
          Subir
        </button>
      )}
      {debajo && (
        <button title="Bajar una capa (Ctrl+↓)" onClick={() => hacer('bajar')}>
          <ArrowDownToLine />
          Bajar
        </button>
      )}
      <button title="Recortar (C)" onClick={() => hacer('recortar')}>
        <Crop />
        Recortar
      </button>
      <button title="Girar a la derecha (G)" onClick={() => hacer('derecha')}>
        <RotateCw />
        Girar
      </button>
      {serie?.distinto && (
        <button title="Dejar igual en todas las páginas (A)" onClick={() => hacer('igualar')}>
          <RefreshCw />
          Igualar
        </button>
      )}
      <button title="Más opciones de la imagen" onClick={() => setVista('mas')}>
        <Ellipsis />
        Más
      </button>
    </div>
  )
}
