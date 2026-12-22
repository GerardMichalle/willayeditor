// Lectura de la lista para «Combinar con lista»: CSV (coma, punto y coma o tabulador) y Excel (.xlsx).
// Todo ocurre en el navegador: la lista nunca se sube a ningún sitio.
import { strFromU8, unzipSync } from 'fflate'
import type { Field } from './model'

export type Lista = { columnas: string[]; filas: string[][] }
export const MAX_FILAS = 300
export const MAX_COLUMNAS = 60
export const MAX_BYTES = 5 * 1024 * 1024

export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')

function decodificar(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // Excel en español guarda los CSV en Windows-1252.
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function csv(texto: string) {
  const primera = texto.split(/\r\n|\n|\r/, 1)[0]
  const cuenta = (c: string) => {
    let n = 0,
      comillas = false
    for (const ch of primera) {
      if (ch === '"') comillas = !comillas
      else if (!comillas && ch === c) n++
    }
    return n
  }
  const [separador, veces] = [',', ';', '\t']
    .map((c) => [c, cuenta(c)] as const)
    .sort((a, b) => b[1] - a[1])[0]
  const sep = veces ? separador : ','
  const filas: string[][] = []
  let fila: string[] = [],
    celda = '',
    comillas = false
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i]
    if (comillas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          celda += '"'
          i++
        } else comillas = false
      } else celda += ch
    } else if (ch === '"' && celda === '') comillas = true
    else if (ch === sep) {
      fila.push(celda)
      celda = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++
      fila.push(celda)
      filas.push(fila)
      fila = []
      celda = ''
    } else celda += ch
  }
  if (celda !== '' || fila.length) {
    fila.push(celda)
    filas.push(fila)
  }
  return filas
}

const NO_LEIBLE = 'No se pudo leer el archivo de Excel. Guárdalo de nuevo como .xlsx o como CSV.'
const xml = (bytes: Uint8Array | undefined) => {
  if (!bytes) return null
  const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
  return doc.getElementsByTagName('parsererror').length ? null : doc
}
const hijos = (el: Element | Document, nombre: string) => Array.from(el.getElementsByTagName(nombre))
// Texto de una cadena de Excel, sin la lectura fonética que acompaña a algunos idiomas.
const textoDe = (el: Element) =>
  hijos(el, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('')
const columnaDe = (ref: string) => {
  const letras = /^[A-Z]+/i.exec(ref)?.[0]
  if (!letras) return -1
  let n = 0
  for (const ch of letras.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64
  return n - 1
}
const FORMATOS_FECHA = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47])
const esFormatoFecha = (codigo: string) =>
  /[dmyhs]/i.test(
    codigo
      .replace(/"[^"]*"/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\\./g, ''),
  )
const dos = (n: number) => String(n).padStart(2, '0')
function serialAFecha(serial: number) {
  const dias = Math.floor(serial),
    resto = Math.round((serial - dias) * 86400)
  const hora = dos(Math.floor(resto / 3600) % 24) + ':' + dos(Math.floor(resto / 60) % 60)
  if (serial < 1) return hora
  // El calendario de Excel cuenta un 29-02-1900 que no existió.
  const f = new Date(Date.UTC(1899, 11, 30) + (dias > 60 ? dias : dias + 1) * 86400000)
  const fecha = dos(f.getUTCDate()) + '/' + dos(f.getUTCMonth() + 1) + '/' + f.getUTCFullYear()
  return resto ? fecha + ' ' + hora : fecha
}

function xlsx(bytes: Uint8Array) {
  let demasiado = false
  let partes: Record<string, Uint8Array>
  try {
    partes = unzipSync(bytes, {
      filter: (f) => {
        if (f.originalSize > 30e6) demasiado = true
        return (
          f.originalSize <= 30e6 &&
          /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(
            f.name,
          )
        )
      },
    })
  } catch {
    throw Error(NO_LEIBLE)
  }
  if (demasiado) throw Error('La hoja de Excel es demasiado grande.')
  // La primera hoja según el libro; si algo falla, la primera por nombre.
  let ruta = ''
  const libro = xml(partes['xl/workbook.xml']),
    rels = xml(partes['xl/_rels/workbook.xml.rels'])
  const hoja = libro && hijos(libro, 'sheet')[0]
  const id =
    hoja &&
    (hoja.getAttribute('r:id') ??
      hoja.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
  const destino =
    rels &&
    hijos(rels, 'Relationship')
      .find((r) => r.getAttribute('Id') === id)
      ?.getAttribute('Target')
  if (destino) ruta = 'xl/' + destino.replace(/^\/?(xl\/)?/, '')
  if (!partes[ruta])
    ruta =
      Object.keys(partes)
        .filter((n) => n.startsWith('xl/worksheets/'))
        .sort()[0] ?? ''
  const hojaXml = xml(partes[ruta])
  if (!hojaXml) throw Error(NO_LEIBLE)

  const compartidas = (() => {
    const s = xml(partes['xl/sharedStrings.xml'])
    return s ? hijos(s, 'si').map(textoDe) : []
  })()
  const fechas = new Set<number>()
  const estilos = xml(partes['xl/styles.xml'])
  if (estilos) {
    const propios = new Map(
      hijos(estilos, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode') ?? '']),
    )
    const xfs = hijos(estilos, 'cellXfs')[0]
    hijos(xfs ?? estilos, 'xf').forEach((xf, n) => {
      const f = xf.getAttribute('numFmtId') ?? ''
      if (FORMATOS_FECHA.has(+f) || (propios.has(f) && esFormatoFecha(propios.get(f)!))) fechas.add(n)
    })
  }

  const filas: string[][] = []
  for (const fila of hijos(hojaXml, 'row')) {
    const celdas: string[] = []
    let siguiente = 0
    for (const c of hijos(fila, 'c')) {
      if (c.parentElement !== fila) continue
      const col = columnaDe(c.getAttribute('r') ?? '') >= 0 ? columnaDe(c.getAttribute('r')!) : siguiente
      if (col >= MAX_COLUMNAS) throw Error('La hoja tiene demasiadas columnas (máximo ' + MAX_COLUMNAS + ').')
      siguiente = col + 1
      const tipo = c.getAttribute('t')
      const v = hijos(c, 'v')[0]?.textContent ?? ''
      let valor = ''
      if (tipo === 'inlineStr') valor = textoDe(c)
      else if (tipo === 's') valor = compartidas[+v] ?? ''
      else if (tipo === 'b') valor = v === '1' ? 'Sí' : 'No'
      else if (tipo === 'e') valor = ''
      else if (tipo === 'str') valor = v
      else if (v !== '' && Number.isFinite(+v))
        valor = fechas.has(+(c.getAttribute('s') ?? 0))
          ? serialAFecha(+v)
          : String(parseFloat((+v).toPrecision(15)))
      else valor = v
      while (celdas.length < col) celdas.push('')
      celdas[col] = valor
    }
    filas.push(celdas)
    if (filas.length > MAX_FILAS + 1000) throw Error('La hoja tiene demasiadas filas.')
  }
  return filas
}

export async function leerLista(file: File): Promise<Lista> {
  if (file.size > MAX_BYTES) throw Error('La lista pesa más de 5 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
  if (String.fromCharCode(...bytes.subarray(0, 5)) === '%PDF-')
    throw Error('Ese archivo es un PDF, no una lista. Elige un CSV o un Excel (.xlsx).')
  if (/\.xls$/i.test(file.name) && !zip)
    throw Error('El formato .xls antiguo no se admite. Guarda la hoja como .xlsx o como CSV.')
  const texto = zip ? '' : decodificar(bytes)
  if (!zip && texto.includes('\0'))
    throw Error('Ese archivo no parece una lista. Elige un CSV o un Excel (.xlsx).')
  const todas = (zip ? xlsx(bytes) : csv(texto))
    .map((f) => f.map((c) => c.trim()))
    .filter((f) => f.some(Boolean))
  if (todas.length < 2) throw Error('La lista necesita una fila de títulos y al menos una fila de datos.')
  const ancho = Math.max(...todas.map((f) => f.length))
  if (ancho > MAX_COLUMNAS) throw Error('La lista tiene demasiadas columnas (máximo ' + MAX_COLUMNAS + ').')
  const filas = todas.slice(1).map((f) => Array.from({ length: ancho }, (_, i) => f[i] ?? ''))
  if (filas.length > MAX_FILAS)
    throw Error(
      `La lista tiene ${filas.length} filas; el máximo por lote es ${MAX_FILAS}. Divídela en varias.`,
    )
  const columnas = Array.from({ length: ancho }, (_, i) => todas[0][i] || 'Columna ' + (i + 1))
  return { columnas, filas }
}

// Campos del formulario del documento (existentes y nuevos), uno por nombre.
export function camposDe(paginas: { fields?: Field[]; newFields?: Field[] }[]) {
  const vistos = new Map<string, Field>()
  for (const p of paginas)
    for (const f of [...(p.fields ?? []), ...(p.newFields ?? [])])
      if (f.name && !f.readOnly && f.kind !== 'unsupported' && !vistos.has(f.name)) vistos.set(f.name, f)
  return Array.from(vistos.values())
}

// Para cada campo, la columna cuyo título se parece más a su nombre; -1 si ninguna.
export function emparejar(campos: Field[], columnas: string[]) {
  const claves = columnas.map(norm)
  const usadas = new Set<number>()
  const mapa: Record<string, number> = {}
  for (const f of campos) {
    const buscadas = [norm(f.name), norm(f.label)].filter(Boolean)
    const i = claves.findIndex((c, n) => c && !usadas.has(n) && buscadas.includes(c))
    mapa[f.name] = i
    if (i >= 0) usadas.add(i)
  }
  return mapa
}
