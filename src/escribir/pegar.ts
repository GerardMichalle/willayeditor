// Pegar desde Word, Google Docs o una página: entra limpio y toma el formato de este documento.

/** Convierte listas y párrafos ajenos en los párrafos planos que usa el editor. */
export function limpiarPegado(html: string): string {
  // Lo copiado aquí mismo ya viene como debe
  if (html.includes('data-pm-slice')) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('style, script, meta, link, title').forEach((e) => e.remove())
  // Word escribe la viñeta como texto y la señala con mso-list
  doc.querySelectorAll<HTMLElement>('p, h1, h2, h3').forEach((p) => {
    const estilo = p.getAttribute('style') ?? ''
    const nivel = estilo.match(/mso-list:[^;]*level(\d)/i)
    if (!nivel) return
    let marca = ''
    p.querySelectorAll<HTMLElement>('span').forEach((s) => {
      if (/mso-list:\s*ignore/i.test(s.getAttribute('style') ?? '')) {
        marca ||= (s.textContent ?? '').trim()
        s.remove()
      }
    })
    if (/^H/.test(p.tagName)) return
    p.dataset.lista = /^\d+[.)]?$/.test(marca) ? 'numero' : /^[a-z][.)]$/i.test(marca) ? 'letra' : 'vineta'
    p.dataset.nivel = String(Number(nivel[1]) - 1)
  })
  // Listas normales de una página: cada elemento pasa a ser un párrafo con su nivel
  const BLOQUES = /^(P|DIV|H[1-6]|UL|OL|TABLE|BLOCKQUOTE|PRE|FIGURE|IMG)$/
  const aplanar = (lista: Element, nivel: number): HTMLElement[] => {
    const tipo =
      lista.tagName === 'OL'
        ? lista.getAttribute('type')?.toLowerCase() === 'a'
          ? 'letra'
          : 'numero'
        : 'vineta'
    const salida: HTMLElement[] = []
    for (const li of [...lista.children]) {
      if (/^(UL|OL)$/.test(li.tagName)) {
        salida.push(...aplanar(li, nivel + 1))
        continue
      }
      let p: HTMLElement | undefined
      const nuevo = () => {
        p = doc.createElement('p')
        p.dataset.lista = tipo
        p.dataset.nivel = String(nivel)
        salida.push(p)
        return p
      }
      const meter = (padre: Element) => {
        for (const hijo of [...padre.childNodes]) {
          if (hijo instanceof Element && /^(UL|OL)$/.test(hijo.tagName)) {
            salida.push(...aplanar(hijo, nivel + 1))
            p = undefined
          } else if (hijo instanceof Element && BLOQUES.test(hijo.tagName) && hijo.tagName !== 'IMG')
            meter(hijo)
          else if (p || hijo.textContent?.trim()) (p ?? nuevo()).append(hijo)
        }
      }
      meter(li)
    }
    return salida
  }
  for (;;) {
    const lista = doc.querySelector('ul, ol')
    if (!lista) break
    lista.replaceWith(...aplanar(lista, 0))
  }
  // Los renglones vacíos con que otros programas separan párrafos sobran: aquí el espacio lo pone el formato
  doc.querySelectorAll('p, div').forEach((p) => {
    if (!p.textContent?.replace(/\u00a0/g, ' ').trim() && !p.querySelector('img, table, br + br')) p.remove()
  })
  const paseo = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  for (let t = paseo.nextNode(); t; t = paseo.nextNode()) t.nodeValue = t.nodeValue!.replace(/\u00a0/g, ' ')
  return doc.body.innerHTML
}

/** Texto simple: cada renglón es un párrafo, y se reconocen las listas escritas a mano. */
export type Suelto = { texto: string; lista?: 'vineta' | 'numero' }
export const partirTexto = (texto: string): Suelto[] =>
  texto
    .replace(/\r\n?/g, '\n')
    .split(/\n+/)
    .filter((l) => l.trim())
    .map((l) => {
      const v = l.match(/^\s*[-*•·]\s+(.*)$/)
      const n = l.match(/^\s*\d{1,2}[.)]\s+(.*)$/)
      return v
        ? { texto: v[1], lista: 'vineta' }
        : n
          ? { texto: n[1], lista: 'numero' }
          : { texto: l.trimEnd() }
    })

/** Lee una foto y la deja lista para el documento; las muy grandes se reducen para que el archivo no pese de más. */
export async function leerFoto(archivo: Blob): Promise<{ src: string; w: number; h: number }> {
  const url = URL.createObjectURL(archivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw Error('No se pudo leer la imagen. Usa un archivo PNG o JPG')
    })
    const { naturalWidth: w, naturalHeight: h } = img
    const TOPE = 2200
    const escala = Math.min(1, TOPE / Math.max(w, h))
    const directo = escala === 1 && /^image\/(png|jpeg)$/.test(archivo.type) && archivo.size < 3_000_000
    let src: string
    if (directo)
      src = await new Promise((ok, mal) => {
        const l = new FileReader()
        l.onload = () => ok(l.result as string)
        l.onerror = () => mal(Error('No se pudo leer la imagen'))
        l.readAsDataURL(archivo)
      })
    else {
      const c = document.createElement('canvas')
      c.width = Math.round(w * escala)
      c.height = Math.round(h * escala)
      const x = c.getContext('2d')!
      const transparente = archivo.type !== 'image/jpeg'
      if (!transparente) {
        x.fillStyle = 'white'
        x.fillRect(0, 0, c.width, c.height)
      }
      x.drawImage(img, 0, 0, c.width, c.height)
      src = c.toDataURL(transparente ? 'image/png' : 'image/jpeg', 0.9)
    }
    return { src, w: w * 0.75, h: h * 0.75 }
  } finally {
    URL.revokeObjectURL(url)
  }
}
