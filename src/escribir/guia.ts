// La guía que acompaña a cada formato: mira el documento mientras se escribe y dice qué falta.
// Son reglas escritas a mano; no usa internet ni inteligencia artificial.
import type { Node } from 'prosemirror-model'
import type { Command } from 'prosemirror-state'
import { INDICES, ponerAjustes } from './acciones'
import { comparar, type Item } from './apa'
import { fuentesDe, resumir, vecesCitada, type Rango } from './citas'
import { ajustesDe, esquema } from './esquema'
import { conNumeros, esPrensa, esTitulo, nivelDe, type EstiloId, type FormatoId } from './formatos'
import { FICHAS, plano, type Fuente } from './fuentes'
import { faltaTexto } from './marcas'
import { NORMAS } from './normas'

export type Punto = {
  id: string
  estado: 'bien' | 'falta' | 'mira'
  texto: string
  detalle?: string
  /** Parte del documento a la que se refiere. */
  pos?: number
  arreglo?:
    | { texto: string; accion: Command }
    | { texto: string; citar: Escrita | undefined }
    | { texto: string; ficha: Fuente }
}
export type Cuenta = { palabras: number; caracteres: number; sinEspacios: number; parrafos: number }
export type Revision = {
  puntos: Punto[]
  cuenta: Cuenta
  partes: { nombre: string; palabras: number; pos: number }[]
}

type Bloque = { e: EstiloId; texto: string; pos: number; node: Node; palabras: number }
const contar = (s: string) => s.match(/[\p{L}\p{N}]+(?:['’.,:-][\p{L}\p{N}]+)*/gu)?.length ?? 0

/** Cuenta de todo el documento. Cada párrafo se cuenta una sola vez mientras no cambie. */
const contados = new WeakMap<Node, Cuenta>()
export function cuentaTotal(doc: Node): Cuenta {
  const total: Cuenta = { palabras: 0, caracteres: 0, sinEspacios: 0, parrafos: 0 }
  doc.forEach((bloque) => {
    let c = contados.get(bloque)
    if (!c) contados.set(bloque, (c = cuentaDe(bloque)))
    for (const k in total) total[k as keyof Cuenta] += c[k as keyof Cuenta]
  })
  return total
}

export function cuentaDe(doc: Node, desde = 0, hasta = doc.content.size): Cuenta {
  const texto = doc.textBetween(desde, hasta, '\n', (n) =>
    n.type === esquema.nodes.cita ? n.textContent : '\n',
  )
  const limpio = texto.replace(/\n/g, '')
  return {
    palabras: contar(texto),
    caracteres: [...limpio].length,
    sinEspacios: [...limpio.replace(/\s/g, '')].length,
    parrafos: texto.split('\n').filter((l) => l.trim()).length,
  }
}

// ---------- Citas y referencias ----------
/** Una cita escrita a mano, con lo que se pudo leer para completar su referencia. */
export type Escrita = {
  quien: string
  anio: string
  pagina: string
  modo: 'parentesis' | 'narrativa'
  en?: Rango
}
type Cita = { autor: string; anio: string; texto: string; pos: number; escrita: Escrita }
const ANIO = '(?:1[89]|20)\\d{2}[a-z]?|s\\.\\s?f\\.'
const NOMBRE = "\\p{Lu}[\\p{L}’'-]+"
const enParentesis = new RegExp(`\\(([^()]*(?:${ANIO})[^()]*)\\)`, 'gu')
const narrativa = new RegExp(
  `(${NOMBRE}(?:\\s+(?:de|del|la)\\s+${NOMBRE})?)(?:\\s+(?:y|e|&)\\s+${NOMBRE}|\\s+et al\\.)?\\s+\\((${ANIO})[),]`,
  'gu',
)

export function citasDe(texto: string, pos = 0): Cita[] {
  const salida: Cita[] = []
  for (const m of texto.matchAll(enParentesis)) {
    const partes = m[1].split(';')
    for (const parte of partes) {
      const c = parte.match(
        new RegExp(
          `^\\s*((?:véase|ver|como se citó en|citado en|por ejemplo,?)\\s+)?(\\p{L}[^,]*?),\\s*(${ANIO})(?:,\\s*(.+))?`,
          'iu',
        ),
      )
      // «(Lima, 2024)» en una noticia no es una cita, pero en un trabajo APA sí se espera su referencia
      if (c)
        salida.push({
          autor: primerAutor(c[2]),
          anio: c[3].replace(/\s/g, ''),
          texto: `${c[2].trim()}, ${c[3]}`,
          pos: pos + m.index,
          escrita: {
            quien: c[2].trim(),
            anio: c[3],
            pagina: c[4]?.trim() ?? '',
            modo: 'parentesis',
            // Sola en su paréntesis se puede cambiar por una automática
            en:
              partes.length === 1 && !c[1]
                ? { desde: pos + m.index, hasta: pos + m.index + m[0].length }
                : undefined,
          },
        })
    }
  }
  for (const m of texto.matchAll(narrativa))
    salida.push({
      autor: plano(m[1]),
      anio: m[2].replace(/\s/g, ''),
      texto: `${m[1]} (${m[2]})`,
      pos: pos + m.index,
      escrita: {
        quien: m[0].slice(0, m[0].lastIndexOf('(')).trim(),
        anio: m[2],
        pagina: '',
        modo: 'narrativa',
        en: m[0].endsWith(')') ? { desde: pos + m.index, hasta: pos + m.index + m[0].length } : undefined,
      },
    })
  return salida
}
const primerAutor = (s: string) =>
  plano(s.replace(/\[.*?\]/g, '').split(/\s+(?:y|e|&|et al\.?)\s*/u)[0]).replace(/[.,]+$/, '')
export function referenciaDe(texto: string) {
  const anio = texto.match(new RegExp(`\\(\\s*(${ANIO})`, 'u'))
  // «García Márquez, G. (1967)» o «Organización Mundial de la Salud. (2020)»
  const autor = plano(texto.split(/,|\.\s*\(|\s*\(/)[0] ?? '').replace(/\.$/, '')
  return { autor, anio: anio?.[1].replace(/\s/g, '') ?? '' }
}
const coincide = (c: Cita, r: { autor: string; anio: string }) =>
  !!r.autor && c.anio === r.anio && (r.autor.startsWith(c.autor) || c.autor.startsWith(r.autor))

/** Ordena las referencias seguidas de la A a la Z. */
export const ordenarReferencias: Command = (state, dispatch) => {
  const tr = state.tr
  let grupo: { pos: number; node: Node }[] = []
  const cerrar = () => {
    const escritas = grupo.filter((g) => g.node.content.size)
    const orden = [...escritas].sort((a, b) => comparar(a.node.textContent, b.node.textContent))
    if (orden.some((o, i) => o !== escritas[i])) {
      const [a, b] = [grupo[0].pos, grupo.at(-1)!.pos + grupo.at(-1)!.node.nodeSize]
      const vacias = grupo.filter((g) => !g.node.content.size)
      const salto = grupo[0].node.attrs.salto
      tr.replaceWith(
        a,
        b,
        [...orden, ...vacias].map((g, i) =>
          g.node.type.create({ ...g.node.attrs, salto: !i && salto }, g.node.content),
        ),
      )
    }
    grupo = []
  }
  // Ordenar no cambia el largo, así que las posiciones siguen sirviendo
  state.doc.forEach((node, pos) => {
    if (node.attrs.estilo === 'referencia') grupo.push({ pos, node })
    else if (grupo.length) cerrar()
  })
  if (grupo.length) cerrar()
  if (!tr.docChanged) return false
  dispatch?.(tr)
  return true
}

const quitarVacios: Command = (state, dispatch) => {
  const tr = state.tr
  const sobran: [number, number][] = []
  state.doc.forEach((node, pos, i) => {
    if (esVacio(node) && i > 0 && i < state.doc.childCount - 1) sobran.push([pos, pos + node.nodeSize])
  })
  for (const [a, b] of sobran.reverse()) tr.delete(a, b)
  if (!tr.docChanged) return false
  dispatch?.(tr)
  return true
}
const esVacio = (n: Node) =>
  n.type === esquema.nodes.parrafo && !n.content.size && !n.attrs.guia && !n.attrs.salto && !n.attrs.lista

/** Quita un índice que quedó sin nada que listar, junto con su título. */
const quitarIndice =
  (de: 'tablas' | 'figuras'): Command =>
  (state, dispatch) => {
    let pos = -1
    state.doc.forEach((n, p) => void (n.type === esquema.nodes.indice && n.attrs.de === de && (pos = p)))
    if (pos < 0) return false
    const previo = state.doc.resolve(pos).nodeBefore
    const suyo = previo?.type === esquema.nodes.parrafo && plano(previo.textContent) === plano(INDICES[de])
    const desde = suyo ? pos - previo.nodeSize : pos
    const tr = state.tr.delete(desde, pos + 1)
    // El que sigue ocupa su lugar: si este empezaba una hoja, ahora la empieza el otro
    const sigue = tr.doc.nodeAt(desde)
    if (suyo && previo.attrs.salto && sigue?.type === esquema.nodes.parrafo && !sigue.attrs.salto)
      tr.setNodeAttribute(desde, 'salto', true)
    dispatch?.(tr)
    return true
  }

/** Una cantidad, que no sea un año, una hora ni el día de una fecha. */
const CIFRA =
  /\d\s*(?:%|por ciento|mil\b|millones)|(?<![\d:.,/])(?!(?:19|20)\d\d\b)\d{2,}(?![\d:/]|\s*(?:de (?:ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)|[ap]\. ?m|horas))/i
/** Números citados a mano: “[2]”, “[1, 3]”, “[2]–[4]”. */
function numerosAMano(texto: string, ieee: boolean) {
  const [a, b] = ieee ? ['\\[', '\\]'] : ['\\(', '\\)']
  const uno = `${a}(\\d{1,3}(?:\\s*[-–,]\\s*\\d{1,3})*)${b}`
  const salida: { n: number; pos: number }[] = []
  for (const m of texto.matchAll(new RegExp(`${uno}(?:\\s*[-–]\\s*${uno})?`, 'g')))
    for (const tramo of (m[2] ? `${m[1]}-${m[2]}` : m[1]).split(',')) {
      const [x, z = x] = tramo.split(/[-–]/).map(Number)
      for (let n = x; n <= z && n < x + 60; n++) salida.push({ n, pos: m.index })
    }
  return salida
}

// ---------- Revisión ----------
export function revisar(doc: Node): Revision {
  const ajustes = ajustesDe(doc)
  const { formato } = ajustes
  const bloques: Bloque[] = []
  doc.forEach((node, pos) => {
    if (node.type !== esquema.nodes.parrafo) return
    const texto = node.textContent
    bloques.push({ e: node.attrs.estilo, texto, pos, node, palabras: contar(texto) })
  })
  const puntos: Punto[] = []
  const punto = (p: Punto) => puntos.push(p)
  const escritos = (e: EstiloId) => bloques.filter((b) => b.e === e && b.texto.trim())
  const vacios = bloques.filter((b) => faltaTexto(b.node))

  // Partes del documento, por sus títulos principales
  const partes: Revision['partes'] = []
  for (const b of bloques) {
    if (b.e === 't1' && b.texto.trim()) partes.push({ nombre: b.texto.trim(), palabras: 0, pos: b.pos })
    else if (partes.length && !esTitulo(b.e) && b.e !== 'referencia') partes.at(-1)!.palabras += b.palabras
  }
  const parte = (re: RegExp) => partes.find((p) => re.test(plano(p.nombre)))

  /** Una sección con su título y al menos unas palabras. */
  const seccion = (id: string, nombre: string, re: RegExp, minimo = 1) => {
    const p = parte(re)
    const listo = !!p && p.palabras >= minimo
    punto({
      id,
      estado: listo ? 'bien' : 'falta',
      texto: nombre,
      detalle: listo
        ? `${p.palabras} palabras`
        : p
          ? 'Todavía no tiene texto'
          : `Agrega un título “${nombre}”`,
      pos: p?.pos,
    })
  }

  /** Lo que hay debajo de un título de cualquier nivel, hasta el siguiente de su mismo nivel. */
  const tramo = (re: RegExp) => {
    const i = bloques.findIndex((b) => esTitulo(b.e) && re.test(plano(b.texto)))
    if (i < 0) return
    const hasta = bloques.findIndex(
      (b, j) => j > i && nivelDe(b.e) > 0 && nivelDe(b.e) <= nivelDe(bloques[i].e),
    )
    const suyos = bloques
      .slice(i + 1, hasta < 0 ? undefined : hasta)
      .filter((b) => b.texto.trim() && !esTitulo(b.e))
    return { pos: bloques[i].pos, suyos, palabras: suyos.reduce((s, b) => s + b.palabras, 0) }
  }
  /** Un renglón o párrafo de cierto estilo, con un largo recomendado. */
  const medir = (id: string, e: EstiloId, nombre: string, tope: number, que: string) => {
    const b = escritos(e)[0]
    const largo = b && b.palabras > tope
    punto({
      id,
      estado: !b ? 'falta' : largo ? 'mira' : 'bien',
      texto: nombre,
      detalle: !b ? que : `${b.palabras} palabras${largo ? `. Mejor hasta ${tope}` : ''}`,
      pos: b?.pos ?? bloques.find((x) => x.e === e)?.pos,
    })
  }
  const resumen = (palabras: number, pos: number | undefined, de: number, a: number) =>
    punto({
      id: 'resumen',
      estado: palabras < Math.min(de, 20) ? 'falta' : palabras < de || palabras > a ? 'mira' : 'bien',
      texto: 'Resumen',
      detalle:
        (palabras ? `${palabras === 1 ? '1 palabra' : `${palabras} palabras`}. ` : '') +
        (palabras >= de && palabras <= a
          ? 'Buen largo'
          : de > 20
            ? `Van de ${de} a ${a}`
            : `Hasta ${a} palabras`),
      pos,
    })
  const claves = (de: number, a: number) => {
    const b = bloques.find((x) => /^palabras? claves?/.test(plano(x.texto)))
    const cuantas = b
      ? b.texto
          .replace(/^[^:—–-]*[:—–-]/, '')
          .split(/[,;]/)
          .filter((x) => contar(x)).length
      : 0
    punto({
      id: 'claves',
      estado: !cuantas ? 'falta' : cuantas < de || cuantas > a ? 'mira' : 'bien',
      texto: 'Palabras clave',
      detalle: cuantas >= de && cuantas <= a ? `Hay ${cuantas}` : `Van de ${de} a ${a}, separadas por comas`,
      pos: b?.pos,
    })
  }

  if (/^(apa7|vancouver|tesis)$/.test(formato)) {
    const portada = bloques.filter((b) => b.e === 'portada' || b.e === 'portadaTitulo')
    const faltan = portada.filter((b) => !b.texto.trim())
    if (portada.length)
      punto({
        id: 'portada',
        estado: faltan.length ? 'falta' : 'bien',
        texto: 'Portada',
        detalle: faltan.length
          ? 'Falta: ' +
            faltan
              .map((b) => b.node.attrs.guia || 'un renglón vacío')
              .slice(0, 3)
              .join(', ')
              .toLowerCase()
          : 'Completa',
        pos: (faltan[0] ?? portada[0]).pos,
      })
  }
  if (formato === 'apa7') {
    const margen = ajustes.margenes.every((m) => Math.abs(m - 72) < 0.8)
    const letra = `${ajustes.letra} ${ajustes.tam}`
    const permitida = ['Times New Roman 12', 'Arial 11', 'Calibri 11'].includes(letra)
    const fallas = [
      !margen && 'márgenes de 2,54 cm',
      ajustes.inter !== 2 && 'interlineado doble',
      !permitida && 'Times New Roman 12, Arial 11 o Calibri 11',
      ajustes.numero !== 'arriba-derecha' && 'número de página arriba a la derecha',
    ].filter(Boolean)
    punto({
      id: 'hoja',
      estado: fallas.length ? 'mira' : 'bien',
      texto: 'Márgenes, letra e interlineado',
      detalle: fallas.length ? 'APA pide ' + fallas.join(', ') : `2,54 cm, ${letra}, doble espacio`,
      arreglo: fallas.length
        ? {
            texto: 'Corregir',
            accion: ponerAjustes({
              margenes: [72, 72, 72, 72],
              inter: 2,
              numero: 'arriba-derecha',
              primera: true,
              ...(!permitida && { letra: 'Times New Roman', tam: 12 }),
            }),
          }
        : undefined,
    })
  }
  if (formato === 'ensayo' || formato === 'argumentativo') {
    const t = escritos('titulo')[0]
    punto({
      id: 'titulo',
      estado: t ? 'bien' : 'falta',
      texto: 'Título',
      detalle: t ? undefined : 'Ponle un título',
      pos: t?.pos ?? bloques.find((b) => b.e === 'titulo')?.pos,
    })
    seccion('intro', 'Introducción', /^introduccion/, 20)
    if (formato === 'ensayo') seccion('desarrollo', 'Desarrollo', /^(desarrollo|cuerpo)/, 40)
    else {
      const args = bloques.filter((b) => b.e === 't2' && b.texto.trim())
      punto({
        id: 'argumentos',
        estado: args.length >= 2 ? 'bien' : 'falta',
        texto: 'Al menos dos argumentos',
        detalle: args.length
          ? `Llevas ${args.length}. Cada uno va en un Título 2`
          : 'Escribe cada argumento en un Título 2',
        pos: args[0]?.pos ?? parte(/^argumentos?/)?.pos,
      })
      seccion('contra', 'Contraargumento', /^(contraargumento|refutacion|objecion)/, 15)
    }
    seccion('cierre', 'Conclusión', /^conclusi/, 20)
  }
  if (formato === 'informe') {
    const datos = bloques.filter((b) => b.e === 'dato')
    const faltan = datos.filter((b) => faltaTexto(b.node) || /:\s*$/.test(b.texto))
    if (datos.length)
      punto({
        id: 'datos',
        estado: faltan.length ? 'falta' : 'bien',
        texto: 'Datos del informe',
        detalle: faltan.length
          ? 'Falta: ' + faltan.map((b) => b.texto.replace(/[:\s]+$/, '')).join(', ')
          : 'Completos',
        pos: (faltan[0] ?? datos[0]).pos,
      })
    const r = parte(/^resumen/)
    if (r && r.palabras > 150)
      punto({
        id: 'resumen',
        estado: 'mira',
        texto: 'Resumen',
        detalle: `${r.palabras} palabras. Intenta que no pase de 150`,
        pos: r.pos,
      })
    else seccion('resumen', 'Resumen', /^resumen/, 10)
    seccion('hallazgos', 'Hallazgos', /^(hallazgos|resultados|desarrollo|analisis)/, 20)
    seccion('conclusiones', 'Conclusiones', /^conclusi/, 5)
    seccion('recomendaciones', 'Recomendaciones', /^recomendaci/, 5)
  }
  if (formato === 'ieee') {
    medir('titulo', 'titulo', 'Título', 20, 'Corto y sin abreviaturas')
    medir('autores', 'firma', 'Autores', 60, 'Quiénes lo hicieron y de dónde son')
    // Las palabras clave tienen el mismo estilo que el resumen
    const r = bloques.find((b) => b.e === 'resumen' && !/^palabras? claves?/.test(plano(b.texto)))
    resumen(r ? contar(r.texto.replace(/^\s*resumen\s*[—–:.-]*/i, '')) : 0, r?.pos, 20, 250)
    claves(3, 6)
    seccion('intro', 'Introducción', /^introduccion/, 20)
    seccion('metodo', 'Metodología', /^(metodo|materiales|desarrollo|diseno|procedimiento)/, 20)
    seccion('resultados', 'Resultados', /^(resultados|pruebas|analisis|evaluacion)/, 20)
    seccion('conclusiones', 'Conclusiones', /^conclusi/, 10)
    punto({
      id: 'hoja',
      estado: 'bien',
      texto: 'Una sola columna',
      detalle: 'Sirve para trabajos de curso. Las revistas te dan su plantilla de dos columnas',
    })
  }
  if (formato === 'vancouver') {
    const r = tramo(/^(resumen|abstract)/)
    const suyas = r?.suyos.filter((b) => /^palabras? claves?/.test(plano(b.texto))) ?? []
    resumen((r?.palabras ?? 0) - suyas.reduce((s, b) => s + b.palabras, 0), r?.pos, 20, 250)
    claves(3, 10)
    seccion('intro', 'Introducción', /^introduccion/, 20)
    seccion('metodo', 'Métodos', /^(metodo|materiales?|pacientes)/, 20)
    seccion('resultados', 'Resultados', /^resultados/, 20)
    seccion('discusion', 'Discusión', /(^|\b)discusion/, 20)
    seccion('conclusiones', 'Conclusiones', /^conclusi/, 10)
  }
  if (formato === 'tesis') {
    const r = tramo(/^resumen/)
    const suyas = r?.suyos.filter((b) => /^palabras? claves?/.test(plano(b.texto))) ?? []
    resumen((r?.palabras ?? 0) - suyas.reduce((s, b) => s + b.palabras, 0), r?.pos, 150, 300)
    claves(3, 5)
    const general = tramo(/^objetivo (general|principal)/)
    const pasos = tramo(/^objetivos especificos/)
    const cuantos = pasos?.suyos.length ?? 0
    const sinVerbo =
      general?.suyos[0] && !/^(?:[\d.\s]*)\p{L}+(ar|er|ir)\b/u.test(plano(general.suyos[0].texto))
    punto({
      id: 'objetivos',
      estado: !general?.palabras || cuantos < 2 ? 'falta' : sinVerbo ? 'mira' : 'bien',
      texto: 'Objetivos',
      detalle: !general?.palabras
        ? 'Escribe tu objetivo general'
        : cuantos < 2
          ? 'Agrega al menos dos objetivos específicos'
          : sinVerbo
            ? 'El general empieza con un verbo: determinar, analizar, evaluar'
            : `Uno general y ${cuantos} específicos`,
      pos: (!general?.palabras || sinVerbo ? general : pasos)?.pos ?? general?.pos,
    })
    // Una tesis tiene muchas partes: van en un solo renglón, con las que faltan
    const deben: [string, RegExp][] = [
      ['Introducción', /^introduccion/],
      ['Planteamiento del problema', /^(planteamiento|el problema|problema)/],
      ['Marco teórico', /^(marco teorico|marco referencial|bases teoricas|estado del arte)/],
      ['Metodología', /^(metodo|marco metodologico|materiales)/],
      ['Resultados', /^resultados/],
      ['Discusión', /(^|\b)discusion/],
      ['Conclusiones', /^conclusi/],
      ['Recomendaciones', /(^|\b)recomendaci/],
    ]
    const faltan = deben.filter(([, re]) => (tramo(re)?.palabras ?? 0) < 10)
    const nombres = faltan.map(([n]) => n)
    punto({
      id: 'partes',
      estado: faltan.length ? 'falta' : 'bien',
      texto: 'Partes de la tesis',
      detalle: faltan.length
        ? `Por escribir: ${nombres.slice(0, 3).join(', ')}${nombres.length > 3 ? ` y ${nombres.length - 3} más` : ''}`
        : 'Todas tienen texto',
      pos: faltan.map(([, re]) => tramo(re)?.pos).find((p) => p !== undefined),
    })
    // Con los resultados ya escritos, un índice de tablas o de figuras vacío sobra
    if (faltan.length < 3 && !nombres.includes('Resultados'))
      for (const de of ['tablas', 'figuras'] as const) {
        const singular = de.slice(0, -1)
        let indice = -1
        let hay = false
        doc.forEach((n, pos) => {
          if (n.type === esquema.nodes.indice && n.attrs.de === de) indice = pos
          else if (n.attrs.estilo === 'leyenda' && n.attrs.de === singular && n.content.size) hay = true
        })
        if (indice >= 0 && !hay)
          punto({
            id: 'indice-' + de,
            estado: 'mira',
            texto: `${INDICES[de]} vacío`,
            detalle: `Tu tesis no tiene ${de}`,
            pos: indice,
            arreglo: { texto: 'Quitar', accion: quitarIndice(de) },
          })
      }
  }
  if (esPrensa(formato)) {
    const PIDE: Partial<Record<FormatoId, [string, string, string, number, string]>> = {
      cronica: [
        'Un titular que despierte curiosidad',
        'Dónde y cuándo pasó',
        'Arranque',
        90,
        'Una escena que meta al lector en la historia',
      ],
      entrevista: [
        'La frase más fuerte de tu entrevistado',
        'Quién es y de qué hablaron',
        'Presentación',
        90,
        'Quién es, qué hace y por qué ahora',
      ],
      reportaje: [
        'Tu hallazgo en una línea',
        'Qué investigaste y qué encontraste',
        'Entrada',
        70,
        'Un caso o un dato que muestre el problema',
      ],
    }
    const [titular, bajada, entrada, tope, que] = PIDE[formato] ?? [
      'La noticia en una línea',
      'Lo que el titular no alcanzó a decir',
      'Entrada',
      60,
      'Qué, quién, cuándo, dónde, cómo y por qué',
    ]
    medir('titular', 'titulo', 'Titular', formato === 'entrevista' ? 18 : 14, titular)
    medir('bajada', 'subtitulo', 'Bajada', 35, bajada)
    medir('firma', 'firma', 'Firma y fecha', 25, 'Quién escribe, dónde y cuándo')
    medir('entrada', 'resumen', entrada, tope, que)
    const voces = bloques.filter(
      (b) =>
        !/^(titulo|subtitulo)$/.test(b.e) &&
        (/[“"«][^”"»]{12,}[”"»]/.test(b.texto) || (b.e === 'cita' && b.texto.trim())),
    )
    if (formato === 'entrevista') {
      // Cada pregunta con lo que se contestó hasta la siguiente
      const preguntas: { b: Bloque; respuesta: number }[] = []
      for (const b of bloques)
        if (b.e === 'pregunta') preguntas.push({ b, respuesta: 0 })
        else if (preguntas.length && /^(normal|cita)$/.test(b.e)) preguntas.at(-1)!.respuesta += b.palabras
      const hechas = preguntas.filter((p) => p.b.texto.trim())
      const mudas = hechas.filter((p) => !p.respuesta)
      const larga = hechas.find((p) => p.b.palabras > 35)
      punto({
        id: 'preguntas',
        estado: hechas.length < 3 || mudas.length ? 'falta' : larga ? 'mira' : 'bien',
        texto: 'Preguntas y respuestas',
        detalle: mudas.length
          ? mudas.length === 1
            ? 'Una pregunta no tiene respuesta'
            : `${mudas.length} preguntas no tienen respuesta`
          : hechas.length < 3
            ? 'Escribe al menos tres. Al empezar con ¿ queda como pregunta'
            : larga
              ? `Una pregunta tiene ${larga.b.palabras} palabras. Corta se entiende mejor`
              : `${hechas.length} preguntas con su respuesta`,
        pos: (mudas[0] ?? larga ?? preguntas.find((p) => !p.b.texto.trim()) ?? hechas[0])?.b.pos,
      })
    } else {
      const pide = formato === 'reportaje' ? 2 : 1
      punto({
        id: 'fuentes',
        estado: voces.length >= pide ? 'bien' : 'falta',
        texto:
          formato === 'reportaje'
            ? 'Al menos dos voces'
            : `Una voz en la ${formato === 'cronica' ? 'historia' : 'nota'}`,
        detalle:
          voces.length >= pide
            ? voces.length === 1
              ? 'Hay al menos una declaración'
              : `Hay ${voces.length} declaraciones`
            : voces.length
              ? 'Contrasta con lo que dice otra persona'
              : 'Incluye lo que dijo una fuente, entre comillas',
        pos: voces[0]?.pos,
      })
    }
    if (formato === 'reportaje') {
      const dato = bloques.find((b) => /^(normal|resumen)$/.test(b.e) && CIFRA.test(b.texto))
      punto({
        id: 'dato',
        estado: dato ? 'bien' : 'falta',
        texto: 'Una cifra que lo pruebe',
        detalle: dato
          ? 'Hay al menos una. Di siempre de dónde sale'
          : 'Un porcentaje o una cantidad, con su fuente',
        pos: dato?.pos,
      })
    }
    if (formato === 'reportaje' || formato === 'cronica') {
      const n = escritos('t1')
      const texto = bloques.reduce((s, b) => s + (b.e === 'normal' ? b.palabras : 0), 0)
      if (texto > 400 && n.length < 2)
        punto({
          id: 'intertitulos',
          estado: 'mira',
          texto: 'Faltan intertítulos',
          detalle: 'Dan un respiro cada tres o cuatro párrafos',
          pos: n[0]?.pos,
        })
    }
  }

  // Citas: cada una con su referencia, y al revés
  if (!esPrensa(formato) && formato !== 'libre') {
    const numerada = conNumeros(ajustes.citas)
    const refs = escritos('referencia').map((b) => ({
      ...referenciaDe(b.texto),
      pos: b.pos,
      texto: b.texto,
      ref: b.node.attrs.ref as string | null,
    }))
    const solasPuestas = resumir(doc).citas
    const veces = vecesCitada(doc)
    // Las automáticas ya tienen su referencia: aquí se buscan solo las escritas a mano
    const cuerpo = bloques
      .filter((b) => b.e !== 'referencia')
      .map((b) => ({ pos: b.pos + 1, texto: b.node.textBetween(0, b.node.content.size, '', '\ufffc') }))
    const citas = cuerpo.flatMap((b) => citasDe(b.texto, b.pos))
    // Con números, a la referencia escrita a mano se llega por el lugar que ocupa en la lista
    const aMano = !numerada
      ? []
      : cuerpo.flatMap((b) =>
          numerosAMano(b.texto, ajustes.citas === 'ieee').map((x) => ({ n: x.n, pos: b.pos + x.pos })),
        )
    const pasado = ajustes.citas === 'ieee' ? aMano.find((x) => x.n > refs.length) : undefined
    const sin = numerada ? citas : citas.filter((c) => !refs.some((r) => coincide(c, r)))
    const nombres = [...new Set(sin.map((c) => c.texto))]
    const solas = refs.filter(
      (r, i) =>
        !(r.ref && veces.has(r.ref)) &&
        !(numerada ? aMano.some((x) => x.n === i + 1) : citas.some((c) => coincide(c, r))),
    )
    const total =
      (numerada
        ? aMano.filter(({ n }) => refs[n - 1] && (ajustes.citas === 'ieee' || !refs[n - 1].ref)).length
        : citas.length) + solasPuestas.length
    if (total || refs.length || nombres.length || pasado || /^(apa7|ieee|vancouver|tesis)$/.test(formato)) {
      if (numerada && nombres.length)
        punto({
          id: 'citas',
          estado: 'mira',
          texto:
            nombres.length === 1 ? 'Una cita con autor y año' : `${nombres.length} citas con autor y año`,
          detalle: `En ${NORMAS[ajustes.citas].nombre} va un número: ${nombres[0]}`,
          pos: sin[0].pos,
          arreglo: { texto: 'Cambiar', citar: sin[0].escrita },
        })
      else if (pasado)
        punto({
          id: 'citas',
          estado: 'mira',
          texto: `Falta la referencia ${pasado.n}`,
          detalle: refs.length
            ? `La lista llega hasta la ${refs.length}. Con el botón Citar se numeran solas`
            : 'La lista está vacía. Con el botón Citar se llena sola',
          pos: pasado.pos,
        })
      else if (nombres.length)
        punto({
          id: 'citas',
          estado: 'mira',
          texto: nombres.length === 1 ? 'Una cita sin referencia' : `${nombres.length} citas sin referencia`,
          detalle: `Falta en la lista: ${nombres.slice(0, 3).join('; ')}${nombres.length > 3 ? '…' : ''}`,
          pos: sin[0].pos,
          arreglo: { texto: 'Completar', citar: sin[0].escrita },
        })
      else if (solas.length)
        punto({
          id: 'citas',
          estado: 'mira',
          texto:
            solas.length === 1
              ? 'Una referencia que no citaste'
              : `${solas.length} referencias que no citaste`,
          detalle:
            'En la lista solo va lo que citas: ' +
            solas
              .slice(0, 2)
              .map((r) => r.texto.slice(0, 34).trim() + '…')
              .join('; '),
          pos: solas[0].pos,
        })
      else
        punto({
          id: 'citas',
          estado: total ? 'bien' : 'falta',
          texto: 'Citas y referencias',
          detalle: total
            ? `${total === 1 ? 'La cita tiene' : `Las ${total} citas tienen`} su referencia`
            : 'Al citar una fuente, su referencia se escribe sola',
          pos: refs[0]?.pos ?? bloques.find((b) => b.e === 'referencia')?.pos,
          arreglo: total ? undefined : { texto: 'Citar', citar: undefined },
        })
      // Lo copiado palabra por palabra lleva la página de donde salió
      const tipos = new Map(fuentesDe(doc).map((f) => [f.id, f.tipo]))
      const sinPagina = solasPuestas.find(({ node, pos }) => {
        const items = node.attrs.items as Item[]
        if (items.length !== 1 || items[0].pagina) return false
        if (!/^(libro|articulo|capitulo|tesis|informe)$/.test(tipos.get(items[0].id) ?? '')) return false
        const $p = doc.resolve(pos)
        const antes = $p.parent.textBetween(0, $p.parentOffset, '', '\ufffc').trimEnd()
        return $p.parent.attrs.estilo === 'cita' || (node.attrs.modo === 'parentesis' && /[”"»]$/.test(antes))
      })
      if (sinPagina)
        punto({
          id: 'pagina',
          estado: 'mira',
          texto: 'Una cita textual sin página',
          detalle: `Agrega de qué página salió: ${sinPagina.node.textContent}`,
          pos: sinPagina.pos,
        })
      // En IEEE y Vancouver, la ciudad acompaña a la editorial. Un libro en internet lleva su enlace
      const enTexto = new Set(veces.keys())
      const sinCiudad =
        numerada &&
        fuentesDe(doc).find(
          (f) =>
            enTexto.has(f.id) &&
            /^(libro|capitulo)$/.test(f.tipo) &&
            f.editorial &&
            !f.url &&
            !(f.lugar ?? ''),
        )
      if (sinCiudad)
        punto({
          id: 'ciudad',
          estado: 'mira',
          texto: `Falta la ciudad de un ${FICHAS[sinCiudad.tipo].nombre.toLowerCase()}`,
          detalle: `${NORMAS[ajustes.citas].nombre} la pide: ${sinCiudad.titulo}`,
          arreglo: { texto: 'Completar', ficha: sinCiudad },
        })
      if (!numerada && refs.some((r, i) => i && comparar(refs[i - 1].texto, r.texto) > 0))
        punto({
          id: 'orden',
          estado: 'mira',
          texto: 'Referencias en desorden',
          detalle: 'Van de la A a la Z por apellido',
          pos: refs[0].pos,
          arreglo: { texto: 'Ordenar', accion: ordenarReferencias },
        })
    }
    if (/^(apa7|tesis)$/.test(formato) && !numerada) {
      for (const b of bloques) {
        if (b.e === 'cita' || b.e === 'referencia') continue
        const larga = b.texto.match(/[“"]([^”"]{160,})[”"]/)
        if (larga && contar(larga[1]) >= 40) {
          punto({
            id: 'bloque' + b.pos,
            estado: 'mira',
            texto: 'Una cita de 40 palabras o más',
            detalle: 'Va en su propio párrafo, con el estilo “Cita textual” y sin comillas',
            pos: b.pos,
          })
          break
        }
      }
    }
  }

  // Para todos los formatos
  const tope = esPrensa(formato) ? (formato === 'entrevista' ? 150 : 100) : 220
  const largos = bloques.filter((b) => (b.e === 'normal' || b.e === 'resumen') && b.palabras > tope)
  if (largos.length)
    punto({
      id: 'largo',
      estado: 'mira',
      texto: largos.length === 1 ? 'Un párrafo muy largo' : `${largos.length} párrafos muy largos`,
      detalle: `Tiene ${largos[0].palabras} palabras. Se lee mejor en dos`,
      pos: largos[0].pos,
    })
  let seguidos = 0
  let donde = -1
  doc.forEach((n, pos) => {
    seguidos = esVacio(n) ? seguidos + 1 : 0
    if (seguidos === 2 && donde < 0) donde = pos
  })
  if (donde >= 0)
    punto({
      id: 'vacios',
      estado: 'mira',
      texto: 'Renglones vacíos de más',
      detalle: 'El formato ya pone el espacio',
      pos: donde,
      arreglo: { texto: 'Quitar', accion: quitarVacios },
    })
  let nivel = 0
  for (const b of bloques) {
    const n = b.e === 't1' ? 1 : b.e === 't2' ? 2 : b.e === 't3' ? 3 : 0
    if (!n || !b.texto.trim()) continue
    if (n > nivel + 1) {
      punto({
        id: 'niveles',
        estado: 'mira',
        texto: 'Un título se salta un nivel',
        detalle: `“${b.texto.slice(0, 40)}” es Título ${n} y no tiene un Título ${n - 1} arriba`,
        pos: b.pos,
      })
      break
    }
    nivel = n
  }
  if (vacios.length && formato !== 'libre') {
    const cuerpo = vacios.filter((b) => !/^(portada|portadaTitulo|dato|titulo|subtitulo|firma)$/.test(b.e))
    if (cuerpo.length)
      punto({
        id: 'pistas',
        estado: 'falta',
        texto: cuerpo.length === 1 ? 'Una parte por escribir' : `${cuerpo.length} partes por escribir`,
        detalle: 'Las pistas en gris no salen en tu documento',
        pos: cuerpo[0].pos,
      })
  }
  return { puntos, cuenta: cuentaTotal(doc), partes }
}

// ---------- Palabras a la mano ----------
export type Ayuda = { titulo: string; grupos: [string, string[]][] }
const CONECTORES: Ayuda = {
  titulo: 'Conectores',
  grupos: [
    ['Sumar', ['Además', 'Asimismo', 'Del mismo modo', 'También']],
    ['Contrastar', ['Sin embargo', 'En cambio', 'Por el contrario', 'No obstante']],
    ['Explicar', ['Es decir', 'Por ejemplo', 'En otras palabras']],
    ['Causa y efecto', ['Por lo tanto', 'En consecuencia', 'Debido a', 'Por ello']],
    ['Cerrar', ['En conclusión', 'En resumen', 'Finalmente']],
  ],
}
const VERBOS: Ayuda = {
  titulo: 'Verbos para citar',
  grupos: [
    ['Neutros', ['dijo', 'señaló', 'indicó', 'comentó', 'precisó']],
    ['Con fuerza', ['afirmó', 'aseguró', 'sostuvo', 'enfatizó']],
    ['Con intención', ['advirtió', 'criticó', 'reconoció', 'anunció', 'pidió']],
  ],
}
const OBJETIVOS: Ayuda = {
  titulo: 'Verbos para tus objetivos',
  grupos: [
    ['Conocer', ['identificar', 'describir', 'reconocer', 'explicar']],
    ['Analizar', ['analizar', 'comparar', 'relacionar', 'determinar']],
    ['Valorar', ['evaluar', 'comprobar', 'estimar', 'validar']],
    ['Crear', ['diseñar', 'proponer', 'desarrollar', 'implementar']],
  ],
}
export const ayudasDe = (formato: FormatoId): Ayuda[] =>
  esPrensa(formato)
    ? [VERBOS]
    : formato === 'libre'
      ? []
      : formato === 'tesis'
        ? [OBJETIVOS, CONECTORES]
        : [CONECTORES]
