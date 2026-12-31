// Cómo entiende Max lo que le escriben. Busca entre respuestas fijas (soporteRespuestas.ts): no usa IA ni red,
// no guarda nada en el equipo y solo trabaja al enviar un mensaje. Siempre se presenta como asistente automático.
import { cuidar } from './soporteLenguaje'
import { charlas, temas, type Accion, type Charla, type Tema } from './soporteRespuestas'

export { cuidar, temas, type Accion, type Tema }

export type Respuesta = {
  textos: string[]
  accion?: [Accion, string]
  /** Temas para elegir cuando hay más de una lectura posible. */
  opciones?: Tema[]
  /** Pregunta que quedó en el aire, para entender un «sí» o un «no». */
  espera?: 'sirvio' | 'asesor' | 'algo'
  /** Tema del que se habló, para entender «no lo encuentro» o «no entiendo». */
  tema?: Tema
  /** Lo escrito es una consulta real y no un saludo: se le pasa al asesor. */
  consulta?: boolean
  /** No se entendió. */
  fallo?: boolean
  /** Había una grosería. */
  falta?: boolean
  /** Cómo dijo llamarse el cliente. */
  nombre?: string
}
const ASESOR: [Accion, string] = ['equipo', 'Hablar con un asesor']

// ——— Palabras ———
const VACIAS = new Set(
  'me mi mis se un una unos unas el la los las lo le les de del al en con su sus porfa porfavor pe pes pues'.split(
    ' ',
  ),
)
const ABREVIADAS: Record<string, string> = {
  q: 'que',
  k: 'que',
  qe: 'que',
  ke: 'que',
  xq: 'porque',
  pq: 'porque',
  x: 'por',
  d: 'de',
  pa: 'para',
  pdfs: 'pdf',
  wsp: 'whatsapp',
  wpp: 'whatsapp',
  wasap: 'whatsapp',
  watsap: 'whatsapp',
  whats: 'whatsapp',
  whatsap: 'whatsapp',
  chambear: 'trabajar',
  luca: 'cuesta',
  lucas: 'cuesta',
  altoque: 'toque',
  kiero: 'quiero',
  aser: 'hacer',
  tb: 'tambien',
  tmb: 'tambien',
  bn: 'bien',
  msj: 'mensaje',
  pass: 'contrasena',
  password: 'contrasena',
  pongo: 'poner',
  pone: 'poner',
  ponerle: 'poner',
  ponerlo: 'poner',
  ponga: 'poner',
  colocar: 'poner',
  coloco: 'poner',
  cierro: 'cerrar',
  cierra: 'cerrar',
  muevo: 'mover',
  mueve: 'mover',
  moverlo: 'mover',
  moverla: 'mover',
  convierto: 'convertir',
  convierte: 'convertir',
  convertirlo: 'convertir',
  corrijo: 'corregir',
  anado: 'anadir',
  anade: 'anadir',
  saque: 'sacar',
  busque: 'buscar',
}
const EN_AR =
  'agreg borr quit sac cambi insert junt separ gir rot numer guard descarg baj pas edit firm dibuj rellen llen busc reemplaz copi tap ocult tach compar elimin duplic orden envi mand recuper cre instal marc modific us carg export extr resalt subray acept cerr'
const EN_IR = 'divid un comprim reduc abr escrib sub imprim compart'
const CONJUGADA = new RegExp(
  `^(?:(${EN_AR.split(' ').join('|')})(?:o|a|as|an|ar|e|en|es|ando|ado|ada|aba|amos)|(${EN_IR.split(' ').join('|')})(?:o|e|es|en|ir|iendo|ido|ida|imos))(?:me|te|se|lo|la|le|los|las|les)?$`,
)
/** «firmo», «firmarlo» y «firma» cuentan como «firmar». */
function raiz(palabra: string): string {
  if (/^(uno|cre(o|es|e|en))$/.test(palabra)) return palabra
  const partes = CONJUGADA.exec(palabra)
  return partes ? (partes[1] ? partes[1] + 'ar' : partes[2] + 'ir') : palabra
}
export const normal = (texto: string) =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(?<!\bi)(.)\1{2,}/g, '$1') // “holaaa” es “hola”, pero IEEE lleva sus tres letras
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const palabras = (limpio: string) =>
  limpio
    .split(' ')
    .map((p) => ABREVIADAS[p] ?? p)
    .filter((p) => p && !VACIAS.has(p))
    .map(raiz)

// Solas dicen poco: «abre la firma» trata de la firma, no de abrir
const GENERICAS = new Set(
  'abrir poner quitar borrar eliminar editar modificar guardar enviar mandar mover cambiar convertir insertar crear texto* pagina* hoja* imagen* app version pdf documento* archivo* informe* reporte* ensayo* tesi tesis monografia* portada* caratula* indice*'.split(
    ' ',
  ),
)
type Frase = { partes: string[]; peso: number }
function frases(claves: string): Frase[] {
  return claves.split(',').map((clave) => {
    const partes = clave
      .trim()
      .split(/\s+/)
      .filter((p) => !VACIAS.has(p))
      .map((p) => (p.endsWith('*') ? p : raiz(ABREVIADAS[p] ?? p)))
    // «No descarga» es otra cosa que «descargar»: la negación pesa más de lo que mide
    const letras = partes.reduce((n, p) => n + (p === 'no' ? 7 : p.replace('*', '').length), 0)
    // Una frase dice más que una palabra suelta, y una sigla («IA», «DNI») vale como cualquier palabra
    return {
      partes,
      peso:
        partes.length === 1 && GENERICAS.has(partes[0])
          ? 3
          : Math.max(letras, 4) * (1 + 0.35 * (partes.length - 1)),
    }
  })
}
type Indice = {
  temas: [Tema, Frase[]][]
  charlas: [Charla, Frase[]][]
  exactas: Set<string>
  raices: string[]
}
let indice: Indice | undefined
/** Se prepara una sola vez, con el primer mensaje. */
function preparar(): Indice {
  if (indice) return indice
  const deTemas = temas.map((t) => [t, frases(t.claves)] as [Tema, Frase[]])
  const deCharlas = charlas.map((c) => [c, frases(c.claves)] as [Charla, Frase[]])
  const todas = new Set([...deTemas, ...deCharlas].flatMap(([, f]) => f.flatMap((x) => x.partes)))
  return (indice = {
    temas: deTemas,
    charlas: deCharlas,
    exactas: new Set([...todas].filter((p) => !p.endsWith('*'))),
    raices: [...todas].filter((p) => p.endsWith('*')).map((p) => p.slice(0, -1)),
  })
}

/** Cuántas letras hay que cambiar, quitar, poner o intercambiar para pasar de `a` a `b`. */
function distancia(a: string, b: string): number {
  let antes: number[] = [],
    fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) {
      const igual = a[i - 1] === b[j - 1] ? 0 : 1
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + igual)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        nueva[j] = Math.min(nueva[j], antes[j - 2] + 1)
    }
    ;[antes, fila] = [fila, nueva]
  }
  return fila[b.length]
}
// Palabras corrientes que se parecen a una clave («forma» y «firma») y no son errores de escritura
const CORRIENTES = new Set(
  'estara redes forma carta cosas ahora hasta donde porque mucho muchos mucha nuevo nueva tengo quiero quiere puede puedes grande venta punto medio linea lugar mundo gente norma sobre cobro clase clases libro tarde hacer tener poder saber tiene dicen manera tambien entonces cuando estoy estas estan esto esta este tiempo pueda parece todavia siempre algun alguna sirve debo deben hecho dicho bueno mejor mayor menor ellos nosotros ustedes usted'.split(
    ' ',
  ),
)
/** Corrige una palabra mal escrita con la más parecida que Max conoce. */
function corregir(palabra: string, { exactas, raices }: Indice): string {
  if (
    palabra.length < 5 ||
    exactas.has(palabra) ||
    CORRIENTES.has(palabra) ||
    raices.some((r) => palabra.startsWith(r))
  )
    return palabra
  let mejor = palabra,
    menos = 3
  const probar = (escrita: string, conocida: string) => {
    if (conocida.length < 5 || Math.abs(escrita.length - conocida.length) >= menos) return
    const d = distancia(escrita, conocida)
    // Dos letras de diferencia solo se perdonan en palabras largas
    if (d < menos && d <= (conocida.length >= 9 ? 2 : 1)) [mejor, menos] = [conocida, d]
  }
  for (const conocida of exactas) probar(palabra, conocida)
  for (const r of raices) for (const n of [-1, 0, 1]) probar(palabra.slice(0, r.length + n), r)
  return mejor
}

function puntaje(lista: Frase[], dichas: string[]): number {
  let mejor = 0,
    resto = 0
  for (const { partes, peso } of lista) {
    const lugares = partes.map((p) =>
      p.endsWith('*') ? dichas.findIndex((d) => d.startsWith(p.slice(0, -1))) : dichas.indexOf(p),
    )
    if (!lugares.length || lugares.includes(-1)) continue
    // «word a pdf» no es «pdf a word»: en el mismo orden vale más
    const n = lugares.every((l, j) => !j || l >= lugares[j - 1]) ? peso : peso * 0.7
    resto += Math.min(n, mejor)
    mejor = Math.max(mejor, n)
  }
  return mejor + resto * 0.05
}
const mejores = <T>(lista: [T, Frase[]][], dichas: string[]) =>
  lista
    .map(([cual, f]) => [cual, puntaje(f, dichas)] as [T, number])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])

// ——— Respuestas ———
const ahora = (formato: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('es-PE', formato).format(new Date())
const elegir = <T>(opciones: T[], turno: number) => opciones[turno % opciones.length]
/** Tres temas distintos cada vez, para quien no sabe por dónde empezar. */
const sugeridos = (turno: number) => {
  const lista = temas.filter((t) => t.sugerido)
  return [0, 1, 2].map((n) => lista[(turno * 3 + n) % lista.length])
}

export const respuestaDe = (
  tema: Tema,
  turno: number,
  problema = tema.problema,
  opciones?: Tema[],
): Respuesta => ({
  // Solo saluda la petición cuando hay algo que hacer; a una pregunta se le contesta directo
  textos: problema
    ? [
        elegir(
          [
            'Lamento que te esté dando problemas. Probemos esto',
            'Qué pena el inconveniente. Vamos a resolverlo',
          ],
          turno,
        ),
        tema.respuesta,
      ]
    : tema.accion
      ? [
          elegir(['¡Claro!', 'Con gusto te explico', 'Te explico cómo', 'Por supuesto'], turno),
          tema.respuesta,
        ]
      : [tema.respuesta],
  accion: tema.accion,
  opciones,
  espera: 'sirvio',
  tema,
  consulta: true,
})
export const trasCalificar = (bien: boolean, turno: number): Respuesta =>
  bien
    ? {
        textos: [elegir(['¡Qué bueno! ¿Necesitas algo más?', '¡Me alegra! ¿Te ayudo con algo más?'], turno)],
        espera: 'algo',
      }
    : {
        textos: ['Gracias por decírmelo. Un asesor puede revisarlo contigo, y le paso lo que ya me contaste'],
        accion: ASESOR,
        espera: 'asesor',
      }

const SI =
  /^(si|sip|sii|claro|dale|ya|ok|okey|correcto|exacto|bueno|asi es|obvio|yes|por favor|porfa|sipi|fijo|de una|vamos|sale|ya pe|ya pues|normal)( (si|pe|pues|claro|por favor|porfa|gracias|quiero|dale|ok))*$/
const NO =
  /^(no|nop|nopi|nones|nica|ni hablar|nada|nel|todavia no|aun no|ninguno|ninguna|negativo|para nada|asi esta bien|estoy bien)( (no|pe|pues|gracias|por ahora|nada|mas|quiero|todavia|mucho|tanto|de momento|me sirvio))*$/
const SIGUE =
  /^(y )?(como|donde|donde esta|donde queda|cual|como asi|como es eso|como hago eso|no se como|(eso )?como (se hace|lo hago|hago)( eso)?|no entiendo|no entendi|no te entiendo|no lo (encuentro|veo|ubico)|no (encuentro|veo|ubico|aparece|me aparece|me sale)( (el|la|ese|esa|eso|nada))?( (boton|opcion))?|explicame( mejor| mas)?|mas detalles?|(y )?(luego|despues|ahora)( que)?)$/
const REPITE = /^(repite(lo|me)?|otra vez|puedes repetir(lo)?|no lei( bien)?|como dijiste|que dijiste)$/
/** «La primera», «el 2»: elige uno de los temas que Max ofreció. */
const ORDINAL =
  /^(?:(?:la|el|opcion|numero|quiero) )*(?:(primer[ao]?|1|uno)|(segund[ao]|2|dos)|(tercer[ao]?|3|tres|ultim[ao]))(?: (?:opcion|tema|por favor))*$/
// «Soy» solo cuenta con mayúscula: «soy Ana» es un nombre, «soy docente» no
const NOMBRE =
  /(?:^|\s)(?:[Mm]e llamo|[Mm]i nombre es|[Ss]oy(?=\s+\p{Lu}\p{Ll}))\s+(\p{L}{2,20})(?=$|[\s,.!])/u
const YA_ESTA =
  /\b(gracias|ya (pude|quedo|esta|salio|funciono|lo hice|lo encontre|termine|acabe)|me sirvio)\b/
const PREGUNTA = /\b(como|donde|quiero|necesito|puedo|puedes|pero|ahora|cuanto|que|no)\b/
const PERSONAL =
  /\b(tu|tus|ti|contigo|eres|estas|tienes|sabes|quieres|vives|crees|piensas|haces|conoces|odias|amas|prefieres|opinas|sabias|te (gusta|gustan|gustaria|parece|sientes|llamas|acuerdas|molesta))\b/
const PROBLEMA =
  /\bno (me |se |lo |la )*(funciona|funciono|abre|abrio|deja|dejo|sale|salio|puedo|pude|carga|cargo|guarda|guardo|descarga|exporta|aparece|responde|sirve|hace|reconoce|firma|imprime)\b|\bsigue (igual|sin|mal)\b|\bno pasa nada\b|\b(error\w*|fall\w*|problema\w*|cuelga|traba|congela|malogr\w*|danad\w*|no va)\b/

/**
 * Contesta lo escrito. `turno` varía las frases, `previo` es lo último que dijo Max y `faltas`, cuántas veces
 * ya tuvo que pedir respeto.
 */
export function contestar(
  texto: string,
  turno: number,
  previo: Partial<Respuesta> = {},
  faltas = 0,
): Respuesta {
  const { grosero, texto: tapado } = cuidar(texto)
  if (!grosero) return entender(texto, turno, previo)
  // Si además pidió algo, se le ayuda igual: suele ser alguien frustrado
  const pedido = entender(tapado.replace(/\S*\*\S*/g, ' '), turno, previo)
  if (pedido.tema && pedido.consulta)
    return {
      ...pedido,
      textos: ['Te ayudo con gusto, pero cuidemos el lenguaje, por favor', pedido.tema.respuesta],
      falta: true,
    }
  return {
    textos: [
      [
        'Por favor, cuidemos el lenguaje. Aquí nos tratamos con respeto',
        'Si algo te molestó, cuéntamelo con calma y lo resolvemos',
      ],
      [
        'Te lo pido otra vez: sin malas palabras',
        'Este espacio también lo usan estudiantes y docentes. ¿Qué necesitas hacer con tu documento?',
      ],
      ['Así no puedo seguir la conversación', 'Cuando quieras hablar con respeto, aquí estaré para ayudarte'],
    ][Math.min(faltas, 2)],
    falta: true,
  }
}

function entender(texto: string, turno: number, previo: Partial<Respuesta>): Respuesta {
  const limpio = normal(texto)
  const problema = PROBLEMA.test(limpio)

  const ordinal = previo.opciones?.length ? ORDINAL.exec(limpio) : null
  const elegido = ordinal && previo.opciones?.[ordinal[1] ? 0 : ordinal[2] ? 1 : 2]
  if (elegido) return respuestaDe(elegido, turno)
  const nombre = NOMBRE.exec(texto)?.[1]
  if (nombre && limpio.split(' ').length <= 8 && !PREGUNTA.test(limpio)) {
    const bonito = nombre[0].toUpperCase() + nombre.slice(1)
    return {
      textos: ['¡Mucho gusto, ' + bonito + '!', '¿En qué te ayudo?'],
      espera: 'algo',
      nombre: bonito,
    }
  }

  // Solo signos, números o un emoji
  if (!/[a-z]/.test(limpio))
    return {
      textos: ['Aquí estoy, te leo', 'Cuéntame qué quieres hacer con tu documento'],
      opciones: sugeridos(turno),
      espera: 'algo',
    }

  // Contestaciones cortas: dependen de lo que Max acababa de preguntar
  if (NO.test(limpio)) {
    if (previo.espera === 'sirvio' || /sirvio/.test(limpio)) return trasCalificar(false, turno)
    if (previo.espera === 'asesor')
      return {
        textos: [
          'De acuerdo, seguimos por aquí',
          'Cuéntame con otras palabras qué necesitas, o elige un tema',
        ],
        opciones: sugeridos(turno),
      }
    return {
      textos: [
        elegir(
          ['Perfecto. Aquí estaré si me necesitas', 'Muy bien. ¡Que te vaya excelente con tu documento!'],
          turno,
        ),
      ],
    }
  }
  if (SI.test(limpio) && previo.espera) {
    if (previo.espera === 'sirvio') return trasCalificar(true, turno)
    if (previo.espera === 'asesor')
      return {
        textos: ['Con gusto. Pulsa el botón y cuéntale tu caso'],
        accion: ASESOR,
      }
    return {
      textos: ['Cuéntame, ¿qué necesitas?'],
      opciones: sugeridos(turno),
    }
  }
  if (previo.tema && REPITE.test(limpio))
    return {
      ...respuestaDe(previo.tema, turno),
      textos: ['Claro, te lo repito', previo.tema.respuesta],
      consulta: false,
    }
  if (previo.tema && SIGUE.test(limpio))
    return {
      textos: previo.tema.accion
        ? [
            'Te lo abro yo, así no tienes que buscarlo',
            'Si algo no te queda claro, un asesor puede guiarte paso a paso. ¿Te comunico?',
          ]
        : [previo.tema.respuesta, 'Si prefieres, un asesor puede guiarte paso a paso. ¿Te comunico?'],
      accion: previo.tema.accion ?? ASESOR,
      espera: 'asesor',
      tema: previo.tema,
    }

  const donde = preparar()
  const dichas = palabras(limpio).map((p) => corregir(p, donde))
  const deTemas = mejores(donde.temas, dichas)
  const [charla, cuanto] = mejores(donde.charlas, dichas)[0] ?? [undefined, 0]
  const responder = (c: Charla): Respuesta => ({
    textos: elegir(c.textos, turno).map((t) =>
      t
        .replace('{hora}', ahora({ hour: 'numeric', minute: '2-digit' }))
        .replace('{dia}', ahora({ weekday: 'long', day: 'numeric', month: 'long' })),
    ),
    accion: c.accion,
    opciones: c.sugerir ? sugeridos(turno) : undefined,
    espera: c.accion ? 'asesor' : 'algo',
    consulta: c.id === 'molestia',
  })

  // Lo primero es la persona
  if (charla?.id === 'crisis') return { textos: charla.textos[0] }
  if (YA_ESTA.test(limpio) && !PREGUNTA.test(limpio))
    return responder(charlas.find((c) => c.id === 'gracias')!)
  if (charla?.manda && cuanto > (deTemas[0]?.[1] ?? 0)) return responder(charla)
  // «¿Para qué es esta página?» no trata de páginas: una frase completa vale más que una palabra suelta
  if (charla && cuanto >= 8 && deTemas.length && deTemas[0][1] < 4) return responder(charla)
  if (deTemas.length) {
    const [[tema, puntos], ...otros] = deTemas
    // Otras lecturas posibles, o lo segundo que pidió: «ponerle clave y firmarlo»
    const minimo = /\b(y|tambien|ademas|luego|despues)\b/.test(limpio) ? 4 : puntos * 0.7
    const cerca = otros
      .filter(([t, n]) => n >= minimo && t.accion && t.accion[0] !== tema.accion?.[0])
      .slice(0, 2)
    return respuestaDe(
      tema,
      turno,
      tema.problema || problema,
      cerca.map(([t]) => t),
    )
  }
  if (problema)
    return {
      textos: [
        'Lamento que te esté dando problemas',
        'Cuéntame qué estabas haciendo cuando pasó. Si prefieres, un asesor puede revisarlo contigo',
      ],
      accion: ASESOR,
      espera: 'asesor',
      consulta: true,
    }
  if (charla) return responder(charla)
  if (SI.test(limpio))
    return {
      textos: ['Cuéntame, ¿qué necesitas?'],
      opciones: sugeridos(turno),
    }
  // Una pregunta sobre Max que no se esperaba: se contesta con franqueza y se vuelve al documento
  if (PERSONAL.test(limpio))
    return {
      textos: elegir(
        [
          [
            'Me la pusiste difícil. Soy un asistente automático y de eso sé poco',
            'Con tus documentos sí te puedo ayudar. ¿Qué quieres hacer?',
          ],
          ['Esa no me la sé, pero me gusta que preguntes', '¿Te ayudo con alguno de estos temas?'],
        ],
        turno,
      ),
      opciones: sugeridos(turno),
      espera: 'algo',
    }
  // Si ya van dos seguidas sin entender, no se insiste
  if (previo.fallo)
    return {
      textos: [
        'Prefiero no hacerte perder tiempo',
        'Un asesor puede ayudarte mejor con esto. Le paso lo que me escribiste',
      ],
      accion: ASESOR,
      espera: 'asesor',
      consulta: true,
    }
  return {
    textos: elegir(
      [
        [
          'Quiero entenderte bien',
          '¿Es sobre algo de esto? Si no, cuéntame con otras palabras qué quieres hacer con tu documento',
        ],
        [
          'Ayúdame a entenderte',
          '¿Me lo dices en pocas palabras? Por ejemplo “firmar mi contrato” o “pasar a Word”',
        ],
        ['Todavía no conozco esa', 'Mira si es alguno de estos temas, o te comunico con un asesor'],
      ],
      turno,
    ),
    opciones: sugeridos(turno),
    accion: ASESOR,
    espera: 'asesor',
    consulta: true,
    fallo: true,
  }
}

/** Lo que más se pide, a la vista desde el saludo. Lo demás se encuentra al escribir. */
export const primeros = ['texto', 'firma', 'unir', 'comprimir', 'blanco'].map(
  (id) => temas.find((t) => t.id === id)!,
)
export function saludos(hora: number, documento?: string): string[] {
  const parte = hora < 5 || hora >= 19 ? 'Buenas noches' : hora < 12 ? 'Buenos días' : 'Buenas tardes'
  return [
    '¡' + parte + '! Soy Max, el asistente de Willay Editor',
    documento
      ? 'Veo que tienes abierto “' + documento + '”. ¿En qué te ayudo?'
      : '¿En qué te ayudo? Escríbeme con tus palabras',
  ]
}

export type Solicitud = {
  nombre: string
  contacto: string
  problema: string
  anydesk: string
}

export function mensajeSolicitud(s: Solicitud, version: string, consultas: string[] = []): string {
  const lineas = ['Solicitud de soporte', '', 'Nombre: ' + s.nombre.trim()]
  if (s.contacto.trim()) lineas.push('Contacto: ' + s.contacto.trim())
  if (s.anydesk.trim()) lineas.push('Código de AnyDesk: ' + s.anydesk.trim())
  lineas.push('Versión del editor: ' + version, '', 'Problema:', cuidar(s.problema.trim()).texto)
  if (consultas.length) lineas.push('', 'Lo que ya le preguntó a Max:', ...consultas.map((c) => '- ' + c))
  return lineas.join('\n')
}
