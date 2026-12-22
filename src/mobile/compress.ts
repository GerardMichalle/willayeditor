import { ColorSpace, Device, DrawDevice, Matrix, PDFDocument, PDFObject, PDFPage, Pixmap } from 'mupdf'

/**
 * Niveles de compresión: resolución a partir de la cual se reduce una imagen, resolución final y calidad JPEG.
 * El nivel 0 es la optimización de siempre; los siguientes solo se usan al pedir un tamaño máximo.
 */
export type Level = { threshold: number; target: number; quality: number }
export const LEVELS: Level[] = [
  { threshold: 240, target: 180, quality: 85 },
  { threshold: 180, target: 150, quality: 75 },
  { threshold: 150, target: 120, quality: 65 },
  { threshold: 120, target: 96, quality: 55 },
  { threshold: 96, target: 72, quality: 45 },
]

function copy(doc: PDFDocument, source: PDFObject) {
  const result = doc.newDictionary()
  source.forEach((value, key) => result.put(key, value))
  return result
}

// Calculate resolution from the placement matrix, before cropping. A logo
// used twice at different sizes must still look sharp in its largest frame.
function scaleByImage(page: PDFPage) {
  const ratios = new Map<number, number>()
  const device = new Device({
    fillImage(image, [a, b, c, d]) {
      try {
        const ratio = Math.max(Math.hypot(a, b) / image.getWidth(), Math.hypot(c, d) / image.getHeight())
        ratios.set(image.pointer, Math.max(ratios.get(image.pointer) || 0, ratio))
      } finally {
        image.destroy()
      }
    },
  })
  try {
    page.runPageContents(device, Matrix.identity)
    device.close()
  } finally {
    device.destroy()
  }
  return ratios
}

function downsample(
  doc: PDFDocument,
  source: PDFObject,
  ratios: Map<number, number>,
  cache: Map<string, PDFObject | null>,
  level: Level,
) {
  if (
    !source.isStream() ||
    source.get('Subtype').asName() !== 'Image' ||
    source.get('BitsPerComponent').asNumber() !== 8
  )
    return
  if (
    ['SMask', 'Mask', 'ImageMask', 'Decode', 'SMaskInData', 'OC', 'Alternates', 'StructParent'].some(
      (k) => !source.get(k).isNull(),
    )
  )
    return
  const oldLength = source.get('Length').asNumber()
  if (oldLength < 50000) return
  // Las fotos de teléfono y escáner suelen declarar un perfil ICC en vez de DeviceRGB: se aceptan si son de 1 o 3 canales.
  const declared = source.get('ColorSpace')
  const profile =
    declared.isArray() && ['ICCBased', 'CalRGB', 'CalGray'].includes(declared.get(0).asName())
  if (!profile && !['DeviceRGB', 'DeviceGray'].includes(declared.asName())) return
  const image = doc.loadImage(source)
  try {
    const components = image.getNumberOfComponents()
    const space = components === 1 ? 'DeviceGray' : components === 3 ? 'DeviceRGB' : ''
    if (!space) return
    const pixels = image.getWidth() * image.getHeight()
    const ratio = ratios.get(image.pointer)
    if (!ratio || pixels > 36000000 || pixels < 240000 || image.getMask()) return
    const shrink = ratio < 72 / level.threshold
    if (!shrink && (!source.get('Filter').toString().includes('DCTDecode') || oldLength < 400000)) return
    const scale = shrink
      ? Math.max((level.target / 72) * ratio, 128 / Math.min(image.getWidth(), image.getHeight()))
      : 1
    if (scale > 1 || pixels * scale * scale > 8000000) return
    const w = Math.ceil(image.getWidth() * scale),
      h = Math.ceil(image.getHeight() * scale)
    const key = [source.asIndirect(), w, h].join('/')
    if (cache.has(key)) return cache.get(key)
    const pix = new Pixmap(
      space === 'DeviceGray' ? ColorSpace.DeviceGray : ColorSpace.DeviceRGB,
      [0, 0, w, h],
      false,
    )
    try {
      const device = new DrawDevice(Matrix.identity, pix)
      try {
        device.fillImage(image, [w, 0, 0, h, 0, 0], 1)
        device.close()
      } finally {
        device.destroy()
      }
      const bytes = new Uint8Array(pix.asJPEG(level.quality))
      const replacement =
        bytes.length < oldLength * 0.85
          ? doc.addRawStream(bytes, {
              Type: 'XObject',
              Subtype: 'Image',
              Filter: 'DCTDecode',
              Width: w,
              Height: h,
              ColorSpace: space,
              BitsPerComponent: 8,
              Interpolate: source.get('Interpolate').asBoolean(),
            })
          : null
      cache.set(key, replacement)
      return replacement
    } finally {
      pix.destroy()
    }
  } finally {
    image.destroy()
  }
}

export function compress(doc: PDFDocument, level: Level = LEVELS[0]): void {
  if (!doc.getTrailer().get('Encrypt').isNull()) return
  const cache = new Map<string, PDFObject | null>()
  for (let n = 0; n < doc.countPages(); n++) {
    const page = doc.loadPage(n)
    try {
      const object = page.getObject(),
        resources = object.getInheritable('Resources')
      const xobjects = resources.get('XObject')
      if (!xobjects.isDictionary()) continue
      const ratios = scaleByImage(page)
      if (!ratios.size) continue
      // Give this page its own resource dictionary. Masks, form appearance
      // streams and other pages can continue to reference the original data.
      const changes = new Map<string, PDFObject>()
      xobjects.forEach((reference, name) => {
        try {
          const image = downsample(doc, reference, ratios, cache, level)
          if (image) changes.set(String(name), image)
        } catch {
          // An unsupported image codec should not prevent lossless PDF compression.
        }
      })
      if (!changes.size) continue
      const local = copy(doc, resources),
        images = copy(doc, xobjects)
      for (const [name, ref] of changes) images.put(name, ref)
      local.put('XObject', images)
      object.put('Resources', local)
    } finally {
      page.destroy()
    }
  }
}
