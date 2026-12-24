// Flujos en 1 clic: qué pasos tiene cada uno, cómo se guardan y cómo se propone un nombre leyendo el PDF.
// Todo ocurre en el equipo: ni los archivos ni los flujos se suben a ningún sitio.
import { readingOrder } from './structureModel'
import type { Sheet } from './model'

export const PARTES = [
  ['fecha', 'Fecha'],
  ['tipo', 'Tipo'],
  ['numero', 'Número'],
  ['cliente', 'Cliente'],
  ['ruc', 'RUC'],
  ['original', 'Nombre original'],
] as const
export type Parte = (typeof PARTES)[number][0]
export type Pasos = {
  unir: boolean
  marca: { on: boolean; texto: string }
  numerar: { on: boolean; posicion: 'left' | 'center' | 'right' }
  comprimir: { on: boolean; limite: number }
  proteger: boolean
  renombrar: { on: boolean; partes: Parte[] }
}
export type Flujo = { id: string; nombre: string; pasos: Pasos }
export const MAX_ARCHIVOS = 50

export const VACIO: Pasos = {
  unir: false,
  marca: { on: false, texto: 'BORRADOR' },
  numerar: { on: false, posicion: 'right' },
  comprimir: { on: false, limite: 0 },
  proteger: false,
  renombrar: { on: false, partes: ['fecha', 'tipo', 'numero', 'cliente'] },
}
// Puntos de partida: se pueden ajustar y guardar con otro nombre
export const LISTOS: Flujo[] = [
  {
    id: 'expediente',
    nombre: 'Armar expediente',
    pasos: { ...VACIO, unir: true, numerar: { on: true, posicion: 'right' }, comprimir: { on: true, limite: 0 } },
  },
  {
    id: 'facturas',
    nombre: 'Ordenar facturas',
    pasos: { ...VACIO, comprimir: { on: true, limite: 0 }, renombrar: { ...VACIO.renombrar, on: true } },
  },
  {
    id: 'borrador',
    nombre: 'Enviar borrador',
    pasos: { ...VACIO, marca: { on: true, texto: 'BORRADOR' }, comprimir: { on: true, limite: 5 } },
  },
]

const CLAVE = 'willay-flujos'
const LIMITES = [0, 1, 2, 5, 8, 25]
/** Rellena lo que falte y descarta lo que no reconoce, por si el flujo se guardó con otra versión. */
function limpiar(p: any): Pasos {
  const partes = Array.isArray(p?.renombrar?.partes)
    ? PARTES.map(([id]) => id).filter((id) => p.renombrar.partes.includes(id))
    : []
  return {
    unir: !!p?.unir,
    marca: { on: !!p?.marca?.on, texto: String(p?.marca?.texto || VACIO.marca.texto).slice(0, 100) },
    numerar: {
      on: !!p?.numerar?.on,
      posicion: ['left', 'center', 'right'].includes(p?.numerar?.posicion) ? p.numerar.posicion : 'right',
    },
    comprimir: {
      on: !!p?.comprimir?.on,
      limite: LIMITES.includes(p?.comprimir?.limite) ? p.comprimir.limite : 0,
    },
    proteger: !!p?.proteger,
    renombrar: { on: !!p?.renombrar?.on, partes: partes.length ? partes : VACIO.renombrar.partes },
  }
}
export function leerFlujos(): Flujo[] {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE) || '[]')
    return Array.isArray(lista)
      ? lista
          .filter((f) => typeof f?.id === 'string' && typeof f?.nombre === 'string')
          .map((f) => ({ id: f.id, nombre: f.nombre.slice(0, 40), pasos: limpiar(f.pasos) }))
      : []
  } catch {
    return []
  }
}
/** Devuelve si se pudo guardar. La contraseña nunca forma parte del flujo. */
export function guardarFlujos(lista: Flujo[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista))
    return true
  } catch {
    return false
  }
}
export const iguales = (a: Pasos, b: Pasos) => JSON.stringify(limpiar(a)) === JSON.stringify(limpiar(b))

/** Pasos tal como los entienden los dos motores, siempre en el mismo orden. */
export function paraMotor(p: Pasos, clave: string) {
  return [
    p.marca.on && { action: 'watermark', text: p.marca.texto, opacity: 0.2 },
    p.numerar.on && { action: 'number', start: 1, position: p.numerar.posicion },
    p.comprimir.on && { action: 'compress', targetMb: p.comprimir.limite || undefined },
    p.proteger && { action: 'protect', password: clave },
  ].filter(Boolean)
}

/* ---------- Nombre según el contenido ---------- */

export type Datos = Partial<Record<Exclude<Parte, 'original'>, string>>
type Fila = { celdas: string[]; size: number }

// Renglones tal como se ven: lo que está a la misma altura va junto, de izquierda a derecha
function filasDe(p: Sheet): Fila[] {
  const lineas = readingOrder(p).flatMap((b) =>
    b.text.split('\n').map((texto, n) => ({
      texto: texto.replace(/\s+/g, ' ').trim(),
      x: b.x,
      y: b.y + (n + 0.5) * b.size * b.lineHeight,
      size: b.size,
    })),
  )
  const filas: (Fila & { y: number; items: typeof lineas })[] = []
  for (const l of lineas.filter((l) => l.texto).sort((a, b) => a.y - b.y)) {
    const f = filas.at(-1)
    if (f && Math.abs(f.y - l.y) < Math.min(f.size, l.size) * 0.45) f.items.push(l)
    else filas.push({ y: l.y, size: l.size, items: [l], celdas: [] })
  }
  return filas.map(({ items }) => ({
    celdas: items.sort((a, b) => a.x - b.x).map((l) => l.texto),
    size: Math.max(...items.map((l) => l.size)),
  }))
}

const MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')
const FECHA = new RegExp(
  '(?<!\\d)(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{4})|(\\d{1,2})\\s+de\\s+(' +
    MESES.join('|') +
    '|setiembre)\\s+(?:del?\\s+)?(\\d{4}))(?!\\d)',
  'gi',
)
function fechaDe(filas: Fila[]) {
  let mejor = '',
    puntaje = -Infinity
  for (const fila of filas) {
    const texto = fila.celdas.join('  ')
    let desde = 0
    for (const m of texto.matchAll(FECHA)) {
      const [, a1, m1, d1, d2, m2, a2, d3, mes, a3] = m
      const anio = +(a1 || a2 || a3),
        dia = +(d1 || d2 || d3)
      const nombre = mes?.toLowerCase().replace('setiembre', 'septiembre')
      const numero = nombre ? MESES.indexOf(nombre) + 1 : +(m1 || m2)
      const antes = texto.slice(desde, m.index).toLowerCase()
      desde = m.index + m[0].length
      if (anio < 1950 || anio > 2100 || numero < 1 || numero > 12) continue
      if (dia < 1 || dia > new Date(anio, numero, 0).getDate()) continue
      const puntos =
        (/emisi[oó]n|expedici[oó]n/.test(antes) ? 3 : 0) +
        (/fecha/.test(antes) ? 1 : 0) -
        (/venc|nacim|caduc|v[aá]lid|inicio|t[eé]rmino/.test(antes) ? 4 : 0)
      if (puntos > puntaje) {
        puntaje = puntos
        mejor = anio + '-' + String(numero).padStart(2, '0') + '-' + String(dia).padStart(2, '0')
      }
    }
  }
  // Una fecha de nacimiento o de vencimiento no sirve para nombrar el documento
  return puntaje < -2 ? '' : mejor
}

const TIPOS: [RegExp, string][] = [
  [/nota de cr[eé]dito/i, 'Nota de crédito'],
  [/nota de d[eé]bito/i, 'Nota de débito'],
  [/gu[ií]a de remisi[oó]n/i, 'Guía de remisión'],
  [/orden de compra/i, 'Orden de compra'],
  [/hoja de vida|curr[ií]culum/i, 'Currículum'],
  [/libreta de notas|boleta de notas/i, 'Libreta'],
  ...(
    'Factura Boleta Recibo Contrato Cotización Proforma Presupuesto Constancia Certificado Informe Acta Memorando Memorándum Oficio Solicitud Carta'
      .split(' ')
      .map((t) => [new RegExp('(?<![\\p{L}])' + t.replace(/[óá]/g, (c) => '[' + c + (c === 'ó' ? 'o' : 'a') + ']') + '(?![\\p{L}])', 'iu'), t]) as [
      RegExp,
      string,
    ][]
  ),
]
// El título suele ser lo más grande; un párrafo que solo menciona la palabra no cuenta
function tipoDe(filas: Fila[]) {
  let mejor = '',
    size = 0
  for (const fila of filas)
    for (const celda of fila.celdas) {
      if (celda.length > 60 || fila.size <= size) continue
      const tipo = TIPOS.find(([r]) => r.test(celda))
      if (tipo) {
        mejor = tipo[1]
        size = fila.size
      }
    }
  return mejor
}
function numeroDe(filas: Fila[]) {
  const texto = filas.map((f) => f.celdas.join('  ')).join('\n')
  // Serie y correlativo de comprobantes electrónicos: F001-00012345, B001-12, EB01-7, E001-120
  const serie = /(?<![A-Z0-9])((?:[FBTE]\d{3}|EB\d{2}|[FB][A-Z]\d{2}))\s?[-–]\s?(\d{1,8})(?!\d)/.exec(texto)
  if (serie) return serie[1] + '-' + serie[2]
  for (const m of texto.matchAll(/(?:N\s?[°º]|Nro\.?|Número)\s*:?\s*([A-Z0-9][A-Z0-9/-]{0,19})(?![A-Z0-9])/gi)) {
    const antes = texto.slice(Math.max(0, m.index - 24), m.index)
    if (/\d/.test(m[1]) && !/ruc|dni|cuenta|cel|tel|cci|ley|decreto|resoluci/i.test(antes)) return m[1]
  }
  return ''
}
const ETIQUETAS = [
  /^(?:se[ñn]or(?:\(es\)|es|a)?|cliente|adquiriente)\s*(?::|$)\s*/i,
  /^(?:apellidos y nombres|nombres? y apellidos|nombre completo|alumn[oa]|estudiante|otorgad[oa] a|a favor de)\s*(?::|$)\s*/i,
  /^(?:raz[oó]n social|nombres?)\s*(?::|$)\s*/i,
]
function clienteDe(filas: Fila[]) {
  for (const etiqueta of ETIQUETAS)
    for (const [n, { celdas }] of filas.entries())
      for (const [i, celda] of celdas.entries()) {
        const m = etiqueta.exec(celda)
        if (!m) continue
        const valor = (celda.slice(m[0].length) || celdas[i + 1] || filas[n + 1]?.celdas[0] || '')
          .replace(/^[\s:]+/, '')
          .replace(/\s*(?:RUC|DNI)\b.*$/i, '')
          .replace(/[\s.,;:]+$/, '')
        if ((valor.match(/\p{L}/gu)?.length ?? 0) >= 3 && !/:/.test(valor)) return valor.slice(0, 60).trim()
      }
  return ''
}
/** Busca los datos del nombre en las dos primeras páginas. Lo que no encuentra queda sin definir. */
export function leerDatos(paginas: Sheet[]): Datos {
  const filas = paginas.slice(0, 2).flatMap(filasDe)
  const texto = filas.map((f) => f.celdas.join('  ')).join('\n')
  return Object.fromEntries(
    Object.entries({
      fecha: fechaDe(filas),
      tipo: tipoDe(filas),
      numero: numeroDe(filas),
      cliente: clienteDe(filas),
      ruc: /(?<!\d)(?:10|15|17|20)\d{9}(?!\d)/.exec(texto)?.[0] ?? '',
    }).filter(([, v]) => v),
  )
}

/** Quita lo que Windows no admite en un nombre de archivo. */
export const nombreSeguro = (s: string) =>
  s
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[ .-]+|[ .-]+$/g, '')
    .slice(0, 120)
export const sinExtension = (s: string) => s.replace(/\.pdf$/i, '')

/** Nombre propuesto y si salió de los datos del PDF o se dejó el original. */
export function proponerNombre(partes: Parte[], datos: Datos, archivo: string) {
  const original = nombreSeguro(sinExtension(archivo)) || 'Documento'
  const hallados = partes.filter((p) => p !== 'original' && datos[p as keyof Datos])
  if (!hallados.length) return { nombre: original, hallado: false }
  const nombre = PARTES.map(([p]) => p)
    .filter((p) => partes.includes(p))
    .map((p) => (p === 'original' ? original : datos[p]))
    .filter(Boolean)
    .join(' - ')
  return { nombre: nombreSeguro(nombre), hallado: true }
}
/** Dos archivos no pueden llamarse igual dentro del ZIP. */
export function sinRepetir(nombres: string[]) {
  const usados = new Set<string>()
  return nombres.map((n) => {
    const base = nombreSeguro(n) || 'Documento'
    let candidato = base,
      extra = 1
    while (usados.has(candidato.toLowerCase())) candidato = base + ' (' + ++extra + ')'
    usados.add(candidato.toLowerCase())
    return candidato + '.pdf'
  })
}
