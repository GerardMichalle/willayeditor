// Lectura de las diferencias entre dos PDF: empareja los renglones que cambiaron y separa lo que importa,
// es decir montos, fechas, porcentajes y otros números. Sin IA: solo dice qué cambió, no qué significa.
import { readingOrder } from './structureModel'
import type { Sheet } from './model'

export type Diff = {
  total: number
  truncated: boolean
  pages: { number: number; added: string[]; removed: string[] }[]
}
export type Tipo = 'monto' | 'fecha' | 'porcentaje' | 'numero'
export type Trozo = { texto: string; tipo?: Tipo; cambio?: boolean }
export type Dato = { tipo: Tipo; antes: string; despues: string; diferencia?: string }
export type Cambio = { pagina: number; clausula: string; antes?: Trozo[]; despues?: Trozo[]; datos: Dato[] }
export type Informe = { cambios: Cambio[]; paginas: number[]; movidos: number; cuenta: Record<Tipo, number> }

const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre'
const CIFRA = '\\d+(?:[.,’\' ]\\d{3})*(?:[.,]\\d+)?'
// El orden importa: una fecha o un monto no deben partirse en números sueltos
const DATO = new RegExp(
  [
    `(?<fecha>\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{1,2}\\s+de\\s+(?:${MESES})(?:\\s+(?:del?\\s+)?\\d{4})?)(?!\\d)`,
    `(?<porcentaje>\\d+(?:[.,]\\d+)?\\s?%)`,
    `(?<monto>(?:S/\\.?|US\\$|USD|PEN|EUR|\\$|€)\\s?-?${CIFRA}|${CIFRA}\\s?(?:soles|d[oó]lares|euros|USD|PEN|EUR|€)(?!\\p{L})|\\d{1,3}(?:[.,]\\d{3})*[.,]\\d{2}(?![\\d.,]*\\d))`,
    `(?<numero>\\d+(?:[.,]\\d+)*)`,
  ].join('|'),
  'giu',
)

export function partir(linea: string): Trozo[] {
  const trozos: Trozo[] = []
  const palabras = (s: string) => {
    for (const p of s.match(/\s+|[\p{L}\p{M}]+|[^\s\p{L}\p{M}]/gu) ?? []) trozos.push({ texto: p })
  }
  let desde = 0
  for (const m of linea.matchAll(DATO)) {
    const tipo = (Object.keys(m.groups!) as Tipo[]).find((k) => m.groups![k])!
    // «F001» o «A4» son códigos, no cantidades
    if (tipo === 'numero' && /[\p{L}\d]$/u.test(linea.slice(0, m.index))) continue
    palabras(linea.slice(desde, m.index))
    trozos.push({ texto: m[0], tipo })
    desde = m.index + m[0].length
  }
  palabras(linea.slice(desde))
  return trozos
}
// «S/1200.00» y «S/ 1,200.00» son el mismo monto escrito distinto
const llano = (t: Trozo) =>
  t.tipo === 'monto' ? moneda(t.texto) + valorDe(t.texto) : t.texto.toLowerCase().replace(/\s+/g, ' ')
const visibles = (l: Trozo[]) => l.filter((t) => t.texto.trim())

// Marca lo que no comparten dos renglones (subsecuencia común más larga)
function marcar(a: Trozo[], b: Trozo[]) {
  const x = visibles(a),
    y = visibles(b)
  const m = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1))
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      m[i][j] = llano(x[i]) === llano(y[j]) ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1])
  // Cada tramo entre dos coincidencias se compara aparte: así cada dato se empareja con su reemplazo
  const tramos: [Trozo[], Trozo[]][] = [[[], []]]
  let i = 0,
    j = 0
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && llano(x[i]) === llano(y[j])) {
      i++
      j++
      tramos.push([[], []])
    } else if (j >= y.length || (i < x.length && m[i + 1][j] >= m[i][j + 1])) {
      x[i].cambio = true
      tramos.at(-1)![0].push(x[i++])
    } else {
      y[j].cambio = true
      tramos.at(-1)![1].push(y[j++])
    }
  }
  return tramos
}

/** Valor de un monto escrito como 1,200.50 o 1.200,50. */
export function valorDe(texto: string) {
  const limpio = texto.replace(/[^\d.,-]/g, '').replace(/^[.,]+|[.,]+$/g, '')
  const decimal = /[.,](\d{1,2})$/.exec(limpio)
  const entero = (decimal ? limpio.slice(0, decimal.index) : limpio).replace(/[.,]/g, '')
  return Number(entero + (decimal ? '.' + decimal[1] : ''))
}
const moneda = (texto: string) =>
  /S\/|soles|PEN/i.test(texto) ? 'S/' : /US\$|USD|\$|d[oó]lar/i.test(texto) ? '$' : /€|EUR|euro/i.test(texto) ? '€' : ''
const cantidad = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function diferencia(tipo: Tipo, antes: string, despues: string) {
  if (tipo !== 'monto' || !antes || !despues || moneda(antes) !== moneda(despues)) return
  const d = valorDe(despues) - valorDe(antes)
  if (!Number.isFinite(d) || Math.abs(d) < 0.005) return
  return (d > 0 ? '+ ' : '− ') + (moneda(antes) ? moneda(antes) + ' ' : '') + cantidad.format(Math.abs(d))
}
function datosDe(tramos: [Trozo[], Trozo[]][]) {
  const datos: Dato[] = []
  for (const [quitados, puestos] of tramos)
    for (const tipo of ['monto', 'fecha', 'porcentaje', 'numero'] as const) {
      const a = quitados.filter((t) => t.tipo === tipo),
        b = puestos.filter((t) => t.tipo === tipo)
      for (let n = 0; n < Math.max(a.length, b.length); n++) {
        const antes = a[n]?.texto ?? '',
          despues = b[n]?.texto ?? ''
        datos.push({ tipo, antes, despues, diferencia: diferencia(tipo, antes, despues) })
      }
    }
  return datos
}

// Parecido entre 0 y 1. Los datos cuentan por su tipo: «Total S/ 100» y «Total S/ 250» son el mismo renglón.
function bolsa(l: Trozo[]) {
  const cuenta = new Map<string, number>()
  for (const t of visibles(l)) {
    const k = t.tipo ? '#' + t.tipo : llano(t)
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1)
  }
  return { cuenta, total: visibles(l).length }
}
function parecido(a: ReturnType<typeof bolsa>, b: ReturnType<typeof bolsa>) {
  if (!a.total || !b.total) return 0
  let comunes = 0
  for (const [k, n] of a.cuenta) comunes += Math.min(n, b.cuenta.get(k) ?? 0)
  return (2 * comunes) / (a.total + b.total)
}

const TITULO =
  /^(?:(?:cl[aá]usula|art[ií]culo|secci[oó]n|anexo|cap[ií]tulo)\s+[\p{L}\d.°º]+|(?:primer[ao]|segund[ao]|tercer[ao]|cuart[ao]|quint[ao]|sext[ao]|s[eé]ptim[ao]|octav[ao]|noven[ao]|d[eé]cim[ao](?:\s+\p{L}+)?)(?=\s*[.:–-])|\d{1,2}(?:\.\d{1,2})*[.)]\s+\p{Lu}[^.:]{2,50})/iu
/** Título de la cláusula o sección que contiene cada renglón del documento abierto. */
function clausulas(paginas: Sheet[]) {
  const mapa = new Map<string, string>()
  let actual = ''
  paginas.forEach((p, n) => {
    for (const b of readingOrder(p))
      for (const cruda of b.text.split('\n')) {
        const linea = cruda.replace(/\s+/g, ' ').trim()
        const t = TITULO.exec(linea)
        if (t) actual = t[0].slice(0, 60).trim()
        const clave = n + 1 + '|' + linea
        if (linea && actual && !mapa.has(clave)) mapa.set(clave, actual)
      }
  })
  return mapa
}

const VENTANA = 40
export function analizar(diff: Diff, paginas: Sheet[] = []): Informe {
  // Un renglón que solo pasó de una página a otra no es un cambio
  const quitados = new Map<string, number>()
  for (const p of diff.pages) for (const s of p.removed) quitados.set(s, (quitados.get(s) ?? 0) + 1)
  const mudados = new Map<string, number>()
  let movidos = 0
  for (const p of diff.pages)
    for (const s of p.added)
      if ((mudados.get(s) ?? 0) < (quitados.get(s) ?? 0)) {
        mudados.set(s, (mudados.get(s) ?? 0) + 1)
        movidos++
      }
  const pendientes = [new Map(mudados), new Map(mudados)]
  const queda = (lado: number) => (s: string) => {
    const n = pendientes[lado].get(s) ?? 0
    if (n) pendientes[lado].set(s, n - 1)
    return !n
  }
  const titulos = clausulas(paginas)
  const cambios: Cambio[] = [],
    soloUna: number[] = []
  for (const p of diff.pages) {
    if (!p.added.length && !p.removed.length) soloUna.push(p.number)
    const crudos = p.removed.filter(queda(0))
    const antes = crudos.map(partir),
      despues = p.added.filter(queda(1)).map(partir)
    const bolsas = despues.map(bolsa),
      libre = despues.map(() => true)
    const parejas = new Map<number, number>()
    antes.forEach((a, i) => {
      const b = bolsa(a),
        centro = Math.round((i * despues.length) / Math.max(1, antes.length))
      let mejor = -1,
        puntos = 0.5
      for (let j = Math.max(0, centro - VENTANA); j < Math.min(despues.length, centro + VENTANA); j++) {
        if (!libre[j]) continue
        const s = parecido(b, bolsas[j]) - Math.abs(j - centro) * 0.002
        if (s > puntos) {
          puntos = s
          mejor = j
        }
      }
      if (mejor < 0) return
      libre[mejor] = false
      parejas.set(i, mejor)
    })
    const todo = (l: Trozo[]) => {
      for (const t of visibles(l)) t.cambio = true
      return l
    }
    const titulo = (i: number) => titulos.get(p.number + '|' + crudos[i]) ?? ''
    antes.forEach((a, i) => {
      const j = parejas.get(i)
      if (j === undefined)
        cambios.push({ pagina: p.number, clausula: titulo(i), antes: todo(a), datos: datosDe([[visibles(a), []]]) })
      else {
        const tramos = marcar(a, despues[j])
        // Si solo cambiaron los espacios, no hay nada que mostrar
        if (tramos.some(([x, y]) => x.length || y.length))
          cambios.push({ pagina: p.number, clausula: titulo(i), antes: a, despues: despues[j], datos: datosDe(tramos) })
      }
    })
    despues.forEach((b, j) => {
      if (libre[j])
        cambios.push({ pagina: p.number, clausula: '', despues: todo(b), datos: datosDe([[[], visibles(b)]]) })
    })
  }
  const cuenta = { monto: 0, fecha: 0, porcentaje: 0, numero: 0 }
  for (const c of cambios) for (const d of c.datos) cuenta[d.tipo]++
  return { cambios, paginas: soloUna, movidos, cuenta }
}
