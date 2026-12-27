// Max AI en la hoja que se está escribiendo. Se descarga solo al abrir su panel.
import { memo, useState } from 'react'
import { undoNoScroll } from 'prosemirror-history'
import type { Node } from 'prosemirror-model'
import type { EditorView } from 'prosemirror-view'
import { MaxManos, type Hecho } from '../MaxManos'
import { PanelPronto } from '../MaxPronto'
import type { Accion } from '../ordenes'
import { crearManejo, estaVacia, hojaALaVista, leerHoja, soltar, ubicar } from './manos'

type Props = {
  view: EditorView
  doc: Node
  superficie: HTMLElement
  visible: boolean
  cerrar: () => void
  /** Mientras Max tiene la hoja, nadie más la toca */
  alTrabajar: (si: boolean) => void
  avisar: (texto: string, hecho?: boolean) => void
}
export const MaxAlEscribir = memo(function MaxAlEscribir({
  view,
  doc,
  superficie,
  visible,
  cerrar,
  alTrabajar,
  avisar,
}: Props) {
  const [manos, setManos] = useState<{ acciones: Accion[]; listo: (h: Hecho) => void }>()
  function trabajar(acciones: Accion[]) {
    soltar(view)
    alTrabajar(true)
    return new Promise<Hecho>((listo) => setManos({ acciones: ubicar(view, acciones), listo }))
  }
  return (
    <>
      <PanelPronto
        visible={visible}
        cerrar={cerrar}
        version={doc}
        leer={() => leerHoja(view)}
        pagina={() => hojaALaVista(view, superficie)}
        saludo={estaVacia(doc) ? 'Escribe algo en tu hoja y pídeme un cambio' : undefined}
        manos={trabajar}
        deshacer={() => undoNoScroll(view.state, view.dispatch)}
      />
      {manos && (
        <MaxManos
          acciones={manos.acciones}
          manejar={() => crearManejo(view, superficie, manos.acciones)}
          terminar={(hecho) => {
            setManos(undefined)
            alTrabajar(false)
            // El panel sigue apartado: se cuenta en un aviso
            if (innerWidth <= 860) avisar(hecho.texto, true)
            manos.listo(hecho)
          }}
        />
      )}
    </>
  )
})
