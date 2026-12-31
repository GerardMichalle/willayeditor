// Lee el número de operación y el monto en la captura de Yape o Plin. Se hace en el equipo: la imagen no se envía.
export type Pago = { operacion: string; monto?: number }

/** Letras con las que el lector confunde un número. */
const PARECIDAS: Record<string, string> = { O: '0', o: '0', D: '0', I: '1', l: '1', '|': '1', S: '5', B: '8' }
const cifras = (texto: string) => texto.replace(/[ODoIl|SB]/g, (letra) => PARECIDAS[letra]).replace(/\D/g, '')
/** Un número de operación: al menos 4 cifras, juntas o en grupos. Las letras parecidas valen si son minoría. */
function numeroEn(texto: string) {
  for (const [trozo] of texto.matchAll(/[\dODoIl|SB]+(?:[ -][\dODoIl|SB]+)*/g)) {
    const reales = trozo.replace(/\D/g, '').length,
      numero = cifras(trozo)
    if (numero.length >= 4 && numero.length <= 24 && reales >= numero.length * 0.7) return numero
  }
  return ''
}

/**
 * Busca en las filas de la constancia. `operacion` queda vacía si no hay un número que se pueda dar por bueno.
 * `destacada` es la cifra más grande de la imagen: en Yape el “S/” va pequeño al lado y no siempre se lee.
 */
export function datosDelPago(filas: string[], destacada = ''): Pago {
  let operacion = ''
  filas.forEach((fila, n) => {
    const etiqueta = /(?:operaci[oóéa0]n|transacci[oóéa0]n)/i.exec(fila)
    // «Fecha de operación» y «Tipo de operación» no llevan el número
    if (operacion || !etiqueta || /fecha|hora|tipo/i.test(fila)) return
    operacion = numeroEn(fila.slice(etiqueta.index + etiqueta[0].length))
    const debajo = filas[n + 1] ?? ''
    if (!operacion && !/[a-záéíóú]{4}|[/:]/i.test(debajo)) operacion = numeroEn(debajo)
  })
  const precio =
    /^\D{0,3}(\d{1,4}(?:[.,]\d{2})?)$/.exec(destacada) ??
    /(?:^|[^\w/])[S$]\s?\/\.?\s?(\d{1,3}(?:[ ,]\d{3})*(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d/])/.exec(
      filas.join('\n'),
    )
  const monto = precio ? Number(precio[1].replace(/,(?=\d{1,2}$)/, '.').replace(/[ ,]/g, '')) : undefined
  return { operacion, monto }
}

const ANCHO = 1000
export async function leerCaptura(imagen: Blob): Promise<Pago> {
  const [{ getWorker, soltarLector }, { PSM }] = await Promise.all([
    import('./mobile/lector'),
    import('tesseract.js'),
  ])
  const foto = await createImageBitmap(imagen),
    escala = Math.min(ANCHO / foto.width, 3000 / foto.height, 2.5),
    canvas = document.createElement('canvas')
  canvas.width = Math.round(foto.width * escala)
  canvas.height = Math.round(foto.height * escala)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(foto, 0, 0, canvas.width, canvas.height)
  foto.close()
  const lector = await getWorker('spa')
  try {
    // Texto suelto: la etiqueta va a la izquierda y el número a la derecha, y como párrafos se leerían por separado
    await lector.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '150' })
    const { data } = await lector.recognize(canvas, {}, { blocks: true })
    const palabras = (data.blocks ?? [])
      .flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
      .filter((p) => p.text.trim() && p.confidence > 25)
      .map(({ text, bbox: { x0, y0, y1 } }) => ({
        texto: text.trim(),
        x: x0,
        medio: (y0 + y1) / 2,
        alto: y1 - y0,
      }))
      .sort((a, b) => a.medio - b.medio)
    const altos = palabras.map((p) => p.alto).sort((a, b) => a - b),
      mayor = palabras
        .filter((p) => /\d/.test(p.texto))
        .reduce((a, b) => (b.alto > a.alto ? b : a), { texto: '', alto: 0 })
    const destacada = mayor.alto > altos[altos.length >> 1] * 1.5 ? mayor.texto : ''
    const filas: (typeof palabras)[] = []
    for (const p of palabras) {
      const fila = filas.at(-1),
        ultima = fila?.at(-1)
      if (ultima && p.medio - ultima.medio < Math.max(ultima.alto, p.alto) * 0.45) fila!.push(p)
      else filas.push([p])
    }
    return datosDelPago(
      filas.map((fila) =>
        fila
          .sort((a, b) => a.x - b.x)
          .map((p) => p.texto)
          .join(' '),
      ),
      destacada,
    )
  } finally {
    canvas.width = canvas.height = 1
    soltarLector()
  }
}
