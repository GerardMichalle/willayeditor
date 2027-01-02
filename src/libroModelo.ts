// Cómo se arma un libro con las páginas de un PDF, venga como venga: hojas sueltas, portada aparte y luego dos páginas por
// hoja, libros con marcas de corte, diapositivas o todo mezclado. Aquí no se dibuja nada.
import type { Sheet } from './model'

/** Parte de una página, de 0 a 1: x, y, ancho y alto. */
export type Zona = [number, number, number, number]
/** Lo que va en un lado del libro: parte de una página, papel en blanco o nada (con el libro cerrado). */
export type Cara = { hoja: number; zona: Zona } | 'blanco' | undefined
export type Apertura = { izq: Cara; der: Cara }
export type Libro = {
  caras: Cara[]
  /** Ancho entre alto de una cara. */
  forma: number
  /** Las hojas se pasan de una en una, sin abrirse en dos páginas (diapositivas). */
  suelto: boolean
  /** Hay hojas apaisadas que se podrían separar en dos, y si se están separando. */
  separable: boolean
  separadas: boolean
}
const ENTERA: Zona = [0, 0, 1, 1]

const mediana = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1]
const parecido = (a: number, b: number, margen: number) => Math.abs(a / b - 1) < margen

/** Cómo cae el texto respecto al centro de la hoja: lo cruza, lo respeta con texto a los dos lados, o no se sabe. */
function centro(p: Sheet, [x, , w]: Zona): 'cruza' | 'libre' | undefined {
  const medio = (x + w / 2) * p.w,
    aire = w * p.w * 0.008
  let izq = 0,
    der = 0,
    cruza = 0
  for (const b of p.blocks) {
    const letras = b.kind === 'text' ? b.text.trim().length : 0
    if (b.x < medio - aire && b.x + b.w > medio + aire) cruza += letras
    else if (b.x < medio) izq += letras
    else der += letras
  }
  // Una marca de agua o un sello encima no cuentan: lo que manda es dónde está la mayor parte del texto
  if (cruza > (izq + der + cruza) * 0.06) return 'cruza'
  return izq && der ? 'libre' : undefined
}

/** `separar` manda sobre lo que se deduce del documento. */
export function armar(pages: Sheet[], cortes: (Zona | null)[] = [], separar?: boolean): Libro {
  const hojas = pages.map((p, n) => {
    const zona = (p.src !== null && cortes[p.src]) || ENTERA
    return { n, zona, w: p.w * zona[2], h: p.h * zona[3], centro: centro(p, zona) }
  })
  const verticales = hojas.filter((o) => o.w <= o.h * 1.05),
    apaisadas = hojas.filter((o) => o.w > o.h * 1.15)
  const dobles = new Set<number>()
  if (separar) apaisadas.forEach((o) => dobles.add(o.n))
  else if (separar === undefined && apaisadas.length) {
    let posibles: typeof hojas,
      /** La medida calza sola: basta con que el texto no diga lo contrario. */
      seguro = false
    if (verticales.length) {
      const forma = mediana(verticales.map((o) => o.w / o.h))
      posibles = apaisadas.filter((o) => parecido(o.w / 2 / o.h, forma, 0.09))
      seguro =
        posibles.filter((o) =>
          verticales.some((v) => parecido(o.h, v.h, 0.07) && parecido(o.w / 2, v.w, 0.07)),
        ).length >
        posibles.length / 2
    } else posibles = apaisadas.filter((o) => o.w / o.h > 1.18 && o.w / o.h < 1.68)
    const cruzan = posibles.filter((o) => o.centro === 'cruza').length,
      libres = posibles.filter((o) => o.centro === 'libre').length
    // Una hoja apaisada con columnas en medio de un informe es una tabla, no dos páginas: sin la medida justa, tienen que ser mayoría
    const claro =
      libres > cruzan * 4 && libres >= posibles.length * 0.4 && posibles.length > verticales.length
    if (posibles.length && (seguro ? cruzan <= posibles.length * 0.2 : claro))
      posibles.forEach((o) => dobles.add(o.n))
  }

  const formas = hojas.map((o) => (dobles.has(o.n) ? o.w / 2 : o.w) / o.h),
    forma = mediana(formas),
    suelto = forma > 1.05
  const caras: Cara[] = []
  for (const { n, zona } of hojas) {
    if (!dobles.has(n)) {
      caras.push({ hoja: n, zona })
      continue
    }
    const [x, y, w, h] = zona
    // Su mitad izquierda tiene que caer a la izquierda: si no toca, se agrega una cara en blanco como en los libros de papel
    if (!suelto) {
      if (!caras.length) caras.push(undefined)
      else if (caras.length === 2) caras.splice(1, 0, 'blanco')
      else if (caras.length % 2 === 0) caras.push('blanco')
    }
    caras.push({ hoja: n, zona: [x, y, w / 2, h] }, { hoja: n, zona: [x + w / 2, y, w / 2, h] })
  }
  return { caras, forma, suelto, separable: apaisadas.length > 0, separadas: dobles.size > 0 }
}

/** En un escaneo no hay texto que diga si cada hoja trae dos páginas: estas son las que conviene mirar por dentro. */
export function porMirar(pages: Sheet[]) {
  const mudas = pages.flatMap((p, n) => {
    const forma = p.w / p.h
    return forma > 1.18 && forma < 1.68 && !p.blocks.some((b) => b.kind === 'text') && p.blocks.length
      ? [n]
      : []
  })
  if (mudas.length < pages.length * 0.6) return []
  return [...new Set([0.25, 0.5, 0.75].map((v) => mudas[Math.floor(mudas.length * v)]))]
}
/**
 * Si en la imagen de una hoja hay renglones a los dos lados y ninguno cruza el centro. Se miran solo los saltos de arriba abajo:
 * los renglones los tienen y la sombra o la línea del lomo no.
 */
export function partida({ width: w, height: h, data }: ImageData): boolean | undefined {
  const saltos = new Float32Array(w)
  for (let y = 1; y < h; y++)
    for (let x = 0; x < w; x++)
      saltos[x] += Math.abs(data[(y * w + x) * 4 + 1] - data[((y - 1) * w + x) * 4 + 1])
  const medio = (a: number, b: number) => {
    const de = Math.round(a * w),
      a2 = Math.max(de + 1, Math.round(b * w))
    let suma = 0
    for (let x = de; x < a2; x++) suma += saltos[x]
    return suma / (a2 - de) / h
  }
  const izq = medio(0.12, 0.42),
    der = medio(0.58, 0.88)
  if (Math.min(izq, der) < 1.5) return
  let lomo = Infinity
  for (let c = 0.47; c <= 0.53; c += 0.01) lomo = Math.min(lomo, medio(c - 0.012, c + 0.012))
  return lomo < Math.min(izq, der) * 0.3
}

/** Lo que se ve cada vez que se pasa la hoja. Con `una`, cara por cara (celular o diapositivas). */
export function aperturas({ caras, suelto }: Libro, una: boolean): Apertura[] {
  if (una || suelto) return caras.filter((c) => c && c !== 'blanco').map((der) => ({ izq: undefined, der }))
  const lista: Apertura[] = []
  for (let n = 0; n <= caras.length; n += 2)
    if (caras[n - 1] || caras[n]) lista.push({ izq: caras[n - 1], der: caras[n] })
  return lista
}
export const hojaDe = (c: Cara) => (c && c !== 'blanco' ? c.hoja : undefined)
/** Páginas del PDF que se ven en una apertura, sin repetir. */
export const hojasDe = (a: Apertura | undefined) =>
  a ? [...new Set([hojaDe(a.izq), hojaDe(a.der)].filter((n) => n !== undefined))] : []
/** La apertura donde está una página, o la más cercana. */
export function aperturaDe(lista: Apertura[], hoja: number) {
  let mejor = 0
  for (let k = 0; k < lista.length; k++) {
    const hojas = hojasDe(lista[k])
    if (hojas.includes(hoja)) return k
    if (hojas.length && hojas[0] <= hoja) mejor = k
  }
  return mejor
}

export type Doblez = { ax: number; ay: number; nx: number; ny: number; r: number; x: number; y: number }
/**
 * Cómo se curva una hoja de `w` × `h` con el lomo en x = 0, si el punto del borde a la altura `gy` se lleva hasta (x, y).
 * La hoja se enrolla en un cilindro: devuelve un punto de su eje, hacia dónde mira el borde libre y el radio.
 */
export function doblar(gy: number, x: number, y: number, w: number, h: number): Doblez | undefined {
  // El papel no se estira ni se despega del lomo: el punto no puede alejarse de las dos puntas del lomo más de lo que está
  for (let vez = 0; vez < 6; vez++)
    for (const s of [0, h]) {
      const largo = Math.hypot(w, gy - s),
        d = Math.hypot(x, y - s)
      if (d > largo) {
        x = (x * largo) / d
        y = s + ((y - s) * largo) / d
      }
    }
  const dx = w - x,
    dy = gy - y,
    l = Math.hypot(dx, dy)
  if (l < 0.5) return
  const nx = dx / l,
    ny = dy / l,
    m = Math.min(w * nx + gy * ny, w * nx + (gy - h) * ny),
    r = Math.max(0.5, Math.min(w * 0.13, h * 0.1, l * 0.25, (2 * m - l) / Math.PI)),
    d = (l + Math.PI * r) / 2
  return { ax: w - d * nx, ay: gy - d * ny, nx, ny, r, x, y }
}
