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
  | 'pregunta'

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

export type FormatoId =
  | 'libre'
  | 'apa7'
  | 'ieee'
  | 'vancouver'
  | 'tesis'
  | 'ensayo'
  | 'argumentativo'
  | 'informe'
  | 'periodistico'
  | 'cronica'
  | 'entrevista'
  | 'reportaje'
/** Cómo se escriben las citas y la lista de referencias. */
export type Norma = 'apa' | 'ieee' | 'vancouver'
/** Las citas llevan el número que la fuente tiene en la lista. */
export const conNumeros = (norma: Norma) => norma !== 'apa'
/**
 * Dónde va el título de una figura o una tabla. `apa`: arriba, con el número en su propio renglón. `ieee`:
 * debajo de la figura y encima de la tabla, centrado. `abajo`: igual, en un solo renglón y al estilo de cada formato.
 */
export type Rotulos = 'abajo' | 'apa' | 'ieee'
/** Cómo se numeran los títulos: 1, 1.1 · I, A, 1) · Capítulo I, 1.1 */
export type Numeros = 'decimal' | 'ieee' | 'tesis'
export type IndiceDe = 'titulos' | 'tablas' | 'figuras'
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
  citas: Norma
}

/** Un bloque de la plantilla: estilo, texto y, si está vacío, la pista de lo que va ahí. */
export type Pieza = {
  e: EstiloId
  t?: string
  guia?: string
  salto?: boolean
  lista?: 'vineta' | 'numero'
  alinear?: Alinear
  antes?: number
  /** Un índice en lugar de un párrafo. */
  indice?: IndiceDe
}

export type Formato = {
  id: FormatoId
  nombre: string
  detalle: string
  ajustes: Ajustes
  estilos: Partial<Record<EstiloId, Partial<Estilo>>>
  /** Estilos que se ofrecen en el menú, en orden. */
  menu: EstiloId[]
  plantilla: Pieza[]
  rotulos?: Rotulos
  numeros?: Numeros
}

export const CM = 72 / 2.54
export const LETRAS = ['Times New Roman', 'Arial', 'Calibri', 'Courier New'] as const
/** Alto natural de un renglón en cada letra, en proporción a su tamaño. Es el que usa Word. */
export const NATURAL: Record<string, number> = {
  'Times New Roman': 1.1499,
  Arial: 1.1499,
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
  pregunta: estilo('Pregunta', { negrita: true, antes: 8, despues: 3, junto: true }),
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
  citas: 'apa',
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

/** Lo que comparten la nota, la crónica, la entrevista y el reportaje. */
const PRENSA: Formato['estilos'] = {
  titulo: { nombre: 'Titular', letra: 'Times New Roman', mas: 15, despues: 8, inter: 1.05 },
  subtitulo: { nombre: 'Bajada', mas: 2, despues: 12, inter: 1.3 },
  firma: { nombre: 'Firma y fecha', mas: -1, despues: 14 },
  resumen: { nombre: 'Entrada', negrita: true, despues: 10 },
  t1: { nombre: 'Intertítulo', mas: 2, antes: 10, despues: 4 },
  destacado: { nombre: 'Cita destacada', letra: 'Times New Roman', mas: 5 },
  cita: { nombre: 'Declaración' },
  normal: { despues: 9 },
}
const AJUSTES_PRENSA: Ajustes = { ...AJUSTES, inter: 1.4, numero: 'abajo-centro', primera: false }
const FIRMA: Pieza = { e: 'firma', guia: 'Tu nombre, ciudad y fecha' }

/** El espacio que no se parte dice que el renglón todavía espera algo: “Palabras clave: …”. */
const ESPERA = '\u00a0'
const LISTA_SOLA: Pieza = { e: 'referencia', guia: 'Aquí aparecen solas las fuentes que cites' }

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
    rotulos: 'apa',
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
      { e: 'normal', guia: 'Desarrolla el tema y cita tus fuentes con el botón Citar' },
      { e: 't1', t: 'Conclusiones' },
      { e: 'normal', guia: 'Cierra con lo más importante' },
      { e: 't1', t: 'Referencias', salto: true },
      LISTA_SOLA,
    ],
  },
  ieee: {
    id: 'ieee',
    nombre: 'IEEE',
    detalle: 'Trabajo de ingeniería con citas [1]',
    ajustes: {
      ...AJUSTES,
      formato: 'ieee',
      letra: 'Times New Roman',
      tam: 12,
      inter: 1.5,
      numero: 'arriba-derecha',
      numerar: true,
      citas: 'ieee',
    },
    estilos: {
      ...ACADEMICO,
      titulo: { alinear: 'center', mas: 8, negrita: false, despues: 10, inter: 1.15 },
      firma: { alinear: 'center', color: undefined, despues: 4, inter: 1.15 },
      resumen: { alinear: 'justify', mas: -1, negrita: true, despues: 8, inter: 1.15 },
      t1: { alinear: 'center', mas: 0, antes: 14, despues: 6, inter: 1.15 },
      t2: { mas: 0, negrita: false, cursiva: true, antes: 10, despues: 4, inter: 1.15 },
      t3: { negrita: false, cursiva: true, antes: 8, despues: 4, inter: 1.15 },
      referencia: { mas: -1, alinear: 'justify', despues: 4, inter: 1.15 },
      leyenda: { alinear: 'center', mas: -2, color: undefined, inter: 1.15 },
      nota: { alinear: 'center', mas: -2, color: undefined, inter: 1.15 },
    },
    rotulos: 'ieee',
    numeros: 'ieee',
    menu: ['normal', 'titulo', 'firma', 'resumen', 't1', 't2', 't3', 'cita', 'referencia', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'Título de tu trabajo' },
      { e: 'firma', guia: 'Nombres y apellidos de los autores' },
      { e: 'firma', guia: 'Carrera, Universidad, ciudad y correo' },
      {
        e: 'resumen',
        t: 'Resumen—' + ESPERA,
        guia: 'El problema, lo que hiciste y lo que encontraste',
        antes: 14,
      },
      { e: 'resumen', t: 'Palabras clave—' + ESPERA, guia: 'de tres a seis, separadas por comas' },
      { e: 't1', t: 'Introducción' },
      { e: 'normal', guia: 'El problema, lo que ya se sabe y qué vas a lograr. Cita con el botón Citar' },
      { e: 't1', t: 'Metodología' },
      { e: 'normal', guia: 'Cómo lo hiciste: equipos, datos, diseño y pruebas' },
      { e: 't1', t: 'Resultados' },
      { e: 'normal', guia: 'Lo que obtuviste, con sus figuras y tablas' },
      { e: 't1', t: 'Conclusiones' },
      { e: 'normal', guia: 'Qué lograste, qué límites tiene y qué sigue' },
      { e: 't1', t: 'Referencias' },
      LISTA_SOLA,
    ],
  },
  vancouver: {
    id: 'vancouver',
    nombre: 'Vancouver',
    detalle: 'Trabajo de salud con citas (1)',
    ajustes: {
      ...AJUSTES,
      formato: 'vancouver',
      letra: 'Times New Roman',
      tam: 12,
      inter: 1.5,
      numero: 'abajo-derecha',
      primera: false,
      citas: 'vancouver',
    },
    estilos: { ...ACADEMICO, portadaTitulo: { mas: 4 } },
    menu: ['normal', 't1', 't2', 't3', 'cita', 'referencia', 'nota', 'portadaTitulo', 'portada'],
    plantilla: [
      { e: 'portadaTitulo', guia: 'Título de tu trabajo' },
      { e: 'portada', guia: 'Nombres y apellidos de los autores' },
      { e: 'portada', guia: 'Facultad y Universidad' },
      { e: 'portada', guia: 'Curso' },
      { e: 'portada', guia: 'Nombre del docente' },
      { e: 'portada', guia: 'Ciudad y fecha' },
      { e: 't1', t: 'Resumen', salto: true },
      { e: 'normal', guia: 'Objetivo, métodos, resultados y conclusiones, hasta 250 palabras' },
      { e: 'normal', t: 'Palabras clave:' + ESPERA, guia: 'de tres a cinco, si puedes de los DeCS' },
      { e: 't1', t: 'Introducción' },
      { e: 'normal', guia: 'El problema de salud, lo que se sabe y tu objetivo' },
      { e: 't1', t: 'Métodos' },
      { e: 'normal', guia: 'Diseño, población, instrumentos, análisis y permisos éticos' },
      { e: 't1', t: 'Resultados' },
      { e: 'normal', guia: 'Lo que encontraste, sin opinar todavía' },
      { e: 't1', t: 'Discusión' },
      { e: 'normal', guia: 'Qué significa, con qué estudios coincide y qué límites tiene' },
      { e: 't1', t: 'Conclusiones' },
      { e: 'normal', guia: 'La respuesta a tu objetivo' },
      { e: 't1', t: 'Referencias bibliográficas', salto: true },
      LISTA_SOLA,
    ],
  },
  tesis: {
    id: 'tesis',
    nombre: 'Tesis',
    detalle: 'Portada, índices, capítulos y anexos',
    ajustes: {
      ...AJUSTES,
      formato: 'tesis',
      margenes: [72, 72, 72, 3 * CM],
      letra: 'Times New Roman',
      tam: 12,
      inter: 1.5,
      numero: 'abajo-centro',
      primera: false,
      numerar: true,
    },
    estilos: {
      ...ACADEMICO,
      titulo: { alinear: 'center', mas: 2, antes: 14, despues: 12, inter: 1.5 },
      t1: { nombre: 'Capítulo o parte', alinear: 'center', mas: 2, antes: 14, despues: 12, inter: 1.5 },
      t2: { mas: 0, antes: 10, despues: 4, inter: 1.5 },
      leyenda: { mas: 0, color: undefined, cursiva: true, antes: 6, despues: 4, junto: true },
      nota: { mas: -1, color: undefined, despues: 12 },
      portadaTitulo: { mas: 4, antesLineas: 2, despues: 36, inter: 1.3 },
      portada: { despues: 8, inter: 1.3 },
    },
    rotulos: 'apa',
    numeros: 'tesis',
    menu: ['normal', 't1', 't2', 't3', 'cita', 'referencia', 'nota', 'titulo', 'portadaTitulo', 'portada'],
    plantilla: [
      { e: 'portada', guia: 'Nombre de tu universidad' },
      { e: 'portada', guia: 'Facultad' },
      { e: 'portada', guia: 'Escuela profesional' },
      { e: 'portadaTitulo', guia: 'Título de tu tesis' },
      { e: 'portada', guia: 'Tesis para optar el título profesional de…' },
      { e: 'portada', guia: 'Autor: tus nombres y apellidos', antes: 36 },
      { e: 'portada', guia: 'Asesor: su grado, nombres y apellidos' },
      { e: 'portada', guia: 'Ciudad, Perú', antes: 60 },
      { e: 'portada', guia: 'Año' },
      { e: 't1', t: 'Dedicatoria', salto: true },
      { e: 'normal', guia: 'A quién le dedicas tu tesis' },
      { e: 't1', t: 'Agradecimientos', salto: true },
      { e: 'normal', guia: 'A quienes te ayudaron: tu asesor, tu familia, las instituciones' },
      { e: 'titulo', t: 'Índice', guia: 'Índice', salto: true },
      { e: 'normal', indice: 'titulos' },
      { e: 'titulo', t: 'Índice de tablas', guia: 'Índice de tablas', salto: true },
      { e: 'normal', indice: 'tablas' },
      { e: 'titulo', t: 'Índice de figuras', guia: 'Índice de figuras' },
      { e: 'normal', indice: 'figuras' },
      { e: 't1', t: 'Resumen', salto: true },
      {
        e: 'normal',
        guia: 'De 150 a 300 palabras: el problema, el método, lo que encontraste y qué concluyes',
      },
      { e: 'normal', t: 'Palabras clave:' + ESPERA, guia: 'de tres a cinco' },
      { e: 't1', t: 'Abstract', salto: true },
      { e: 'normal', guia: 'El mismo resumen en inglés' },
      { e: 'normal', t: 'Keywords:' + ESPERA, guia: 'las mismas palabras clave, en inglés' },
      { e: 't1', t: 'Introducción', salto: true },
      { e: 'normal', guia: 'De qué trata tu tesis, por qué importa y qué hay en cada capítulo' },
      { e: 't1', t: 'Planteamiento del problema', salto: true },
      { e: 't2', t: 'Realidad problemática' },
      { e: 'normal', guia: 'El problema con datos: en el mundo, en el país y en tu lugar de estudio' },
      { e: 't2', t: 'Formulación del problema' },
      { e: 'normal', guia: 'La pregunta que vas a responder' },
      { e: 't2', t: 'Objetivos' },
      { e: 't3', t: 'Objetivo general' },
      { e: 'normal', guia: 'Empieza con un verbo: determinar, analizar, evaluar' },
      { e: 't3', t: 'Objetivos específicos' },
      { e: 'normal', lista: 'vineta', guia: 'Un paso por punto: identificar, describir, comparar' },
      { e: 't2', t: 'Justificación' },
      { e: 'normal', guia: 'A quién le sirve y qué aporta' },
      { e: 't1', t: 'Marco teórico', salto: true },
      { e: 't2', t: 'Antecedentes' },
      { e: 'normal', guia: 'Estudios parecidos: quién, dónde, cómo y qué encontró' },
      { e: 't2', t: 'Bases teóricas' },
      { e: 'normal', guia: 'Las teorías y conceptos que sostienen tu trabajo, con sus citas' },
      { e: 't2', t: 'Hipótesis y variables' },
      { e: 'normal', guia: 'Lo que esperas comprobar y qué vas a medir' },
      { e: 't1', t: 'Metodología', salto: true },
      { e: 't2', t: 'Tipo y diseño de investigación' },
      { e: 'normal', guia: 'Enfoque, alcance y diseño' },
      { e: 't2', t: 'Población y muestra' },
      { e: 'normal', guia: 'A quiénes estudias, cuántos son y cómo los elegiste' },
      { e: 't2', t: 'Técnicas e instrumentos' },
      { e: 'normal', guia: 'Encuesta, entrevista, observación… y cómo los validaste' },
      { e: 't2', t: 'Procedimiento y análisis de datos' },
      { e: 'normal', guia: 'Qué hiciste paso a paso y con qué lo analizaste' },
      { e: 't1', t: 'Resultados', salto: true },
      { e: 'normal', guia: 'Lo que encontraste, objetivo por objetivo, con sus tablas y figuras' },
      { e: 't1', t: 'Discusión', salto: true },
      { e: 'normal', guia: 'Compara tus resultados con los antecedentes y las teorías' },
      { e: 't1', t: 'Conclusiones', salto: true },
      { e: 'normal', lista: 'numero', guia: 'Una por cada objetivo' },
      { e: 't1', t: 'Recomendaciones', salto: true },
      { e: 'normal', lista: 'numero', guia: 'Qué se debería hacer y quién' },
      { e: 't1', t: 'Referencias', salto: true },
      LISTA_SOLA,
      { e: 't1', t: 'Anexos', salto: true },
      { e: 'normal', guia: 'Matriz de consistencia, instrumentos, permisos y fotos' },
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
      LISTA_SOLA,
    ],
  },
  argumentativo: {
    id: 'argumentativo',
    nombre: 'Texto argumentativo',
    detalle: 'Tu postura, tus razones y tu respuesta',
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
    detalle: 'Hallazgos, conclusiones y qué hacer',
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
    ajustes: { ...AJUSTES_PRENSA, formato: 'periodistico' },
    estilos: PRENSA,
    menu: ['normal', 'titulo', 'subtitulo', 'firma', 'resumen', 't1', 'cita', 'destacado', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'El titular: la noticia en una línea' },
      { e: 'subtitulo', guia: 'La bajada: lo que el titular no alcanzó a decir' },
      FIRMA,
      { e: 'resumen', guia: 'La entrada: qué pasó, quién, cuándo, dónde, cómo y por qué' },
      { e: 'normal', guia: 'Sigue con lo más importante y deja los detalles para el final' },
      { e: 'destacado', guia: '“La mejor frase de tu entrevista”' },
      { e: 'normal', guia: 'Contexto, antecedentes y otras fuentes' },
    ],
  },
  cronica: {
    id: 'cronica',
    nombre: 'Crónica',
    detalle: 'Un hecho contado escena por escena',
    ajustes: { ...AJUSTES_PRENSA, formato: 'cronica' },
    estilos: { ...PRENSA, resumen: { nombre: 'Arranque', mas: 1, despues: 10 } },
    menu: ['normal', 'titulo', 'subtitulo', 'firma', 'resumen', 't1', 'cita', 'destacado', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'Un titular que despierte curiosidad' },
      { e: 'subtitulo', guia: 'La bajada: dónde y cuándo pasó, y por qué importa' },
      FIRMA,
      { e: 'resumen', guia: 'El arranque: una escena, un olor, una voz. Que el lector sienta que está ahí' },
      { e: 'normal', guia: 'Presenta a los protagonistas y el lugar' },
      { e: 't1', guia: 'Intertítulo: el comienzo' },
      { e: 'normal', guia: 'Cuenta los hechos en orden, con horas, detalles y diálogos' },
      { e: 'destacado', guia: '“La frase que mejor lo resume”' },
      { e: 't1', guia: 'Intertítulo: el momento clave' },
      { e: 'normal', guia: 'Lo que cambió todo' },
      { e: 'normal', guia: 'El cierre: vuelve a la primera escena o deja una imagen final' },
    ],
  },
  entrevista: {
    id: 'entrevista',
    nombre: 'Entrevista',
    detalle: 'Presentación, preguntas y respuestas',
    ajustes: { ...AJUSTES_PRENSA, formato: 'entrevista' },
    estilos: { ...PRENSA, resumen: { nombre: 'Presentación', cursiva: true, despues: 12 } },
    menu: ['normal', 'pregunta', 'titulo', 'subtitulo', 'firma', 'resumen', 't1', 'destacado', 'nota'],
    plantilla: [
      { e: 'titulo', guia: '“La frase más fuerte de tu entrevistado”' },
      { e: 'subtitulo', guia: 'Quién es y de qué hablaron' },
      FIRMA,
      { e: 'resumen', guia: 'Preséntalo: quién es, qué hace, dónde conversaron y por qué ahora' },
      { e: 'pregunta', guia: '¿Tu primera pregunta?' },
      { e: 'normal', guia: 'Su respuesta, con sus propias palabras' },
      { e: 'pregunta', guia: '¿La segunda?' },
      { e: 'normal', guia: 'Su respuesta' },
      { e: 'destacado', guia: '“Una frase para destacar”' },
      { e: 'pregunta', guia: '¿La que todos quieren leer?' },
      { e: 'normal', guia: 'Su respuesta' },
    ],
  },
  reportaje: {
    id: 'reportaje',
    nombre: 'Reportaje',
    detalle: 'Un tema a fondo, con datos y voces',
    ajustes: { ...AJUSTES_PRENSA, formato: 'reportaje' },
    estilos: PRENSA,
    menu: ['normal', 'titulo', 'subtitulo', 'firma', 'resumen', 't1', 't2', 'cita', 'destacado', 'nota'],
    plantilla: [
      { e: 'titulo', guia: 'El titular: tu hallazgo en una línea' },
      { e: 'subtitulo', guia: 'La bajada: qué investigaste y qué encontraste' },
      FIRMA,
      { e: 'resumen', guia: 'La entrada: un caso o un dato que muestre el problema' },
      { e: 'normal', guia: 'Qué está pasando y por qué le importa a quien te lee' },
      { e: 't1', guia: 'Intertítulo: el contexto' },
      { e: 'normal', guia: 'Desde cuándo pasa y qué lo explica, con cifras y su fuente' },
      { e: 't1', guia: 'Intertítulo: las voces' },
      { e: 'normal', guia: 'Los afectados, los expertos y las autoridades' },
      { e: 'destacado', guia: '“La declaración más importante”' },
      { e: 't1', guia: 'Intertítulo: qué viene' },
      { e: 'normal', guia: 'Qué se está haciendo y qué falta. Cierra con fuerza' },
    ],
  },
}
/** Cómo se ofrecen al empezar: juntos los que se parecen. La hoja en blanco va primero, a un Enter. */
export const GRUPOS: [nombre: string, formatos: FormatoId[]][] = [
  ['Para todo', ['libre', 'informe']],
  ['Periodismo', ['periodistico', 'cronica', 'entrevista', 'reportaje']],
  ['Universidad', ['apa7', 'ieee', 'vancouver', 'tesis', 'ensayo', 'argumentativo']],
]
export const esPrensa = (f: FormatoId) => /^(periodistico|cronica|entrevista|reportaje)$/.test(f)
export const rotulosDe = (f: FormatoId): Rotulos => FORMATOS[f]?.rotulos ?? 'abajo'
export const numerosDe = (f: FormatoId): Numeros => FORMATOS[f]?.numeros ?? 'decimal'
/** ¿La lista de referencias empieza en su propia hoja? */
export const listaAparte = (f: FormatoId) =>
  !!FORMATOS[f]?.plantilla.some((p) => p.salto && p.t?.startsWith('Referencias'))

export function estiloDe(formato: FormatoId, id: EstiloId): Estilo {
  const base = BASE[id] ?? BASE.normal
  return { ...base, ...FORMATOS[formato]?.estilos[id] }
}
export const esTitulo = (e: string) => e === 't1' || e === 't2' || e === 't3'
export const nivelDe = (e: string) => (e === 't1' ? 1 : e === 't2' ? 2 : e === 't3' ? 3 : 0)
