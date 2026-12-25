// Reglas de cada formato: papel, márgenes, letra y apariencia de cada parte del documento.
// Todas las medidas están en puntos (72 puntos = 2,54 cm).
import { EXTRAS } from '../letras'

export type Alinear = 'left' | 'center' | 'right' | 'justify'
export type EstiloId =
  | 'normal'
  | 'titulo'
  | 'subtitulo'
  | 'firma'
  | 't1'
  | 't2'
  | 't3'
  | 'cita'
  | 'destacado'
  | 'resumen'
  | 'referencia'
  | 'leyenda'
  | 'nota'
  | 'portadaTitulo'
  | 'portada'
  | 'dato'

export type Estilo = {
  nombre: string
  alinear: Alinear
  letra?: string
  /** Puntos que se suman al tamaño de letra del documento. */
  mas: number
  negrita: boolean
  cursiva: boolean
  color?: string
  /** Interlineado propio; sin definir, el del documento. */
  inter?: number
  antes: number
  /** Espacio de antes contado en renglones, como lo pide APA en la portada. */
  antesLineas?: number
  despues: number
  /** Sangría de la primera línea; negativa para la sangría francesa. */
  primera: number
  izq: number
  der: number
  /** Va siempre con lo que sigue: un título no se queda solo al final de la hoja. */
  junto: boolean
  /** Estilo del párrafo que nace al presionar Enter. */
  sigue: EstiloId
}

export type FormatoId = 'libre' | 'apa7' | 'ensayo' | 'argumentativo' | 'informe' | 'periodistico'
export type PapelId = 'a4' | 'carta' | 'oficio'
/** Dónde va el número de página. */
export type Numero = 'no' | 'arriba-derecha' | 'abajo-centro' | 'abajo-derecha'
export type Margenes = [arriba: number, derecha: number, abajo: number, izquierda: number]

/** Ajustes de todo el documento. Se guardan con él y se pueden deshacer. */
export type Ajustes = {
  formato: FormatoId
  papel: PapelId
  horizontal: boolean
  margenes: Margenes
  letra: string
  tam: number
  inter: number
  numero: Numero
  /** ¿La primera hoja lleva número y encabezado? */
  primera: boolean
  encabezado: string
  pie: string
  /** Numerar los títulos: 1, 1.1, 1.1.1 */
  numerar: boolean
}

/** Un bloque de la plantilla: estilo, texto y, si está vacío, la pista de lo que va ahí. */
export type Pieza = { e: EstiloId; t?: string; guia?: string; salto?: boolean; lista?: 'vineta' | 'numero' }

export type Formato = {
  id: FormatoId
  nombre: string
  detalle: string
  ajustes: Ajustes
  estilos: Partial<Record<EstiloId, Partial<Estilo>>>
  /** Estilos que se ofrecen en el menú, en orden. */
  menu: EstiloId[]
  plantilla: Pieza[]
}

export const CM = 72 / 2.54
export const LETRAS = ['Times New Roman', 'Arial', 'Calibri', 'Courier New'] as const
/** Alto natural de un renglón en cada letra, en proporción a su tamaño. Es el que usa Word. */
export const NATURAL: Record<string, number> = {
  'Times New Roman': 1.149,
  Arial: 1.149,
  Calibri: 1.2207,
  'Courier New': 1.1328,
  ...Object.fromEntries(EXTRAS.map((e) => [e.nombre, e.alto])),
}
export const PAPELES: Record<PapelId, { nombre: string; medida: string; w: number; h: number }> = {
  a4: { nombre: 'A4', medida: '21 × 29,7 cm', w: 595.28, h: 841.89 },
  carta: { nombre: 'Carta', medida: '21,6 × 27,9 cm', w: 612, h: 792 },
  oficio: { nombre: 'Oficio', medida: '21,6 × 35,6 cm', w: 612, h: 1008 },
}
export const medidas = (a: Ajustes) => {
  const { w, h } = PAPELES[a.papel]
  return a.horizontal ? { w: h, h: w } : { w, h }
}

/** Del borde de la hoja al encabezado o al pie: 1,25 cm, o menos si el margen es angosto y tocaría el texto. */
export const alBorde = (a: Ajustes, lado: 0 | 2) => {
  const alto = a.tam * 1.15 * (lado === 2 && !pieEnUno(a) ? 2 : 1)
  return Math.max(9, Math.min(35.4, a.margenes[lado] - alto - 6))
}
/** ¿Entran el pie y el número en un mismo renglón? */
export const pieEnUno = (a: Ajustes) =>
  a.numero !== 'abajo-centro' ||
  a.pie.length * a.tam * (a.letra === 'Courier New' ? 0.6 : 0.52) <
    (medidas(a).w - a.margenes[1] - a.margenes[3]) / 2 - 20

const SANGRIA = 1.27 * CM
const estilo = (nombre: string, x: Partial<Estilo> = {}): Estilo => ({
  nombre,
  alinear: 'left',
  mas: 0,
  negrita: false,
  cursiva: false,
  antes: 0,
  despues: 0,
  primera: 0,
  izq: 0,
  der: 0,
  junto: false,
  sigue: 'normal',
  ...x,
})

/** Punto de partida de todos los formatos. */
const BASE: Record<EstiloId, Estilo> = {
  normal: estilo('Párrafo', { despues: 8 }),
  titulo: estilo('Título del documento', { mas: 9, negrita: true, despues: 10, junto: true, inter: 1.1 }),
  subtitulo: estilo('Subtítulo', { mas: 2, color: '#55575c', despues: 14 }),
  firma: estilo('Autor', { color: '#55575c', despues: 12 }),
  t1: estilo('Título 1', { mas: 5, negrita: true, antes: 14, despues: 6, junto: true, inter: 1.15 }),
  t2: estilo('Título 2', { mas: 2, negrita: true, antes: 12, despues: 4, junto: true, inter: 1.15 }),
  t3: estilo('Título 3', { negrita: true, cursiva: true, antes: 10, despues: 4, junto: true, inter: 1.15 }),
  cita: estilo('Cita textual', { izq: SANGRIA, der: SANGRIA, cursiva: true, despues: 8, sigue: 'normal' }),
  destacado: estilo('Frase destacada', {
    alinear: 'center',
    mas: 4,
    cursiva: true,
    antes: 10,
    despues: 14,
    izq: SANGRIA,
    der: SANGRIA,
    inter: 1.25,
  }),
  resumen: estilo('Resumen', { despues: 8 }),
  referencia: estilo('Referencia', { izq: SANGRIA, primera: -SANGRIA, despues: 6, sigue: 'referencia' }),
  leyenda: estilo('Leyenda', { mas: -1, color: '#55575c', antes: 4, despues: 12 }),
  nota: estilo('Nota', { mas: -1, color: '#55575c', despues: 12 }),
  portadaTitulo: estilo('Título de portada', {
    alinear: 'center',
    mas: 7,
    negrita: true,
    antesLineas: 7,
    despues: 28,
    sigue: 'portada',
  }),
  portada: estilo('Texto de portada', { alinear: 'center', despues: 6, sigue: 'portada' }),
  dato: estilo('Dato', { izq: 3 * CM, primera: -3 * CM, despues: 4, sigue: 'dato' }),
}

const AJUSTES: Ajustes = {
  formato: 'libre',
  papel: 'a4',
  horizontal: false,
  margenes: [72, 72, 72, 72],
  letra: 'Arial',
  tam: 11,
  inter: 1.15,
  numero: 'no',
  primera: true,
  encabezado: '',
  pie: '',
  numerar: false,
}

/** Texto corrido de universidad: justificado, a espacio y medio y con sangría en cada párrafo. */
const ACADEMICO: Formato['estilos'] = {
  normal: { alinear: 'justify', primera: SANGRIA, despues: 6 },
  titulo: { alinear: 'center', mas: 2, despues: 6, inter: 1.5 },
  firma: { alinear: 'center', color: undefined, despues: 14 },
  t1: { mas: 1, antes: 12, despues: 6, inter: 1.5 },
  t2: { mas: 0, antes: 10, despues: 4, inter: 1.5 },
  t3: { antes: 8, despues: 4, inter: 1.5 },
  cita: { alinear: 'justify', der: 0, cursiva: false },
  leyenda: { color: undefined },
  nota: { color: undefined },
}

export const FORMATOS: Record<FormatoId, Formato> = {
  libre: {
    id: 'libre',
    nombre: 'Hoja en blanco',
    detalle: 'Escribe a tu manera, sin reglas',
    ajustes: AJUSTES,
    estilos: {},
    menu: ['normal', 'titulo', 'subtitulo', 't1', 't2', 't3', 'cita', 'destacado', 'nota'],
    plantilla: [{ e: 'normal', guia: 'Empieza a escribir' }],
  },
  apa7: {
    id: 'apa7',
    nombre: 'APA 7',
    detalle: 'Trabajo de universidad con portada y referencias',
    ajustes: {
      ...AJUSTES,
      formato: 'apa7',
      letra: 'Times New Roman',
      tam: 12,
      inter: 2,
      numero: 'arriba-derecha',
    },
    estilos: {
      normal: { primera: SANGRIA, despues: 0 },
      titulo: { alinear: 'center', mas: 0, despues: 0, inter: undefined },
      subtitulo: { alinear: 'center', mas: 0, color: undefined, despues: 0 },
      firma: { alinear: 'center', color: undefined, despues: 0 },
      t1: { alinear: 'center', mas: 0, antes: 0, despues: 0, inter: undefined },
      t2: { mas: 0, antes: 0, despues: 0, inter: undefined },
      t3: { antes: 0, despues: 0, inter: undefined },
      cita: { der: 0, cursiva: false, despues: 0 },
      resumen: { despues: 0 },
      referencia: { despues: 0 },
      leyenda: { mas: 0, color: undefined, cursiva: true, antes: 0, despues: 0, junto: true },
      nota: { mas: 0, color: undefined, despues: 0 },
      portadaTitulo: { mas: 0, antesLineas: 3, despues: 27.6 },
      portada: { despues: 0 },
    },
    menu: ['normal', 't1', 't2', 't3', 'cita', 'resumen', 'referencia', 'nota', 'portadaTitulo', 'portada'],
    plantilla: [
      { e: 'portadaTitulo', guia: 'Título de tu trabajo' },
      { e: 'portada', guia: 'Tu nombre y apellidos' },
      { e: 'portada', guia: 'Facultad o carrera, Universidad' },
      { e: 'portada', guia: 'Código y nombre del curso' },
      { e: 'portada', guia: 'Nombre del docente' },
      { e: 'portada', guia: 'Fecha de entrega' },
      { e: 't1', guia: 'Título de tu trabajo, otra vez', salto: true },
      { e: 'normal', guia: 'Escribe la introducción. En APA no lleva la palabra “Introducción”' },
      { e: 't1', guia: 'Primer tema' },
      { e: 'normal', guia: 'Desarrolla el tema y cita así: (Apellido, 2024)' },
      { e: 't1', t: 'Conclusiones' },
      { e: 'normal', guia: 'Cierra con lo más importante' },
      { e: 't1', t: 'Referencias', salto: true },
      { e: 'referencia', guia: 'Apellido, A. (2024). Título del libro. Editorial.' },
    ],
  },
  ensayo: {
    id: 'ensayo',
    nombre: 'Ensayo',
    detalle: 'Introducción, desarrollo y conclusión',
    ajustes: {
      ...AJUSTES,
      formato: 'ensayo',
      letra: 'Times New Roman',
      tam: 12,
      inter: 1.5,
      numero: 'abajo-centro',
    },
    estilos: ACADEMICO,
    menu: ['normal', 'titulo', 'firma', 't1', 't2', 't3', 'cita', 'destacado', 'referencia', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'Título de tu ensayo' },
      { e: 'firma', guia: 'Tu nombre y apellidos' },
      { e: 't1', t: 'Introducción' },
      { e: 'normal', guia: 'Presenta el tema y termina con la idea que vas a defender' },
      { e: 't1', t: 'Desarrollo' },
      { e: 'normal', guia: 'Una idea por párrafo, con un ejemplo o un dato que la sostenga' },
      { e: 't1', t: 'Conclusión' },
      { e: 'normal', guia: 'Retoma tu idea principal y cierra con tu reflexión' },
      { e: 't1', t: 'Referencias' },
      { e: 'referencia', guia: 'Apellido, A. (2024). Título del libro. Editorial.' },
    ],
  },
  argumentativo: {
    id: 'argumentativo',
    nombre: 'Texto argumentativo',
    detalle: 'Tesis, argumentos, contraargumento y cierre',
    ajustes: {
      ...AJUSTES,
      formato: 'argumentativo',
      letra: 'Arial',
      tam: 11,
      inter: 1.5,
      numero: 'abajo-centro',
    },
    estilos: ACADEMICO,
    menu: ['normal', 'titulo', 'firma', 't1', 't2', 't3', 'cita', 'destacado', 'referencia', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'Título que diga tu postura' },
      { e: 'firma', guia: 'Tu nombre y apellidos' },
      { e: 't1', t: 'Introducción' },
      { e: 'normal', guia: 'Presenta el problema y escribe tu tesis: lo que vas a defender' },
      { e: 't1', t: 'Argumentos' },
      { e: 't2', guia: 'Primer argumento' },
      { e: 'normal', guia: 'Explica la razón y pruébala con un dato, un ejemplo o una fuente' },
      { e: 't2', guia: 'Segundo argumento' },
      { e: 'normal', guia: 'Otra razón distinta que también sostenga tu tesis' },
      { e: 't1', t: 'Contraargumento' },
      { e: 'normal', guia: 'Di qué opinaría alguien que no está de acuerdo y respóndele' },
      { e: 't1', t: 'Conclusión' },
      { e: 'normal', guia: 'Vuelve a tu tesis con la fuerza de lo que ya probaste' },
    ],
  },
  informe: {
    id: 'informe',
    nombre: 'Informe',
    detalle: 'Datos, hallazgos y recomendaciones numeradas',
    ajustes: { ...AJUSTES, formato: 'informe', inter: 1.15, numero: 'abajo-derecha', numerar: true },
    estilos: {
      normal: { alinear: 'justify' },
      titulo: { mas: 7, despues: 14 },
      t1: { mas: 2, antes: 14, despues: 6 },
      t2: { mas: 0, antes: 10, despues: 4 },
      cita: { alinear: 'justify' },
    },
    menu: ['normal', 'titulo', 'dato', 't1', 't2', 't3', 'cita', 'destacado', 'referencia', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'Informe sobre…' },
      { e: 'dato', t: 'Para:\t', guia: 'A quién va dirigido' },
      { e: 'dato', t: 'De:\t', guia: 'Quién lo escribe' },
      { e: 'dato', t: 'Asunto:\t', guia: 'De qué trata' },
      { e: 'dato', t: 'Fecha:\t', guia: 'Día de entrega' },
      { e: 't1', t: 'Resumen' },
      { e: 'normal', guia: 'Lo más importante en pocas líneas, para quien no tiene tiempo' },
      { e: 't1', t: 'Antecedentes' },
      { e: 'normal', guia: 'Qué pasó antes y por qué se hace este informe' },
      { e: 't1', t: 'Hallazgos' },
      { e: 'normal', guia: 'Lo que encontraste, con datos, fechas y nombres' },
      { e: 't1', t: 'Conclusiones' },
      { e: 'normal', lista: 'vineta', guia: 'Una conclusión por punto' },
      { e: 't1', t: 'Recomendaciones' },
      { e: 'normal', lista: 'vineta', guia: 'Qué se debe hacer y quién se encarga' },
    ],
  },
  periodistico: {
    id: 'periodistico',
    nombre: 'Nota periodística',
    detalle: 'Titular, bajada, entrada y cuerpo',
    ajustes: { ...AJUSTES, formato: 'periodistico', inter: 1.4, numero: 'abajo-centro', primera: false },
    estilos: {
      titulo: { nombre: 'Titular', letra: 'Times New Roman', mas: 15, despues: 8, inter: 1.05 },
      subtitulo: { nombre: 'Bajada', mas: 2, despues: 12, inter: 1.3 },
      firma: { nombre: 'Firma y fecha', mas: -1, despues: 14 },
      resumen: { nombre: 'Entrada', negrita: true, despues: 10 },
      t1: { nombre: 'Intertítulo', mas: 2, antes: 10, despues: 4 },
      destacado: { nombre: 'Cita destacada', letra: 'Times New Roman', mas: 5 },
      cita: { nombre: 'Declaración' },
      normal: { despues: 9 },
    },
    menu: ['normal', 'titulo', 'subtitulo', 'firma', 'resumen', 't1', 'cita', 'destacado', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'El titular: la noticia en una línea' },
      { e: 'subtitulo', guia: 'La bajada: lo que el titular no alcanzó a decir' },
      { e: 'firma', guia: 'Tu nombre, ciudad y fecha' },
      { e: 'resumen', guia: 'La entrada: qué pasó, quién, cuándo, dónde, cómo y por qué' },
      { e: 'normal', guia: 'Sigue con lo más importante y deja los detalles para el final' },
      { e: 'destacado', guia: '“La mejor frase de tu entrevista”' },
      { e: 'normal', guia: 'Contexto, antecedentes y otras fuentes' },
    ],
  },
}
export const ORDEN: FormatoId[] = ['libre', 'apa7', 'ensayo', 'argumentativo', 'informe', 'periodistico']

export function estiloDe(formato: FormatoId, id: EstiloId): Estilo {
  const base = BASE[id] ?? BASE.normal
  return { ...base, ...FORMATOS[formato]?.estilos[id] }
}
export const esTitulo = (e: string) => e === 't1' || e === 't2' || e === 't3'
export const nivelDe = (e: string) => (e === 't1' ? 1 : e === 't2' ? 2 : e === 't3' ? 3 : 0)
