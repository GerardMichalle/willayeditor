// Encuentra las direcciones de internet dentro de un texto, para que se puedan tocar en el PDF y en Word.

/** Caracteres sin ancho: no se ven y no son parte de ninguna dirección. */
export const INVISIBLES = /[\u00ad\u200b-\u200d\u2060\ufe0e\ufe0f\ufeff]/g
// En IEEE y Vancouver un DOI se escribe sin su enlace: “doi: 10.1000/182”
const DIRECCION = /(?:https?:\/\/|www\.)[^\s"“”]+|(?<=\bdoi:\s*)10\.\d{4,9}\/[^\s"“”]+/gi
const PARES = [
  ['(', ')'],
  ['[', ']'],
  ['<', '>'],
]
/** Quita lo que es de la oración y no de la dirección: el punto final o el paréntesis que la encierra. */
function recortar(s: string) {
  for (;;) {
    const limpio = s.replace(/[.,;:!?…'’]+$/, '')
    const par = PARES.find(([, cierra]) => limpio.endsWith(cierra))
    if (!par || limpio.split(par[1]).length <= limpio.split(par[0]).length) return limpio
    s = limpio.slice(0, -1)
  }
}
/** La dirección completa, lista para el navegador; vacía si no lo es. */
function completar(s: string) {
  try {
    const url = new URL(/^www\./i.test(s) ? 'https://' + s : /^10\./.test(s) ? 'https://doi.org/' + s : s)
    return /^https?:$/.test(url.protocol) && /[^.]\.[^.]/.test(url.hostname) ? url.href : ''
  } catch {
    return ''
  }
}

export function direcciones(texto: string) {
  const salida: { desde: number; hasta: number; url: string }[] = []
  for (const m of texto.matchAll(DIRECCION)) {
    const visto = recortar(m[0])
    const url = completar(visto.replace(INVISIBLES, ''))
    if (url) salida.push({ desde: m.index, hasta: m.index + visto.length, url })
  }
  return salida
}
