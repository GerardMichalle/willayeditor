// Las fuentes de un trabajo: libros, artículos, páginas, noticias… Aquí se dice qué datos lleva cada una
// y se guardan las que ya usaste, solo en este equipo, para volver a citarlas en otro trabajo.

export type Persona = { apellidos: string; nombres: string }
export type Grupo = { grupo: string; sigla: string }
export type Autor = Persona | Grupo
export const esGrupo = (a: Autor): a is Grupo => 'grupo' in a

export type TipoFuente =
  | 'libro'
  | 'articulo'
  | 'web'
  | 'noticia'
  | 'tesis'
  | 'informe'
  | 'capitulo'
  | 'video'
  | 'ley'
  | 'entrevista'

export type Fuente = {
  id: string
  tipo: TipoFuente
  autores: Autor[]
  /** 2024, 2024-04, 2024-04-18, unas palabras (“en prensa”) o vacía si no tiene. */
  fecha: string
  titulo: string
  /** Lo que la contiene: la revista, el diario, el sitio, el libro del capítulo o la plataforma. */
  en: string
  editores: Autor[]
  edicion: string
  volumen: string
  numero: string
  paginas: string
  /** Editorial, universidad o institución que la publica. */
  editorial: string
  /** Ciudad donde se publicó. IEEE y Vancouver la piden; APA ya no. */
  lugar: string
  /** En una tesis, el grado al que se postula. */
  grado: string
  url: string
  /** Día en que se consultó. APA lo pide en una página sin fecha; IEEE y Vancouver, en todo lo de internet. */
  consulta: string
  /** Los autores no escribieron el libro: lo editaron o coordinaron. */
  coordina: boolean
  /** Sale en la lista aunque no se cite. */
  siempre: boolean
}

type Campo = 'en' | 'editorial' | 'edicion' | 'volumen' | 'numero' | 'paginas' | 'url'
export type Ficha = {
  nombre: string
  /** Cómo se llama su autor en el formulario. */
  autor: string
  titulo: string
  ejemplo: string
  /** Lleva día y mes, no solo el año. */
  dia?: boolean
  editores?: boolean
  /** Lleva la ciudad en IEEE y Vancouver. */
  lugar?: string
  campos: [campo: Campo, nombre: string, ejemplo: string, corto?: boolean][]
  /** Lo que ya viene puesto. */
  inicio?: Partial<Fuente>
  /** No va en la lista de referencias. */
  soloTexto?: boolean
}

const ENLACE = ['url', 'DOI o enlace', 'https://', false] as const
const web = (nombre = 'Enlace'): Ficha['campos'][number] => ['url', nombre, ENLACE[2]]
export const FICHAS: Record<TipoFuente, Ficha> = {
  libro: {
    nombre: 'Libro',
    autor: 'Autor',
    titulo: 'Título del libro',
    ejemplo: 'Cien años de soledad',
    lugar: 'Buenos Aires',
    campos: [
      ['editorial', 'Editorial', 'Sudamericana'],
      ['edicion', 'Edición', 'Desde la 2', true],
      ['volumen', 'Volumen', 'Si tiene', true],
      web('DOI o enlace'),
    ],
  },
  articulo: {
    nombre: 'Artículo de revista',
    autor: 'Autor',
    titulo: 'Título del artículo',
    ejemplo: 'Uso del celular y rendimiento escolar',
    campos: [
      ['en', 'Revista', 'Revista Peruana de Educación'],
      ['volumen', 'Volumen', '12', true],
      ['numero', 'Número', '3', true],
      ['paginas', 'Páginas', '45-60', true],
      web('DOI o enlace'),
    ],
  },
  web: {
    nombre: 'Página web',
    autor: 'Autor',
    titulo: 'Título de la página',
    ejemplo: 'Dengue: datos y cifras',
    dia: true,
    campos: [['en', 'Nombre del sitio', 'Si no es el mismo autor'], web()],
  },
  noticia: {
    nombre: 'Noticia',
    autor: 'Autor',
    titulo: 'Titular',
    ejemplo: 'Vecinos piden más áreas verdes',
    dia: true,
    campos: [['en', 'Diario o medio', 'El Comercio'], web()],
  },
  tesis: {
    nombre: 'Tesis',
    autor: 'Autor',
    titulo: 'Título de la tesis',
    ejemplo: 'Hábitos de lectura en secundaria',
    lugar: 'Lima',
    campos: [
      ['editorial', 'Universidad', 'Universidad Nacional Mayor de San Marcos'],
      ['en', 'Repositorio', 'Si está en internet'],
      web(),
    ],
    inicio: { grado: 'licenciatura' },
  },
  informe: {
    nombre: 'Informe',
    autor: 'Autor',
    titulo: 'Título del informe',
    ejemplo: 'Perú: indicadores de educación',
    lugar: 'Lima',
    campos: [
      ['editorial', 'Quién lo publica', 'Si no es el mismo autor'],
      ['numero', 'Número de informe', 'Si tiene', true],
      web(),
    ],
  },
  capitulo: {
    nombre: 'Capítulo de libro',
    autor: 'Autor del capítulo',
    titulo: 'Título del capítulo',
    ejemplo: 'La lectura en la escuela',
    editores: true,
    lugar: 'Barcelona',
    campos: [
      ['en', 'Título del libro', 'Educar en el siglo XXI'],
      ['paginas', 'Páginas', '15-32', true],
      ['edicion', 'Edición', 'Desde la 2', true],
      ['editorial', 'Editorial', 'Paidós'],
      web('DOI o enlace'),
    ],
  },
  video: {
    nombre: 'Video',
    autor: 'Canal o autor',
    titulo: 'Título del video',
    ejemplo: 'Cómo escribir un ensayo',
    dia: true,
    campos: [['en', 'Plataforma', 'YouTube'], web()],
    inicio: { en: 'YouTube' },
  },
  ley: {
    nombre: 'Ley o norma',
    autor: 'Entidad que la emitió, si te la piden',
    titulo: 'Número y nombre',
    ejemplo: 'Ley N.° 29733, Ley de Protección de Datos Personales',
    dia: true,
    campos: [['en', 'Dónde se publicó', 'Diario Oficial El Peruano'], web()],
    inicio: { en: 'Diario Oficial El Peruano' },
  },
  entrevista: {
    nombre: 'Entrevista o mensaje',
    autor: 'Con quién hablaste',
    titulo: '',
    ejemplo: '',
    dia: true,
    campos: [],
    soloTexto: true,
  },
}
export const TIPOS = Object.keys(FICHAS) as TipoFuente[]
export const GRADOS = ['bachillerato', 'licenciatura', 'segunda especialidad', 'maestría', 'doctorado']

export const nuevoId = () => crypto.randomUUID().slice(0, 8)
export const fuente = (x: Partial<Fuente> & { tipo: TipoFuente }): Fuente => ({
  id: nuevoId(),
  autores: [],
  fecha: '',
  titulo: '',
  en: '',
  editores: [],
  edicion: '',
  volumen: '',
  numero: '',
  paginas: '',
  editorial: '',
  lugar: '',
  grado: '',
  url: '',
  consulta: '',
  coordina: false,
  siempre: false,
  ...FICHAS[x.tipo].inicio,
  ...x,
})
/** Al cambiar de tipo se conserva todo lo escrito y solo se cambia lo que venía puesto de fábrica. */
export function cambiarTipo(f: Fuente, tipo: TipoFuente): Fuente {
  const [viejo, nuevo] = [FICHAS[f.tipo].inicio ?? {}, FICHAS[tipo].inicio ?? {}]
  const x = { ...f, tipo }
  for (const k of Object.keys(viejo) as 'en'[]) if (x[k] === viejo[k]) x[k] = ''
  for (const k of Object.keys(nuevo) as 'en'[]) x[k] ||= nuevo[k]!
  return x
}

/** Sin tildes ni mayúsculas, para comparar y buscar. */
export const plano = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u00a0/g, ' ')
    .toLowerCase()
    .trim()

const hayNombre = (a: Autor) => (esGrupo(a) ? a.grupo : a.apellidos || a.nombres).trim()
/** Quita espacios de más y los autores que quedaron en blanco. */
export function limpiarFuente(f: Fuente): Fuente {
  const texto = (s: string) => s.replace(/\s+/g, ' ').trim()
  const autor = (a: Autor): Autor =>
    esGrupo(a)
      ? { grupo: texto(a.grupo).replace(/\.$/, ''), sigla: texto(a.sigla) }
      : { apellidos: texto(a.apellidos || a.nombres), nombres: a.apellidos ? texto(a.nombres) : '' }
  const x = { ...f } as Record<string, unknown>
  for (const [k, v] of Object.entries(f)) if (typeof v === 'string' && k !== 'id') x[k] = texto(v)
  x.autores = f.autores.filter(hayNombre).map(autor)
  x.editores = f.editores.filter(hayNombre).map(autor)
  x.titulo = texto(f.titulo).replace(/([^.])\.$/, '$1')
  return x as Fuente
}
/** Lo que falta para poder citarla. */
export function faltaEn(f: Fuente): string {
  const x = limpiarFuente(f)
  if (FICHAS[f.tipo].soloTexto)
    return !x.autores.length ? 'Escribe con quién hablaste' : !x.fecha ? 'Escribe la fecha' : ''
  return x.titulo ? '' : f.tipo === 'ley' ? 'Escribe el número y nombre de la norma' : 'Escribe el título'
}

/** ¿Hablan de la misma obra? */
export function misma(a: Fuente, b: Fuente) {
  if (a.id === b.id) return true
  if (a.url && plano(a.url).replace(/\/$/, '') === plano(b.url).replace(/\/$/, '')) return true
  const t = plano(a.titulo)
  return !!t && t === plano(b.titulo) && a.fecha.slice(0, 4) === b.fecha.slice(0, 4) && a.tipo === b.tipo
}
export const coincideCon = (f: Fuente, busca: string) => {
  const todo = plano(
    [
      ...f.autores.map((a) => (esGrupo(a) ? a.grupo + ' ' + a.sigla : a.nombres + ' ' + a.apellidos)),
      f.fecha,
      f.titulo,
      f.en,
      f.editorial,
    ].join(' '),
  )
  return plano(busca)
    .split(/[\s,()]+/)
    .every((p) => todo.includes(p))
}

// ---------- Mis fuentes ----------
const LLAVE = 'willay-fuentes'
const TOPE = 200
/** Las que usaste en otros trabajos. No salen de este equipo. */
export function misFuentes(): Fuente[] {
  try {
    const x = JSON.parse(localStorage.getItem(LLAVE) || '[]')
    return Array.isArray(x) ? x.filter((f) => f?.id && FICHAS[f.tipo as TipoFuente]).map(fuente) : []
  } catch {
    return []
  }
}
const guardar = (lista: Fuente[]) => {
  try {
    localStorage.setItem(LLAVE, JSON.stringify(lista.slice(0, TOPE)))
  } catch {
    // Sin espacio o en modo privado: el documento igual conserva las suyas
  }
}
export const recordarFuentes = (nuevas: Fuente[]) =>
  guardar([
    ...nuevas.map((f) => ({ ...f, siempre: false })),
    ...misFuentes().filter((v) => !nuevas.some((n) => misma(n, v))),
  ])
export const olvidarFuente = (id: string) => guardar(misFuentes().filter((f) => f.id !== id))
