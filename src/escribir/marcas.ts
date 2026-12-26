// Números de listas, títulos, figuras y tablas, y las pistas de lo que falta escribir.
// Se calculan solos: al mover o borrar algo, todo se vuelve a numerar.
import type { Node } from 'prosemirror-model'
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { ajustesDe, esquema, esReferencia, vistaDe, type AtributosParrafo } from './esquema'
import { conNumeros, nivelDe, numerosDe, rotulosDe, type Ajustes, type Numeros } from './formatos'
import { rotuloDe, traeNumero } from './normas'

const VINETAS = ['•', '◦', '▪']
const letras = (n: number) => {
  let s = ''
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s
  return s
}
const ROMANOS: [number, string][] = [
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]
const romano = (n: number) => {
  let s = ''
  for (const [v, r] of ROMANOS) for (; n >= v; n -= v) s += r
  return s
}
/** Título que no se numera aunque el documento lleve números. */
const SIN_NUMERO = /^(referencias( bibliogr[aá]ficas)?|bibliograf[ií]a|índice|indice|anexos?)$/i
/** En IEEE no se numeran los agradecimientos; en una tesis, nada de lo que va antes o después de los capítulos. */
const SUELTOS: Partial<Record<Numeros, RegExp>> = {
  ieee: /^(agradecimientos?|ap[eé]ndices?)$/i,
  tesis:
    /^(dedicatoria|agradecimientos?|resumen|abstract|presentaci[oó]n|introducci[oó]n|conclusi[oó]n(es)?|recomendaci[oó]n(es)?|glosario|ap[eé]ndices?|anexo .*)$/i,
}

export type Marca = {
  texto: string
  clase: 'lista' | 'titulo' | 'leyenda' | 'referencia'
  /** El título de la figura o la tabla empieza en el renglón de abajo. */
  aparte?: boolean
}

/** Numera los párrafos de la hoja en orden, o los de una celda. */
export function numerar(padre: Node, ajustes: Ajustes, enCelda = false): (Marca | undefined)[] {
  const estilo = numerosDe(ajustes.formato)
  const rotulos = rotulosDe(ajustes.formato)
  const conNumero = ajustes.numerar && !enCelda
  const citas = !enCelda && conNumeros(ajustes.citas) ? ajustes.citas : undefined
  let refs = 0
  let suelta = false
  const listas: number[] = []
  const tipos: string[] = []
  const titulos = [0, 0, 0]
  const cuenta = { figura: 0, tabla: 0 }
  const salida: (Marca | undefined)[] = []
  padre.forEach((node) => {
    if (node.type !== esquema.nodes.parrafo) {
      listas.length = tipos.length = 0
      salida.push(undefined)
      return
    }
    const a = node.attrs as AtributosParrafo
    if (a.lista) {
      const n = a.nivel
      listas.length = tipos.length = Math.min(listas.length, n + 1)
      if (tipos[n] !== a.lista) listas[n] = 0
      tipos[n] = a.lista
      listas[n]++
      salida.push({
        clase: 'lista',
        texto:
          a.lista === 'vineta'
            ? VINETAS[n % 3]
            : a.lista === 'letra'
              ? letras(listas[n]) + ')'
              : listas[n] + '.',
      })
      return
    }
    // Un párrafo suelto corta la lista; el siguiente número vuelve a empezar
    listas.length = tipos.length = 0
    const nivel = nivelDe(a.estilo)
    if (nivel && conNumero) {
      const nombre = node.textContent.trim()
      if (nivel === 1) suelta = SIN_NUMERO.test(nombre) || !!SUELTOS[estilo]?.test(nombre)
      // Dentro de una parte sin capítulo, los títulos menores tampoco tienen de qué numerarse
      if (nivel === 1 ? suelta : SIN_NUMERO.test(nombre) || (estilo === 'tesis' && suelta)) {
        salida.push(undefined)
        return
      }
      titulos[nivel - 1]++
      titulos.fill(0, nivel)
      // Si falta el nivel de arriba, se cuenta como el primero: 1.1 y no 0.1
      const n = titulos.slice(0, nivel).map((x) => x || 1)
      const ultimo = n[nivel - 1]
      salida.push({
        clase: 'titulo',
        texto:
          estilo === 'ieee'
            ? [romano(ultimo) + '.', letras(ultimo).toUpperCase() + '.', ultimo + ')'][nivel - 1]
            : estilo === 'tesis' && nivel === 1
              ? `Capítulo ${romano(ultimo)}.`
              : n.join('.') + (nivel === 1 ? '.' : ''),
      })
      return
    }
    if (a.estilo === 'leyenda' && a.de) {
      const n = ++cuenta[a.de]
      const deTabla = a.de === 'tabla'
      salida.push({
        clase: 'leyenda',
        aparte: rotulos === 'apa' || (rotulos === 'ieee' && deTabla),
        texto:
          rotulos === 'ieee'
            ? deTabla
              ? 'TABLA ' + romano(n)
              : 'Fig. ' + n
            : (deTabla ? 'Tabla ' : 'Figura ') + n,
      })
      return
    }
    if (citas && esReferencia(node)) {
      refs++
      salida.push(
        traeNumero(node.textContent) ? undefined : { clase: 'referencia', texto: rotuloDe(citas, refs) },
      )
      return
    }
    salida.push(undefined)
  })
  return salida
}

/** ¿Se ve la pista de este párrafo? Vacío, o con la etiqueta lista para completar (“Para:”, “Palabras clave:”). */
export const faltaTexto = (node: Node) =>
  !!node.attrs.guia &&
  (node.content.size === 0 || (node.childCount === 1 && /[\t\u00a0]$/.test(node.textContent)))

type Estado = { marcas: (Marca | undefined)[]; huella: string; set: DecorationSet; total: number }
export const claveMarcas = new PluginKey<Estado>('marcas')

function calcular(doc: Node, previo?: Estado, mapeado?: DecorationSet): Estado {
  const marcas = numerar(doc, ajustesDe(doc))
  const sets: Decoration[] = []
  const partes: string[] = []
  const anotar = (node: Node, pos: number, m: Marca | undefined, i: number) => {
    const falta = node.type === esquema.nodes.parrafo && faltaTexto(node)
    if (!m && !falta) return
    const attrs: Record<string, string> = {}
    if (m) {
      attrs['data-marca'] = m.texto
      attrs['data-clase'] = m.clase
    }
    if (falta) attrs[node.content.size ? 'data-completar' : 'data-guia'] = node.attrs.guia
    // La pista va justo después del número, también en un renglón centrado
    if (falta && m) attrs['data-lado'] = vistaDe(node.attrs as AtributosParrafo, ajustesDe(doc)).alinear
    partes.push(i + ':' + Object.values(attrs).join('|'))
    sets.push(Decoration.node(pos, pos + node.nodeSize, attrs))
  }
  let i = 0
  doc.forEach((node, pos) => {
    anotar(node, pos, marcas[i], i)
    if (node.type === esquema.nodes.table) {
      const fila = i
      node.descendants((celda, dentro) => {
        if (celda.type !== esquema.nodes.table_cell && celda.type !== esquema.nodes.table_header) return true
        const propias = numerar(celda, ajustesDe(doc), true)
        let k = 0
        celda.forEach((p, off) => {
          anotar(p, pos + 1 + dentro + 1 + off, propias[k], fila * 1000 + dentro + k)
          k++
        })
        return false
      })
    }
    i++
  })
  const huella = doc.childCount + '#' + partes.join(';')
  const total = sets.length
  // Escribir dentro de un párrafo no cambia ningún número: basta con mover lo que ya había. Si se cambió el
  // párrafo entero, su marca se perdió en el camino y hay que volver a ponerla
  if (previo && mapeado && previo.huella === huella && mapeado.find().length === total)
    return { marcas, huella, set: mapeado, total }
  return { marcas, huella, set: DecorationSet.create(doc, sets), total }
}

export const marcas = () =>
  new Plugin<Estado>({
    key: claveMarcas,
    state: {
      init: (_, { doc }) => calcular(doc),
      apply: (tr, previo) =>
        tr.docChanged ? calcular(tr.doc, previo, previo.set.map(tr.mapping, tr.doc)) : previo,
    },
    props: { decorations: (state) => claveMarcas.getState(state)?.set },
  })
