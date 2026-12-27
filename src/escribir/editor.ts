// Une las piezas: el documento, las teclas, las páginas y lo que se pega o se suelta.
import { dropCursor } from 'prosemirror-dropcursor'
import { gapCursor } from 'prosemirror-gapcursor'
import { history } from 'prosemirror-history'
import { keydownHandler } from 'prosemirror-keymap'
import { Fragment, Node, Slice } from 'prosemirror-model'
import { EditorState, NodeSelection, Plugin, Selection, type Command } from 'prosemirror-state'
import { tableEditing } from 'prosemirror-tables'
import { EditorView } from 'prosemirror-view'
import { insertarFigura, porTecla, reglas, TECLAS } from './acciones'
import { conjuntos, finDelConjunto } from './arrastre'
import { citas, VistaCita } from './citas'
import { esquema, esRotulo, type AtributosParrafo } from './esquema'
import { FORMATOS, type FormatoId } from './formatos'
import { faltaTexto, marcas } from './marcas'
import { paginas, type Avisar } from './paginas'
import { leerFoto, limpiarPegado, partirTexto } from './pegar'
import { rangos } from './rangos'
import { anchoColumnas, VistaFigura, VistaIndice, VistaTabla } from './vistas'

/** Documento nuevo con la estructura del formato. Las partes por escribir solo llevan una pista. */
export function plantilla(id: FormatoId): Node {
  const f = FORMATOS[id]
  return esquema.nodes.doc.create(
    f.ajustes,
    f.plantilla.map(({ e, t, indice, salto = false, ...x }) =>
      indice
        ? esquema.nodes.indice.create({ de: indice, salto })
        : esquema.nodes.parrafo.create({ ...x, estilo: e, salto }, t ? esquema.text(t) : null),
    ),
  )
}

/** Dónde conviene empezar a escribir: la primera parte vacía. */
export function primerHueco(doc: Node): Selection {
  let pos = -1
  doc.descendants((n, p) => {
    if (pos < 0 && n.type === esquema.nodes.parrafo && faltaTexto(n)) pos = p + 1 + n.content.size
    return pos < 0
  })
  return pos < 0 ? Selection.atEnd(doc) : Selection.near(doc.resolve(pos))
}

export type Opciones = {
  doc: Node
  montar: HTMLElement
  alCambiar: (view: EditorView, cambioTexto: boolean) => void
  alRepartir: Avisar
  avisar: (texto: string) => void
  /** Abre la ventana para citar, o la de la cita elegida. */
  citar: () => void
}

export function crearEditor({ doc, montar, alCambiar, alRepartir, avisar, citar }: Opciones): EditorView {
  const fotos = async (view: EditorView, archivos: File[], pos?: number) => {
    for (const a of archivos)
      try {
        const f = await leerFoto(a)
        if (view.isDestroyed) return
        if (pos != null)
          view.dispatch(
            view.state.tr.setSelection(
              Selection.near(view.state.doc.resolve(Math.min(pos, view.state.doc.content.size))),
            ),
          )
        ejecutar(view, insertarFigura({ ...f, alt: a.name.replace(/\.\w+$/, '') }))
      } catch (e) {
        avisar((e as Error).message)
      }
  }
  const imagenes = (d: DataTransfer | null) =>
    [...(d?.files ?? [])].filter((f) => f.type.startsWith('image/'))
  const teclas = keydownHandler(TECLAS)
  const view = new EditorView(
    { mount: montar },
    {
      state: EditorState.create({
        doc,
        selection: primerHueco(doc),
        plugins: [
          reglas(),
          citas({ avisar, citar }),
          // AltGr llega como Ctrl+Alt y sirve para escribir @, [ o €: nunca es un atajo
          new Plugin({
            props: {
              handleKeyDown(v, e) {
                if (e.getModifierState?.('AltGraph')) return false
                const c = porTecla(e)
                if (!c) return teclas(v, e)
                // Aunque no aplique aquí, el navegador no debe recargar ni abrir otra cosa
                c(v.state, v.dispatch, v)
                return true
              },
            },
          }),
          history({ newGroupDelay: 700, depth: 300 }),
          anchoColumnas(),
          tableEditing(),
          dropCursor({ color: false, class: 'escDestino', width: 2 }),
          gapCursor(),
          conjuntos(),
          marcas(),
          paginas(alRepartir),
          rangos(),
        ],
      }),
      nodeViews: {
        table: (node) => new VistaTabla(node),
        figura: (node, v, pos) => new VistaFigura(node, v, pos),
        indice: (node, v, _, deco) => new VistaIndice(node, v, deco),
        cita: (node, v, _, deco) => new VistaCita(node, v, deco),
      },
      attributes: {
        class: 'escTexto',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Hoja para escribir',
        lang: 'es',
        spellcheck: 'true',
        autocapitalize: 'sentences',
      },
      scrollThreshold: { top: 60, bottom: 60, left: 4, right: 4 },
      scrollMargin: { top: 90, bottom: 90, left: 10, right: 10 },
      dispatchTransaction(tr) {
        const estado = view.state.apply(tr)
        view.updateState(estado)
        alCambiar(view, tr.docChanged)
      },
      transformPastedHTML: limpiarPegado,
      // Texto simple: un párrafo por renglón
      clipboardTextParser(texto, $donde, plano) {
        const partes = partirTexto(texto)
        const a = $donde.parent.attrs as AtributosParrafo
        const nodos = partes.map(({ texto, lista }) =>
          esquema.nodes.parrafo.create(
            plano || !lista
              ? { estilo: a.estilo ?? 'normal', lista: a.lista ?? null, nivel: a.nivel ?? 0 }
              : { lista },
            texto ? esquema.text(texto) : null,
          ),
        )
        return new Slice(Fragment.from(nodos), 1, 1)
      },
      transformPasted: (slice) => sinPistas(slice),
      handlePaste(v, e, slice) {
        // Una imagen o una tabla pegada sobre otra entra después de ella, sin separarla de su título
        const { doc, selection, tr } = v.state
        const elegida = selection instanceof NodeSelection
        const trae = (elegida || !slice.openStart) && !!slice.content.firstChild && !soloTexto(slice)
        const fin = trae ? finDelConjunto(doc, selection.$from.index(0)) : undefined
        if (fin != null && (selection.empty || elegida)) {
          tr.insert(fin, slice.content)
          tr.setSelection(Selection.near(tr.doc.resolve(fin + slice.content.size), -1))
          v.dispatch(tr.scrollIntoView())
          return true
        }
        const lista = imagenes(e.clipboardData)
        // Word y Excel copian también una foto de lo elegido: manda el texto
        if (!lista.length || e.clipboardData?.types.includes('text/html')) return false
        fotos(v, lista)
        return true
      },
      handleDrop(v, e) {
        const lista = imagenes(e.dataTransfer)
        if (!lista.length) return false
        e.preventDefault()
        fotos(v, lista, v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos)
        return true
      },
    },
  )
  return view
}

const soloTexto = ({ content }: Slice) => {
  let si = true
  content.forEach((n) => void (si &&= n.isInline || n.type === esquema.nodes.parrafo))
  return si
}

/** Lo pegado no arrastra pistas ni saltos de hoja de la plantilla. El título de una imagen sí conserva la suya. */
function sinPistas(slice: Slice): Slice {
  const limpiar = (f: Fragment): Fragment => {
    const nodos: Node[] = []
    f.forEach((n) => {
      if (n.type === esquema.nodes.parrafo && (n.attrs.guia || n.attrs.salto))
        nodos.push(
          n.type.create(
            { ...n.attrs, guia: esRotulo(n) ? n.attrs.guia : '', salto: false },
            n.content,
            n.marks,
          ),
        )
      else nodos.push(n.isLeaf ? n : n.copy(limpiar(n.content)))
    })
    return Fragment.from(nodos)
  }
  const limpio = limpiar(slice.content)
  // Un título vacío sin su imagen o su tabla no dice nada: entra como un renglón normal
  const nodos: Node[] = []
  limpio.forEach((n, _, i) => {
    const solo =
      esRotulo(n) &&
      !n.content.size &&
      ![i - 1, i + 1].some((k) => limpio.maybeChild(k) && limpio.child(k).type !== esquema.nodes.parrafo)
    nodos.push(solo ? esquema.nodes.parrafo.create() : n)
  })
  return new Slice(Fragment.from(nodos), slice.openStart, slice.openEnd)
}

export function ejecutar(view: EditorView, c: Command) {
  const hecho = c(view.state, view.dispatch, view)
  view.focus()
  return hecho
}
