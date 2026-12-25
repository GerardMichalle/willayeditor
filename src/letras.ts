// Letras que trae el editor además de las habituales. Se guardan recortadas y cada una se descarga solo al usarla.
import lista from '../assets/fuentes/extra/letras.json'

export type LetraExtra = {
  nombre: string
  grupo: string
  reemplazo: string
  /** Alto natural del renglón, en proporción al tamaño. Es el que usa Word. */
  alto: number
  /** Del centro de la letra a la línea en la que se apoya. */
  medio: number
}
export const EXTRAS: LetraExtra[] = lista
export const GRUPOS = [...new Set(EXTRAS.map((e) => e.grupo))]
const extras = new Map(EXTRAS.map((e) => [e.nombre, e]))
export const extra = (nombre: string) => extras.get(nombre)

/** Palabras con las que un PDF nombra el grosor o la inclinación, no otra letra. */
const ESTILO =
  /^(regular|roman|book|normal|text|variable|vf|thin|ultra|extra|semi|demi|light|medium|bold|black|heavy|italic|oblique|ital|it|mt|ps|\d+|pt|wght|opsz)*$/
const claves = EXTRAS.map((e) => [e.nombre.toLowerCase().replaceAll(' ', ''), e.nombre])
/** La letra incluida que corresponde al nombre que trae un PDF. “Interstate” no es Inter ni “Antonio” es Anton. */
export function extraDe(nombrePdf: string) {
  const s = nombrePdf
    .split('+')
    .pop()!
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return claves.find(([clave]) => s.startsWith(clave) && ESTILO.test(s.slice(clave.length)))?.[1]
}

const CARAS = ['', 'bold ', 'italic ', 'italic bold ']
/** Trae las cuatro formas de una letra. Sin internet se queda con la de reemplazo, sin detener nada. */
export const cargarLetra = (nombre: string) =>
  Promise.all(CARAS.map((c) => document.fonts.load(`${c}16px "${nombre}"`))).catch(() => {})
/** Solo la forma normal, para adelantar la descarga mientras se mira la lista. */
export const adelantarLetra = (nombre: string) => document.fonts.load(`16px "${nombre}"`).catch(() => {})
/** Letras que el navegador debe tener antes de medir: Calibri y las incluidas. */
export const porCargar = (nombres: Iterable<string>) =>
  Promise.all([...new Set(nombres)].filter((n) => n === 'Calibri' || extras.has(n)).map(cargarLetra))
