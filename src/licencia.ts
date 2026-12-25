// Plan Plus sin cuentas ni servidor: quien vende crea un código firmado (ventas/codigo.mjs) y el editor comprueba la
// firma aquí mismo. Con esta clave pública solo se puede comprobar: los códigos se crean con la secreta, que no está aquí.
import { useSyncExternalStore } from 'react'

const PUBLICA = 'BPlzBMYykP0GsFBZA3c+SxshvLgu43mw34jxn2Xsn9ev62W6RJ+LFKcj22rXuG5de1+pkgqlg4100B85jrvqxOs='
// Ventas devueltas: el número de venta sale en ventas.csv. Al publicar, ese código deja de servir también donde ya se activó.
const ANULADAS = ['DEVUELTA']
const GUARDADA = 'willay-plus'
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export type Licencia = { nombre: string; venta: string; /** Último día pagado, AAAA-MM-DD. */ hasta: string }
const oyentes = new Set<() => void>()
let licencia: Licencia | undefined

function bytes(texto: string) {
  let bits = ''
  for (const letra of texto) bits += LETRAS.indexOf(letra).toString(2).padStart(5, '0')
  return Uint8Array.from({ length: Math.floor(bits.length / 8) }, (_, n) =>
    parseInt(bits.slice(n * 8, n * 8 + 8), 2),
  )
}
const hoy = () => {
  const f = new Date()
  return [f.getFullYear(), f.getMonth() + 1, f.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
/** Acepta el enlace completo, el código solo o el mensaje entero de WhatsApp. */
async function comprobar(texto: string): Promise<{ codigo: string; licencia: Licencia }> {
  // Un código partido en varias líneas al copiarlo sigue valiendo
  const partes = /WILLAY-([A-Z2-7]+)-([A-Z2-7]{103})(?![A-Z2-7])/.exec(
    texto.toUpperCase().replace(/\s+/g, ''),
  )
  if (!partes) throw Error('Ese código está incompleto. Copia el enlace entero que te enviamos')
  if (!globalThis.crypto?.subtle)
    throw Error('Este navegador no puede activar el plan. Actualízalo o usa otro')
  const datos = bytes(partes[1]),
    curva = { name: 'ECDSA', namedCurve: 'P-256' }
  const clave = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(atob(PUBLICA), (c) => c.charCodeAt(0)),
    curva,
    false,
    ['verify'],
  )
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, clave, bytes(partes[2]), datos)))
    throw Error('Ese código no es válido. Escríbenos y lo revisamos')
  const [, hasta, nombre, venta] = JSON.parse(new TextDecoder().decode(datos)) as string[]
  if (ANULADAS.includes(venta)) throw Error('Ese plan se anuló porque se devolvió el pago')
  return { codigo: partes[0], licencia: { hasta, nombre, venta } }
}
function poner(nueva: Licencia) {
  licencia = nueva
  oyentes.forEach((avisar) => avisar())
}

/** Activa el plan en este equipo. Si algo falla, el mensaje del error se puede mostrar tal cual. */
export async function activar(texto: string): Promise<Licencia> {
  const { codigo, licencia: nueva } = await comprobar(texto)
  if (nueva.hasta < hoy())
    throw Error('Ese código venció el ' + fechaCorta(nueva.hasta) + '. Pide uno nuevo para renovar')
  // Abrir otra vez un enlace anterior no acorta lo que ya se pagó
  if (licencia && licencia.hasta > nueva.hasta) return licencia
  try {
    localStorage.setItem(GUARDADA, codigo)
  } catch {
    // Sin almacenamiento, el plan vale mientras la ventana siga abierta
  }
  poner(nueva)
  return nueva
}
export const fechaCorta = (dia: string) =>
  new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(dia + 'T12:00'),
  )

/** Código del plan guardado en este equipo: con él, el servidor de IA sabe cuántos usos corresponden. */
export const codigoPlan = () => {
  try {
    return localStorage.getItem(GUARDADA) || undefined
  } catch {
    return undefined
  }
}

/** ¿El plan está pagado hoy? */
export const plusActivo = () => !!licencia && licencia.hasta >= hoy()

/** El plan guardado en este equipo, aunque ya haya vencido. */
export const useLicencia = () =>
  useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar)
      return () => void oyentes.delete(avisar)
    },
    () => licencia,
  )

/** Días que quedan, contando hoy; 0 si ya venció. */
export const diasDe = (l: Licencia) =>
  Math.max(0, Math.round((Date.parse(l.hasta + 'T12:00') - Date.parse(hoy() + 'T12:00')) / 864e5) + 1)

/** Al abrir el editor: recupera el plan guardado y activa el del enlace, si se entró con uno. */
export async function iniciarLicencia(): Promise<{ texto: string; bien: boolean } | undefined> {
  try {
    const guardada = localStorage.getItem(GUARDADA)
    if (guardada) poner((await comprobar(guardada)).licencia)
  } catch {
    // Un código dañado en el almacenamiento equivale a no tener plan
  }
  if (!location.hash.startsWith('#plus=')) return
  const enlace = location.hash
  // El código no se queda en la barra de direcciones ni en el historial
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const l = await activar(decodeURIComponent(enlace))
    return {
      texto: '¡Listo, ' + l.nombre + '! Tu plan Plus está activo hasta el ' + fechaCorta(l.hasta),
      bien: true,
    }
  } catch (e) {
    return { texto: (e as Error).message, bien: false }
  }
}
