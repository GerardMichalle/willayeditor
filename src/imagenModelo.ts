// Imágenes que añade el usuario: capas, giro, recorte, volteo, guías al moverlas y preparación de fotos.
// Aquí solo hay cuentas; cada motor dibuja el resultado con los mismos campos (app.py y mobile/engine.ts).
import {
  bounds,
  capaDe,
  clamp,
  fresh,
  keepOnPage,
  rotateCenter,
  turn,
  update,
  type Area,
  type Block,
  type Recorte,
  type Sheet,
} from './model'

export type AccionImagen =
  | 'capa'
  | 'subir'
  | 'bajar'
  | 'recortar'
  | 'entera'
  | 'derecha'
  | 'izquierda'
  | 'horizontal'
  | 'vertical'
  | 'original'
  | 'fondo'
  | 'cambiar'
  | 'todas'
  | 'igualar'
  | 'soloaqui'

/** Una imagen puesta por el usuario; las que ya traía el PDF solo se mueven y cambian de tamaño. */
export const esFoto = (b?: Block): b is Block & { kind: 'image' } => b?.kind === 'image' && !b.embedded
export const ENTERA: Recorte = [0, 0, 1, 1]
export const retocada = (b: Block) => !!(b.angle || b.crop || b.flipX || b.flipY) || (b.opacity ?? 1) < 1

const cabe = (b: Block, p: Sheet) => {
  const f = bounds(b)
  return f.x >= -0.01 && f.y >= -0.01 && f.x + f.w <= p.w + 0.01 && f.y + f.h <= p.h + 0.01
}
const normal = (angle: number) => {
  const n = ((((Math.round(angle * 10) / 10 + 180) % 360) + 360) % 360) - 180
  return n === -180 ? 180 : n
}

/** Gira sobre su centro; si girada no cabe en la hoja, se achica lo justo. */
export function girar(b: Block, p: Sheet, angle: number): Block {
  const f = bounds({ ...b, angle }),
    factor = Math.min(1, p.w / f.w, p.h / f.h),
    w = b.w * factor,
    h = b.h * factor,
    centro = turn((b.w - w) / 2, (b.h - h) / 2, b.angle)
  return rotateCenter({ ...b, x: b.x + centro.x, y: b.y + centro.y, w, h }, p, normal(angle))
}

/** Lado de la imagen donde cabe el control de girar sin salirse de la hoja. */
export function ladoDeGiro(b: Block, p: Sheet, margen: number) {
  const libre = (alto: number) => {
    const m = turn(b.w / 2, alto, b.angle)
    return b.x + m.x > 0 && b.x + m.x < p.w && b.y + m.y > 0 && b.y + m.y < p.h
  }
  return libre(-margen) ? '' : libre(b.h + margen) ? 'abajo' : 'dentro'
}

/** Cambia el tamaño desde un control, también con la imagen girada, sin salir de la hoja. */
export function redimensionar(
  b: Block,
  p: Sheet,
  control: string,
  dx: number,
  dy: number,
  libre: boolean,
): Block {
  const izquierda = control.includes('w'),
    arriba = control.includes('n'),
    esquina = control.length === 2,
    local = turn(dx, dy, -(b.angle || 0))
  let w = Math.max(6, b.w + local.x * (izquierda ? -1 : 1)),
    h = esquina ? Math.max(4, b.h + local.y * (arriba ? -1 : 1)) : b.h
  if (esquina && !libre) {
    const factor = Math.max(6 / b.w, 4 / b.h, w / b.w)
    w = b.w * factor
    h = b.h * factor
  }
  const con = (t: number): Block => {
    const nw = b.w + (w - b.w) * t,
      nh = b.h + (h - b.h) * t,
      m = turn(izquierda ? b.w - nw : 0, arriba ? b.h - nh : 0, b.angle)
    return { ...b, w: nw, h: nh, x: b.x + m.x, y: b.y + m.y }
  }
  if (cabe(con(1), p) || !cabe(b, p)) return con(1)
  let lo = 0,
    hi = 1
  for (let n = 0; n < 14; n++) {
    const t = (lo + hi) / 2
    if (cabe(con(t), p)) lo = t
    else hi = t
  }
  return con(lo)
}

/** Parte visible tal como se ve en pantalla, ya volteada. */
export function visible(b: Block): Recorte {
  const [x, y, w, h] = b.crop ?? ENTERA
  return [b.flipX ? 1 - x - w : x, b.flipY ? 1 - y - h : y, w, h]
}
/** Deja a la vista otra parte de la imagen sin mover el resto de su sitio. */
function mostrar(b: Block, [x, y, w, h]: Recorte): Block {
  const [x0, y0, w0, h0] = visible(b),
    ancho = b.w / w0,
    alto = b.h / h0,
    m = turn((x - x0) * ancho, (y - y0) * alto, b.angle)
  const crop: Recorte = [b.flipX ? 1 - x - w : x, b.flipY ? 1 - y - h : y, w, h]
  return {
    ...b,
    x: b.x + m.x,
    y: b.y + m.y,
    w: w * ancho,
    h: h * alto,
    crop: w > 0.999 && h > 0.999 ? undefined : crop,
  }
}
export const sinRecorte = (b: Block) => mostrar(b, ENTERA)
/** Arrastra un borde, una esquina o todo el marco de recorte. */
export function recortar(b: Block, control: string, dx: number, dy: number): Block {
  const [x0, y0, w0, h0] = visible(b),
    ancho = b.w / w0,
    alto = b.h / h0,
    local = turn(dx, dy, -(b.angle || 0)),
    mx = local.x / ancho,
    my = local.y / alto
  if (control === 'todo') return mostrar(b, [clamp(x0 + mx, 0, 1 - w0), clamp(y0 + my, 0, 1 - h0), w0, h0])
  const minW = Math.min(w0, 8 / ancho),
    minH = Math.min(h0, 8 / alto)
  let l = x0,
    t = y0,
    r = x0 + w0,
    f = y0 + h0
  if (control.includes('w')) l = clamp(l + mx, 0, r - minW)
  if (control.includes('e')) r = clamp(r + mx, l + minW, 1)
  if (control.includes('n')) t = clamp(t + my, 0, f - minH)
  if (control.includes('s')) f = clamp(f + my, t + minH, 1)
  return mostrar(b, [l, t, r - l, f - t])
}

/** La imagen con el fondo que tenía, sin perder el recorte que se le hizo después. */
export function devolverFondo(b: Block): Block {
  if (!b.conFondo) return b
  const [X, Y, W, H] = b.conFondo.crop ?? ENTERA,
    [x, y, w, h] = b.crop ?? ENTERA,
    crop: Recorte = [X + x * W, Y + y * H, w * W, h * H]
  return {
    ...b,
    data: b.conFondo.data,
    crop: crop[2] > 0.999 && crop[3] > 0.999 ? undefined : crop,
    conFondo: undefined,
  }
}

/** Otra imagen en el mismo lugar: entra completa, centrada en el espacio que ocupaba la anterior. */
export function cambiarPor(b: Block, data: string, ancho: number, alto: number): Block {
  const cabeEn = ([w, h]: [number, number], a: number, l: number) => {
    const factor = Math.min(w / a, h / l)
    return [a * factor, l * factor]
  }
  // Al cambiarla varias veces seguidas se parte siempre del espacio inicial, para que no se vaya achicando
  const antes = b.hueco && cabeEn(b.hueco, b.w, b.h),
    hueco: [number, number] = antes && Math.abs(antes[0] - b.w) < 0.5 ? b.hueco! : [b.w, b.h],
    [w, h] = cabeEn(hueco, ancho, alto),
    m = turn((b.w - w) / 2, (b.h - h) / 2, b.angle)
  return {
    ...b,
    x: b.x + m.x,
    y: b.y + m.y,
    w,
    h,
    data,
    hueco,
    crop: undefined,
    flipX: undefined,
    flipY: undefined,
    conFondo: undefined,
  }
}

/** Quita una imagen que ya traía el PDF y deja otra en su lugar; si tenía texto encima, sigue encima. */
export function reemplazarDelPdf(p: Sheet, b: Block, data: string, ancho: number, alto: number) {
  const nueva = cambiarPor({ ...fresh(b.x, b.y), kind: 'image', text: '', w: b.w, h: b.h }, data, ancho, alto)
  nueva.behind = p.blocks.some((o) => o.kind === 'text' && cruzan(bounds(o), bounds(b)))
  const sin = update(p, b.id, null)
  return { hoja: { ...sin, blocks: [...sin.blocks, nueva] }, id: nueva.id }
}

const cruzan = (a: Area, c: Area) => a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h
/** Objetos de la misma capa que se cruzan con este: el más cercano por encima y por debajo. */
export function vecinos(p: Sheet, b: Block) {
  const capa = p.blocks.filter((o) => capaDe(o) === capaDe(b)),
    en = capa.findIndex((o) => o.id === b.id),
    a = bounds(b),
    cruza = (o: Block) => cruzan(a, bounds(o))
  return { encima: capa.slice(en + 1).find(cruza), debajo: capa.slice(0, en).findLast(cruza) }
}
/** Pasa la imagen por encima o por debajo del siguiente objeto que la toca. */
export function ordenar(p: Sheet, b: Block, subir: boolean): Sheet | undefined {
  const { encima, debajo } = vecinos(p, b),
    otro = subir ? encima : debajo
  if (!otro) return
  const blocks = p.blocks.filter((o) => o.id !== b.id)
  blocks.splice(blocks.indexOf(otro) + (subir ? 1 : 0), 0, b)
  return { ...p, blocks }
}

/** Cambio que produce cada opción sobre la imagen elegida. */
export function retocar(accion: AccionImagen, b: Block, p: Sheet): Partial<Block> | undefined {
  const angle = b.angle || 0
  switch (accion) {
    case 'capa':
      return { behind: !b.behind }
    case 'derecha':
    case 'izquierda':
      return girar(b, p, angle + (accion === 'derecha' ? 90 : -90))
    // Volteada en pantalla, no sobre su propio eje: el giro cambia de sentido
    case 'horizontal':
      return { ...girar(b, p, -angle), flipX: !b.flipX }
    case 'vertical':
      return { ...girar(b, p, -angle), flipY: !b.flipY }
    case 'entera':
      return keepOnPage(sinRecorte(b), p)
    case 'original':
      return { ...girar(sinRecorte(devolverFondo(b)), p, 0), flipX: false, flipY: false, opacity: 1 }
  }
}

export type Guias = { x: number[]; y: number[] }
/** Líneas a las que se pega un objeto al moverlo: hoja, márgenes del texto y los demás objetos. */
export function guiasDe(p: Sheet, b: Block): Guias {
  const x = [0, p.w / 2, p.w],
    y = [0, p.h / 2, p.h]
  const texto = p.blocks.filter((o) => o.id !== b.id && o.kind === 'text' && o.native && !o.angle)
  if (texto.length) x.push(Math.min(...texto.map((o) => o.x)), Math.max(...texto.map((o) => o.x + o.w)))
  for (const o of p.blocks.filter((o) => o.id !== b.id && (o.embedded || !o.native)).slice(-40)) {
    const f = bounds(o)
    if (f.w < 8 || f.h < 8) continue
    x.push(f.x, f.x + f.w / 2, f.x + f.w)
    y.push(f.y, f.y + f.h / 2, f.y + f.h)
  }
  return { x, y }
}
/** Acerca el objeto a la guía más próxima, si hay alguna a menos de `margen`. */
export function alinear(b: Block, p: Sheet, guias: Guias, margen: number) {
  const f = bounds(b)
  const cerca = (lineas: number[], desde: number, largo: number) => {
    let mejor: { salto: number; linea: number } | undefined
    for (const linea of lineas)
      for (const punto of [desde + largo / 2, desde, desde + largo]) {
        const salto = linea - punto
        if (Math.abs(salto) <= margen && (!mejor || Math.abs(salto) < Math.abs(mejor.salto) - 0.01))
          mejor = { salto, linea }
      }
    return mejor
  }
  const x = cerca(guias.x, f.x, f.w),
    y = cerca(guias.y, f.y, f.h)
  return {
    b: keepOnPage({ ...b, x: b.x + (x?.salto ?? 0), y: b.y + (y?.salto ?? 0) }, p),
    x: x?.linea,
    y: y?.linea,
  }
}

/** Lado mayor al que se reduce una foto: de sobra para imprimirla a toda la hoja. */
const LADO = 2400

/** Giro que anotó la cámara dentro del JPG (1 = ninguno). */
async function orientacion(f: File) {
  try {
    const v = new DataView(await f.slice(0, 131072).arrayBuffer())
    if (v.getUint16(0) !== 0xffd8) return 1
    for (let en = 2; v.getUint8(en) === 0xff && v.getUint8(en + 1) !== 0xda; en += 2 + v.getUint16(en + 2)) {
      if (v.getUint16(en) !== 0xffe1 || v.getUint32(en + 4) !== 0x45786966) continue
      const base = en + 10,
        le = v.getUint16(base) === 0x4949,
        lista = base + v.getUint32(base + 4, le)
      for (let n = 0; n < v.getUint16(lista, le); n++)
        if (v.getUint16(lista + 2 + n * 12, le) === 0x112) return v.getUint16(lista + 10 + n * 12, le)
      return 1
    }
  } catch {
    // Sin ese dato la foto se usa tal cual
  }
  return 1
}
/**
 * Deja la imagen lista para la hoja: endereza las fotos de celular, que en el PDF saldrían acostadas, y reduce
 * las enormes para que el editor y el archivo sigan ligeros. Las demás se quedan como están.
 */
export async function prepararFoto(f: File) {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(f)
  })
  const girada = f.type === 'image/jpeg' && (await orientacion(f)) > 1
  const img = new Image()
  img.src = data
  await img.decode()
  const lado = Math.max(img.naturalWidth, img.naturalHeight)
  if (img.naturalWidth * img.naturalHeight > 110e6) throw Error('Elige una imagen de hasta 110 megapíxeles')
  if (!girada && lado <= LADO) return data
  const factor = Math.min(1, LADO / lado),
    canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * factor))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * factor))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const lista = canvas.toDataURL(f.type, 0.92)
  canvas.width = canvas.height = 0
  const cabia = img.naturalWidth * img.naturalHeight <= 36e6
  return !girada && cabia && lista.length >= data.length ? data : lista
}

/** Abre una imagen ya preparada y comprueba que el motor la acepte. */
export async function abrirFoto(data: string) {
  const img = new Image()
  img.src = data
  await img.decode()
  if (img.width * img.height > 36e6) throw Error('Elige una imagen de hasta 36 megapíxeles')
  return img
}
/** Un logo que irá en todas las páginas no necesita más detalle del que se imprime: así cada hoja abre rápido. */
export async function aligerar(b: Block): Promise<Block> {
  if (!b.data) return b
  const img = await abrirFoto(b.data),
    [, , w, h] = b.crop ?? ENTERA,
    lado = Math.max(600, (Math.max(b.w / w, b.h / h) / 72) * 300),
    factor = lado / Math.max(img.width, img.height)
  if (factor > 0.65) return b
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * factor)
  canvas.height = Math.round(img.height * factor)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const data = canvas.toDataURL(b.data.slice(5, b.data.indexOf(';')), 0.92)
  canvas.width = canvas.height = 0
  return data.length < b.data.length ? { ...b, data } : b
}
