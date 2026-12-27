// Pedidos sencillos que Max cumple sin IA: «cambia X por Y», «resalta las fechas», «borra X». Entiende la frase, encuentra el
// texto en el documento y devuelve qué hacer y dónde; MaxManos.tsx lo hace con su cursor. Nada sale del equipo.
import { partir, type Tipo } from './comparaModelo'
import type { Sheet } from './model'
import { readingOrder } from './structureModel'

export type Hace = 'cambia' | 'resalta' | 'subraya' | 'tacha' | 'borra' | 'busca'
/** Dónde actuar: letras `at` a `at + largo` del cuadro `id`, tal como está el documento al empezar. */
export type Accion = { hace: Hace; pagina: number; id: string; at: number; largo: number; por?: string }
/** ¿Cambia el texto, o solo lo marca? */
export const escribe = (a: Accion) => a.hace === 'cambia' || a.hace === 'borra'
/** Lo que Max cuenta al terminar. */
export function resumen(hechas: Accion[], total: number, detenido: boolean) {
  const n = hechas.length
  if (!n) return 'No cambié nada'
  if (hechas.every((a) => a.hace === 'busca')) return `Está en la página ${hechas[0].pagina + 1}`
  if (detenido && n < total) return `Me detuve. Alcancé a hacer ${n} de ${total} cambios`
  return n === 1 ? 'Listo, 1 cambio' : `Listo, ${n} cambios`
}
export type Orden = { acciones: Accion[]; error?: undefined } | { acciones?: undefined; error: string }
type Sitio = Omit<Accion, 'hace'> & { texto: string }

/** Sin tildes ni mayúsculas y con el mismo largo, para que las posiciones coincidan con el original. */
export const llano = (s: string) =>
  [...s]
    .map((c) => {
      const base = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      return base.length === c.length ? base : c
    })
    .join('')
    .replace(/[\u00a0\u202f]/g, ' ')

const VERBOS: [Hace, string][] = [
  ['cambia', 'cambi|reemplaz|remplaz|sustitu|modific|actualiz|corrig|correg'],
  ['resalta', 'resalt|marc|destac|ilumin'],
  ['subraya', 'subray'],
  ['tacha', 'tach'],
  ['borra', 'borr|elimin|quit|suprim'],
  ['busca', 'busc|encuentr|encontr|ubic|muestr|mostr'],
]
const RAICES = VERBOS.map(([, r]) => r).join('|')
const FIN = '(?![\\p{L}\\d])'
const verbo = (raices: string) => `(?:${raices})\\p{L}*`
const CORTESIA =
  /^(?:(?:hola|oye|max|por favor|porfavor|porfa|ahora|luego|tambien|me|puedes|podrias|quiero|necesito|deseo|que|ayudame a)(?![\p{L}\d])[\s,]*)+/u
const COLA =
  /[\s,]*(?:en todo el (?:documento|pdf|contrato|texto)|en todas (?:las )?(?:paginas|hojas|partes)|por favor|porfavor|porfa|gracias|max)[\s.!?]*$/u
const PAGINA = /[\s,]*en la (?:pagina|pag\.?|hoja)\s+(\d+)/u
const AQUI = /[\s,]*en esta (?:pagina|hoja)/u
/** Lo que se dice para nombrar un texto sin ser parte de él: «la palabra casa», «donde dice casa». */
const NOMBRA =
  /^(?:todas?\s+|todos?\s+)?(?:(?:el|la|los|las|lo|mi|su|del|de)\s+)*(?:(?:palabras?|frases?|textos?|parrafos?|nombres?|apellidos?|numeros?|datos?|donde dice|que dice)\s+(?:de\s+)?)/u
const ARTICULO = /^(?:(?:todas?|todos?|el|la|los|las|mi|su)\s+)+/u

const CLASES: [RegExp, Tipo | 'correo' | 'telefono' | 'dni' | 'ruc' | 'titulo'][] = [
  [/^(?:fechas?|dias?)$/, 'fecha'],
  [/^(?:montos?|precios?|importes?|costos?|cantidades de dinero|cifras de dinero)$/, 'monto'],
  [/^porcentajes?$/, 'porcentaje'],
  [/^(?:numeros?|cifras?|cantidades)$/, 'numero'],
  [/^(?:correos?(?: electronicos?)?|e-?mails?)$/, 'correo'],
  [/^(?:telefonos?|celulares|celular)$/, 'telefono'],
  [/^dnis?$/, 'dni'],
  [/^rucs?$/, 'ruc'],
  [/^titulos?$/, 'titulo'],
]
const PLURAL = /^(?:todas?|todos?|las|los)\s|s$/u

export type Cuadro = {
  pagina: number
  id: string
  text: string
  llano: string
  size: number
  /** Si el documento dice cuál es su título. En un PDF no se sabe: es el texto más grande de la primera página */
  titulo?: boolean
}
/** Un documento visto como texto corrido: los cuadros de un PDF o los párrafos de la hoja que se está escribiendo. */
export type Lectura = {
  hojas: number
  /** Qué decir si no hay texto; vacío si lo hay */
  vacio: string
  /** `solo`: nada más lo que está en esa hoja */
  cuadros: (solo?: number) => Cuadro[]
  /** ¿Sale de una fuente? Las citas y la lista de referencias se arman solas: no se cambian letra por letra */
  deFuente?: (texto: string) => boolean
}
function cuadros(pages: Sheet[], solo?: number): Cuadro[] {
  return pages.flatMap((p, pagina) =>
    solo !== undefined && solo !== pagina
      ? []
      : readingOrder(p)
          .filter((b) => b.kind === 'text' && b.text.trim() && !b.angle)
          .map((b) => ({ pagina, id: b.id, text: b.text, llano: llano(b.text), size: b.size })),
  )
}
const lecturaDe = (doc: Sheet[] | Lectura): Lectura =>
  Array.isArray(doc)
    ? {
        hojas: doc.length,
        vacio: doc.some((p) => p.blocks.some((b) => b.kind === 'text' && b.text.trim()))
          ? ''
          : 'Este documento no tiene texto para editar. Si es un escaneo, usa primero OCR',
        cuadros: (solo) => cuadros(doc, solo),
      }
    : doc
const sitio = (c: Cuadro, at: number, largo: number): Sitio => ({
  pagina: c.pagina,
  id: c.id,
  at,
  largo,
  texto: c.text.slice(at, at + largo),
})
/** Coincidencias completas: «5» no está dentro de «15» ni de «5.30». */
function literal(lista: Cuadro[], busca: string): Sitio[] {
  const clave = llano(busca).trim()
  if (!clave) return []
  const cuerpo = clave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const antes = /^\d/.test(clave)
    ? '(?<![\\p{L}\\d]|\\d[.,])'
    : /^\p{L}/u.test(clave)
      ? '(?<![\\p{L}\\d])'
      : ''
  const luego = /\d$/.test(clave) ? '(?![\\p{L}\\d]|[.,]\\d)' : /\p{L}$/u.test(clave) ? FIN : ''
  const re = new RegExp(antes + cuerpo + luego, 'gu')
  return lista.flatMap((c) => [...c.llano.matchAll(re)].map((m) => sitio(c, m.index, m[0].length)))
}
function deClase(lista: Cuadro[], clase: (typeof CLASES)[number][1]): Sitio[] {
  if (clase === 'titulo') {
    if (lista.some((c) => c.titulo !== undefined)) {
      // En un trabajo con portada, el título se repite donde empieza el texto
      const suyos = lista.filter((c) => c.titulo)
      return suyos.filter((c) => c.llano === suyos[0].llano).map((c) => sitio(c, 0, c.text.length))
    }
    const primera = lista.filter((c) => c.pagina === lista[0]?.pagina)
    const mayor = primera.reduce<Cuadro | undefined>(
      (a, c) => (!a || c.size > a.size + 0.1 ? c : a),
      undefined,
    )
    return mayor ? [sitio(mayor, 0, mayor.text.length)] : []
  }
  const propio = {
    correo: /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu,
    telefono: /(?<![\d.,/-])(?:\+?51[\s-]?)?9\d{2}[\s-]?\d{3}[\s-]?\d{3}(?![\d.,/-]*\d)/g,
    dni: /(?<![\d.,/-])\d{8}(?![\d.,/-]*\d)/g,
    ruc: /(?<![\d.,/-])(?:10|15|17|20)\d{9}(?![\d.,/-]*\d)/g,
  }[clase as 'dni']
  if (propio)
    return lista.flatMap((c) => [...c.text.matchAll(propio)].map((m) => sitio(c, m.index, m[0].length)))
  return lista.flatMap((c) => {
    let at = 0
    return partir(c.text).flatMap((t) => {
      const aqui = at
      at += t.texto.length
      return t.tipo && (t.tipo === clase || (clase === 'numero' && t.tipo !== 'fecha'))
        ? [sitio(c, aqui, t.texto.length)]
        : []
    })
  })
}
const claseDe = (s: string) => {
  const nombre = llano(s).trim().replace(ARTICULO, '')
  return CLASES.find(([re]) => re.test(nombre))?.[1]
}
/** Tipo de un dato suelto: «31 de julio» es una fecha y «S/ 2,000» un monto. */
const tipoDe = (s: string) => {
  const trozos = partir(s.trim()).filter((t) => t.texto.trim())
  return trozos.length === 1 ? trozos[0].tipo : undefined
}

const sinComillas = (s: string) =>
  s
    .trim()
    .replace(/^[«"“'‘]+|[»"”'’]+$/g, '')
    .trim()
const entreComillas = (s: string) => /[«"“'‘]([^«»"“”'‘’]+)[»"”'’]/.exec(s)?.[1]

/** Lo que nombra la persona: un texto tal cual, una clase de dato («las fechas») o un texto con su nombre delante. */
function encontrar(lista: Cuadro[], nombre: string): Sitio[] {
  const citado = entreComillas(nombre)
  if (citado) return literal(lista, citado)
  const limpio = sinComillas(nombre)
  const clase = claseDe(limpio)
  if (clase) {
    const todos = deClase(lista, clase)
    if (todos.length) return todos
  }
  const base = llano(limpio)
  // «la» y «el» suelen sobrar, pero «La Molina» los lleva: primero se busca entero
  for (const corte of [undefined, NOMBRA, ARTICULO]) {
    const resto = corte ? limpio.slice(corte.exec(base)?.[0].length ?? limpio.length) : limpio
    const sale = resto ? literal(lista, resto) : []
    if (sale.length) return sale
  }
  return []
}
/** «El plazo» cuando se da una fecha nueva: la fecha que acompaña a esa palabra en el documento. */
function junto(lista: Cuadro[], nombre: string, nuevo: string): Sitio[] | string {
  const tipo = tipoDe(nuevo)
  if (!tipo || tipoDe(nombre)) return []
  const datos = deClase(lista, tipo)
  if (!datos.length) return []
  const palabras = llano(nombre)
    .match(/[\p{L}]{4,}/gu)
    ?.map((p) => p.slice(0, Math.max(4, p.length - 2)))
    .filter((p) => !/^(?:fech|mont|prec|impo|nume|para|todo)/.test(p))
  if (palabras?.length) {
    const cerca = lista.flatMap((c, n) => {
      const donde = palabras.map((p) => c.llano.search(new RegExp('(?<!\\p{L})' + p, 'u')))
      if (donde.includes(-1)) return []
      const aqui = datos.filter((d) => d.id === c.id)
      // A veces el nombre está en un cuadro y el dato en el de al lado
      const elegido =
        aqui.find((d) => d.at > Math.min(...donde)) ?? aqui[0] ?? datos.find((d) => d.id === lista[n + 1]?.id)
      return elegido ? [elegido] : []
    })
    const distintos = cerca.filter((d, n) => cerca.findIndex((o) => o.id === d.id && o.at === d.at) === n)
    if (distintos.length) return distintos.slice(0, 1)
  }
  if (palabras?.length) return []
  if (datos.length === 1) return datos
  const nombreTipo = { fecha: 'fechas', monto: 'montos', porcentaje: 'porcentajes', numero: 'números' }[tipo]
  return `Hay ${datos.length} ${nombreTipo}. Dime cuál, por ejemplo “cambia ${datos[0].texto} por ${nuevo}”`
}
/** Si la persona no cuidó las mayúsculas, el texto nuevo sigue las del documento: JUAN PÉREZ pasa a ANA DÍAZ. */
function comoEstaba(texto: string, pedido: string, nuevo: string) {
  // «Cambia el plazo al 31 de julio» no pide quitar el año que ya tenía la fecha
  const anio = tipoDe(texto) === 'fecha' && tipoDe(nuevo) === 'fecha' && /\s+(?:del?\s+)?\d{4}$/.exec(texto)
  if (anio && /\p{L}{4}$/u.test(nuevo)) return nuevo + anio[0]
  if (texto === pedido || tipoDe(nuevo) || !/\p{L}{2}/u.test(texto)) return nuevo
  if (texto === texto.toUpperCase() && nuevo !== nuevo.toUpperCase()) return nuevo.toUpperCase()
  return /^\p{Lu}/u.test(texto) && /^\p{Ll}/u.test(pedido) ? nuevo[0].toUpperCase() + nuevo.slice(1) : nuevo
}

type Cambio = { sitios: Sitio[]; viejo: string; nuevo: string }
function leerCambio(
  lista: Cuadro[],
  frase: string,
  noEncuentro: (texto: string) => string,
): Cambio | string | undefined {
  const plana = llano(frase)
  const limpiar = (s: string) => {
    const t = sinComillas(s)
    const sobra = /^(?:la palabra|el texto|la frase|el nombre(?: de)?)\s+/u.exec(llano(t))
    return sinComillas(sobra ? t.slice(sobra[0].length) : t)
  }
  let aviso: string | undefined
  let noEsta: string | undefined
  const probar = (viejo: string, nuevo: string): Cambio | undefined => {
    const y = limpiar(nuevo)
    if (!viejo.trim() || !y) return
    const cerca = entreComillas(viejo) ? [] : junto(lista, viejo, y)
    if (typeof cerca === 'string') return void (aviso ??= cerca)
    const sitios = cerca.length ? cerca : encontrar(lista, viejo)
    if (sitios.length) return { sitios, viejo: sinComillas(viejo), nuevo: y }
    noEsta ??= limpiar(viejo)
  }
  // «pon Y en vez de X» y «donde dice X pon Y»
  const alReves =
    /^(?:pon(?:er|me|le)?|escrib\p{L}*|usa\p{L}*)\s+(.+?)\s+(?:en (?:vez|lugar) de|donde (?:dice|esta))\s+(.+)$/u.exec(
      plana,
    )
  if (alReves) {
    const y = plana.indexOf(alReves[1])
    const sale = probar(frase.slice(plana.length - alReves[2].length), frase.slice(y, y + alReves[1].length))
    if (sale) return sale
  }
  const donde =
    /^(?:en )?donde (?:dice|pone|esta)\s+(.+?),?\s+(?:pon(?:er|le|ga)?|que diga|debe decir|escrib\p{L}*|cambi\p{L}*(?: por| a)?)\s+(.+)$/u.exec(
      plana,
    )
  if (donde) {
    const x = plana.indexOf(donde[1])
    const sale = probar(frase.slice(x, x + donde[1].length), frase.slice(plana.length - donde[2].length))
    if (sale) return sale
  }
  const inicio = new RegExp(`^${verbo(VERBOS[0][1])}\\s+`, 'u').exec(plana)
  if (inicio) {
    const resto = frase.slice(inicio[0].length)
    const separa = /\s+(?:para que diga|que diga|por|al|a|con)\s+/gu
    for (const m of llano(resto).matchAll(separa)) {
      const sale = probar(resto.slice(0, m.index), resto.slice(m.index + m[0].length))
      if (sale) return sale
    }
  }
  return aviso ?? (noEsta && noEncuentro(noEsta))
}

export const NO_ENTIENDO =
  'No entendí bien. Dímelo de forma sencilla, por ejemplo “cambia Juan por Ana” o “resalta las fechas”'

/** Entiende el pedido y ubica cada cambio. `actual`: página que se está viendo. */
export function entender(pedido: string, doc: Sheet[] | Lectura, actual = 0): Orden {
  const { hojas, vacio, cuadros, deFuente } = lecturaDe(doc)
  if (vacio) return { error: vacio }
  const noEncuentro = (t: string) =>
    deFuente?.(t)
      ? `“${t}” viene de una fuente que citas. Cámbiala en la pestaña “Fuentes”`
      : `No encuentro “${t}” en tu documento`
  let texto = pedido.trim().replace(/^[¿¡\s]+|[\s.!?]+$/g, '')
  let solo: number | undefined
  const pagina = PAGINA.exec(llano(texto))
  const aqui = pagina ?? AQUI.exec(llano(texto))
  if (aqui) {
    solo = pagina ? Number(pagina[1]) - 1 : actual
    if (solo < 0 || solo >= hojas)
      return { error: `Tu documento tiene ${hojas} ${hojas === 1 ? 'página' : 'páginas'}` }
    texto = texto.slice(0, aqui.index) + texto.slice(aqui.index + aqui[0].length)
  }
  const lista = cuadros(solo)
  const corte = new RegExp(
    `\\s*[;\\n]\\s*|,?\\s+y\\s+(?:luego\\s+|despues\\s+|tambien\\s+)?(?=${verbo(RAICES)}${FIN})|,\\s*(?=${verbo(RAICES)}${FIN})`,
    'gu',
  )
  const partes: string[] = []
  let desde = 0
  for (const m of llano(texto).matchAll(corte)) {
    partes.push(texto.slice(desde, m.index))
    desde = m.index + m[0].length
  }
  partes.push(texto.slice(desde))

  const acciones: Accion[] = []
  /** Lo último que se tocó: a eso se refiere «y resáltalo». */
  let ultimo: Sitio[] = []
  for (const cruda of partes) {
    let frase = cruda.trim()
    frase = frase.slice(CORTESIA.exec(llano(frase))?.[0].length ?? 0)
    for (let m; (m = COLA.exec(llano(frase))); ) frase = frase.slice(0, m.index)
    if (!frase) continue
    const plana = llano(frase)
    const hace = VERBOS.find(([, r]) => new RegExp(`^${verbo(r)}${FIN}`, 'u').test(plana))?.[0]
    const cambio = !hace || hace === 'cambia' ? leerCambio(lista, frase, noEncuentro) : undefined
    if (typeof cambio === 'string') return { error: cambio }
    if (cambio) {
      ultimo = cambio.sitios.map((s) => ({ ...s, por: comoEstaba(s.texto, cambio.viejo, cambio.nuevo) }))
      acciones.push(...ultimo.map(({ texto: _, ...s }) => ({ hace: 'cambia' as const, ...s })))
      continue
    }
    const pregunta = /^(?:en )?donde (?:dice|esta|sale|aparece)\s+/u.exec(plana)
    if ((!hace || hace === 'cambia') && !pregunta) return { error: NO_ENTIENDO }
    const que = pregunta ? 'busca' : hace!
    const primera = plana.split(/\s/)[0]
    const objeto = frase
      .slice(pregunta ? pregunta[0].length : primera.length)
      .trim()
      .replace(/^¿|\?$/g, '')
    // «resáltalo», «subráyala»: lo que acaba de cambiar
    if (!objeto && /l[oa]s?$/.test(primera) && ultimo.length) {
      if (que === 'busca' || que === 'borra') return { error: NO_ENTIENDO }
      acciones.push(...ultimo.map(({ texto: _, ...s }) => ({ hace: que, ...s })))
      continue
    }
    if (!objeto)
      return {
        error: `Dime qué texto quieres que ${{ resalta: 'resalte', subraya: 'subraye', tacha: 'tache', borra: 'borre', busca: 'busque', cambia: 'cambie' }[que]}`,
      }
    const sitios = encontrar(lista, objeto)
    if (!sitios.length) return { error: noEncuentro(sinComillas(objeto)) }
    const clase = !entreComillas(objeto) && claseDe(objeto)
    if (que === 'borra' && clase && clase !== 'titulo' && sitios.length > 1 && !PLURAL.test(llano(objeto)))
      return { error: `Hay ${sitios.length} opciones. Dime cuál, por ejemplo “borra ${sitios[0].texto}”` }
    ultimo = que === 'busca' ? sitios.slice(0, 1) : sitios
    acciones.push(...ultimo.map(({ texto: _, ...s }) => ({ hace: que, ...s })))
  }
  return acciones.length ? { acciones } : { error: NO_ENTIENDO }
}

/** Pedidos de ejemplo que sirven para este documento. Los que terminan en espacio son para completar. */
export function ideas(doc: Sheet[] | Lectura): string[] {
  const lista = lecturaDe(doc).cuadros()
  const cuantos = (clase: Tipo) => deClase(lista, clase).length
  const titulo = deClase(lista, 'titulo')[0]?.texto.replace(/\s+/g, ' ').trim()
  return [
    cuantos('fecha') ? 'Resalta las fechas' : '',
    cuantos('monto') ? 'Resalta los montos' : '',
    titulo && titulo.length <= 34 ? 'Subraya el título' : '',
    titulo && titulo.length <= 26 ? `Cambia ${titulo} por ` : '',
  ]
    .filter(Boolean)
    .slice(0, 3)
}
