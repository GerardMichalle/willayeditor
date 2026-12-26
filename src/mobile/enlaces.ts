// Enlaces, marcadores y título de un documento escrito en el editor (src/escribir/enlaces.ts).
import type { PDFDocument, PDFObject } from 'mupdf'
import type { Extras, Sitio } from '../escribir/enlaces'

export function enlazar(doc: PDFDocument, { titulo, enlaces, marcadores }: Extras) {
  if (titulo) doc.setMetaData('info:Title', titulo)
  const altura = (hoja: number) => doc.findPage(hoja).getInheritable('MediaBox').get(3).asNumber()
  // El PDF mide desde abajo. El último cero conserva el zoom que tenía el lector
  const destino = ({ hoja, y }: Sitio) => [doc.findPage(hoja), 'XYZ', 0, altura(hoja) - y, 0]
  for (const { hoja, caja, url, a } of enlaces) {
    const pagina = doc.findPage(hoja)
    const H = altura(hoja)
    let lista = pagina.get('Annots')
    if (!lista.isArray()) pagina.put('Annots', (lista = doc.newArray()))
    lista.push(
      doc.addObject({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [caja[0], H - caja[3], caja[2], H - caja[1]],
        Border: [0, 0, 0],
        ...(a ? { Dest: destino(a) } : { A: { S: 'URI', URI: doc.newString(url!) } }),
      }),
    )
  }
  if (!marcadores.length) return
  const raiz = doc.addObject({ Type: 'Outlines' })
  /** El último marcador puesto en cada nivel; el nivel 0 es la raíz. */
  const rama: PDFObject[] = [raiz]
  for (const m of marcadores) {
    // Un título de tercer nivel sin uno de segundo encima cuelga del que haya
    const nivel = Math.min(m.nivel, rama.length)
    const padre = rama[nivel - 1]
    const previo = rama[nivel]
    const ficha = doc.addObject({ Title: doc.newString(m.texto), Parent: padre, Dest: destino(m) })
    if (previo) {
      previo.put('Next', ficha)
      ficha.put('Prev', previo)
    } else padre.put('First', ficha)
    padre.put('Last', ficha)
    // Todos quedan desplegados: cada uno cuenta a los que lleva dentro
    for (const p of rama.slice(0, nivel)) p.put('Count', (p.get('Count').asNumber() || 0) + 1)
    rama.length = nivel
    rama.push(ficha)
  }
  doc.getTrailer().get('Root').put('Outlines', raiz)
}
