import { ColorSpace, Device, DrawDevice, Matrix, PDFDocument, PDFObject, PDFPage, Pixmap } from 'mupdf'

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
  const space = source.get('ColorSpace').asName()
  const oldLength = source.get('Length').asNumber()
  if (!['DeviceRGB', 'DeviceGray'].includes(space) || oldLength < 50000) return
  const image = doc.loadImage(source)
  try {
    const pixels = image.getWidth() * image.getHeight()
    const ratio = ratios.get(image.pointer)
    if (!ratio || pixels > 36000000 || pixels < 240000 || image.getMask()) return
    const shrink = ratio < 72 / 240
    if (!shrink && (!source.get('Filter').toString().includes('DCTDecode') || oldLength < 400000)) return
    const scale = shrink
      ? Math.max((180 / 72) * ratio, 128 / Math.min(image.getWidth(), image.getHeight()))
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
      const bytes = new Uint8Array(pix.asJPEG(85))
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

export function compress(doc: PDFDocument): void {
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
          const image = downsample(doc, reference, ratios, cache)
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
