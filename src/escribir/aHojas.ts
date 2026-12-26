// Pasa a hojas del editor de PDF exactamente lo que se ve: cada renglón queda donde está en la pantalla.
import type { EditorView } from 'prosemirror-view'
import { EXTRAS } from '../letras'
import { fresh, uid, widthOf, type Block, type Sheet } from '../model'
import { INVISIBLES } from './direcciones'
import {
  ajustesDe,
  esquema,
  familia,
  PASO_LISTA,
  PASO_REFERENCIA,
  vistaDe,
  type AtributosFigura,
  type AtributosParrafo,
} from './esquema'
import { LETRAS, medidas, rotulosDe } from './formatos'
import { claveMarcas, numerar, type Marca } from './marcas'
import { ENTRE_HOJAS, zoomDe, type Plan } from './paginas'

const PT = 0.75
/** El motor escribe cada renglón a esta altura de su caja, en proporción al tamaño de letra. */
const BASE = 0.85

type Letra = { letra: string; tam: number; negrita: boolean; cursiva: boolean }
type Estilo = Letra & { color: string; subrayado: boolean; tachado: boolean; fondo: string }
/** `sinCola`: ancho sin los espacios del final, que en un renglón justificado quedan fuera del margen. */
type Trozo = {
  texto: string
  x: number
  w: number
  sinCola: number
  arriba: number
  alto: number
  estilo: Estilo
  dibujo?: boolean
}

// ---------- Signos que las letras del PDF no traen ----------
/** Emojis, vistos y otros dibujos. Los de siempre (©, ®, ™, flechas) sí están en las letras. */
const DIBUJOS =
  /(?![©®™‼⁉ℹ↔-↙↩↪▪▫])(?:\p{Extended_Pictographic}|[\u2300-\u23ff\u2600-\u27bf\u2b00-\u2bff\u{1f1e6}-\u{1f1ff}])(?:\ufe0f|\u200d\p{Extended_Pictographic}|[\u{1f3fb}-\u{1f3ff}\u{1f1e6}-\u{1f1ff}])*/u
const raros = new Set<string>()
/** Si el motor avisa que no conoce un signo, la próxima vez va dibujado. Devuelve si vale la pena repetir. */
export function dibujarSigno(e: unknown) {
  const signo = String((e as Error)?.message ?? '').match(/no incluye el carácter “(.+?)”/su)?.[1]
  if (!signo || raros.has(signo)) return false
  raros.add(signo)
  return true
}
/** Primer signo que hay que dibujar: dónde está y cuánto ocupa. */
function signoEn(s: string): [number, number] | undefined {
  const m = DIBUJOS.exec(s)
  let hay: [number, number] | undefined = m ? [m.index, m[0].length] : undefined
  for (const r of raros) {
    const i = s.indexOf(r)
    if (i >= 0 && (!hay || i < hay[0])) hay = [i, r.length]
  }
  return hay
}
/** El signo como imagen, a cuatro veces su tamaño para que se imprima nítido. */
function dibujar(t: Trozo): string {
  const k = 4
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(t.w * k))
  c.height = Math.max(1, Math.ceil(t.alto * k))
  const x = c.getContext('2d')!
  const e = t.estilo
  x.scale(k, k)
  x.fillStyle = e.color
  x.font = `${e.cursiva ? 'italic ' : ''}${e.negrita ? 'bold ' : ''}${e.tam}px ${familia(e.letra)}`
  x.fillText(t.texto, 0, baseDe(e).base)
  return c.toDataURL('image/png')
}

const css = new Map(
  [...LETRAS, ...EXTRAS.map((e) => e.nombre)].map((l) => [familia(l).split(',')[0].replace(/['"]/g, ''), l]),
)
const aHex = (c: string) => {
  const n = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]
  return n[3] === 0
    ? ''
    : '#' +
        n
          .slice(0, 3)
          .map((x) => Math.round(x).toString(16).padStart(2, '0'))
          .join('')
}

/** Distancia del borde de arriba de la letra a su línea de base, medida en este navegador. */
const bases = new Map<string, number>()
function baseDe(l: Letra): { base: number; alto: number } {
  const clave = [l.letra, l.tam, l.negrita, l.cursiva].join()
  let base = bases.get(clave)
  let alto = bases.get(clave + 'h')
  if (base === undefined || alto === undefined) {
    const caja = document.createElement('div')
    caja.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;line-height:2;font:${l.cursiva ? 'italic' : 'normal'} ${l.negrita ? 700 : 400} ${l.tam}pt/2 ${familia(l.letra)}`
    const texto = document.createElement('span')
    const linea = document.createElement('i')
    texto.textContent = 'Hg'
    linea.style.cssText = 'display:inline-block;width:0;height:0'
    caja.append(texto, linea)
    document.body.append(caja)
    const c = texto.getBoundingClientRect()
    base = (linea.getBoundingClientRect().bottom - c.top) * PT
    alto = c.height * PT
    caja.remove()
    bases.set(clave, base)
    bases.set(clave + 'h', alto)
  }
  return { base, alto }
}

function estiloCss(el: Element): Estilo {
  const c = getComputedStyle(el)
  const marca = el.closest('mark')
  return {
    letra: css.get(c.fontFamily.split(',')[0].replace(/['"]/g, '').trim()) ?? 'Arial',
    tam: Math.round(parseFloat(c.fontSize) * PT * 100) / 100,
    negrita: Number(c.fontWeight) >= 600,
    cursiva: c.fontStyle !== 'normal',
    color: aHex(c.color) || '#000000',
    subrayado: !!el.closest('u'),
    tachado: !!el.closest('s'),
    fondo: marca ? aHex(getComputedStyle(marca).backgroundColor) : '',
  }
}

/** `primera`: solo la primera hoja, para la vista previa. En un trabajo largo ahorra casi todo el tiempo. */
export function aHojas(view: EditorView, plan: Plan, capa: HTMLElement, primera = false): Sheet[] {
  // Una letra que recién llega ya no mide como la de reemplazo
  bases.clear()
  const { doc } = view.state
  const ajustes = ajustesDe(doc)
  const { w: W, h: H } = medidas(ajustes)
  const z = zoomDe(view)
  const origen = view.dom.getBoundingClientRect()
  const px = (n: number) => (n / z) * PT
  const X = (n: number) => px(n - origen.left)
  const Y = (n: number) => px(n - origen.top)
  const hojas: Sheet[] = Array.from({ length: plan.hojas }, () => ({
    uid: uid(),
    src: null,
    w: W,
    h: H,
    blocks: [],
    hidden: [],
    blank: true,
  }))
  /** Hoja que contiene una altura y lo que falta desde su borde de arriba. */
  const en = (y: number) => {
    const n = Math.max(0, Math.min(hojas.length - 1, Math.floor(y / (H + ENTRE_HOJAS))))
    return { hoja: hojas[n], y: y - n * (H + ENTRE_HOJAS) }
  }
  const rango = document.createRange()

  function poner(texto: string, x: number, base: number, w: number, e: Estilo, estirar = false) {
    // El motor no conoce los caracteres sin ancho
    texto = texto.replace(INVISIBLES, '')
    if (!texto.trim()) return
    const { hoja, y } = en(base)
    hoja.blocks.push({
      ...fresh(x, y - BASE * e.tam),
      text: texto + (estirar ? ' ' : ''),
      // Con un segundo renglón vacío, el motor reparte el sobrante entre los espacios del primero
      lines: estirar ? [texto, ''] : [texto],
      align: estirar ? 'justify' : 'left',
      w: w + (estirar ? 0 : 1),
      h: e.tam,
      size: e.tam,
      lineHeight: 1,
      font: e.letra,
      bold: e.negrita,
      italic: e.cursiva,
      underline: e.subrayado,
      strike: e.tachado,
      color: e.color,
      fixed: true,
    })
  }
  function caja(x: number, arriba: number, w: number, h: number, color: string, extra: Partial<Block> = {}) {
    const { hoja, y } = en(arriba)
    hoja.blocks.push({
      ...fresh(x, y),
      kind: 'shape',
      shape: 'cuadro',
      text: '',
      w,
      h,
      color,
      fill: 1,
      stroke: 0,
      ...extra,
    })
  }

  /** Parte el texto de un elemento en renglones, con su sitio exacto. */
  function trozosDe(el: Element): Trozo[] {
    const salida: Trozo[] = []
    const paseo = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const medir = (t: globalThis.Node, a: number, b: number) => {
      rango.setStart(t, a)
      rango.setEnd(t, b)
      const cajas = [...rango.getClientRects()].filter((c) => c.height > 0)
      return cajas.length ? cajas : [rango.getBoundingClientRect()]
    }
    for (let t = paseo.nextNode(); t; t = paseo.nextNode()) {
      const s = t.nodeValue ?? ''
      const padre = t.parentElement!
      if (!s || padre.closest('.escCorte, [data-fuera]')) continue
      const estilo = estiloCss(padre)
      const centro = (i: number) => {
        const c = medir(t!, i, i + 1).at(-1)!
        return c.top + c.height / 2
      }
      let i = 0
      while (i < s.length) {
        if (s[i] === '\t' || s[i] === '\n') {
          i++
          continue
        }
        const signo = signoEn(s.slice(i))
        const dibujo = signo?.[0] === 0
        // Hasta dónde se puede leer de corrido: el próximo signo que va dibujado
        const tope = signo ? i + (dibujo ? signo[1] : signo[0]) : s.length
        const y = centro(i)
        // Último carácter que sigue en el mismo renglón
        let lo = i
        let hi = tope - 1
        if (dibujo || medir(t, i, tope).every((c) => Math.abs(c.top + c.height / 2 - y) < c.height / 2))
          lo = hi
        while (lo < hi) {
          const mitad = Math.ceil((lo + hi) / 2)
          if (centro(mitad) - y < 2 * z) lo = mitad
          else hi = mitad - 1
        }
        let j = lo + 1
        const tab = s.slice(i, j).search(/[\t\n]/)
        if (tab > 0) j = i + tab
        const cajas = medir(t, i, j)
        const izq = Math.min(...cajas.map((c) => c.left))
        const der = Math.max(...cajas.map((c) => c.right))
        // El espacio que no se parte ya cumplió su trabajo: en la hoja es uno normal
        const texto = s.slice(i, j).replaceAll('\u00a0', ' ')
        const largo = texto.trimEnd().length
        const fin = !largo
          ? izq
          : largo === texto.length
            ? der
            : Math.max(...medir(t, i, i + largo).map((c) => c.right))
        salida.push({
          texto,
          x: X(izq),
          w: px(der - izq),
          sinCola: px(fin - izq),
          arriba: Y(cajas[0].top),
          alto: px(cajas[0].height),
          estilo,
          dibujo,
        })
        i = j
      }
    }
    return salida
  }

  /** Junta los trozos de un renglón y escribe cada uno; el espacio final pasa al siguiente. */
  function escribir(el: Element, justificado: boolean) {
    const trozos = trozosDe(el)
    if (!trozos.length) return
    const base = (t: Trozo) => t.arriba + baseDe(t.estilo).base
    const renglones: Trozo[][] = []
    for (const t of trozos) {
      const r = renglones.at(-1)
      const mitad = t.arriba + t.alto / 2
      const previo = r?.at(-1)
      if (
        previo &&
        Math.abs(previo.arriba + previo.alto / 2 - mitad) < Math.max(previo.alto, t.alto) * 0.75 &&
        t.x >= previo.x
      )
        r!.push(t)
      else renglones.push([t])
    }
    renglones.forEach((r, n) => {
      const estirar = justificado && n + 1 < renglones.length
      r.forEach((t, k) => {
        if (t.estilo.fondo && t.texto.trim()) caja(t.x, t.arriba, t.w, t.alto, t.estilo.fondo)
        if (t.dibujo) {
          const { hoja, y } = en(t.arriba)
          hoja.blocks.push({ ...fresh(t.x, y), kind: 'image', text: '', data: dibujar(t), w: t.w, h: t.alto })
          return
        }
        const limpio = t.texto.trimEnd()
        const cola = t.texto.length - limpio.length
        const sigue = r[k + 1]
        const w = t.w - t.sinCola
        // Con otra letra u otro tamaño ese espacio mediría distinto, y con otra raya o fondo se vería: queda el hueco
        const igual =
          sigue &&
          !sigue.dibujo &&
          (['letra', 'tam', 'subrayado', 'tachado', 'fondo'] as const).every(
            (x) => sigue.estilo[x] === t.estilo[x],
          )
        if (cola && igual && sigue.x - (t.x + t.w) < 1) {
          sigue.texto = ' '.repeat(cola) + sigue.texto
          sigue.x -= w
          sigue.w += w
          sigue.sinCola += w
        } else if (cola && (sigue || n + 1 === renglones.length)) {
          // Los espacios subrayados del final, como los de una línea para firmar
          const { subrayado, tachado, tam, color } = t.estilo
          const raya = (y: number) => caja(t.x + t.sinCola, base(t) + y * tam, w, tam * 0.055, color)
          if (subrayado) raya(0.075)
          if (tachado) raya(-0.315)
        }
        if (limpio.trim()) poner(limpio, t.x, base(t), t.sinCola, t.estilo, estirar && limpio.includes(' '))
      })
    })
  }
  const anchoDe = (s: string, e: Letra) =>
    widthOf(s, { ...fresh(0, 0), font: e.letra, size: e.tam, bold: e.negrita, italic: e.cursiva })

  function parrafo(el: HTMLElement, a: AtributosParrafo, marca: Marca | undefined, enTabla: boolean) {
    const v = vistaDe(a, ajustes, enTabla)
    const estilo = estiloCss(el)
    // Con solo un tabulador no hay nada escrito que numerar
    const primero = marca && el.textContent ? trozosDe(el)[0] : undefined
    if (marca && primero) {
      const c = el.getBoundingClientRect()
      const { base, alto } = baseDe(estilo)
      // La marca va en el primer renglón, con la letra del estilo
      const linea = parseFloat(getComputedStyle(el).lineHeight) * PT
      const y = Y(c.top) + (linea - alto) / 2 + base
      if (marca.clase === 'lista' || marca.clase === 'referencia') {
        const paso = marca.clase === 'lista' ? PASO_LISTA : PASO_REFERENCIA
        const w = Math.max(paso, anchoDe(marca.texto, estilo) + 4)
        const x = primero.x - w
        const lado = estilo.tam * 0.34
        const punto = { x: x + 1, y: y - estilo.tam * 0.45 }
        if (marca.texto === '◦')
          caja(punto.x, punto.y, lado, lado, estilo.color, { shape: 'circulo', fill: 0, stroke: 0.7 })
        else if (marca.texto === '▪') caja(punto.x, punto.y, lado * 0.85, lado * 0.85, estilo.color)
        else
          poner(marca.texto, x, primero.arriba + baseDe(primero.estilo).base, w, {
            ...estilo,
            subrayado: false,
          })
      } else if (marca.clase === 'titulo') {
        const texto = marca.texto
        poner(texto, primero.x - anchoDe(texto + ' ', estilo), y, anchoDe(texto, estilo), estilo)
      } else {
        const fuerte = { ...estilo, negrita: rotulosDe(ajustes.formato) !== 'ieee', cursiva: false }
        const apa = marca.aparte
        const texto = apa ? marca.texto : marca.texto + '.'
        const w = anchoDe(texto, fuerte)
        const libre = px(c.width) - v.izq - v.der
        const x = apa
          ? X(c.left) +
            v.izq +
            (v.alinear === 'center' ? (libre - w) / 2 : v.alinear === 'right' ? libre - w : 0)
          : primero.x - anchoDe(texto + ' ', fuerte)
        poner(texto, x, y, w, fuerte)
      }
    }
    escribir(el, v.alinear === 'justify')
  }

  function tabla(el: HTMLElement, lineas: string) {
    const horizontales = new Map<string, [number, number, number]>()
    const verticales = new Map<string, [number, number, number]>()
    const r = (n: number) => Math.round(n * 2) / 2
    const color = lineas === 'todas' ? '#8a8d94' : '#000000'
    const filas = [...el.querySelectorAll<HTMLTableRowElement>('tr:not(.escCorte)')]
    filas.forEach((fila, f) => {
      for (const celda of fila.cells) {
        const c = celda.getBoundingClientRect()
        const [x1, y1, x2, y2] = [X(c.left), Y(c.top), X(c.right), Y(c.bottom)]
        const fondo = aHex(getComputedStyle(celda).backgroundColor)
        if (fondo) caja(x1, y1, x2 - x1, y2 - y1, fondo)
        if (lineas === 'ninguna') continue
        if (lineas === 'todas' || !f) horizontales.set([r(x1), r(y1)].join(), [x1, x2, y1])
        if (lineas === 'todas' || !f || f + celda.rowSpan >= filas.length)
          horizontales.set([r(x1), r(y2)].join(), [x1, x2, y2])
        if (lineas === 'todas') {
          verticales.set([r(x1), r(y1)].join(), [y1, y2, x1])
          verticales.set([r(x2), r(y1)].join(), [y1, y2, x2])
        }
      }
    })
    /** Une los tramos seguidos para dibujar una sola línea. */
    const unir = (m: Map<string, [number, number, number]>) => {
      const lista = [...m.values()].sort((a, b) => a[2] - b[2] || a[0] - b[0])
      const salida: [number, number, number][] = []
      for (const t of lista) {
        const u = salida.find((s) => Math.abs(s[2] - t[2]) < 0.4 && Math.abs(s[1] - t[0]) < 0.8)
        if (u) u[1] = t[1]
        else salida.push([...t])
      }
      return salida
    }
    const g = 0.5
    for (const [a, b, y] of unir(horizontales)) caja(a - g / 2, y - g / 2, b - a + g, g, color)
    for (const [a, b, x] of unir(verticales)) caja(x - g / 2, a, g, b - a, color)
  }

  // Encabezado, pie y número de cada hoja
  for (const el of (primera ? capa.firstElementChild! : capa).querySelectorAll('[data-fijo]'))
    escribir(el, false)
  const corte = primera ? plan.cortes[0] : undefined
  const fin = corte ? corte.pos + (corte.tipo === 'bloque' ? 0 : 1) : Infinity

  const marcas = claveMarcas.getState(view.state)?.marcas ?? []
  let i = 0
  doc.forEach((node, pos) => {
    const marca = marcas[i++]
    if (pos >= fin) return
    const el = view.nodeDOM(pos) as HTMLElement
    if (node.type === esquema.nodes.parrafo) parrafo(el, node.attrs as AtributosParrafo, marca, false)
    else if (node.type === esquema.nodes.figura) {
      const a = node.attrs as AtributosFigura
      const c = el.querySelector('img')!.getBoundingClientRect()
      const { hoja, y } = en(Y(c.top))
      hoja.blocks.push({
        ...fresh(X(c.left), y),
        kind: 'image',
        text: '',
        data: a.src,
        w: px(c.width),
        h: px(c.height),
      })
    } else if (node.type === esquema.nodes.indice) {
      for (const entrada of el.querySelectorAll<HTMLElement>('.entrada:not(.vacia)')) {
        const [texto, puntos, hoja] = entrada.children
        escribir(texto, false)
        escribir(hoja, false)
        const c = puntos.getBoundingClientRect()
        const estilo = estiloCss(hoja)
        const uno = anchoDe('. ', estilo)
        const n = Math.floor((px(c.width) - 4) / uno)
        const h = trozosDe(hoja)[0]
        if (n > 1 && h)
          poner('. '.repeat(n).trimEnd(), h.x - n * uno - 2, h.arriba + baseDe(estilo).base, n * uno, estilo)
      }
    } else if (node.type === esquema.nodes.table) {
      tabla(el, node.attrs.lineas)
      node.descendants((celda, dentro) => {
        if (celda.type !== esquema.nodes.table_cell && celda.type !== esquema.nodes.table_header) return true
        const propias = numerar(celda, ajustes, true)
        let k = 0
        celda.forEach((p, off) => {
          const e = view.nodeDOM(pos + 1 + dentro + 1 + off) as HTMLElement
          parrafo(e, p.attrs as AtributosParrafo, propias[k++], true)
        })
        return false
      })
    }
  })
  return hojas
}
