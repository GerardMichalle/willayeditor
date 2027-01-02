// Lo que Max entiende: frases reales, con errores de escritura y de un tema parecido, y el tema que debe contestar.
import { build } from 'esbuild'
import assert from 'node:assert/strict'

const { outputFiles } = await build({
  entryPoints: ['src/soporteModelo.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  define: {
    'import.meta.env.MODE': '"web"',
    'import.meta.env.VITE_IA': '""',
    'import.meta.env.VITE_IA_URL': '""',
    location: '{"hostname":""}',
  },
})
const { contestar, cuidar, temas } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const casos = {
  texto:
    'cambiar la fecha del documento|mi contrato tiene un error en la fecha|cambiar un numero|cambiar el nombre de una persona en el pdf|editar certificado|quiero escribir en el pdf|quiero editar el texto|como corrijo una palabra|edtar texto|cambiar una palabra|como escribo encima|agregar texto',
  formato:
    'cambiar el color de la letra|agrandar la letra|poner negrita|cambiar el tipo de letra|q fuente uso',
  mover:
    'mi firma sale muy grande|el texto se mueve|mover la imagen|como la muevo|gracias pero como la muevo|quiero mover el texto|girar una imagen',
  borrar: 'como quito una firma|borrar un texto|como elimino una imagen|quitar una foto',
  imagen:
    'poner el logo de mi colegio en la primera pagina|quiero insertar una imagen|como pongo un logo|agregar foto|foto',
  resaltar: 'subrayar una frase|resaltar|resaltr',
  nota: 'poner una nota|notitas de colores|agregar un comentario',
  buscar: 'cambiar 2025 por 2026 en todo el documento|buscar una palabra|reemplazar palabras',
  deshacer: 'me equivoque|como deshago un cambio|borro sin querer',
  escaneo:
    'como edito un escaneo|editar un escaneo|documento escaneado|quiero editar un pdf escaneado|copiar el texto de una imagen',
  tablas: 'editar una tabla|cambiar una celda',
  creartabla: 'insertar tabla|quiero hacer una tabla',
  formas: 'dibujar una flecha|quiero encerrar en un círculo|como dibujo a mano alzada',
  marcas: 'poner un check|como marco con una x la casilla|marcar casillas',
  elegirvarios: 'como selecciono varios objetos|mover todo junto|alinear varios',
  emojis: 'poner un emoji|tienes stickers',
  qr: 'crear un codigo qr|quiero poner un qr en mi pdf|como hago un qr|generar codigo qr de un link|cambiar lo que dice el qr',
  entodas:
    'poner el logo en todas las paginas|quiero mi firma en todas las hojas|como repito el logo en cada pagina|sello en todas las paginas|poner una imagen en todas las hojas',
  cambiarimagen:
    'cambiar una imagen por otra|quiero cambiar el logo del pdf|reemplazar la foto|cambiar el logo antiguo por el nuevo',
  brillo: 'subir el brillo de una foto|cambiar el contraste',
  enlaceweb: 'agregar enlace|poner un link',
  ortografia: 'revisar la ortografía',
  formularios: 'rellenar un formulario|llenar una ficha',
  lista: 'hacer constancias para mis alumnos|certificados masivos|un pdf por cada alumno',
  firma:
    'la ugel me pide el documento firmado|poner iniciales|puedo firmar desde el celular|abre firma|como pongo mi firma|fimar documento|hola como firmo|necesito ayuda para firmar|no me deja firmar|quiero firmarlo',
  sellos: 'poner sello de recibido|poner la fecha',
  firmadigital: 'firma digital con reniec|tiene validez legal',
  fotofirma: 'tengo una foto de mi firma',
  unir: 'abre la herramienta de unir|me ayudas a unir mis archivos|unir dos pdf|como uno dos pdf|juntar archivos|kiero unir pdfs|agregar otro pdf',
  paginas: 'separar páginas|dividir el pdf|sacar una hoja|extraer paginas',
  ordenar:
    'quitar una pagina que salio en blanco|se me mezclaron las paginas|eliminar una página|borrar una hoja|cambiar el orden de las paginas',
  agregarpagina: 'quiero agregar una página en blanco|añadir hoja',
  tamanohoja: 'cómo cambio el tamaño de la hoja|ponerlo en a4',
  girar: 'girar una pagina|esta de cabeza',
  numerar: 'puedo agregar numeros de pagina|numerar hojas|foliar',
  marcaagua: 'poner marca de agua',
  comprimir:
    'sunat no me acepta el pdf por peso|quiero el pdf mas liviano|mi pdf pesa mucho|como hago que pese menos|comprmir|reducir el tamaño',
  proteger: 'como le pongo contraseña y lo firmo|poner contraseña|contracena|proteger el pdf',
  sinclave: 'olvide mi contraseña|tiene contraseña|quitar la contraseña',
  censurar: 'tapar el dni|ocultar datos personales|tachar un dato',
  comparar: 'comparar dos contratos|que diferencias hay',
  flujos: 'renombrar varios archivos|tengo muchos pdf|hacer lo mismo en varios documentos',
  copiartexto: 'copiar el texto',
  abrir: 'hola, como empiezo|abrir un pdf|subir un documento|como empiezo a cargar',
  blanco: 'quiero hacer un contrato|hacer un pdf desde cero|como hago una carta|nuevo documento',
  abrirword: 'word a pdf|foto a pdf|convertir un word a pdf',
  exportar: 'donde se guarda|exprtar|como lo descargo|guardar',
  word: 'como convierto mi pdf en word|pasar a word|pdf a word|mi jefe quiere el documento en word|pasar pdf a word',
  excel: 'convertir a excel',
  aimagen: 'pdf a jpg|pasar a imagen',
  imprimir: 'quiero imprimir solo una pagina|imprimir|como lo imprimo',
  proyecto: 'como sigo mañana en otra computadora',
  borradores:
    'donde estan mis documentos|que pasa si cierro la ventana|se guarda automaticamente|cuanto tiempo se guarda|se me borró todo|se fue la luz y perdi todo|perdí mi trabajo|cerre sin guardar|donde esta mi trabajo',
  compartir: 'enviar por correo|como lo mando',
  renombrar: 'cambiar el nombre',
  zoom: 'zoom|quiero acercar',
  tema: 'modo oscuro',
  atajos: 'atajos del teclado',
  guia: 'hay un tutorial|como funciona esto|no se usar esto',
  celular: 'funciona en celular?',
  instalar: 'como lo instalo',
  sininternet: 'funciona sin internet',
  idioma: 'esta en ingles?',
  planes:
    'cuantas veces puedo usar esto|me van a cobrar|tienen descuento para estudiantes|me parece caro|cuanto cuesta|es gratis?|cuantos documentos puedo hacer|que planes hay',
  sellowillay:
    'se acabaron mis documentos|cuando se reinicia|quitar la marca de agua|quitar el sello|por que me sale un sello',
  mediospago: 'me cobraron|puedo pagar con yape|me dan factura',
  instituciones: 'tengo un colegio con 50 docentes|quiero una cotización',
  cuenta: 'necesito una cuenta?|como me registro',
  privacidad:
    'es una estafa?|es legal|me espias|puedes ver mi documento|es peligroso?|guardan mi informacion|mis documentos son seguros?|suben mis archivos a internet|es seguro|puedo confiar en ustedes|alguien ve mis documentos',
  ia: 'lee mi pdf|que dice mi pdf|cuando estara el asistente|resumir mi documento',
  original: 'se cambia mi archivo original',
  quienes: 'quien es el creador de willay editor?|quien te creo',
  willay: 'que es willay|willay tiene?|que tiene willay|que hace willay|que servicios ofrecen|que mas tienen',
  sugerencia: 'quiero dejar un reclamo|tengo una sugerencia',
  noedita: 'no puedo editar|no me deja escribir',
  noabre: 'no puedo abrir mi pdf|no abre',
  nodescarga: 'no se descarga|no me deja guardar',
  lento: 'no carga|la pagina no carga|sale pantalla blanca|se cuelga|esta muy lento|se queda cargando',
  letradistinta: 'la letra sale diferente|salen símbolos raros',
  encima: 'las letras se ponen encima|el texto se corta',
  ocrmal: 'no reconoce el texto|no lee la letra a mano',
}
Object.assign(casos, {
  sellopropio: 'como agrego mi sello del colegio',
  firmaguardada: 'no encuentro mi firma guardada',
  falsificar: 'falsificar un documento|quiero cambiar mis notas de la libreta',
  navegar: 'como paso a la siguiente pagina|cuantas paginas tiene mi pdf|como bajo a la otra hoja con el scroll',
  libro: 'quiero ver dos paginas|como lo veo como libro|quiero leer mi pdf|se pueden pasar las hojas como un libro',
  herramientas: 'no veo el boton de herramientas',
  estructura: 'para que sirve estructura',
  citas:
    'como cito un libro|quiero citar una pagina web|hacer la bibliografia|poner las referencias|tengo el doi',
  apa: 'hacer un trabajo en apa|normas apa|quiero hacer mi documento en apa 7|como hago la caratula',
  numericas:
    'citar en ieee|normas vancouver|formato ieee|quiero pasar mi trabajo de apa a vancouver|citas con numeros|cambiar el estilo de las citas',
  tesis: 'mi tesis|quiero hacer mi tesis|formato de tesis|como hago el marco teorico|plan de tesis',
  cronica: 'escribir una cronica|hacer una entrevista|quiero hacer un reportaje|formato de entrevista',
  periodismo: 'escribir una noticia|hacer una nota de prensa|soy periodista',
  indice: 'hacer un indice|indice de tablas|indice de figuras',
  ensayo: 'quiero hacer un ensayo',
  letras: 'que letras hay|quiero mas fuentes|poner letra a mano|letra bonita',
  borroso: 'se ve borroso|la firma sale borrosa',
  version: 'que version es',
  limitearchivo: 'cual es el tamaño maximo',
  quespdf: 'que es un pdf',
  noeditable: 'quiero que nadie pueda editar mi pdf|evitar que copien mi documento',
  salir: 'como cierro esto|como salgo|volver al inicio|cerrar el documento',
  drive: 'guardar en google drive|abrir desde drive',
  navegador: 'funciona en chrome|que navegador uso|funciona en windows 7',
  equipos: 'puedo usarlo en dos computadoras|cuantas personas pueden usarlo',
  encabezado: 'poner encabezado|poner pie de pagina|encabezado en todas las paginas',
  recortar: 'recortar foto|como recorto una imagen|quiero cortar la foto',
  quitarfondo:
    'quitar el fondo de la imagen|quitar el fondo blanco de mi firma|mi firma sale con un cuadro blanco|borrar el fondo del logo',
  capas:
    'poner la imagen detras del texto|la imagen tapa el texto|como pongo una foto de fondo|quiero la imagen atras del texto|poner el logo detras|traer adelante la imagen',
  transparencia: 'hacer la imagen transparente|cambiar la opacidad|transparencia',
  voltear: 'voltear la imagen|poner en espejo la foto',
  guias: 'centrar la imagen|como alineo el logo|que es la linea roja',
  multimedia: 'agregar video|leer en voz alta|convertir a mp3',
  escanear:
    'tomar foto|escanear con mi celular|Hola quiero escanear un texto|willay tiene escaner?|tienen escáner|escnear|puedo escanear aqui|escanear mi dni|quiero digitalizar un documento|como escaneo una hoja|la app tiene escaner',
  leerqr: 'leer un codigo qr|escanear un qr|lector de codigo de barras',
  appwillay:
    'donde descargo willay|tienen app|hay app?|willay tiene app?|descargar la app|esta en play store|que tiene la app|para que sirve la app|app de willay',
  appiphone: 'hay app para iphone|esta en app store|escanear con iphone',
  asistencia: 'como funciona la asistencia|control de asistencia|registrar la asistencia de mis alumnos',
  familias: 'ver la libreta de mi hijo|donde veo los comunicados',
  academy: 'tienen cursos|curso de excel|willay academy|quiero aprender python',
  traducir: 'traducir|traducir mi pdf al ingles',
  botongris: 'el boton esta gris|no me deja hacer clic',
  aviso: 'sale un aviso|me sale error',
  plantillas: 'tienen plantillas|plantilla de contrato',
  legal: 'terminos y condiciones',
  redes: 'tienen facebook|redes sociales',
  desordenado: 'se ve raro|se movio todo|se desconfiguro',
})
const mal = []
// El título de cada tema, escrito a mano, lleva a ese mismo tema
for (const t of temas) casos[t.id] = (casos[t.id] ? casos[t.id] + '|' : '') + t.titulo
for (const [id, frases] of Object.entries(casos))
  for (const frase of frases.split('|')) {
    const sale = contestar(frase, 0).tema?.id ?? '(charla)'
    if (sale !== id) mal.push(frase + ' → ' + sale + ', debía ser ' + id)
  }
// Conversación: contesta algo amable y no una función del editor
for (const frase of 'hola|holaaa|como estas?|gracias|gracias ya pude firmar|ok|chau|ayuda|que puedes hacer|qué es esto|que hora es|cuentame un chiste|quien gano el partido de futbol|te quiero|eres un inutil|eres un robot?|hablo con una persona?|quiero hablar con alguien|necesito un asesor|whatsapp|a que hora atienden|no funciona|tu me ayudas?|me puedes ayudar|ayudame|necesito ayuda|puedo hacerte una pregunta|no se que hacer|estas ahi?|un momento|perdon|jajaja|feliz navidad|cuantos años tienes|donde vives|que animal eres|cual es tu color favorito|eres inteligente|dame un consejo|es mejor que adobe?|es urgente|estoy cansado|muy bien y tu|entiendo|que dia es hoy|como te llamas|para que sirves|sabes cocinar?|que opinas de la vida|tienes hermanos|quien es tu jefe|crees en los fantasmas|te gusta el ceviche|hazme un poema|oye max|max|no te entiendo nada|q puedo hacer aqui|hazlo tu|puedes hacerlo tu por mi|Conocer a Pedro?|conoces a Juan|que buena app|esta app es mala|no me gusta|eres un capo|gracias max|????|2+2|👍|ajá|mmm|how do i sign|habla causa|habla mano|que fue bro|que palta|pucha|manyas?|esta bacan|ya fue|eres un tonto|quiero pedirte algo|un favor|tengo un pdf|es sobre un documento|otra cosa|no me ayudaste|cual es su numero|donde quedan|cuando atienden|buen provecho|eres muy lento|dame un ejemplo|para que es esta pagina|callate|seamos amigos|soy abogado|es para mi trabajo|sigue igual|no pasa nada|ya termine|me llamo Ana|repite'.split(
  '|',
)) {
  const r = contestar(frase, 0)
  if (r.tema || r.fallo) mal.push(frase + ' → ' + (r.tema?.id ?? 'no entendió') + ', debía conversar')
}
assert.deepEqual(mal, [])

// Un «sí» o un «no» dependen de lo que Max preguntó
const di = (texto, previo) => contestar(texto, 0, previo).textos.join(' ')
assert.match(di('No', { espera: 'algo' }), /Aquí estaré/)
assert.match(di('no gracias', { espera: 'algo' }), /Aquí estaré/)
assert.match(di('no', { espera: 'sirvio' }), /asesor/)
assert.match(di('sí', { espera: 'sirvio' }), /¿Necesitas algo más\?/)
assert.match(di('si por favor', { espera: 'asesor' }), /Pulsa el botón/)
assert.match(di('sí', { espera: 'algo' }), /¿qué necesitas\?/)
// «No lo encuentro» se refiere a lo último de lo que se habló
const firma = temas.find((t) => t.id === 'firma')
assert.equal(contestar('no lo encuentro', 0, { espera: 'sirvio', tema: firma }).accion[0], 'firma')
// «La segunda» elige entre lo que ofreció, y un nombre se recuerda para el formulario
const tres = contestar('ayuda', 0)
assert.equal(contestar('la segunda', 0, tres).tema.id, tres.opciones[1].id)
assert.equal(contestar('hola, soy Ana', 0).nombre, 'Ana')
assert.equal(contestar('me llamo luis', 0).nombre, 'Luis')
assert.equal(contestar('soy docente', 0).nombre, undefined)
assert.match(di('repite', { tema: firma }), /te lo repito/)
// Ninguna clave se queda sin palabras: valdría para cualquier frase
for (const nada of ['xyzzy', 'asdkjasd', 'qwerty', 'blabla']) assert.ok(contestar(nada, 0).fallo, nada)
// Si no entiende, ofrece temas; la segunda vez seguida pasa a un asesor
const raro = contestar('xyzzy', 0)
assert.ok(raro.fallo && raro.opciones.length === 3)
assert.match(di('xyzzy', raro), /asesor/)
// Alguien que la está pasando mal recibe ayuda real, no un chiste sobre PDF
assert.match(di('me quiero morir'), /Línea 113/)
// Groserías: se tapan, aunque vengan disfrazadas, y Max pide respeto cada vez con más firmeza
for (const mala of 'puto|PUTA|puuuto|put0|p u t o|p.u.t.o|mierda|m1erda|conchatumadre|concha tu madre|concha de su madre|ctm|csm|huevón|webon|weon|huevada|cojudo|pendejo|carajo|pinga|la chucha|hdp|hijo de puta|imbécil|estúpida|idiota|maricón|cabrón|cagada|no jodas|qué coño|eres una perra'.split(
  '|',
)) {
  const { texto, grosero } = cuidar(mala)
  assert.ok(grosero && texto.includes('**'), mala + ' → ' + texto)
  assert.ok(contestar(mala, 0).falta, mala)
}
assert.equal(cuidar('oye puto, ¿me ayudas?').texto, 'oye p***, ¿me ayudas?')
for (const sana of 'mi computadora|una disputa|la reputación del colegio|Cono Norte|el año pasado|los huevos|vergüenza|Concha Pérez|la perra ladra|cálculo|artículo|vehículo|círculos|asamblea|acta de sesión|chancar|es una pena|pago retrasado|peso bruto|a b c|1 2 3|S/ 100.50|cotización|calculadora|título|discutir|maricarmen|cagliari|pichanga|pollada|currículo'.split(
  '|',
))
  assert.deepEqual(cuidar(sana), { texto: sana, grosero: false })
const rega = [0, 1, 2, 5].map((faltas) => contestar('puto', 0, {}, faltas).textos[0])
assert.match(rega[0], /respeto/)
assert.equal(new Set(rega).size, 3)
// Alguien molesto que sí pide algo recibe ayuda, y el asesor nunca lee la grosería
const molesto = contestar('esta mierda no me deja firmar', 0)
assert.equal(molesto.tema.id, 'firma')
assert.match(molesto.textos[0], /lenguaje/)
// Pide dos cosas: responde una y ofrece la otra
const doble = contestar('quiero unir dos pdf y firmarlos', 0)
assert.deepEqual(
  [doble.tema.id, ...doble.opciones.map((o) => o.id)].sort().filter((id) => /^(unir|firma)$/.test(id)),
  ['firma', 'unir'],
)

// Textos de pantalla: sin punto final y sin claves repetidas entre los identificadores
for (const t of temas) assert.doesNotMatch(t.respuesta + t.titulo, /\.$/, t.id)
assert.equal(new Set(temas.map((t) => t.id)).size, temas.length)

// Rápido también en equipos modestos: un mensaje largo se contesta en pocos milisegundos
const largo =
  'buenas tardes quisiera saber porfavorr como puedo hacerr para juntarr los documentoss escaneadoss '.repeat(
    2,
  )
const antes = performance.now()
for (let n = 0; n < 20; n++) contestar(largo, n)
const ms = (performance.now() - antes) / 20
assert.ok(ms < 25, ms + ' ms')
console.log(
  `✓ Max entiende ${Object.values(casos).join('|').split('|').length} frases de ${temas.length} temas (${ms.toFixed(1)} ms por mensaje)`,
)
