import regular from '../../assets/fuentes/Carlito-Regular.ttf?url'
import bold from '../../assets/fuentes/Carlito-Bold.ttf?url'
import italic from '../../assets/fuentes/Carlito-Italic.ttf?url'
import boldItalic from '../../assets/fuentes/Carlito-BoldItalic.ttf?url'

// Se descargan solo cuando un documento usa Calibri o Carlito
const rutas: Record<string, string> = {
  'Carlito-Regular': regular,
  'Carlito-Bold': bold,
  'Carlito-Italic': italic,
  'Carlito-BoldItalic': boldItalic,
}
export const carlito = new Map<string, Uint8Array<ArrayBuffer>>()
let carga: Promise<unknown> | undefined

export function cargarCarlito() {
  carga ??= Promise.all(
    Object.entries(rutas).map(async ([nombre, ruta]) => {
      const res = await fetch(ruta)
      if (!res.ok) throw Error('No se pudo cargar la letra del documento')
      carlito.set(nombre, new Uint8Array(await res.arrayBuffer()))
    }),
  ).catch((error) => {
    carga = undefined
    throw error
  })
  return carga
}
