// Descarga en Word con estilos de verdad: al abrirlo, los títulos, las listas, el índice y los números
// siguen siendo automáticos y se puede seguir trabajando allí.
import type { Mark, Node } from 'prosemirror-model'
import { TableMap } from 'prosemirror-tables'
import { extra } from '../letras'
import type { Trozo } from './apa'
import { direcciones } from './direcciones'
import { archivoDe, cargadas, cargarArchivo } from '../mobile/letras'
import { drawing, escapeText, office, OfficeArchive, relationships, word } from '../mobile/convertOffice'
import {
  AIRE,
  ajustesDe,
  esquema,
  izquierdaDe,
  letrasDe,
  PASO_LISTA,
  PASO_REFERENCIA,
  vistaDe,
  type AtributosFigura,
  type AtributosParrafo,
  type Vista,
} from './esquema'
import {
  alBorde,
  conNumeros,
  esTitulo,
  estiloDe,
  medidas,
  nivelDe,
  numerosDe,
  pieEnUno,
  rotulosDe,
  type Alinear,
  type EstiloId,
  type IndiceDe,
} from './formatos'
import { numerar, type Marca } from './marcas'
import { entradasDe, type Entrada, type Plan } from './paginas'
import { anchosDe, anchoUtil } from './vistas'

const tw = (pt: number) => Math.round(pt * 20)
const emu = (pt: number) => Math.round(pt * 12700)
const JC: Record<Alinear, string> = { left: 'left', center: 'center', right: 'right', justify: 'both' }
const ID: Record<EstiloId, [id: string, nombre: string]> = {
  normal: ['Normal', 'Normal'],
  titulo: ['Title', 'Title'],
  subtitulo: ['Subtitle', 'Subtitle'],
  firma: ['Autor', 'Autor'],
  t1: ['Heading1', 'heading 1'],
  t2: ['Heading2', 'heading 2'],
  t3: ['Heading3', 'heading 3'],
  cita: ['Quote', 'Quote'],
  destacado: ['IntenseQuote', 'Intense Quote'],
  resumen: ['Resumen', 'Resumen'],
  referencia: ['Bibliography', 'Bibliography'],
  leyenda: ['Caption', 'caption'],
  nota: ['Nota', 'Nota'],
  portadaTitulo: ['PortadaTitulo', 'Portada Título'],
  portada: ['Portada', 'Portada'],
  dato: ['Dato', 'Dato'],
  pregunta: ['Pregunta', 'Pregunta'],
}
/** Nombre con el que Word cuenta las figuras y las tablas. */
const SERIE = { tablas: 'Tabla', figuras: 'Figura' }
const color = (c: string) => c.replace('#', '').toUpperCase()
const letraXml = (l: string) => `<w:rFonts w:ascii="${l}" w:hAnsi="${l}" w:eastAsia="${l}" w:cs="${l}"/>`
const si = (cual: string, valor: boolean) => `<w:${cual}${valor ? '' : ' w:val="0"'}/>`

const espacioXml = (v: Pick<Vista, 'antes' | 'despues' | 'inter'>) =>
  `<w:spacing w:before="${tw(v.antes)}" w:after="${tw(v.despues)}" w:line="${Math.round(v.inter * 240)}" w:lineRule="auto"/>`
const sangriaXml = (v: Pick<Vista, 'izq' | 'der' | 'primera'>) =>
  `<w:ind w:left="${tw(v.izq)}" w:right="${tw(v.der)}" ${v.primera < 0 ? `w:hanging="${tw(-v.primera)}"` : `w:firstLine="${tw(v.primera)}"`}/>`
/** Con sangría francesa, el tabulador para en el borde del texto. */
const tabXml = (v: Pick<Vista, 'izq' | 'primera'>) =>
  v.primera < 0 ? `<w:tabs><w:tab w:val="left" w:pos="${tw(v.izq)}"/></w:tabs>` : ''

type Letra = {
  letra?: string
  negrita?: boolean
  cursiva?: boolean
  tachado?: boolean
  color?: string
  tam?: number
  fondo?: string
  subrayado?: boolean
  vert?: string
}
/** El orden de estas propiedades lo fija el formato de Word. */
const letraDe = (l: Letra) =>
  (l.letra ? letraXml(l.letra) : '') +
  (l.negrita === undefined ? '' : si('b', l.negrita) + si('bCs', l.negrita)) +
  (l.cursiva === undefined ? '' : si('i', l.cursiva) + si('iCs', l.cursiva)) +
  (l.tachado ? '<w:strike/>' : '') +
  (l.color ? `<w:color w:val="${color(l.color)}"/>` : '') +
  (l.tam ? `<w:sz w:val="${Math.round(l.tam * 2)}"/><w:szCs w:val="${Math.round(l.tam * 2)}"/>` : '') +
  (l.subrayado ? '<w:u w:val="single"/>' : '') +
  (l.fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${color(l.fondo)}"/>` : '') +
  (l.vert ? `<w:vertAlign w:val="${l.vert}"/>` : '')
const corrida = (dentro: string, l: Letra = {}) => {
  const p = letraDe(l)
  return `<w:r>${p && `<w:rPr>${p}</w:rPr>`}${dentro}</w:r>`
}
const texto = (s: string) =>
  s
    .split(/(\t|\n)/)
    .map((x) =>
      x === '\t'
        ? '<w:tab/>'
        : x === '\n'
          ? '<w:br/>'
          : x && `<w:t xml:space="preserve">${escapeText(x)}</w:t>`,
    )
    .join('')
const campo = (instruccion: string, valor: string, l: Letra = {}) =>
  corrida('<w:fldChar w:fldCharType="begin"/>', l) +
  corrida(`<w:instrText xml:space="preserve"> ${instruccion} </w:instrText>`, l) +
  corrida('<w:fldChar w:fldCharType="separate"/>', l) +
  corrida(texto(valor), l) +
  corrida('<w:fldChar w:fldCharType="end"/>', l)

/** Un texto con sus direcciones listas para tocar. Se ven igual que el resto, como en las referencias APA. */
function conEnlaces(s: string, l: Letra) {
  let salida = ''
  let van = 0
  for (const { desde, hasta, url } of direcciones(s)) {
    if (desde > van) salida += corrida(texto(s.slice(van, desde)), l)
    salida += campo(`HYPERLINK "${escapeText(url)}"`, s.slice(desde, hasta), l)
    van = hasta
  }
  return salida + (van < s.length ? corrida(texto(s.slice(van)), l) : '')
}

function marcasALetra(marcas: readonly Mark[]): Letra {
  const l: Letra = {}
  for (const m of marcas)
    switch (m.type.name) {
      case 'negrita':
        l.negrita = true
        break
      case 'cursiva':
        l.cursiva = true
        break
      case 'recta':
        l[m.attrs.de as 'negrita' | 'cursiva'] = false
        break
      case 'subrayado':
        l.subrayado = true
        break
      case 'tachado':
        l.tachado = true
        break
      case 'sup':
        l.vert = 'superscript'
        break
      case 'sub':
        l.vert = 'subscript'
        break
      case 'letra':
        l.letra = m.attrs.familia
        break
      case 'tamano':
        l.tam = m.attrs.pt
        break
      case 'color':
        l.color = m.attrs.valor
        break
      case 'resaltado':
        l.fondo = m.attrs.valor
    }
  return l
}

/** Guarda dentro del archivo las letras que Word quizá no tenga, con sus cuatro formas para poder seguir editando. */
async function incluirLetras(archivo: OfficeArchive, letras: string[]) {
  const FORMAS = ['Regular', 'Bold', 'Italic', 'BoldItalic']
  const enlaces: [string, string][] = []
  const fichas: string[] = []
  for (const letra of letras) {
    const partes: string[] = []
    for (const [i, forma] of FORMAS.entries()) {
      const nombre = archivoDe({ font: letra, bold: i % 2 === 1, italic: i > 1 })!
      await cargarArchivo(nombre)
      // Word pide los primeros 32 bytes mezclados con una clave que va escrita al lado
      const clave = crypto.randomUUID().toUpperCase()
      const bytes = clave
        .replaceAll('-', '')
        .match(/../g)!
        .map((x) => parseInt(x, 16))
      const datos = cargadas.get(nombre)!.slice()
      for (let n = 0; n < 32; n++) datos[n] ^= bytes[15 - (n % 16)]
      const destino = `fonts/font${enlaces.length + 1}.odttf`
      archivo.add('word/' + destino, datos)
      enlaces.push(['font', destino])
      partes.push(`<w:embed${forma} r:id="rId${enlaces.length}" w:fontKey="{${clave}}"/>`)
    }
    const familia = extra(letra)!.reemplazo === 'serif' ? 'roman' : 'swiss'
    fichas.push(
      `<w:font w:name="${letra}"><w:charset w:val="00"/><w:family w:val="${familia}"/><w:pitch w:val="variable"/>${partes.join('')}</w:font>`,
    )
  }
  archivo.xml(
    'word/fontTable.xml',
    'wordprocessingml.fontTable',
    `<w:fonts xmlns:w="${word}" xmlns:r="${office}">${fichas.join('')}</w:fonts>`,
  )
  archivo.add('word/_rels/fontTable.xml.rels', relationships(enlaces))
}

export async function aWord(doc: Node, plan: Plan, marcaDeAgua: string): Promise<Blob> {
  const ajustes = ajustesDe(doc)
  const enCitas = conNumeros(ajustes.citas)
  /** Todo a lo que puede llevar un índice. Cada uno tiene su propio marcador. */
  const destinos: Entrada[] = [...plan.entradas, ...plan.rotulos]
  const archivo = new OfficeArchive()
  const relaciones: [string, string][] = [
    ['styles', 'styles.xml'],
    ['numbering', 'numbering.xml'],
    ['settings', 'settings.xml'],
  ]
  const propias = [...letrasDe(doc)].filter(extra)
  if (propias.length) {
    relaciones.push(['fontTable', 'fontTable.xml'])
    await incluirLetras(archivo, propias)
  }
  const ANCHO = anchoUtil(doc)
  const fotos = new Map<string, number>()
  let serial = 0

  // ---------- Listas ----------
  /** 1: viñetas, 2: números, 3: letras, 4: títulos, 5: referencias. Cada lista nueva vuelve a empezar. */
  const TIPO = { vineta: 1, numero: 2, letra: 3 }
  const instancias: { tipo: number; desde?: number }[] = [1, 2, 3, 4, 5].map((tipo) => ({ tipo }))
  let grupo: Partial<Record<keyof typeof TIPO, number>> = {}
  const numDe = (tipo: keyof typeof TIPO) => (grupo[tipo] ??= instancias.push({ tipo: TIPO[tipo], desde: 1 }))
  /** La lista de referencias que sigue Word y el número que pondría ahora. */
  const refs = { lista: 5, sigue: 1 }
  /** Numeración propia de una referencia, cuando no le basta la de su estilo. */
  function numReferencia(marca: Marca | undefined) {
    const nada = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr>'
    if (marca?.clase !== 'referencia') return nada
    const n = Number(marca.texto.replace(/\D/g, ''))
    // Antes hubo una con el número escrito a mano: la cuenta sigue desde el que toca
    if (n !== refs.sigue) refs.lista = instancias.push({ tipo: 5, desde: n })
    refs.sigue = n + 1
    return refs.lista === 5 ? '' : `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${refs.lista}"/></w:numPr>`
  }

  function parrafo(
    node: Node,
    marca: Marca | undefined,
    enTabla: boolean,
    extra: { antes?: number; despues?: number; cabecera?: boolean; junto?: boolean; ancla?: number } = {},
  ) {
    const a = node.attrs as AtributosParrafo
    const v = vistaDe(a, ajustes, enTabla)
    if (extra.antes) v.antes = Math.max(v.antes, extra.antes)
    if (extra.despues) v.despues = Math.max(v.despues, extra.despues)
    const e = vistaDe(
      {
        ...a,
        alinear: null,
        izq: null,
        der: null,
        primera: null,
        antes: null,
        despues: null,
        inter: null,
        lista: null,
      },
      ajustes,
    )
    if (!a.lista) grupo = {}
    const num = a.lista
      ? `<w:numPr><w:ilvl w:val="${a.nivel}"/><w:numId w:val="${numDe(a.lista)}"/></w:numPr>`
      : esTitulo(a.estilo) && ajustes.numerar && !marca
        ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr>'
        : a.estilo === 'referencia' && enCitas
          ? numReferencia(marca)
          : ''
    const mismo = (...k: (keyof Vista)[]) => k.every((x) => v[x] === e[x])
    const propiedades =
      (a.estilo === 'normal' ? '' : `<w:pStyle w:val="${ID[a.estilo][0]}"/>`) +
      (extra.junto && !v.junto ? '<w:keepNext/>' : '') +
      (a.salto && !enTabla ? '<w:pageBreakBefore/>' : '') +
      num +
      (mismo('primera', 'izq') ? '' : tabXml(v)) +
      (mismo('antes', 'despues', 'inter') ? '' : espacioXml(v)) +
      (mismo('izq', 'der', 'primera') && !(num && !a.lista) ? '' : sangriaXml(v)) +
      (mismo('alinear') ? '' : `<w:jc w:val="${JC[v.alinear]}"/>`)
    let dentro = ''
    if (marca?.clase === 'leyenda' && node.content.size) {
      const [que, n] = marca.texto.split(' ')
      const fuerte = { negrita: rotulosDe(ajustes.formato) !== 'ieee', cursiva: false }
      dentro +=
        corrida(texto(que + ' '), fuerte) +
        campo(
          `SEQ ${SERIE[a.de === 'tabla' ? 'tablas' : 'figuras']} \\* ${/\d/.test(n) ? 'ARABIC' : 'ROMAN'}`,
          n,
          fuerte,
        ) +
        corrida(marca.aparte ? '<w:br/>' : texto('. '), fuerte)
    }
    node.forEach((hijo) => {
      const l = marcasALetra(hijo.marks)
      if (extra.cabecera && l.negrita === undefined) l.negrita = true
      // Una cita sale como texto normal: Word no la vuelve a armar con otras reglas
      if (hijo.type === esquema.nodes.cita)
        for (const r of hijo.attrs.trozos as Trozo[])
          dentro += corrida(texto(r.t), r.i ? { ...l, cursiva: true } : l)
      else dentro += hijo.isText ? conEnlaces(hijo.text!, l) : corrida('<w:br/>', l)
    })
    // El índice lleva a este título
    if (extra.ancla != null && extra.ancla >= 0)
      dentro = `<w:bookmarkStart w:id="${extra.ancla}" w:name="_Toc${extra.ancla + 1}"/>${dentro}<w:bookmarkEnd w:id="${extra.ancla}"/>`
    return `<w:p>${propiedades && `<w:pPr>${propiedades}</w:pPr>`}${dentro}</w:p>`
  }

  function figura(a: AtributosFigura, junto: boolean) {
    let id = fotos.get(a.src)
    if (!id) {
      const m = a.src.match(/^data:image\/(png|jpeg);base64,(.*)$/s)
      if (!m) return ''
      id = fotos.size + 1
      const nombre = `media/image${id}.${m[1]}`
      archivo.add(
        'word/' + nombre,
        Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)),
      )
      relaciones.push(['image', nombre])
      fotos.set(a.src, relaciones.length)
      id = relaciones.length
    }
    const n = ++serial
    const [cx, cy] = [emu(a.w), emu(a.h)]
    const nombre = escapeText(a.alt).replaceAll('"', '&quot;')
    return `<w:p><w:pPr>${junto ? '<w:keepNext/>' : ''}${a.salto ? '<w:pageBreakBefore/>' : ''}${espacioXml({ antes: AIRE.figura[0] + a.y, despues: AIRE.figura[1], inter: 1 })}<w:ind w:left="${a.x == null ? 0 : tw(izquierdaDe(a, ANCHO))}" w:right="0" w:firstLine="0"/><w:jc w:val="${JC[a.x == null ? a.alinear : 'left']}"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Imagen ${n}" descr="${nombre}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="${drawing}/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Imagen ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  }

  function tabla(node: Node) {
    const anchos = anchosDe(node).map((x) => tw(x * ANCHO))
    const mapa = TableMap.get(node)
    const { lineas } = node.attrs
    const linea = (x: string, c: string) => `<w:${x} w:val="single" w:sz="4" w:space="0" w:color="${c}"/>`
    const nada = (x: string) => `<w:${x} w:val="nil"/>`
    const LADOS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    const bordes = LADOS.map((x) =>
      lineas === 'todas'
        ? linea(x, '8A8D94')
        : lineas === 'apa' && (x === 'top' || x === 'bottom')
          ? linea(x, '000000')
          : nada(x),
    ).join('')
    const filas: string[] = []
    for (let f = 0; f < mapa.height; f++) {
      const celdas: string[] = []
      let cabeza = f === 0
      for (let c = 0; c < mapa.width; ) {
        const pos = mapa.map[f * mapa.width + c]
        const celda = node.nodeAt(pos)!
        const caja = mapa.findCell(pos)
        const span = caja.right - caja.left
        const esCabecera = celda.type === esquema.nodes.table_header
        cabeza &&= esCabecera
        const ancho = anchos.slice(c, c + span).reduce((s, x) => s + x, 0)
        const propias = numerar(celda, ajustes, true)
        grupo = {}
        const partes: string[] = []
        if (caja.top === f)
          celda.forEach((p, _, i) =>
            partes.push(parrafo(p, propias[i], true, { cabecera: esCabecera && lineas !== 'apa' })),
          )
        grupo = {}
        const fondo = celda.attrs.fondo ?? (esCabecera && lineas === 'todas' ? '#edeff2' : '')
        celdas.push(
          `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${
            caja.bottom - caja.top > 1 ? `<w:vMerge${caja.top === f ? ' w:val="restart"' : ''}/>` : ''
          }${esCabecera && lineas === 'apa' ? `<w:tcBorders>${linea('bottom', '000000')}</w:tcBorders>` : ''}${
            fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${color(fondo)}"/>` : ''
          }</w:tcPr>${partes.join('') || '<w:p/>'}</w:tc>`,
        )
        c = caja.right
      }
      filas.push(
        `<w:tr><w:trPr><w:cantSplit/>${cabeza ? '<w:tblHeader/>' : ''}</w:trPr>${celdas.join('')}</w:tr>`,
      )
    }
    const total = anchos.reduce((s, x) => s + x, 0)
    return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${bordes}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${anchos.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${filas.join('')}</w:tbl>`
  }

  function indice(de: IndiceDe) {
    const suyas = entradasDe(plan, de)
    const lista = suyas.length ? suyas : [{ texto: '', nivel: 1, hoja: 0, pos: 0 }]
    const pide = de === 'titulos' ? '\\o "1-3" \\h \\z \\u' : `\\h \\z \\c "${SERIE[de]}"`
    return lista
      .map((e, i) => {
        const inicio =
          i > 0
            ? ''
            : corrida('<w:fldChar w:fldCharType="begin"/>') +
              corrida(`<w:instrText xml:space="preserve"> TOC ${pide} </w:instrText>`) +
              corrida('<w:fldChar w:fldCharType="separate"/>')
        const fin = i === lista.length - 1 ? corrida('<w:fldChar w:fldCharType="end"/>') : ''
        return `<w:p><w:pPr><w:pStyle w:val="${de === 'titulos' ? 'TOC' + e.nivel : 'TableofFigures'}"/></w:pPr>${inicio}${suyas.length ? `<w:hyperlink w:anchor="_Toc${destinos.indexOf(e) + 1}" w:history="1">${corrida(texto(e.texto + '\t' + (e.hoja + 1)))}</w:hyperlink>` : ''}${fin}</w:p>`
      })
      .join('')
  }

  // ---------- Cuerpo ----------
  const marcas = numerar(doc, ajustes)
  const cuerpo: string[] = []
  let hayIndice = false
  doc.forEach((n) => void (hayIndice ||= n.type === esquema.nodes.indice))
  doc.forEach((node, pos, i) => {
    const previo = i ? doc.child(i - 1) : undefined
    const siguiente = i + 1 < doc.childCount ? doc.child(i + 1) : undefined
    if (node.type === esquema.nodes.parrafo) {
      const extra = {
        // La tabla no tiene espacio propio en Word: lo ponen sus vecinos
        antes: previo?.type === esquema.nodes.table ? AIRE.table[1] : 0,
        despues: siguiente?.type === esquema.nodes.table ? AIRE.table[0] : 0,
        junto:
          node.attrs.estilo === 'leyenda' &&
          (siguiente?.type === esquema.nodes.table || siguiente?.type === esquema.nodes.figura),
        ancla: hayIndice ? destinos.findIndex((e) => e.pos === pos) : -1,
      }
      cuerpo.push(parrafo(node, marcas[i], false, extra))
      return
    }
    grupo = {}
    if (node.type === esquema.nodes.figura)
      cuerpo.push(
        figura(
          node.attrs as AtributosFigura,
          siguiente?.attrs.estilo === 'leyenda' || siguiente?.attrs.estilo === 'nota',
        ),
      )
    else if (node.type === esquema.nodes.indice) cuerpo.push(indice(node.attrs.de))
    else if (node.type === esquema.nodes.table) {
      if (node.attrs.salto && i) cuerpo.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
      // Dos tablas pegadas se unirían en una sola
      if (previo?.type === esquema.nodes.table) cuerpo.push('<w:p/>')
      cuerpo.push(tabla(node))
      if (!siguiente)
        cuerpo.push(
          '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>',
        )
    }
  })

  // ---------- Encabezado y pie ----------
  const parada = (donde: string, pos: number) =>
    `<w:tabs><w:tab w:val="${donde}" w:pos="${tw(pos)}"/></w:tabs>`
  const fijo = (alinear: string, dentro: string) =>
    `<w:p><w:pPr><w:pStyle w:val="Header"/>${
      alinear === 'ambos'
        ? parada('right', ANCHO)
        : alinear === 'medio'
          ? parada('center', ANCHO / 2)
          : `<w:jc w:val="${alinear}"/>`
    }</w:pPr>${dentro}</w:p>`
  const numero = campo('PAGE', '1')
  const suelto = (s: string) => corrida(texto(s))
  const arriba = ajustes.numero === 'arriba-derecha'
  const abajoDer = ajustes.numero === 'abajo-derecha'
  let cabeza = ''
  if (ajustes.encabezado && arriba) cabeza = fijo('ambos', suelto(ajustes.encabezado + '\t') + numero)
  else if (ajustes.encabezado) cabeza = fijo('left', suelto(ajustes.encabezado))
  else if (arriba) cabeza = fijo('right', numero)
  let pie = ''
  if (ajustes.pie && abajoDer) pie = fijo('ambos', suelto(ajustes.pie + '\t') + numero)
  else if (ajustes.pie && ajustes.numero === 'abajo-centro' && pieEnUno(ajustes))
    pie = fijo('medio', suelto(ajustes.pie + '\t') + numero)
  else {
    if (ajustes.pie) pie += fijo('left', suelto(ajustes.pie))
    if (ajustes.numero === 'abajo-centro') pie += fijo('center', numero)
    if (abajoDer) pie += fijo('right', numero)
  }
  const sello = marcaDeAgua && fijo('center', corrida(texto(marcaDeAgua), { color: '#9a9ca3', tam: 8 }))
  let referencias = ''
  const parte = (que: 'header' | 'footer', tipo: string, dentro: string) => {
    const n = relaciones.length
    const etiqueta = que === 'header' ? 'hdr' : 'ftr'
    archivo.xml(
      `word/${que}${n}.xml`,
      'wordprocessingml.' + que,
      `<w:${etiqueta} xmlns:w="${word}">${dentro || fijo('left', '')}</w:${etiqueta}>`,
    )
    relaciones.push([que, `${que}${n}.xml`])
    referencias += `<w:${que}Reference w:type="${tipo}" r:id="rId${relaciones.length}"/>`
  }
  if (cabeza) parte('header', 'default', cabeza)
  if (pie || sello) parte('footer', 'default', pie + sello)
  const otra = !ajustes.primera && (cabeza || pie)
  if (otra) {
    parte('header', 'first', '')
    parte('footer', 'first', sello)
  }

  const { w, h } = medidas(ajustes)
  const [mt, md, mb, mi] = ajustes.margenes
  const seccion = `<w:sectPr>${referencias}<w:pgSz w:w="${tw(w)}" w:h="${tw(h)}"${ajustes.horizontal ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(mt)}" w:right="${tw(md)}" w:bottom="${tw(mb)}" w:left="${tw(mi)}" w:header="${tw(alBorde(ajustes, 0))}" w:footer="${tw(alBorde(ajustes, 2))}" w:gutter="0"/>${otra ? '<w:titlePg/>' : ''}</w:sectPr>`

  // ---------- Estilos ----------
  const estilos = (Object.keys(ID) as EstiloId[]).map((id) => {
    const v = vistaDe({ ...esquema.nodes.parrafo.create({ estilo: id }).attrs } as AtributosParrafo, ajustes)
    const [clave, nombre] = ID[id]
    const nivel = nivelDe(id)
    const sigue = estiloDe(ajustes.formato, id).sigue
    const propiedades =
      (v.junto ? '<w:keepNext/><w:keepLines/>' : '') +
      (nivel && ajustes.numerar
        ? `<w:numPr><w:ilvl w:val="${nivel - 1}"/><w:numId w:val="4"/></w:numPr>`
        : id === 'referencia' && enCitas
          ? '<w:numPr><w:numId w:val="5"/></w:numPr>'
          : '') +
      tabXml(v) +
      espacioXml(v) +
      sangriaXml(v) +
      `<w:jc w:val="${JC[v.alinear]}"/>` +
      (nivel ? `<w:outlineLvl w:val="${nivel - 1}"/>` : '')
    return `<w:style w:type="paragraph"${id === 'normal' ? ' w:default="1"' : ''} w:styleId="${clave}"><w:name w:val="${nombre}"/>${
      id === 'normal' ? '' : `<w:basedOn w:val="Normal"/><w:next w:val="${ID[sigue][0]}"/>`
    }<w:qFormat/><w:pPr>${propiedades}</w:pPr><w:rPr>${letraDe({ letra: v.letra, negrita: v.negrita, cursiva: v.cursiva, color: v.color ?? '#000000', tam: v.tam })}</w:rPr></w:style>`
  })
  const simple = (id: string, nombre: string, propiedades: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/><w:pPr>${propiedades}</w:pPr></w:style>`
  const llano = '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'
  estilos.push(
    simple('Header', 'header', llano + '<w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="left"/>'),
  )
  for (const n of [1, 2, 3, 0])
    estilos.push(
      simple(
        n ? 'TOC' + n : 'TableofFigures',
        n ? 'toc ' + n : 'table of figures',
        `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${tw(ANCHO)}"/></w:tabs><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:left="${tw(Math.max(0, n - 1) * 14)}" w:right="0" w:firstLine="0"/><w:jc w:val="left"/>`,
      ),
    )
  archivo.xml(
    'word/styles.xml',
    'wordprocessingml.styles',
    `<w:styles xmlns:w="${word}"><w:docDefaults><w:rPrDefault><w:rPr>${letraDe({ letra: ajustes.letra, tam: ajustes.tam })}<w:lang w:val="es-PE" w:eastAsia="es-PE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults>${estilos.join('')}</w:styles>`,
  )

  const nivelXml = (n: number, formato: string, dibujo: string, x = '') =>
    `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${formato}"/>${x}<w:lvlText w:val="${dibujo}"/><w:lvlJc w:val="left"/>`
  const lista = (id: number, formato: string, dibujo: (n: number) => string) =>
    `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>${Array.from(
      { length: 6 },
      (_, n) =>
        nivelXml(n, formato, dibujo(n)) +
        `<w:pPr><w:ind w:left="${tw(PASO_LISTA * (n + 2))}" w:hanging="${tw(PASO_LISTA)}"/></w:pPr></w:lvl>`,
    ).join('')}</w:abstractNum>`
  const estiloTitulos = numerosDe(ajustes.formato)
  const [formas, dibujos] =
    estiloTitulos === 'ieee'
      ? [
          ['upperRoman', 'upperLetter', 'decimal'],
          ['%1.', '%2.', '%3)'],
        ]
      : [
          [estiloTitulos === 'tesis' ? 'upperRoman' : 'decimal', 'decimal', 'decimal'],
          [estiloTitulos === 'tesis' ? 'Capítulo %1.' : '%1.', '%1.%2', '%1.%2.%3'],
        ]
  const titulos = `<w:abstractNum w:abstractNumId="4"><w:multiLevelType w:val="multilevel"/>${[1, 2, 3]
    .map(
      (n) =>
        nivelXml(
          n - 1,
          formas[n - 1],
          dibujos[n - 1],
          `<w:pStyle w:val="Heading${n}"/>${
            // Capítulo II, pero 2.1
            estiloTitulos === 'tesis' && n > 1 ? '<w:isLgl/>' : ''
          }<w:suff w:val="space"/>`,
        ) + '<w:pPr><w:ind w:left="0" w:firstLine="0"/></w:pPr></w:lvl>',
    )
    .join('')}</w:abstractNum>`
  const referencias5 = `<w:abstractNum w:abstractNumId="5"><w:multiLevelType w:val="singleLevel"/>${nivelXml(
    0,
    'decimal',
    ajustes.citas === 'ieee' ? '[%1]' : '%1.',
    enCitas ? '<w:pStyle w:val="Bibliography"/>' : '',
  )}<w:pPr><w:ind w:left="${tw(PASO_REFERENCIA)}" w:hanging="${tw(PASO_REFERENCIA)}"/></w:pPr></w:lvl></w:abstractNum>`
  archivo.xml(
    'word/numbering.xml',
    'wordprocessingml.numbering',
    `<w:numbering xmlns:w="${word}">${lista(1, 'bullet', (n) => ['•', '◦', '▪'][n % 3])}${lista(2, 'decimal', (n) => `%${n + 1}.`)}${lista(3, 'lowerLetter', (n) => `%${n + 1})`)}${titulos}${referencias5}${instancias
      .map(
        ({ tipo, desde }, i) =>
          `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${tipo}"/>${
            desde ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${desde}"/></w:lvlOverride>` : ''
          }</w:num>`,
      )
      .join('')}</w:numbering>`,
  )
  archivo.xml(
    'word/settings.xml',
    'wordprocessingml.settings',
    `<w:settings xmlns:w="${word}">${propias.length ? '<w:embedTrueTypeFonts/><w:saveSubsetFonts/>' : ''}<w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
  )
  archivo.xml(
    'word/document.xml',
    'wordprocessingml.document.main',
    `<w:document xmlns:w="${word}" xmlns:r="${office}" xmlns:a="${drawing}/main" xmlns:pic="${drawing}/picture" xmlns:wp="${drawing}/wordprocessingDrawing"><w:body>${cuerpo.join('')}${seccion}</w:body></w:document>`,
  )
  archivo.add('word/_rels/document.xml.rels', relationships(relaciones))
  return new Blob([archivo.complete('word/document.xml')], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}
