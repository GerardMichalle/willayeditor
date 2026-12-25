// Códigos QR hechos en este equipo. Se colocan como una imagen más y recuerdan lo que dicen, para poder cambiarlo.
export const LARGO_QR = 500
/** Margen blanco que necesita la cámara para encontrar el código, en cuadritos. */
const MARGEN = 2

const DOMINIO = /^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#]\S*)?$/i
const CORREO = /^[^\s@]+@([a-z0-9-]+\.)+[a-z]{2,}$/i

/** Lo que guarda el código: a una dirección escrita sin «https://» se le añade, o el celular no la abriría. */
export function contenidoQr(texto: string) {
  const t = texto.trim()
  if (DOMINIO.test(t)) return 'https://' + t
  return CORREO.test(t) ? 'mailto:' + t : t
}
/** Qué pasará al escanearlo, en palabras sencillas. */
export function efectoQr(texto: string) {
  const c = contenidoQr(texto)
  if (/^https?:\/\/\S+$/i.test(c)) return 'Al escanearlo se abre ' + c.replace(/^https?:\/\/(www\.)?/i, '')
  if (c.startsWith('mailto:')) return 'Al escanearlo se escribe un correo a ' + c.slice(7)
  return 'Al escanearlo se lee este texto'
}

/** Dibuja el código. `lado` es su medida recomendada en la hoja, en puntos: 3 cm, o más si lleva mucho texto. */
export async function dibujarQr(texto: string) {
  const { encode } = await import('uqr')
  const { data, size } = encode(contenidoQr(texto), { ecc: 'M', border: MARGEN }),
    paso = Math.max(6, Math.min(16, Math.floor(1000 / size))),
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = size * paso
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000000'
  data.forEach((fila, y) => fila.forEach((negro, x) => negro && ctx.fillRect(x * paso, y * paso, paso, paso)))
  return { png: canvas.toDataURL('image/png'), lado: Math.max(85, size * 1.9) }
}
