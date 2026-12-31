// Lector de texto (Tesseract) que comparten el OCR del documento y la captura del pago. Trabaja en el equipo.
import { createWorker, OEM, type Worker } from 'tesseract.js'

let worker: Worker | undefined
let languages = ''
let idle = 0

export async function getWorker(lang: string) {
  clearTimeout(idle)
  if (worker && languages !== lang) {
    await worker.terminate()
    worker = undefined
  }
  if (!worker) {
    const root = location.origin + '/ocr'
    worker = await createWorker(lang, OEM.LSTM_ONLY, {
      workerPath: root + '/worker.min.js',
      corePath: root,
      langPath: root,
      workerBlobURL: false,
      gzip: false,
      cacheMethod: 'none',
      errorHandler: () => {},
    })
    languages = lang
  }
  return worker
}
/** Se cierra tras un rato sin usarse: ocupa bastante memoria. */
export function soltarLector() {
  idle = window.setTimeout(() => {
    worker?.terminate()
    worker = undefined
  }, 45000)
}
