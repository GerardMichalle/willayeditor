// Descarga en PDF con el mismo motor del editor: texto de verdad, que se puede buscar, copiar y volver a editar.
import { api, spec, type Sheet } from '../model'
import { dibujarSigno } from './aHojas'
import type { Extras } from './enlaces'

export async function aPdf(sacar: () => Sheet[], extras: Extras, marca: string): Promise<Blob> {
  const datos = new FormData()
  datos.set('kind', 'blank')
  const { key } = (await (await api('open', datos)).json()) as { key: string }
  try {
    for (;;)
      try {
        return await (await api('export', { key, pages: sacar().map((h) => spec(h)), extras, marca })).blob()
      } catch (e) {
        // Un signo que ninguna letra trae: se repite con ese signo dibujado
        if (!dibujarSigno(e)) throw e
      }
  } finally {
    api('close', { key }).catch(() => {})
  }
}
