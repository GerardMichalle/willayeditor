// Una imagen que se repite en muchas páginas (un logo en cien hojas) viaja y se guarda una sola vez: la primera vez
// lleva sus datos y las demás solo dicen cuál es, con «#» y su número de orden. app.py la recupera del mismo modo.
type Pieza = { data?: string; conFondo?: { data: string } }
type Hoja = { blocks?: Pieza[]; items?: object[] }

const piezas = (h: Hoja) => (h.items ?? h.blocks ?? []) as Pieza[]

export function compartir<T extends Hoja>(hojas: T[]): T[] {
  const vistas = new Map<string, number>()
  const una = (data: string) => {
    const n = vistas.get(data)
    if (n !== undefined) return '#' + n
    vistas.set(data, vistas.size)
    return data
  }
  return hojas.map((h) => {
    if (!piezas(h).some((b) => b.data)) return h
    const lista = piezas(h).map((b) => {
      if (!b.data) return b
      const data = una(b.data),
        antes = b.conFondo && una(b.conFondo.data)
      if (data === b.data && antes === b.conFondo?.data) return b
      return { ...b, data, ...(antes ? { conFondo: { ...b.conFondo, data: antes } } : {}) }
    })
    return { ...h, [h.items ? 'items' : 'blocks']: lista }
  })
}

/** Devuelve a cada objeto los datos de su imagen. Modifica las hojas recibidas. */
export function reunir<T extends Hoja>(hojas: T[]): T[] {
  const vistas: string[] = []
  const una = (data: string) => {
    if (data[0] !== '#') return vistas[vistas.push(data) - 1]
    const entera = vistas[Number(data.slice(1))]
    if (!entera) throw Error('Falta una imagen del documento')
    return entera
  }
  for (const h of hojas)
    for (const b of piezas(h)) {
      if (typeof b?.data === 'string' && b.data) b.data = una(b.data)
      if (typeof b?.conFondo?.data === 'string') b.conFondo.data = una(b.conFondo.data)
    }
  return hojas
}
