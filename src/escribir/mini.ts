// Vista previa de la primera hoja para «Mis borradores»: se pinta aquí mismo, sin llamar al motor de PDF.
import type { Sheet } from '../model'

export async function miniatura(hoja: Sheet): Promise<Blob | undefined> {
  const k = Math.min(280 / hoja.w, 360 / hoja.h)
  const c = document.createElement('canvas')
  c.width = Math.round(hoja.w * k)
  c.height = Math.round(hoja.h * k)
  const x = c.getContext('2d')
  if (!x) return
  x.fillStyle = 'white'
  x.fillRect(0, 0, c.width, c.height)
  x.scale(k, k)
  for (const b of hoja.blocks) {
    if (b.kind === 'image' && b.data) {
      const img = new Image()
      img.src = b.data
      await img.decode().catch(() => {})
      if (img.naturalWidth) x.drawImage(img, b.x, b.y, b.w, b.h)
    } else if (b.kind === 'shape') {
      x.fillStyle = b.color
      x.fillRect(b.x, b.y, Math.max(b.w, 0.6), Math.max(b.h, 0.6))
    } else {
      x.fillStyle = b.color
      x.font = `${b.italic ? 'italic ' : ''}${b.bold ? 'bold ' : ''}${b.size}px "${b.font}"`
      x.fillText(b.lines?.[0] ?? b.text, b.x, b.y + b.size * 0.85, b.w + 2)
    }
  }
  return new Promise((ok) => c.toBlob((b) => ok(b ?? undefined), 'image/png'))
}
