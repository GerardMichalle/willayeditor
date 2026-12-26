// Qué puede contener un documento escrito desde cero. Los párrafos son planos, como en Word: el estilo,
// la lista y las sangrías son atributos, y así la regla, las páginas y las descargas trabajan igual con todos.
import { Schema, type Attrs, type Node, type NodeSpec } from 'prosemirror-model'
import { tableNodes } from 'prosemirror-tables'
import { extra } from '../letras'
import { aTexto, type Trozo } from './apa'
import {
  FORMATOS,
  NATURAL,
  conNumeros,
  estiloDe,
  type Ajustes,
  type Alinear,
  type Estilo,
  type EstiloId,
} from './formatos'

export type Lista = 'vineta' | 'numero' | 'letra'
export type AtributosParrafo = {
  estilo: EstiloId
  alinear: Alinear | null
  izq: number | null
  der: number | null
  primera: number | null
  antes: number | null
  despues: number | null
  inter: number | null
  lista: Lista | null
  nivel: number
  /** Empieza en una hoja nueva. */
  salto: boolean
  /** Qué se numera en una leyenda. */
  de: 'figura' | 'tabla' | null
  /** En la lista de referencias, la fuente de la que sale. Sin ella, se escribió a mano. */
  ref: string | null
  /** Pista que se ve mientras está vacío. Nunca sale en el PDF ni en Word. */
  guia: string
}
const PARRAFO: AtributosParrafo = {
  estilo: 'normal',
  alinear: null,
  izq: null,
  der: null,
  primera: null,
  antes: null,
  despues: null,
  inter: null,
  lista: null,
  nivel: 0,
  salto: false,
  de: null,
  ref: null,
  guia: '',
}

/** Lo que acompaña a una imagen o a una tabla: su título y su nota. */
export const PISTAS = {
  figura: 'Título de la figura',
  tabla: 'Título de la tabla',
  nota: 'Nota. De dónde salió, si no es tuya',
}
/** Una fuente escrita en la lista: cuenta para la numeración aunque se haya escrito a mano. */
export const esReferencia = (n: Node) =>
  n.attrs.estilo === 'referencia' && !n.attrs.lista && n.content.size > 0
export const esRotulo = (n?: Node | null) =>
  n?.type.name === 'parrafo' && (n.attrs.estilo === 'leyenda' || n.attrs.estilo === 'nota')

/** Sangría que gana cada nivel de una lista y ancho de su viñeta, en puntos. */
export const PASO_LISTA = 18
/** Sitio del número delante de cada referencia en IEEE y Vancouver: 1 cm. */
export const PASO_REFERENCIA = 28.35
const ETIQUETAS: Partial<Record<EstiloId, string>> = {
  titulo: 'h1',
  portadaTitulo: 'h1',
  t1: 'h2',
  t2: 'h3',
  t3: 'h4',
  cita: 'blockquote',
  destacado: 'blockquote',
}
const porDefecto = (x: object) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { default: v }]))

function escribirParrafo(node: Node) {
  const a = node.attrs as AtributosParrafo
  const css: string[] = []
  if (a.alinear) css.push('text-align:' + a.alinear)
  if (a.izq != null) css.push(`padding-left:${a.izq}pt`)
  else if (a.lista) css.push(`padding-left:${PASO_LISTA * (a.nivel + 2)}pt`)
  if (a.der != null) css.push(`padding-right:${a.der}pt`)
  if (a.primera != null) css.push(`text-indent:${a.primera}pt`)
  else if (a.lista) css.push(`text-indent:${-PASO_LISTA}pt`)
  // Con sangría francesa, el tabulador lleva al borde del texto, como en Word
  if (a.primera != null && a.primera < 0) css.push(`tab-size:${-a.primera}pt`)
  if (a.antes != null) css.push(`margin-top:${a.antes}pt`)
  if (a.despues != null) css.push(`margin-bottom:${a.despues}pt`)
  if (a.inter != null) css.push(`--inter:${a.inter}`)
  const datos: Record<string, string> = { 'data-e': a.estilo }
  if (css.length) datos.style = css.join(';')
  if (a.lista) datos['data-lista'] = a.lista
  if (a.lista && a.nivel) datos['data-nivel'] = String(a.nivel)
  if (a.salto) datos['data-salto'] = ''
  if (a.de) datos['data-de'] = a.de
  // Solo para copiar y pegar dentro del editor sin perder nada
  const propio = Object.entries(a).filter(
    ([k, v]) => v !== PARRAFO[k as keyof AtributosParrafo] && k !== 'guia',
  )
  if (propio.length) datos['data-p'] = JSON.stringify(Object.fromEntries(propio))
  return [ETIQUETAS[a.estilo] ?? 'p', datos, 0] as const
}

const TITULOS: Record<string, EstiloId> = { H1: 't1', H2: 't2', H3: 't3', H4: 't3', H5: 't3', H6: 't3' }
/** Lee un párrafo pegado. Los de otros programas entran limpios: toman la apariencia de este documento. */
function leerParrafo(el: HTMLElement): Attrs {
  const propio = el.getAttribute('data-p')
  if (propio)
    try {
      const a = JSON.parse(propio)
      const x = { ...PARRAFO, ...Object.fromEntries(Object.entries(a).filter(([k]) => k in PARRAFO)) }
      const pista = x.de ?? x.estilo
      if (pista in PISTAS) x.guia = PISTAS[pista as keyof typeof PISTAS]
      return x
    } catch {
      // Sigue como un párrafo de otro programa
    }
  if (el.hasAttribute('data-e')) return { ...PARRAFO }
  const lista = el.getAttribute('data-lista') as Lista | null
  return {
    ...PARRAFO,
    estilo: TITULOS[el.tagName] ?? (el.tagName === 'BLOCKQUOTE' ? 'cita' : 'normal'),
    lista,
    nivel: lista ? Math.min(5, Number(el.getAttribute('data-nivel')) || 0) : 0,
  }
}

const parrafo: NodeSpec = {
  group: 'bloque',
  content: 'inline*',
  attrs: porDefecto(PARRAFO),
  defining: true,
  parseDOM: ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'dt', 'dd', 'figcaption'].map(
    (tag) => ({
      tag,
      getAttrs: (el: HTMLElement) =>
        // Una cita que envuelve varios párrafos se lee por dentro
        el.tagName === 'BLOCKQUOTE' && el.querySelector('p') ? false : leerParrafo(el),
    }),
  ),
  toDOM: escribirParrafo as NodeSpec['toDOM'],
}

export type AtributosFigura = {
  src: string
  w: number
  h: number
  alinear: Alinear
  alt: string
  salto: boolean
  /** Distancia al margen izquierdo cuando se soltó en un sitio propio; si no, manda "alinear". */
  x: number | null
  /** Espacio extra que se dejó arriba al moverla. */
  y: number
}
const figura: NodeSpec = {
  group: 'bloque',
  atom: true,
  attrs: {
    src: {},
    w: { default: 200 },
    h: { default: 150 },
    alinear: { default: 'center' },
    alt: { default: '' },
    salto: { default: false },
    x: { default: null },
    y: { default: 0 },
  },
  parseDOM: [
    {
      tag: 'img[src]',
      getAttrs: (el: HTMLElement) => {
        const src = el.getAttribute('src') || ''
        // Una imagen de internet no se puede guardar con el documento
        if (!/^data:image\/(png|jpeg);base64,/.test(src)) return false
        const w = Number(el.getAttribute('data-w')) || (Number(el.getAttribute('width')) || 300) * 0.75
        const h = Number(el.getAttribute('data-h')) || (Number(el.getAttribute('height')) || 200) * 0.75
        return {
          src,
          w,
          h,
          alt: el.getAttribute('alt') || '',
          alinear: el.getAttribute('data-alinear') || 'center',
          x: el.hasAttribute('data-x') ? Number(el.getAttribute('data-x')) || 0 : null,
        }
      },
    },
  ],
  toDOM: ({ attrs: a }) => [
    'img',
    {
      src: a.src,
      alt: a.alt,
      'data-w': a.w,
      'data-h': a.h,
      'data-alinear': a.alinear,
      ...(a.x != null && { 'data-x': a.x }),
      width: Math.round(a.w / 0.75),
    },
  ],
}

/** Una cita: de qué fuentes sale y el texto que muestra, ya con el formato puesto. */
const cita: NodeSpec = {
  group: 'inline',
  inline: true,
  atom: true,
  attrs: { items: { default: [] }, modo: { default: 'parentesis' }, trozos: { default: [] } },
  leafText: (n) => aTexto(n.attrs.trozos),
  parseDOM: [
    {
      tag: 'span[data-cita]',
      getAttrs: (el: HTMLElement) => {
        try {
          const { items, modo, trozos } = JSON.parse(el.getAttribute('data-cita')!)
          return Array.isArray(items) && Array.isArray(trozos) ? { items, modo, trozos } : false
        } catch {
          return false
        }
      },
    },
  ],
  // Fuera del editor es texto normal: se puede pegar en Word o en un correo
  toDOM: ({ attrs }) => [
    'span',
    { 'data-cita': JSON.stringify(attrs) },
    ...(attrs.trozos as Trozo[]).map((r) => [r.i ? 'em' : 'span', r.t]),
  ],
}

const tablas = tableNodes({
  tableGroup: 'bloque',
  cellContent: 'parrafo+',
  cellAttributes: {
    fondo: {
      default: null,
      getFromDOM: (el) => el.getAttribute('data-fondo'),
      setDOMAttr: (v, attrs) => {
        if (v) {
          attrs['data-fondo'] = v
          attrs.style = ((attrs.style as string) || '') + `background:${v};`
        }
      },
    },
  },
})
/** Líneas de la tabla: completas, o solo las horizontales que pide APA. */
export type Lineas = 'todas' | 'apa' | 'ninguna'
const table: NodeSpec = {
  ...tablas.table,
  attrs: { anchos: { default: null }, lineas: { default: 'todas' }, salto: { default: false } },
  parseDOM: [
    {
      tag: 'table',
      getAttrs: (el: HTMLElement) => {
        const anchos = el.getAttribute('data-anchos')
        return {
          anchos: anchos ? anchos.split(',').map(Number) : null,
          lineas: el.getAttribute('data-lineas') || 'todas',
        }
      },
    },
  ],
  toDOM: ({ attrs }) => [
    'table',
    { 'data-lineas': attrs.lineas, ...(attrs.anchos && { 'data-anchos': attrs.anchos.join(',') }) },
    ['tbody', 0],
  ],
}

export const esquema = new Schema({
  nodes: {
    doc: {
      content: 'bloque+',
      attrs: { ...porDefecto(FORMATOS.libre.ajustes), fuentes: { default: [] }, union: { default: '&' } },
    },
    parrafo,
    figura,
    indice: {
      group: 'bloque',
      atom: true,
      selectable: true,
      attrs: { salto: { default: false }, de: { default: 'titulos' } },
      parseDOM: [
        { tag: 'div[data-indice]', getAttrs: (el) => ({ de: el.getAttribute('data-indice') || 'titulos' }) },
      ],
      toDOM: ({ attrs }) => ['div', { 'data-indice': attrs.de }],
    },
    table,
    table_row: tablas.table_row,
    table_cell: tablas.table_cell,
    table_header: tablas.table_header,
    text: { group: 'inline' },
    cita,
    renglon: {
      group: 'inline',
      inline: true,
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM: () => ['br'],
      leafText: () => '\n',
    },
  },
  marks: {
    letra: {
      attrs: { familia: {} },
      parseDOM: [{ tag: 'span[data-letra]', getAttrs: (el) => ({ familia: el.getAttribute('data-letra') }) }],
      toDOM: ({ attrs }) => [
        'span',
        {
          'data-letra': attrs.familia,
          style: `font-family:${familia(attrs.familia)};--natural:${NATURAL[attrs.familia] ?? 1.15}`,
        },
        0,
      ],
    },
    tamano: {
      attrs: { pt: {} },
      parseDOM: [
        { tag: 'span[data-pt]', getAttrs: (el) => ({ pt: Number(el.getAttribute('data-pt')) || 12 }) },
      ],
      toDOM: ({ attrs }) => ['span', { 'data-pt': attrs.pt, style: `font-size:${attrs.pt}pt` }, 0],
    },
    color: {
      attrs: { valor: {} },
      parseDOM: [{ tag: 'span[data-color]', getAttrs: (el) => ({ valor: el.getAttribute('data-color') }) }],
      toDOM: ({ attrs }) => ['span', { 'data-color': attrs.valor, style: 'color:' + attrs.valor }, 0],
    },
    resaltado: {
      attrs: { valor: { default: '#fff1a3' } },
      parseDOM: [{ tag: 'mark', getAttrs: (el) => ({ valor: el.getAttribute('data-valor') || '#fff1a3' }) }],
      toDOM: ({ attrs }) => ['mark', { 'data-valor': attrs.valor, style: 'background:' + attrs.valor }, 0],
    },
    negrita: {
      parseDOM: [
        { tag: 'strong' },
        // Google Docs envuelve todo en una negrita que no lo es
        { tag: 'b', getAttrs: (el) => (el.style.fontWeight === 'normal' ? false : null) },
        { style: 'font-weight=400', clearMark: (m) => m.type.name === 'negrita' },
        { style: 'font-weight', getAttrs: (v) => (/^(bold(er)?|[6-9]\d{2})$/.test(v) ? null : false) },
      ],
      toDOM: () => ['strong', 0],
    },
    cursiva: {
      parseDOM: [
        { tag: 'i' },
        { tag: 'em' },
        { style: 'font-style=italic' },
        { style: 'font-style=normal', clearMark: (m) => m.type.name === 'cursiva' },
      ],
      toDOM: () => ['em', 0],
    },
    /** Quita la negrita o la cursiva que trae el estilo, por ejemplo en una palabra de un título. */
    recta: {
      attrs: { de: { default: 'negrita' } },
      excludes: '',
      parseDOM: [{ tag: 'span[data-recta]', getAttrs: (el) => ({ de: el.getAttribute('data-recta') }) }],
      toDOM: ({ attrs }) => [
        'span',
        { 'data-recta': attrs.de, style: attrs.de === 'negrita' ? 'font-weight:400' : 'font-style:normal' },
        0,
      ],
    },
    subrayado: {
      parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }],
      toDOM: () => ['u', 0],
    },
    tachado: {
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
      toDOM: () => ['s', 0],
    },
    sup: { excludes: 'sup sub', parseDOM: [{ tag: 'sup' }], toDOM: () => ['sup', 0] },
    sub: { excludes: 'sup sub', parseDOM: [{ tag: 'sub' }], toDOM: () => ['sub', 0] },
  },
})

const nombreCss: Record<string, string> = {
  'Times New Roman': "'Willay Times','Times New Roman',serif",
  Arial: "'Willay Arial',Arial,sans-serif",
  Calibri: "'Willay Calibri',Calibri,Carlito,sans-serif",
  'Courier New': "'Willay Courier','Courier New',monospace",
}
/** Familia para la pantalla: la letra instalada o su reemplazo del mismo ancho. */
export const familia = (letra: string) => {
  const e = extra(letra)
  return e ? `'${e.nombre}',${e.reemplazo}` : (nombreCss[letra] ?? nombreCss.Arial)
}

export const ajustesDe = (doc: Node) => doc.attrs as Ajustes

/** Letras que usa el documento: la de siempre, las de los estilos que aparecen y las puestas a mano. */
export function letrasDe(doc: Node) {
  const ajustes = ajustesDe(doc)
  const usadas = new Set([ajustes.letra])
  doc.descendants((n) => {
    if (n.type === esquema.nodes.parrafo)
      usadas.add(estiloDe(ajustes.formato, n.attrs.estilo).letra ?? ajustes.letra)
    for (const m of n.marks) if (m.type === esquema.marks.letra) usadas.add(m.attrs.familia)
  })
  return usadas
}

/** Apariencia final de un párrafo: la de su estilo en este formato, más lo que se cambió a mano. */
export type Vista = Estilo & { letra: string; tam: number; inter: number }
export function vistaDe(a: AtributosParrafo, ajustes: Ajustes, enTabla = false): Vista {
  const e = estiloDe(ajustes.formato, a.estilo)
  const letra = e.letra ?? ajustes.letra
  const inter = a.inter ?? e.inter ?? ajustes.inter
  const tam = ajustes.tam + e.mas
  const v: Vista = { ...e, letra, inter, tam }
  if (e.antesLineas) v.antes = e.antesLineas * inter * (NATURAL[letra] ?? 1.15) * tam
  if (enTabla) Object.assign(v, EN_TABLA, { inter: a.inter ?? Math.min(inter, 1.15) })
  if (enTabla && a.estilo === 'normal') v.alinear = 'left'
  if (a.lista) {
    v.izq = PASO_LISTA * (a.nivel + 2)
    v.primera = -PASO_LISTA
  } else if (a.estilo === 'referencia' && conNumeros(ajustes.citas) && !enTabla) {
    v.izq = PASO_REFERENCIA
    v.primera = -PASO_REFERENCIA
  }
  return {
    ...v,
    alinear: a.alinear ?? v.alinear,
    izq: a.izq ?? v.izq,
    der: a.der ?? v.der,
    primera: a.primera ?? v.primera,
    antes: a.antes ?? v.antes,
    despues: a.despues ?? v.despues,
  }
}
/** Lo que sube el texto en su renglón para que el aire del interlineado quede debajo, en puntos. */
export const subida = (v: Pick<Vista, 'inter' | 'letra' | 'tam'>) =>
  ((v.inter - 1) * (NATURAL[v.letra] ?? 1.15) * v.tam) / 2
/** Dentro de una celda no hay sangría ni espacio entre párrafos. */
export const EN_TABLA = { primera: 0, izq: 0, der: 0, antes: 0, despues: 0 }

/** Separación entre dos bloques: gana la mayor, igual que en pantalla. */
export function espacios(node: Node, ajustes: Ajustes): [antes: number, despues: number] {
  if (node.type === esquema.nodes.parrafo) {
    const v = vistaDe(node.attrs as AtributosParrafo, ajustes)
    return [v.antes, v.despues]
  }
  const [antes, despues] = AIRE[node.type.name] ?? [0, 0]
  return [antes + (node.attrs.y || 0), despues]
}
/** Distancia de una imagen al margen izquierdo, en puntos. */
export const izquierdaDe = (f: AtributosFigura, ancho: number) => {
  const tope = Math.max(0, ancho - f.w)
  if (f.x != null) return Math.max(0, Math.min(tope, f.x))
  return f.alinear === 'left' ? 0 : f.alinear === 'right' ? tope : tope / 2
}
/** Aire arriba y abajo de lo que no es texto, en puntos. */
export const AIRE: Record<string, [number, number]> = { figura: [6, 6], table: [4, 10], indice: [0, 10] }
