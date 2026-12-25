// Asistente en la versión web: la consulta va a nuestro servidor, que guarda la clave y cuenta el uso.
import { codigoPlan } from '../licencia'
import { IA_URL } from '../producto'

// La marca es Max: qué modelo hay detrás lo decide el servidor y no se muestra
const MODELO = 'Max AI'

/** Código al azar de este navegador, para contar sus usos del mes. */
export function equipo() {
  let id = localStorage.getItem('willay-equipo')
  if (!id) localStorage.setItem('willay-equipo', (id = crypto.randomUUID()))
  return id
}

export async function aiWeb(
  path: string,
  req: { task?: string; context?: string; instruction?: string; allowCloud?: boolean },
  signal?: AbortSignal,
): Promise<Response> {
  if (path === 'ai/catalog')
    return Response.json({
      providers: [
        { id: 'willay', name: 'Max AI', configured: true, env: '', models: [{ id: MODELO, cloud: true }] },
      ],
      embeddings: [],
    })
  if (path !== 'ai/generate') throw Error('Operación de IA no disponible en la web')
  if (req.allowCloud !== true) throw Error('Confirma el envío del texto')
  const { task, context, instruction } = req
  let res: Response
  try {
    res = await fetch(IA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ equipo: equipo(), licencia: codigoPlan(), task, context, instruction }),
      signal,
    })
  } catch (error) {
    signal?.throwIfAborted()
    throw Error('No se pudo conectar con el asistente. Revisa tu internet')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Error(data?.error || 'El asistente no pudo responder')
  return Response.json({ ...data, model: MODELO, cloud: true })
}
