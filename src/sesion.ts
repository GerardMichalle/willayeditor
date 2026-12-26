// Al recargar la página se vuelve al documento que estaba abierto, en el mismo lugar.
// Es solo de esta pestaña: se olvida al volver al inicio y al cerrarla.
import { borrarCopia, guardarCopia, leerBorrador, leerCopia, leerEscrito, limpiarCopias } from './borradores'
import type { Pedido } from './escribir/Escribir'
import { uid, type Cambios, type Source } from './model'

export type Lugar = {
  x: number
  y: number
  hoja?: number
  zoom?: number | 'auto' | 'page' | 'width' | 'ancho'
  /** Cursor del texto, al escribir desde cero */
  cursor?: [number, number]
}
/** Dice cómo se llamaba el archivo y guarda la llave: sin ella, la copia no se puede leer. */
type Copia = { nombre: string; tipo: string; fecha: number; llave: number[]; iv: number[] }
type Abierto = {
  /** Documento que trae el editor: el ejemplo o la hoja en blanco */
  propio?: Exclude<Source, File>
  borrador?: string
  /** Copia del archivo, mientras no tenga cambios guardados como borrador */
  copia?: Copia
  origen?: string
  /** Número del PDF que está en el borrador o en la copia */
  clave?: string
  /** Se escribe desde cero. El formato sirve si todavía no se había guardado nada */
  escribir?: { id?: string; formato?: Extract<Pedido, { formato: unknown }>['formato'] }
  lugar?: Lugar
  intentos?: number
}
/** Lo que al salir de la página todavía no se había guardado. */
type Ultimo = {
  pdf?: { clave: string; cambios: Cambios }
  escrito?: { id: string; nombre: string; propio: boolean; doc: object }
}
export type Vuelta = {
  lugar?: Lugar
  escribir?: Pedido
  escrito?: Ultimo['escrito']
  src?: Source
  borrador?: { id: string; origen: string }
  ultimos?: Cambios
}

const CLAVE = 'willay-sesion',
  ULTIMO = 'willay-ultimo'
/** Un archivo más grande no se copia: cargaría demasiado a un equipo modesto. */
const MAXIMO = 60 * 1024 ** 2

function leer<T>(clave: string): T | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(clave) || 'null') ?? undefined
  } catch {
    return undefined
  }
}
function recargada() {
  const [n] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  // El navegador también puede soltar una pestaña que no se usa y volver a cargarla al mirarla
  return /reload|back_forward/.test(n?.type) || !!(document as { wasDiscarded?: boolean }).wasDiscarded
}
const previa =
  import.meta.env.MODE === 'android' || !recargada()
    ? undefined
    : leer<{ id: string; abierto: Abierto }>(CLAVE)
/** Se recargó con un documento abierto: hay que volver a él en lugar de mostrar el inicio. */
export const hayQueVolver = !!previa?.abierto

let id = ''
let abierto: Abierto | undefined
let reserva: Promise<boolean> | undefined
/** El archivo que se recuperó de la copia: no hace falta copiarlo otra vez. */
let recuperado: File | undefined

const anotar = () => {
  try {
    if (abierto) sessionStorage.setItem(CLAVE, JSON.stringify({ id, abierto }))
    else sessionStorage.removeItem(CLAVE)
  } catch {
    // Sin espacio o en modo privado: al recargar se verá el inicio
  }
}
/** Se escribe en el acto, antes de que la página se vaya. Si no cabe, se vuelve a lo último que se guardó. */
export function anotarUltimo(u?: Ultimo) {
  try {
    sessionStorage.removeItem(ULTIMO)
    if (u) sessionStorage.setItem(ULTIMO, JSON.stringify(u))
  } catch {
    // Muchas imágenes nuevas: no entran
  }
}
/** Mientras la pestaña viva, su copia es suya. Al duplicar una pestaña, la sesión sigue siendo de la primera. */
const reservar = () =>
  (reserva ??= new Promise((ok) => {
    if (!navigator.locks) return ok(true)
    const espera = new AbortController()
    const reloj = setTimeout(() => espera.abort(), 2000)
    navigator.locks
      .request('willay-sesion-' + id, { signal: espera.signal }, () => {
        clearTimeout(reloj)
        ok(true)
        return new Promise(() => {})
      })
      .catch(() => ok(false))
  }))
const borrarSuCopia = () => void borrarCopia(id).catch(() => {})

function poner(a: Abierto) {
  if (abierto?.copia && !a.copia) borrarSuCopia()
  id ||= uid()
  void reservar()
  abierto = a
  anotar()
}

/** En el inicio no hay nada a lo que volver. */
export function olvidar() {
  if (abierto?.copia) borrarSuCopia()
  abierto = recuperado = undefined
  anotar()
  anotarUltimo()
}

export function seAbrio(src: Source, origen: string, clave: string, borrador?: string) {
  anotarUltimo()
  if (borrador) return poner({ borrador, origen, clave })
  if (typeof src === 'string') return poner({ propio: src, clave })
  if (src === recuperado) return poner({ origen, clave, copia: abierto?.copia })
  poner({ origen, clave })
  // Cuando ya se ve el documento, para no demorarlo
  setTimeout(() => void copiar(src).catch(() => {}), 400)
}

/** Los cambios van a ese borrador. Con `clave`, ya se guardaron junto con ese PDF y la copia sobra. */
export function seGuardo(borrador: string, clave?: string) {
  if (!abierto || abierto.escribir) return
  abierto.borrador = borrador
  if (clave) {
    abierto.clave = clave
    if (abierto.copia) borrarSuCopia()
    delete abierto.copia
  }
  anotar()
}

export const seEscribe = (pedido: Pedido) => poner({ escribir: pedido })
/** Un documento nuevo ya tiene número: con él se busca al volver. */
export function seEscribeEn(numero: string) {
  if (!abierto?.escribir) return
  abierto.escribir.id = numero
  anotar()
}

export function anotarLugar(lugar: Lugar) {
  if (!abierto) return
  abierto.lugar = lugar
  anotar()
}

/**
 * Guarda el archivo cifrado en este equipo. La llave vive en la pestaña: al cerrarla nadie puede leer la copia,
 * que se borra la próxima vez que se abre el editor.
 */
async function copiar(archivo: File) {
  const suyo = abierto
  const sigue = () => suyo && suyo === abierto && !suyo.borrador
  if (!sigue() || archivo.size > MAXIMO || !navigator.locks || !crypto.subtle || !(await reservar())) return
  const llave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 128 }, true, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const datos = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llave, await archivo.arrayBuffer())
  if (!sigue()) return
  await guardarCopia(id, new Blob([datos]))
  const cruda = new Uint8Array(await crypto.subtle.exportKey('raw', llave))
  if (!sigue()) {
    // Mientras se copiaba se cerró o se cambió: esta copia ya no es de nadie
    if (!abierto?.copia) borrarSuCopia()
    return
  }
  const { name: nombre, type: tipo, lastModified: fecha } = archivo
  suyo!.copia = { nombre, tipo, fecha, llave: [...cruda], iv: [...iv] }
  anotar()
}
async function abrirCopia({ nombre, tipo, fecha, llave, iv }: Copia) {
  const copia = await leerCopia(id)
  if (!copia) return
  const clave = await crypto.subtle.importKey('raw', new Uint8Array(llave), 'AES-GCM', false, ['decrypt'])
  const datos = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    clave,
    await copia.arrayBuffer(),
  )
  return new File([datos], nombre, { type: tipo, lastModified: fecha })
}

/** Lo que estaba abierto antes de recargar, listo para abrirse otra vez. */
export async function retomar(): Promise<Vuelta | undefined> {
  if (!previa?.abierto) return
  id = previa.id
  if (!(await reservar())) {
    // Pestaña duplicada: el documento sigue abierto en la otra
    id = ''
    reserva = undefined
    return
  }
  abierto = previa.abierto
  // Si algo del documento no deja cargar la página, a la tercera se muestra el inicio
  if ((abierto.intentos = (abierto.intentos ?? 0) + 1) > 3) return
  anotar()
  const { lugar, escribir, borrador, copia, origen, propio, clave } = abierto
  const { pdf, escrito } = leer<Ultimo>(ULTIMO) ?? {}
  if (escribir) {
    const { id: numero, formato } = escribir
    if (numero && numero === escrito?.id) return { lugar, escribir: { id: numero }, escrito }
    if (numero && (await leerEscrito(numero).catch(() => undefined)))
      return { lugar, escribir: { id: numero } }
    return formato && { escribir: { formato } }
  }
  const ultimos = pdf && pdf.clave === clave ? pdf.cambios : undefined
  if (borrador) {
    const b = await leerBorrador(borrador).catch(() => undefined)
    if (b) return { lugar, ultimos, src: b.archivo, borrador: { id: borrador, origen: b.origen } }
  }
  if (copia) {
    recuperado = await abrirCopia(copia).catch(() => undefined)
    if (recuperado) return { lugar, ultimos, src: recuperado, borrador: { id: '', origen: origen ?? '' } }
  }
  return propio && { lugar, ultimos, src: propio }
}

if (!hayQueVolver) olvidar()
// Las copias de pestañas que ya se cerraron se borran con calma, sin demorar la entrada
if (import.meta.env.MODE !== 'android' && navigator.locks)
  setTimeout(async () => {
    const { held = [] } = await navigator.locks.query()
    await limpiarCopias(held.map((l) => l.name!.replace('willay-sesion-', '')))
  }, 5000)
