// Contador del plan gratis. Cuenta documentos distintos por mes: volver a exportar el mismo no gasta otro.
// Se guarda solo en este equipo y no es una protección: sirve para probar cómo se siente el límite antes de cobrar.
import { useSyncExternalStore } from 'react'
import { plusActivo } from './licencia'
import { GRATIS_AL_MES, MARCA_TEXTO } from './producto'

const CLAVE = 'willay-plan'
type Uso = { mes: string; docs: string[] }
const oyentes = new Set<() => void>()
let documento = ''
let memoria: Uso | undefined

const mesActual = () => {
  const hoy = new Date()
  return hoy.getFullYear() + '-' + String(hoy.getMonth() + 1).padStart(2, '0')
}
function leer(): Uso {
  const mes = mesActual()
  let uso = memoria
  try {
    uso = JSON.parse(localStorage.getItem(CLAVE) || 'null') ?? uso
  } catch {
    // Sin almacenamiento disponible, se cuenta mientras la ventana siga abierta.
  }
  return uso?.mes === mes && Array.isArray(uso.docs) ? uso : { mes, docs: [] }
}

/** Identifica el documento abierto, para no contarlo dos veces. */
export const usarDocumento = (id: string) => void (documento = id)

/** Texto de la marca que debe llevar la próxima exportación; vacío si sale limpia. */
export function marcaPendiente(): string {
  if (plusActivo()) return ''
  const { docs } = leer()
  return docs.includes(documento) || docs.length < GRATIS_AL_MES ? '' : MARCA_TEXTO
}

/** Identificador del documento abierto. */
export const documentoActual = () => documento

/** Marca para cada copia de un flujo: los documentos libres del mes se reparten en orden. */
export function marcasPara(ids: string[]): string[] {
  if (plusActivo()) return ids.map(() => '')
  const vistos = new Set(leer().docs)
  return ids.map((id) => {
    if (vistos.has(id)) return ''
    if (vistos.size >= GRATIS_AL_MES) return MARCA_TEXTO
    vistos.add(id)
    return ''
  })
}

/** Se llama después de guardar un archivo. `marca` es la que se le pidió al motor. */
export function contarExportacion(marca: string, id = documento) {
  const uso = leer()
  // Con Plus no se gastan los documentos gratis del mes
  if (marca || plusActivo() || uso.docs.includes(id)) return
  memoria = { mes: uso.mes, docs: [...uso.docs, id] }
  try {
    localStorage.setItem(CLAVE, JSON.stringify(memoria))
  } catch {
    // Ver leer().
  }
  oyentes.forEach((avisar) => avisar())
}

/** Documentos sin marca que quedan este mes. */
export function useRestantes(): number {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar)
      window.addEventListener('storage', avisar)
      return () => {
        oyentes.delete(avisar)
        window.removeEventListener('storage', avisar)
      }
    },
    () => Math.max(0, GRATIS_AL_MES - leer().docs.length),
  )
}
