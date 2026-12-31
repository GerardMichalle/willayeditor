// El QR con el que se paga el plan Plus: su dibujo en pantalla y la imagen que se guarda en el celular.
import { save } from './model'
import { NOMBRE, YAPE_QR } from './producto'

export type Qr = { trazo: string; lado: number }

/** Sin adornos a propósito: con las esquinas redondeadas o un logo encima, algunos lectores no lo reconocen. */
export async function qrPago(): Promise<Qr> {
  const { encode } = await import('uqr')
  const { data, size } = encode(YAPE_QR, { ecc: 'M', border: 0 })
  let trazo = ''
  data.forEach((fila, y) => {
    for (let x = 0; x < size; x++) {
      if (!fila[x]) continue
      const desde = x
      while (fila[x + 1]) x++
      trazo += `M${desde} ${y}H${x + 1}v1H${desde}z`
    }
  })
  return { trazo, lado: size }
}

/** Guarda el QR como imagen, con el plan y el monto escritos: al pasar a Yape ya no se ve esta ventana. */
export async function guardarQr({ trazo, lado }: Qr, plan: string, monto: string) {
  const ancho = 1080,
    canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')!
  canvas.width = ancho
  canvas.height = 1350
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ancho, canvas.height)
  ctx.textAlign = 'center'
  const escribe = (texto: string, y: number, letra: string, color: string) => {
    ctx.font = letra + " 'Inter Variable', sans-serif"
    ctx.fillStyle = color
    ctx.fillText(texto, ancho / 2, y)
  }
  escribe(NOMBRE, 130, '650 46px', '#17181a')
  escribe('Plan ' + plan, 192, '450 36px', '#55575c')
  escribe(monto, 1180, '700 92px', '#17181a')
  escribe('Págalo con Yape o Plin', 1250, '450 36px', '#55575c')
  const paso = Math.floor(780 / lado)
  ctx.translate((ancho - paso * lado) / 2, 255)
  ctx.scale(paso, paso)
  ctx.fillStyle = '#17181a'
  ctx.fill(new Path2D(trazo))
  const blob = await new Promise<Blob | null>((listo) => canvas.toBlob(listo, 'image/png'))
  if (!blob) throw Error('No se pudo crear la imagen')
  const nombre = 'QR Willay ' + plan + '.png',
    archivo = new File([blob], nombre, { type: 'image/png' })
  // En iPhone una descarga va a Archivos y no a Fotos; el menú de compartir sí ofrece guardar la imagen
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [archivo] }))
    return navigator.share({ files: [archivo] })
  await save(blob, nombre)
}
