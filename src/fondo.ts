// Quita el fondo claro de una firma, un sello o un logo. Todo se calcula en este equipo, sin enviar la imagen a nadie.
//
// Primero se estima cómo es el papel en cada zona (una foto siempre tiene sombras) y luego cada punto queda más o menos
// transparente según cuánto se aparta de ese papel. Así los bordes de la tinta salen suaves y sin halo blanco.
import { ENTERA } from './imagenModelo'
import type { Recorte } from './model'

/** Lado mayor del resultado: de sobra para imprimir una firma o un logo. */
const LADO = 1600
/** Zonas por lado en las que se mide el papel. */
const ZONAS = 48
const PESADO = 4e6
const SIN_FONDO = 'Esta imagen no tiene un fondo claro y parejo que se pueda quitar'

const mediana = (lista: number[]) => lista.sort((a, b) => a - b)[lista.length >> 1]
/** Cuánto se aparta un color de otro, de 0 a 1, en su canal más distinto. */
const lejos = (r: number, g: number, b: number, R: number, G: number, B: number) =>
  Math.max(Math.abs(r - R) / R, Math.abs(g - G) / G, Math.abs(b - B) / B)

/** Color del papel en cada zona; donde hay dibujo se deduce del papel que lo rodea. */
function medirPapel(px: Uint8ClampedArray, w: number, h: number, base: number[]) {
  const cols = Math.min(ZONAS, w),
    filas = Math.min(ZONAS, h),
    papel = new Float32Array(cols * filas * 3),
    es = new Uint8Array(cols * filas)
  for (let f = 0; f < filas; f++)
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor((c * w) / cols),
        x1 = Math.max(x0 + 1, Math.floor(((c + 1) * w) / cols)),
        y0 = Math.floor((f * h) / filas),
        y1 = Math.max(y0 + 1, Math.floor(((f + 1) * h) / filas)),
        salto = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / 9)),
        canales: number[][] = [[], [], []]
      for (let y = y0; y < y1; y += salto)
        for (let x = x0; x < x1; x += salto) {
          const at = (y * w + x) * 4
          if (px[at + 3] < 128) continue
          for (let k = 0; k < 3; k++) canales[k].push(px[at + k])
        }
      // La tinta oscurece: el papel de la zona está entre sus puntos más claros
      for (let k = 0; k < 3; k++) {
        const lista = canales[k].sort((a, b) => a - b)
        papel[(f * cols + c) * 3 + k] = Math.max(1, lista[Math.floor(lista.length * 0.75)] ?? 1)
      }
    }
  const color = (n: number) => [papel[n * 3], papel[n * 3 + 1], papel[n * 3 + 2]] as const
  const vecinas = (n: number) => {
    const c = n % cols,
      f = (n - c) / cols,
      lista: number[] = []
    if (c) lista.push(n - 1)
    if (c < cols - 1) lista.push(n + 1)
    if (f) lista.push(n - cols)
    if (f < filas - 1) lista.push(n + cols)
    return lista
  }
  // Se avanza desde los bordes mientras el tono cambie poco a poco, como una sombra; un dibujo corta de golpe
  const cola: number[] = []
  for (let n = 0; n < es.length; n++) {
    const c = n % cols,
      f = (n - c) / cols
    if (c && f && c < cols - 1 && f < filas - 1) continue
    if (lejos(...color(n), base[0], base[1], base[2]) < 0.25) {
      es[n] = 1
      cola.push(n)
    }
  }
  for (let en = 0; en < cola.length; en++)
    for (const v of vecinas(cola[en]))
      if (!es[v] && lejos(...color(v), ...color(cola[en])) < 0.07) {
        es[v] = 1
        cola.push(v)
      }
  // Lo que falta se rellena desde fuera hacia dentro
  for (let falta = es.length - cola.length; falta > 0; ) {
    const nuevas: [number, number[]][] = []
    for (let n = 0; n < es.length; n++) {
      if (es[n]) continue
      const listas = vecinas(n).filter((v) => es[v])
      if (listas.length)
        nuevas.push([
          n,
          [0, 1, 2].map((k) => listas.reduce((s, v) => s + papel[v * 3 + k], 0) / listas.length),
        ])
    }
    if (!nuevas.length) break
    for (const [n, tono] of nuevas) {
      es[n] = 1
      papel.set(tono, n * 3)
    }
    falta -= nuevas.length
  }
  return { papel, cols, filas }
}

/** Entrega una función que da el papel en cualquier punto, pasando suavemente de una zona a otra. */
function interpolar({ papel, cols, filas }: ReturnType<typeof medirPapel>, w: number, h: number) {
  const eje = (largo: number, zonas: number) => {
    const antes = new Uint16Array(largo),
      parte = new Float32Array(largo)
    for (let n = 0; n < largo; n++) {
      const en = Math.min(zonas - 1, Math.max(0, ((n + 0.5) * zonas) / largo - 0.5))
      antes[n] = Math.min(Math.max(0, zonas - 2), Math.floor(en))
      parte[n] = zonas > 1 ? en - antes[n] : 0
    }
    return { antes, parte }
  }
  const x = eje(w, cols),
    y = eje(h, filas),
    fila = new Float32Array(cols * 3)
  return {
    fila(n: number) {
      const a = y.antes[n] * cols * 3,
        b = Math.min(filas - 1, y.antes[n] + 1) * cols * 3,
        t = y.parte[n]
      for (let i = 0; i < fila.length; i++) fila[i] = papel[a + i] + (papel[b + i] - papel[a + i]) * t
    },
    punto(n: number, k: number) {
      const a = x.antes[n] * 3 + k,
        b = Math.min(cols - 1, x.antes[n] + 1) * 3 + k
      return fila[a] + (fila[b] - fila[a]) * x.parte[n]
    },
  }
}

/** Vuelve transparente el fondo de los puntos de una imagen; falla con un mensaje claro si no hay fondo que quitar. */
export function borrarFondo(px: Uint8ClampedArray, w: number, h: number) {
  // El borde de la imagen dice de qué color es el fondo
  const grueso = Math.max(1, Math.round(Math.min(w, h) * 0.02)),
    salto = Math.max(1, Math.floor((2 * (w + h) * grueso) / 6000)),
    borde: number[] = []
  let n = 0,
    vacios = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x >= grueso && x < w - grueso && y >= grueso && y < h - grueso) {
        x = w - grueso - 1
        continue
      }
      if (n++ % salto) continue
      if (px[(y * w + x) * 4 + 3] < 128) vacios++
      borde.push(y * w + x)
    }
  if (vacios > borde.length * 0.4) throw Error('El fondo de esta imagen ya es transparente')
  const base = [0, 1, 2].map((k) => Math.max(1, mediana(borde.map((p) => px[p * 4 + k])))),
    claro = Math.max(...base)
  if (claro < 105 || (claro - Math.min(...base)) / claro > 0.38) throw Error(SIN_FONDO)

  const papel = interpolar(medirPapel(px, w, h, base), w, h)
  const distancias = borde.map((p) => {
    const x = p % w
    papel.fila((p - x) / w)
    const at = p * 4
    return lejos(px[at], px[at + 1], px[at + 2], papel.punto(x, 0), papel.punto(x, 1), papel.punto(x, 2))
  })
  // Alguna línea puede tocar el borde; si es buena parte, no es un fondo sino una foto
  if (distancias.filter((d) => d > 0.25).length > borde.length * 0.3) throw Error(SIN_FONDO)
  distancias.sort((a, b) => a - b)
  // El grano del papel fija desde dónde algo cuenta como tinta
  const grano = distancias[Math.floor(distancias.length * 0.68)],
    desde = Math.min(0.2, Math.max(0.035, grano * 2.6 + 0.015)),
    tramo = 0.16 + desde
  let fuera = 0,
    dentro = 0
  for (let y = 0, at = 0; y < h; y++) {
    papel.fila(y)
    for (let x = 0; x < w; x++, at += 4) {
      const R = papel.punto(x, 0),
        G = papel.punto(x, 1),
        B = papel.punto(x, 2),
        r = px[at],
        g = px[at + 1],
        b = px[at + 2],
        a = (lejos(r, g, b, R, G, B) - desde) / tramo
      if (a <= 0) {
        px[at + 3] = 0
        fuera++
      } else if (a < 1) {
        // Un borde de tinta mezclado con papel recupera el color de la tinta
        px[at] = R + (r - R) / a
        px[at + 1] = G + (g - G) / a
        px[at + 2] = B + (b - B) / a
        px[at + 3] *= a
      } else dentro++
    }
  }
  const total = w * h
  if (fuera < total * 0.03) throw Error(SIN_FONDO)
  if (dentro < total * 0.0003) throw Error('No se distingue nada además del fondo')
}

/** Devuelve la parte visible de la imagen, en PNG y sin su fondo claro. */
export async function quitarFondo(data: string, crop: Recorte = ENTERA) {
  const img = new Image()
  img.src = data
  await img.decode()
  const [x, y, w, h] = crop,
    ancho = img.naturalWidth * w,
    alto = img.naturalHeight * h,
    canvas = document.createElement('canvas')
  const pintar = (lado: number) => {
    const factor = Math.min(1, lado / Math.max(ancho, alto))
    canvas.width = Math.max(1, Math.round(ancho * factor))
    canvas.height = Math.max(1, Math.round(alto * factor))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      img,
      img.naturalWidth * x,
      img.naturalHeight * y,
      ancho,
      alto,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const puntos = ctx.getImageData(0, 0, canvas.width, canvas.height)
    borrarFondo(puntos.data, canvas.width, canvas.height)
    ctx.putImageData(puntos, 0, 0)
    return canvas.toDataURL('image/png')
  }
  let lista = pintar(LADO)
  // Una foto con mucho detalle pesa demasiado en PNG
  if (lista.length > PESADO) lista = pintar(LADO * 0.6)
  canvas.width = canvas.height = 0
  return lista
}
