// La guía que acompaña a cada formato: mira el documento mientras se escribe y dice qué falta.
// Son reglas escritas a mano; no usa internet ni inteligencia artificial.
import type { Node } from 'prosemirror-model'
import type { Command } from 'prosemirror-state'
import { ponerAjustes } from './acciones'
import { comparar, type Item } from './apa'
import { fuentesDe, resumir, vecesCitada, type Rango } from './citas'
import { ajustesDe, esquema } from './esquema'
import { esTitulo, type EstiloId } from './formatos'
import { plano } from './fuentes'
import { faltaTexto } from './marcas'

export type Punto = {
  id: string
  estado: 'bien' | 'falta' | 'mira'
  texto: string
  detalle?: string
  /** Parte del documento a la que se refiere. */
  pos?: number
  arreglo?: { texto: string; accion: Command } | { texto: string; citar: Escrita | undefined }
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

  if (formato === 'apa7') {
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
  if (formato === 'periodistico') {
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
    medir('titular', 'titulo', 'Titular', 14, 'La noticia en una línea')
    medir('bajada', 'subtitulo', 'Bajada', 35, 'Lo que el titular no alcanzó a decir')
    medir('firma', 'firma', 'Firma y fecha', 25, 'Quién escribe, dónde y cuándo')
    medir('entrada', 'resumen', 'Entrada', 60, 'Qué, quién, cuándo, dónde, cómo y por qué')
    const comillas = bloques.find(
      (b) => /[“"«][^”"»]{12,}[”"»]/.test(b.texto) || (b.e === 'cita' && b.texto.trim()),
    )
    punto({
      id: 'fuentes',
      estado: comillas ? 'bien' : 'falta',
      texto: 'Una voz en la nota',
      detalle: comillas ? 'Hay al menos una declaración' : 'Incluye lo que dijo una fuente, entre comillas',
      pos: comillas?.pos,
    })
  }

  // Citas: cada una con su referencia, y al revés
  if (formato !== 'periodistico' && formato !== 'libre') {
    const refs = escritos('referencia').map((b) => ({
      ...referenciaDe(b.texto),
      pos: b.pos,
      texto: b.texto,
      ref: b.node.attrs.ref as string | null,
    }))
    const solasPuestas = resumir(doc).citas
    const veces = vecesCitada(doc)
    // Las automáticas ya tienen su referencia: aquí se buscan solo las escritas a mano
    const citas = bloques
      .filter((b) => b.e !== 'referencia')
      .flatMap((b) => citasDe(b.node.textBetween(0, b.node.content.size, '', '\ufffc'), b.pos + 1))
    const sin = citas.filter((c) => !refs.some((r) => coincide(c, r)))
    const nombres = [...new Set(sin.map((c) => c.texto))]
    const solas = refs.filter((r) => !(r.ref && veces.has(r.ref)) && !citas.some((c) => coincide(c, r)))
    const total = citas.length + solasPuestas.length
    if (total || refs.length || formato === 'apa7') {
      if (nombres.length)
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
      if (refs.some((r, i) => i && comparar(refs[i - 1].texto, r.texto) > 0))
        punto({
          id: 'orden',
          estado: 'mira',
          texto: 'Referencias en desorden',
          detalle: 'Van de la A a la Z por apellido',
          pos: refs[0].pos,
          arreglo: { texto: 'Ordenar', accion: ordenarReferencias },
        })
    }
    if (formato === 'apa7') {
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
  const tope = formato === 'periodistico' ? 100 : 220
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
export const ayudaDe = (formato: string): Ayuda | undefined =>
  formato === 'periodistico' ? VERBOS : formato === 'libre' ? undefined : CONECTORES
