import { EXTRAS } from '../letras'
import type { Block } from '../model'

// Letras que se incrustan en el PDF y en Word. Se descargan solo las que un documento usa
const rutas = import.meta.glob<string>(['../../assets/fuentes/*.ttf', '../../assets/fuentes/extra/*.ttf'], {
  query: '?url',
  import: 'default',
  eager: true,
})
const porArchivo = new Map(
  Object.entries(rutas).map(([ruta, url]) => [ruta.split('/').pop()!.slice(0, -4), url]),
)
// Carlito mide igual que Calibri
const archivos = new Map([
  ['Calibri', 'Carlito'],
  ...EXTRAS.map((e) => [e.nombre, e.nombre.replaceAll(' ', '')]),
] as [string, string][])

type Cara = Partial<Pick<Block, 'font' | 'bold' | 'italic'>>
/** Archivo que corresponde a una letra con su grosor e inclinación; nada si el motor ya la trae. */
export function archivoDe({ font = '', bold, italic }: Cara) {
  const base = archivos.get(font)
  return base && base + '-' + (bold ? (italic ? 'BoldItalic' : 'Bold') : italic ? 'Italic' : 'Regular')
}

export const cargadas = new Map<string, Uint8Array<ArrayBuffer>>()
const cargas = new Map<string, Promise<unknown>>()
export function cargarArchivo(nombre: string) {
  let carga = cargas.get(nombre)
  if (!carga) {
    carga = (async () => {
      const res = await fetch(porArchivo.get(nombre)!)
      if (!res.ok) throw Error('No se pudo cargar la letra del documento')
      cargadas.set(nombre, new Uint8Array(await res.arrayBuffer()))
    })().catch((error) => {
      cargas.delete(nombre)
      throw error
    })
    cargas.set(nombre, carga)
  }
  return carga
}
export const cargarUsadas = (caras: Iterable<Cara>) =>
  Promise.all([...new Set([...caras].map(archivoDe))].flatMap((n) => (n ? [cargarArchivo(n)] : [])))
