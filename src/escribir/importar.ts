// Trae los datos de una fuente sin tener que escribirlos: de un DOI, un ISBN, un enlace, un archivo de
// Zotero o Mendeley, o de una referencia ya hecha. Solo consulta internet cuando la persona lo pide, y lo
// único que envía es ese número o ese título.
import { DOI, enlace, iniciales } from './apa'
import { esGrupo, fuente, limpiarFuente, plano, type Autor, type Fuente, type TipoFuente } from './fuentes'

export type Hallazgo = { fuentes: Fuente[]; aviso?: string }
export type Clase = 'doi' | 'isbn' | 'enlace' | 'archivo' | 'referencia' | 'titulo'

// ---------- Nombres ----------
const DE_PILA =
  /^(ana|angel|antonio|alberto|alejandro|carlos|cesar|daniel|del|eduardo|elena|enrique|felipe|fernando|francisco|isabel|javier|jesus|jose|juan|julio|luis|luisa|manuel|marco|maria|mario|martin|miguel|pablo|pedro|rafael|ramon|raul|ricardo|roberto|rosa|victor)$/
const cuidar = (s: string) =>
  // “GARCÍA MÁRQUEZ” llega así de muchos catálogos
  s.length > 3 && s === s.toLocaleUpperCase('es')
    ? s.toLocaleLowerCase('es').replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('es'))
    : s
export function leerNombre(s: string): Autor {
  s = s.replace(/\s+/g, ' ').trim()
  const [a, n] = s.split(/,\s*/)
  if (n) return { apellidos: cuidar(a), nombres: cuidar(n) }
  const p = s.split(' ')
  if (p.length < 2) return { apellidos: cuidar(s), nombres: '' }
  // Desde “von” o “de la” ya es apellido
  const nexo = p.findIndex((w, i) => i > 0 && /^(de|del|von|van|da|di)$/.test(w))
  const espanol = /[ñáéíóú]|(ez|az|iz)\b/i.test(s)
  const corte =
    nexo > 0 && nexo < p.length - 1
      ? nexo
      : p.length === 3 && espanol && !DE_PILA.test(plano(p[1])) && !/^\p{Lu}\.?$/u.test(p[1])
        ? 1
        : p.length > 3 && espanol
          ? p.length - 2
          : p.length - 1
  return { apellidos: cuidar(p.slice(corte).join(' ')), nombres: cuidar(p.slice(0, corte).join(' ')) }
}
const grupo = (g: string): Autor => ({ grupo: g, sigla: '' })
export const INSTITUCION =
  /\b(universidad|university|ministerio|instituto|institute|organizaci[oó]n|organization|asociaci[oó]n|association|congreso|municipalidad|gobierno|fundaci[oó]n|foundation|banco|bank|comisi[oó]n|defensor[ií]a|superintendencia|centro|center|council|consejo|colegio|unesco|unicef|onu|oms|cepal|inei|project)\b/i

/** Quita las etiquetas y los códigos que traen algunos títulos. */
const limpio = (s: unknown) => {
  const t = Array.isArray(s) ? s[0] : s
  if (!t) return ''
  const d = new DOMParser().parseFromString(String(t), 'text/html')
  return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}
const fecha = (y?: unknown, m?: unknown, d?: unknown) =>
  !y
    ? ''
    : [String(y), m && String(m).padStart(2, '0'), m && d && String(d).padStart(2, '0')]
        .filter(Boolean)
        .join('-')

/** La ciudad solo se guarda en lo que tiene editorial: los artículos y las páginas no la llevan. */
const ciudad = (tipo: TipoFuente, s = '') =>
  /^(libro|capitulo|tesis|informe)$/.test(tipo)
    ? s.replace(/^\[|\]$/g, '').replace(/^(s\.\s?l\.?|place of publication not identified)$/i, '')
    : ''

// ---------- Qué pegaron ----------
export function isbnDe(s: string) {
  const n = s
    .replace(/^isbn(-1[03])?:?/i, '')
    .replace(/[\s-]/g, '')
    .toUpperCase()
  if (/^97[89]\d{10}$/.test(n))
    return [...n].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10 ? '' : n
  if (/^\d{9}[\dX]$/.test(n))
    return [...n].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 ? '' : n
  return ''
}
const ANIO = '(?:1[4-9]|20)\\d{2}'
export function claseDe(s: string): Clase {
  s = s.trim()
  if (/^\s*@\w+\s*\{/m.test(s) || /^TY {2}- /m.test(s)) return 'archivo'
  if (isbnDe(s)) return 'isbn'
  if (/arxiv\.org\/(abs|pdf)\/\d/i.test(s)) return 'doi'
  if (!/\s/.test(s.replace(/^doi:\s*/i, '')) && DOI.test(s)) return 'doi'
  if (/^(https?:\/\/|www\.)\S+$/i.test(s)) return 'enlace'
  if (s.length > 24 && new RegExp(`\\((${ANIO}|s\\.\\s?f\\.)`).test(s)) return 'referencia'
  return 'titulo'
}

// ---------- Consultas ----------
async function traer(url: string): Promise<unknown> {
  let r: Response
  try {
    r = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  } catch {
    throw Error(
      navigator.onLine
        ? 'El catálogo no responde. Inténtalo en un momento'
        : 'Necesitas internet para buscarla',
    )
  }
  if (r.status === 404) return
  if (!r.ok) throw Error('El catálogo no responde. Inténtalo en un momento')
  return r.json()
}

type Nombre = { family?: string; given?: string; literal?: string; name?: string }
type Csl = Record<string, unknown> & { author?: Nombre[]; editor?: Nombre[] }
const TIPO_CSL: Record<string, TipoFuente> = {
  book: 'libro',
  monograph: 'libro',
  'edited-book': 'libro',
  'reference-book': 'libro',
  'book-chapter': 'capitulo',
  chapter: 'capitulo',
  'book-section': 'capitulo',
  'proceedings-article': 'capitulo',
  'paper-conference': 'capitulo',
  dissertation: 'tesis',
  thesis: 'tesis',
  report: 'informe',
  dataset: 'web',
  software: 'web',
  webpage: 'web',
}
export function deCsl(x: Csl): Fuente {
  const personas = (l: Nombre[] = []) =>
    l.map((a) =>
      a.family
        ? { apellidos: cuidar(limpio(a.family)), nombres: cuidar(limpio(a.given)) }
        : grupo(limpio(a.literal ?? a.name)),
    )
  const tipo = TIPO_CSL[String(x.type)] ?? 'articulo'
  const cuando = (x.issued ?? x.published ?? x.created) as { 'date-parts'?: unknown[][] } | undefined
  const [y, m, d] = cuando?.['date-parts']?.[0] ?? []
  const titulo = limpio(x.title)
  // Algunas revistas mandan como subtítulo el encabezado de sus hojas, todo en mayúsculas
  const gritado = (s: string) => /\p{Lu}{2}/u.test(s) && s === s.toUpperCase()
  const sub = gritado(limpio(x.subtitle)) && !gritado(titulo) ? '' : limpio(x.subtitle)
  const suNumero = limpio(x['article-number'])
  const autores = personas(x.author)
  const editores = personas(x.editor)
  return limpiarFuente(
    fuente({
      tipo,
      autores: autores.length || tipo !== 'libro' ? autores : editores,
      coordina: tipo === 'libro' && !autores.length && editores.length > 0,
      editores: tipo === 'capitulo' ? editores : [],
      fecha: tipo === 'web' ? fecha(y, m, d) : fecha(y),
      titulo: sub && !plano(titulo).includes(plano(sub)) ? `${titulo}: ${sub}` : titulo,
      en: limpio(x['container-title']) || (tipo === 'web' ? limpio(x.publisher) : ''),
      editorial: /^(articulo|web)$/.test(tipo) ? '' : limpio(x.publisher),
      lugar: ciudad(tipo, limpio(x['publisher-place'])),
      volumen: limpio(x.volume),
      numero: tipo === 'articulo' ? limpio(x.issue) : '',
      // Y otras, “n/a” cuando el artículo tiene número en vez de páginas
      paginas:
        limpio(x.page).replace(/^n\/a(\s*[-–]\s*n\/a)?$/i, '') ||
        (/^\d+$/.test(suNumero) ? 'Artículo ' + suNumero : suNumero),
      url: x.DOI ? enlace(String(x.DOI).toLowerCase()) : String(x.URL ?? ''),
    }),
  )
}
async function porDoi(s: string): Promise<Fuente | undefined> {
  const arxiv = s.match(/arxiv\.org\/(?:abs|pdf)\/([\w.\-/]+?)(?:v\d+)?(?:\.pdf)?$/i)
  const doi = arxiv ? '10.48550/arXiv.' + arxiv[1] : s.match(DOI)![0].replace(/[.,;)]+$/, '')
  const id = doi.split('/').map(encodeURIComponent).join('/')
  const x =
    (!arxiv &&
      (await traer(
        `https://api.crossref.org/works/${id}/transform/application/vnd.citationstyles.csl+json`,
      ))) ||
    (await traer(`https://api.datacite.org/application/vnd.citationstyles.csl+json/${id}`))
  return x ? deCsl({ DOI: doi, ...(x as Csl) }) : undefined
}
async function porIsbn(isbn: string): Promise<Fuente | undefined> {
  const llave = 'ISBN:' + isbn
  const r = (await traer(
    `https://openlibrary.org/api/books?bibkeys=${llave}&format=json&jscmd=data`,
  )) as Record<string, Record<string, unknown>>
  const x = r?.[llave]
  if (!x) return
  const lista = (k: string) => ((x[k] as { name: string }[]) ?? []).map((a) => limpio(a.name))
  return limpiarFuente(
    fuente({
      tipo: 'libro',
      titulo: [x.title, x.subtitle].filter(Boolean).map(limpio).join(': '),
      autores: lista('authors').map((n) => (INSTITUCION.test(n) ? grupo(n) : leerNombre(n))),
      editorial: lista('publishers')[0] ?? '',
      lugar: ciudad('libro', lista('publish_places')[0]),
      fecha: String(x.publish_date ?? '').match(new RegExp(ANIO))?.[0] ?? '',
    }),
  )
}

const DIARIOS: Record<string, string> = {
  'elcomercio.pe': 'El Comercio',
  'rpp.pe': 'RPP',
  'larepublica.pe': 'La República',
  'gestion.pe': 'Gestión',
  'peru21.pe': 'Perú21',
  'andina.pe': 'Andina',
  'elperuano.pe': 'El Peruano',
  'correo.pe': 'Correo',
  'diariocorreo.pe': 'Correo',
  'ojo-publico.com': 'OjoPúblico',
  'idl-reporteros.pe': 'IDL-Reporteros',
  'exitosanoticias.pe': 'Exitosa',
  'infobae.com': 'Infobae',
  'elpais.com': 'El País',
  'bbc.com': 'BBC News',
  'nytimes.com': 'The New York Times',
  'cnnespanol.cnn.com': 'CNN en Español',
  'elmundo.es': 'El Mundo',
}
async function porEnlace(s: string): Promise<Hallazgo> {
  const url = enlace(s.trim())
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return { fuentes: [], aviso: 'Ese enlace no está completo' }
  }
  const sitio = u.hostname.replace(/^(www|m)\./, '')
  if (/^(youtube\.com|youtu\.be)$/.test(sitio)) {
    const x = (await traer('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url)).catch(
      () => undefined,
    )) as { title?: string; author_name?: string } | undefined
    const canal = limpio(x?.author_name)
    return {
      fuentes: [
        fuente({ tipo: 'video', url, titulo: limpio(x?.title), autores: canal ? [grupo(canal)] : [] }),
      ],
      aviso: x ? 'Falta la fecha: está debajo del video' : 'Completa los datos del video',
    }
  }
  const diario = Object.entries(DIARIOS).find(([d]) => sitio === d || sitio.endsWith('.' + d))
  if (diario && !/^busquedas\.|^diariooficial\./.test(sitio))
    return {
      fuentes: [fuente({ tipo: 'noticia', en: diario[1], url })],
      aviso: 'Copia el titular, el autor y la fecha',
    }
  const tipo: TipoFuente = /^(vimeo\.com|tiktok\.com)$/.test(sitio)
    ? 'video'
    : /repositorio|tesis|cybertesis|renati/.test(sitio)
      ? 'tesis'
      : /(busquedas|diariooficial)\.elperuano\.pe|spij\.minjus/.test(u.hostname)
        ? 'ley'
        : 'web'
  const f = fuente({ tipo, url })
  if (sitio === 'vimeo.com') f.en = 'Vimeo'
  if (sitio === 'tiktok.com') f.en = 'TikTok'
  return { fuentes: [f], aviso: 'Copia de la página el título, el autor y la fecha' }
}

/** Busca por título o autor en dos catálogos abiertos: artículos en Crossref y libros en Open Library. */
export async function buscarEnLinea(q: string): Promise<Fuente[]> {
  const t = encodeURIComponent(q.trim().slice(0, 200))
  const [a, b] = await Promise.allSettled([
    traer(
      `https://api.crossref.org/works?query.bibliographic=${t}&rows=5&select=DOI,type,title,subtitle,author,editor,issued,container-title,volume,issue,page,publisher`,
    ),
    traer(
      `https://openlibrary.org/search.json?q=${t}&limit=4&fields=title,subtitle,author_name,first_publish_year,publisher`,
    ),
  ])
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason
  const articulos =
    a.status === 'fulfilled'
      ? ((a.value as { message?: { items?: Csl[] } })?.message?.items ?? []).map(deCsl)
      : []
  const libros =
    b.status === 'fulfilled'
      ? ((b.value as { docs?: Record<string, unknown>[] })?.docs ?? []).map((x) =>
          limpiarFuente(
            fuente({
              tipo: 'libro',
              titulo: [x.title, x.subtitle].filter(Boolean).map(limpio).join(': '),
              autores: ((x.author_name as string[]) ?? []).slice(0, 20).map(leerNombre),
              fecha: String(x.first_publish_year ?? ''),
              // De un clásico hay cientos de editoriales: la elige quien tiene el libro en la mano
              editorial: ((x.publisher as string[]) ?? []).length === 1 ? (x.publisher as string[])[0] : '',
            }),
          ),
        )
      : []
  // Primero lo que de verdad contiene las palabras buscadas
  const palabras = plano(q)
    .split(/\s+/)
    .filter((p) => p.length > 2)
  const puntos = (f: Fuente) => {
    const todo = plano(f.titulo + ' ' + f.autores.map((x) => (esGrupo(x) ? x.grupo : x.apellidos)).join(' '))
    return palabras.filter((p) => todo.includes(p)).length / (palabras.length || 1)
  }
  return [...libros, ...articulos]
    .filter((f) => f.titulo && puntos(f) >= 0.5)
    .sort((x, z) => puntos(z) - puntos(x))
    .slice(0, 7)
}

export async function reconocer(s: string): Promise<Hallazgo> {
  switch (claseDe(s)) {
    case 'archivo':
      return { fuentes: /^TY {2}- /m.test(s) ? leerRis(s) : leerBibtex(s) }
    case 'doi': {
      const f = await porDoi(s)
      return f ? { fuentes: [f] } : { fuentes: [], aviso: 'Ese DOI no existe. Revisa que esté completo' }
    }
    case 'isbn': {
      const f = await porIsbn(isbnDe(s))
      return f
        ? { fuentes: [f] }
        : {
            fuentes: [fuente({ tipo: 'libro' })],
            aviso: 'Ese libro no está en el catálogo. Completa sus datos',
          }
    }
    case 'enlace':
      return porEnlace(s)
    case 'referencia': {
      const f = leerReferencia(s)
      return f
        ? { fuentes: [f] }
        : { fuentes: [], aviso: 'No se pudo leer esa referencia. Complétala a mano' }
    }
    default:
      return { fuentes: await buscarEnLinea(s) }
  }
}

// ---------- Archivos de Zotero, Mendeley y Google Académico ----------
const TILDES: Record<string, string> = {
  '`': '\u0300',
  "'": '\u0301',
  '^': '\u0302',
  '~': '\u0303',
  '"': '\u0308',
  c: '\u0327',
}
const latex = (s: string) =>
  s
    .replace(/\\(['`^~"]|c(?=[\s{]))\s*\{?\\?([a-zA-Zı])\}?/g, (_, t, l) =>
      ((l === 'ı' ? 'i' : l) + TILDES[t]).normalize('NFC'),
    )
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/---?/g, '–')
    .replace(/~/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
export function leerBibtex(s: string): Fuente[] {
  const salida: Fuente[] = []
  for (const m of s.matchAll(/@(\w+)\s*\{\s*[^,{}]*,/g)) {
    const datos: Record<string, string> = {}
    let i = m.index + m[0].length
    for (;;) {
      const campo = /\s*,?\s*([\w-]+)\s*=\s*/y
      campo.lastIndex = i
      const c = campo.exec(s)
      if (!c) break
      i = campo.lastIndex
      let valor = ''
      if (s[i] === '{') {
        let hondo = 0
        const inicio = i
        do {
          if (s[i] === '\\') i++
          else if (s[i] === '{') hondo++
          else if (s[i] === '}') hondo--
          i++
        } while (hondo && i < s.length)
        valor = s.slice(inicio + 1, i - 1)
      } else if (s[i] === '"') {
        const inicio = ++i
        while (i < s.length && (s[i] !== '"' || s[i - 1] === '\\')) i++
        valor = s.slice(inicio, i++)
      } else {
        const suelto = s.slice(i).match(/^[^,}\s]+/)?.[0] ?? ''
        valor = suelto
        i += suelto.length
      }
      datos[c[1].toLowerCase()] = valor
    }
    const x = (k: string) => latex(datos[k] ?? '')
    const personas = (k: string): Autor[] =>
      (datos[k] ?? '')
        .split(/\s+and\s+/i)
        .filter((n) => n.trim() && !/^others$/i.test(n.trim()))
        .map((n) => (/^\s*\{.*\}\s*$/s.test(n) ? grupo(latex(n)) : leerNombre(latex(n))))
    const que = m[1].toLowerCase()
    if (/^(comment|string|preamble)$/.test(que)) continue
    const tipo: TipoFuente =
      que === 'article'
        ? 'articulo'
        : /^(book|booklet)$/.test(que)
          ? 'libro'
          : /^(in|conference)/.test(que)
            ? 'capitulo'
            : /thesis$/.test(que)
              ? 'tesis'
              : /report|manual/.test(que)
                ? 'informe'
                : /^(online|electronic|misc|webpage)$/.test(que)
                  ? 'web'
                  : 'libro'
    const [y, mes, d] = (x('date') || x('year')).split('-')
    salida.push(
      limpiarFuente(
        fuente({
          tipo,
          titulo: x('title'),
          autores: personas(datos.author ? 'author' : 'editor'),
          coordina: tipo === 'libro' && !datos.author && !!datos.editor,
          editores: tipo === 'capitulo' ? personas('editor') : [],
          fecha: tipo === 'web' ? fecha(y, mes, d) : (y ?? ''),
          en:
            x('journaltitle') || x('journal') || x('booktitle') || (tipo === 'web' ? x('organization') : ''),
          editorial: x('publisher') || x('school') || x('institution') || '',
          lugar: ciudad(tipo, x('address') || x('location')),
          ...(tipo === 'tesis' && {
            grado: /phd|doctor/i.test(que + x('type'))
              ? 'doctorado'
              : /master|maestr/i.test(que + x('type'))
                ? 'maestría'
                : 'licenciatura',
          }),
          volumen: x('volume'),
          numero: x('number') || x('issue'),
          paginas: x('pages').replace(/–/g, '-'),
          edicion: x('edition'),
          url: datos.doi ? enlace(x('doi')) : (datos.url ?? '').replace(/[{}\\]/g, '').trim(),
        }),
      ),
    )
  }
  return salida.filter((f) => f.titulo)
}
export function leerRis(s: string): Fuente[] {
  const TIPOS: Record<string, TipoFuente> = {
    JOUR: 'articulo',
    JFULL: 'articulo',
    BOOK: 'libro',
    EBOOK: 'libro',
    EDBOOK: 'libro',
    CHAP: 'capitulo',
    ECHAP: 'capitulo',
    CONF: 'capitulo',
    CPAPER: 'capitulo',
    THES: 'tesis',
    RPRT: 'informe',
    GOVDOC: 'informe',
    NEWS: 'noticia',
    MGZN: 'noticia',
    VIDEO: 'video',
    MPCT: 'video',
    ELEC: 'web',
    BLOG: 'web',
    STAT: 'ley',
    LEGAL: 'ley',
  }
  return s.split(/^ER {2}-.*$/m).flatMap((bloque) => {
    const d: Record<string, string[]> = {}
    for (const m of bloque.matchAll(/^([A-Z][A-Z\d]) {2}- ?(.*)$/gm)) (d[m[1]] ??= []).push(m[2].trim())
    if (!d.TY) return []
    const x = (...k: string[]) => k.map((q) => d[q]?.[0]).find(Boolean) ?? ''
    const persona = (n: string) =>
      n.includes(',') ? leerNombre(n) : INSTITUCION.test(n) ? grupo(n) : leerNombre(n)
    const tipo = TIPOS[d.TY[0]] ?? 'articulo'
    const [y, m, dia] = x('DA', 'PY', 'Y1').split(/[/-]/)
    const paginas = [x('SP'), x('EP')].filter(Boolean).join('-')
    return [
      limpiarFuente(
        fuente({
          tipo,
          titulo: x('TI', 'T1', 'CT', 'BT'),
          autores: [...(d.AU ?? d.A1 ?? [])].map(persona),
          editores: tipo === 'capitulo' ? [...(d.A2 ?? d.ED ?? [])].map(persona) : [],
          fecha: /^(web|noticia|video|ley)$/.test(tipo) ? fecha(y, m, dia) : (y ?? ''),
          en: x('JO', 'JF', 'T2', 'BT', 'JA'),
          editorial: x('PB'),
          lugar: ciudad(tipo, x('CY', 'PP')),
          volumen: x('VL'),
          numero: x('IS'),
          paginas: paginas || x('SE'),
          edicion: x('ET'),
          url: x('DO') ? enlace(x('DO')) : x('UR', 'L2'),
        }),
      ),
    ].filter((f) => f.titulo)
  })
}

// ---------- Una referencia ya escrita ----------
const MESES =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')
export function leerAutores(s: string): Autor[] | undefined {
  s = s
    .replace(/\u00a0/g, ' ')
    .replace(/[.\s]+$/, '.')
    .trim()
  if (!s || s === '.') return []
  // Sin “Apellido, N.” es una institución
  if (!/,\s*\p{Lu}[\p{Ll}]{0,2}\./u.test(s)) return [grupo(s.replace(/\.$/, ''))]
  const lista: Autor[] = []
  let resto = s.replace(/,?\s*…\s*/g, ', ').replace(/,?\s+(?:&|y|e)\s+(?=\p{Lu})/gu, ', ')
  const uno = /^(\p{L}[^,]*),\s*((?:\p{Lu}\p{Ll}{0,2}\.-?\s*|(?:de|del|la)\s+)+)(?:,\s*|$)/u
  while (resto) {
    const m = resto.match(uno)
    if (!m) return
    lista.push({ apellidos: m[1].trim(), nombres: m[2].trim() })
    resto = resto.slice(m[0].length)
  }
  return lista
}
/** Lee una referencia en APA. Devuelve lo que entendió; la persona lo revisa antes de guardarla. */
export function leerReferencia(texto: string): Fuente | undefined {
  let s = texto
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const url = s.match(/(?:https?:\/\/|doi:\s*)\S+$/i)?.[0] ?? ''
  if (url) s = s.slice(0, -url.length).trim()
  const visto = s.match(
    /\s*(?:Recuperado|Consultado|Disponible)\s*(?:el\s+(\d{1,2}) de (\p{L}+) de (\d{4}),?)?\s*(?:de|en)?:?\s*$/u,
  )
  if (visto) s = s.slice(0, visto.index).trim()
  const m = s.match(
    new RegExp(
      `^(.*?)\\s*\\((${ANIO}|s\\.\\s?f\\.|en prensa)(?:-?[a-z](?![a-z]))?(?:,\\s*([^)]*))?\\)\\.?\\s*(.*)$`,
      'u',
    ),
  )
  if (!m) return
  let [, antes, anio, dia, resto] = m
  const edita = /\s*\((?:Eds?|Coords?|Comps?)\.\)\.?$/i
  const coordina = edita.test(antes)
  antes = antes.replace(edita, '')
  const f = fuente({
    tipo: 'libro',
    coordina,
    url: url && enlace(url.replace(/^doi:\s*/i, '')),
    fecha: /^\d/.test(anio) ? anio : anio === 'en prensa' ? anio : '',
  })
  if (visto?.[1]) f.consulta = fecha(visto[3], MESES.indexOf(plano(visto[2])) + 1, visto[1])
  const mes = MESES.findIndex((x) => dia && plano(dia).includes(x)) + 1
  if (mes) f.fecha = fecha(anio, mes, dia.match(/\d{1,2}/)?.[0])
  const autores = leerAutores(antes)
  if (!autores) return
  // Sin autor, el título va delante de la fecha
  const primero = resto.match(/^(.+?[.?!])(?:\s+|$)(?=[\p{Lu}\d¿¡“"[]|$)/u)?.[1] ?? resto
  const solo = autores.length === 1 && esGrupo(autores[0]) ? autores[0].grupo : ''
  if (/^(ley|decreto|resoluci[oó]n|ordenanza|constituci[oó]n)\b/i.test(solo)) {
    return limpiarFuente({ ...f, tipo: 'ley', titulo: solo, en: resto.replace(/\.$/, '') })
  }
  f.autores = autores
  const corchete = resto.match(/^(.*?)\s*\[([^\]]+)\]\.?\s*(.*)$/)
  if (corchete) {
    const [, t, que, cola] = corchete
    f.titulo = t
    if (/tesis|trabajo|disertaci/i.test(que)) {
      const [grado, ...uni] = que.split(/,\s*/)
      const publicada = !/no publicad/i.test(grado)
      f.tipo = 'tesis'
      f.grado =
        grado
          .replace(/^tesis\s+(de\s+|doctoral)?/i, (_, d) => (/doctoral/i.test(d) ? 'doctorado' : ''))
          .replace(/\s*no publicad[oa]/i, '') || 'licenciatura'
      f.editorial = publicada ? uni.join(', ') : cola.replace(/\.$/, '')
      f.en = publicada ? cola.replace(/\.$/, '') : ''
    } else if (/v[ií]deo/i.test(que)) {
      f.tipo = 'video'
      f.en = cola.replace(/\.$/, '')
    } else return
    return limpiarFuente(f)
  }
  const capitulo = resto.match(
    /^(.+?[.?!])\s+En\s+(?:(.+?)\s+\((?:Eds?|Coords?|Comps?)\.\),\s*)?(.+?)(?:\s*\(([^)]*pp?\.[^)]*)\))?\.\s*(.*?)\.?$/u,
  )
  if (capitulo && /pp?\./.test(resto)) {
    const [, t, quienes = '', libro, datos = '', editorial] = capitulo
    f.tipo = 'capitulo'
    f.titulo = t
    f.en = libro
    f.editorial = editorial
    f.paginas = datos.match(/pp?\.\s*([\d-–]+)/)?.[1].replace('–', '-') ?? ''
    f.edicion = datos.match(/(\d+)[.ªa°\s]*ed/)?.[1] ?? ''
    f.editores = quienes
      .split(/,\s*(?:&|y)?\s*|\s+(?:&|y|e)\s+/)
      .filter(Boolean)
      .map((n) => {
        const p = n.match(/^((?:\p{Lu}\.-?\s*)+)(.+)$/u)
        return p ? { apellidos: p[2], nombres: p[1].trim() } : leerNombre(n)
      })
    return limpiarFuente(f)
  }
  f.titulo = primero
  const cola = resto.slice(primero.length).trim()
  const revista = cola.match(
    /^(.+?),\s*(\d+)\s*(?:\(([^)]+)\))?(?:,\s*((?:Art[ií]culo |Article )?[\w\d]+(?:\s*[-–]\s*[\w\d]+)?))?\.?$/,
  )
  if (revista) {
    f.tipo = 'articulo'
    f.en = revista[1]
    f.volumen = revista[2]
    f.numero = revista[3] ?? ''
    f.paginas = (revista[4] ?? '').replace(/\s*–\s*/, '-').replace(/^Art\S+ (?=[a-z])/i, '')
    return limpiarFuente(f)
  }
  const fin = cola.replace(/\.$/, '')
  if (mes || (url && !fin && !/doi\.org/.test(url)) || visto) {
    f.tipo = Object.values(DIARIOS).includes(fin) ? 'noticia' : 'web'
    f.en = fin
    return limpiarFuente(f)
  }
  const numero = f.titulo.match(/\s*\((?:Informe|Documento|Serie)[^)]*\)\.?$/i)
  if (numero) {
    f.tipo = 'informe'
    f.titulo = f.titulo.slice(0, numero.index)
    f.numero = numero[0].replace(/^[\s(]+|[).]+$/g, '').replace(/^Informe\s+(?:N[.°\s]*)?(?=\d+$)/i, '')
    f.editorial = fin
    return limpiarFuente(f)
  }
  const datos = f.titulo.match(/\s*\(([^)]*(?:ed\.|Vol\.)[^)]*)\)\.?$/i)
  if (datos) {
    f.titulo = f.titulo.slice(0, datos.index)
    f.edicion = datos[1].match(/(\d+)[.ªa°\s]*ed/)?.[1] ?? ''
    f.volumen = datos[1].match(/Vol\.\s*(\w+)/i)?.[1] ?? ''
  }
  f.editorial = fin
  return limpiarFuente(f)
}
/** Nombre que se muestra al buscar, con las iniciales a la vista. */
export const quienes = (f: Fuente) =>
  f.autores
    .slice(0, 3)
    .map((a) => (esGrupo(a) ? a.grupo : `${iniciales(a.nombres)} ${a.apellidos}`.trim()))
    .join(', ') + (f.autores.length > 3 ? '…' : '')
