// Lo que Max sabe responder. Solo describe funciones que existen en el editor: si algo cambia, se corrige aquí.
// `claves`: frases separadas por comas. Una frase de varias palabras exige todas; con * vale cualquier final.
import { GRATIS_AL_MES, PRECIO_PLUS, PRECIO_PLUS_ANUAL, VENTAS } from './producto'

/** Lo que Max puede abrir por el cliente. */
export type Accion =
  | 'abrir'
  | 'blanco'
  | 'texto'
  | 'imagen'
  | 'resaltar'
  | 'dibujar'
  | 'qr'
  | 'nota'
  | 'mano'
  | 'libro'
  | 'buscar'
  | 'ocr'
  | 'firma'
  | 'estructura'
  | 'unir'
  | 'extraer'
  | 'girar'
  | 'numerar'
  | 'marca'
  | 'lista'
  | 'comprimir'
  | 'proteger'
  | 'censurar'
  | 'comparar'
  | 'txt'
  | 'flujos'
  | 'exportar'
  | 'word'
  | 'excel'
  | 'png'
  | 'proyecto'
  | 'renombrar'
  | 'atajos'
  | 'guia'
  | 'planes'
  | 'equipo'
  | 'app'

export type Tema = {
  id: string
  titulo: string
  claves: string
  respuesta: string
  accion?: [Accion, string]
  /** Se ofrece como sugerencia; los demás solo se encuentran al escribir. */
  sugerido?: boolean
  /** Es algo que salió mal: Max primero lo lamenta. */
  problema?: boolean
}

export const temas: Tema[] = [
  // Editar
  {
    id: 'texto',
    titulo: 'Editar texto',
    claves:
      'cambiar numero, corregir numero, cambiar fecha*, corregir fecha*, error fecha, cambiar numero*, cambiar monto*, corregir nombre*, error nombre, cambiar nombre persona*, cambiar dato*, corregir dato*, editar certificado*, editar constancia*, editar boleta*, editar contrato*, editar documento*, editar pdf, editar, editar texto*, edito, edita, modificar, modificar texto*, corregir, cambiar texto*, cambiar palabra*, texto*, escribir, escribir encima, palabra*, parrafo*, error ortografico, tipear, agregar texto*, anadir texto*, poner texto*',
    respuesta:
      'Haz clic sobre el texto que quieres cambiar y escribe. Con Esc sales del cuadro. Para escribir algo nuevo usa “Añadir texto”',
    accion: ['texto', 'Añadir texto'],
    sugerido: true,
  },
  {
    id: 'formato',
    titulo: 'Cambiar letra, tamaño o color',
    claves:
      'negrita*, cursiva*, fuente*, cambiar letra*, tipo letra*, cambiar tipo letra*, tipografia*, tamano letra*, letra grande, letra pequena, agrandar letra*, color letra*, color texto*, cambiar color, cambiar fuente*, cambiar tamano letra*, alinear, centrar texto*, justificar, interlineado, espaciado, formato texto*, arial, calibri',
    respuesta:
      'Haz clic en el texto y usa el panel de propiedades de la derecha: fuente, tamaño, negrita, color, alineación y espacios. Se aplica a todo el cuadro. Para una sola palabra, selecciónala y pulsa “Separar selección en otro cuadro”',
  },
  {
    id: 'letras',
    titulo: 'Qué letras hay',
    claves:
      'que letras*, que fuentes*, mas letras, mas fuentes, otras letras, otras fuentes, letra* bonita*, fuente* bonita*, letra* elegante*, letra* aesthetic, letra* aestetic, fuente* aesthetic, fuente* aestetic, letra* moderna*, letra* manuscrita*, poner letra a mano, letra* tipo a mano, letra* para titulo*, cuantas letras*, cuantas fuentes*, lista letras*, tipos letra*, poppins, montserrat, roboto, open sans, garamond, pacifico, caveat, google fonts, instalar letra*, instalar fuente*, subir letra*, subir fuente*',
    respuesta:
      'Además de las de siempre hay 20 letras más, en cuatro grupos: Modernas, Elegantes, A mano y Para títulos. Cada una se descarga solo al usarla y viaja dentro del archivo, así tu PDF se ve igual en cualquier equipo',
  },
  {
    id: 'mover',
    titulo: 'Mover o cambiar el tamaño de algo',
    claves:
      'firma grande, firma pequena, firma chica, tamano firma, agrandar firma, achicar firma, imagen grande, imagen pequena, tamano imagen*, texto se mueve, mover, mover texto*, mover imagen*, mover firma*, arrastrar, cambiar lugar, cambiar tamano, reubicar, posicion, agrandar, achicar, redimensionar, rotar texto*, rotar imagen*, girar imagen*, girar texto*, duplicar, duplicar texto*, copiar pegar',
    respuesta:
      'Tócalo una vez para seleccionarlo y arrástralo a su lugar. Con las esquinas cambias el tamaño. Una imagen se gira con el círculo que tiene arriba, y un texto desde propiedades',
  },
  {
    id: 'borrar',
    titulo: 'Borrar texto o una imagen',
    claves:
      'quitar firma*, borrar firma*, eliminar firma*, quitar nota*, borrar nota*, eliminar nota*, quitar resaltado*, borrar resaltado*, borrar, eliminar, quitar, borrar texto*, eliminar texto*, quitar texto*, borrar imagen*, eliminar imagen*, quitar imagen*, quitar foto*, quitar logo*, eliminar objeto*, borrar parte*, suprimir',
    respuesta:
      'Selecciónalo con un clic y pulsa Supr, o el botón “Eliminar objeto” en propiedades. Si es un dato privado, usa “Censurar datos”, que lo borra por completo del archivo',
    accion: ['censurar', 'Censurar datos'],
  },
  {
    id: 'imagen',
    titulo: 'Insertar una imagen',
    claves:
      'poner logo primera pagina, imagen*, foto*, logo*, insertar, insertar imagen*, poner imagen*, agregar imagen*, anadir imagen*, subir imagen*, poner foto*, agregar foto*, insertar foto*, poner logo*, agregar logo*, logo empresa*, logo colegio*, logo institucion*, foto carnet',
    respuesta:
      'Elige la imagen desde tu equipo, de hasta 20 MB. Después tócala y podrás moverla, girarla, recortarla, voltearla, hacerla transparente o ponerla detrás del texto',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'resaltar',
    titulo: 'Resaltar',
    claves: 'resalt*, subray*, marcador, marcar texto*, destacar, pintar texto*, plumon',
    respuesta: 'Elige “Resaltar” y arrastra sobre la parte que quieras destacar',
    accion: ['resaltar', 'Resaltar ahora'],
  },
  {
    id: 'nota',
    titulo: 'Notas de colores',
    claves:
      'nota*, notita*, post it, postit, comentario*, comentar, anotacion*, anotar, observacion*, nota color*',
    respuesta:
      'Elige “Nota”, toca donde quieras pegarla, escribe y cambia su color. Saldrá en el PDF que descargues',
    accion: ['nota', 'Poner una nota'],
  },
  {
    id: 'buscar',
    titulo: 'Buscar y reemplazar',
    claves:
      'cambiar todo documento, cambiar todas pagina*, reemplazar todo documento, buscar, buscar palabra*, buscar texto*, encontrar, encontrar palabra*, reemplazar, reemplazar palabra*, reemplazar todo*, cambiar todas palabra*, sustituir, ctrl f',
    respuesta:
      'Escribe la palabra y te muestro dónde aparece. También puedes reemplazarla una por una o en todo el documento',
    accion: ['buscar', 'Buscar y reemplazar'],
  },
  {
    id: 'deshacer',
    titulo: 'Deshacer un cambio',
    claves:
      'deshacer, deshago, equivoque, equivocado, volver atras, regresar cambio*, ctrl z, rehacer, borre sin querer, borre error, me equivoque',
    respuesta:
      'No te preocupes, se puede volver atrás. Pulsa Ctrl+Z o la flecha “Deshacer” de arriba las veces que haga falta. Con “Rehacer” recuperas lo deshecho',
  },
  {
    id: 'escaneo',
    titulo: 'Editar un escaneo',
    claves:
      'ocr, escaneo*, escaneado*, escaneada*, editar escane*, editar pdf escaneado*, pdf escaneado*, reconocer, reconocer texto*, documento escaneado*, foto documento, texto imagen*, copiar texto imagen*, pdf imagen*',
    respuesta:
      'Un escaneo es una foto, así que primero hay que reconocer el texto. Elige la página y el idioma, y después revisa cada palabra',
    accion: ['ocr', 'Reconocer texto'],
    sugerido: true,
  },
  {
    id: 'tablas',
    titulo: 'Editar tablas',
    claves:
      'tabla*, editar tabla*, celda*, fila*, columna*, agregar fila*, modificar tabla*, cuadro excel, ordenar columna*',
    respuesta:
      'En “Estructura”, pestaña “Tablas”, aparecen las tablas del documento. Cambias cada celda y, si la creaste aquí, también sus bordes',
    accion: ['estructura', 'Abrir Estructura'],
  },
  {
    id: 'creartabla',
    titulo: 'Crear una tabla',
    claves:
      'crear tabla*, insertar tabla*, agregar tabla*, anadir tabla*, nueva tabla, hacer tabla*, poner tabla*, dibujar tabla*',
    respuesta:
      'En un documento que escribes aquí, sí: pulsa “Insertar tabla” y elige cuántas filas y columnas. En un PDF abierto, ve a “Estructura”, pestaña “Tablas”, y pulsa “Poner en la hoja”. Sale con bordes y la mueves donde quieras',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'formas',
    titulo: 'Dibujar flechas y figuras',
    claves:
      'dibujar, dibujo, dibujar linea*, linea*, flecha*, poner flecha*, circulo*, encerrar, encerrar circulo*, rectangulo*, cuadrado*, poner cuadro*, recuadro*, forma* geometrica*, figura*, lapiz, lapicero, mano alzada, trazar, garabat*, rayar',
    respuesta:
      'Pulsa “Dibujar” o la letra L y elige lápiz, flecha, línea, cuadro o círculo. Arrastra sobre la hoja y, si mantienes Mayús, sale recta o pareja. Al tocar un dibujo cambias su color, grosor o relleno',
    accion: ['dibujar', 'Dibujar ahora'],
    sugerido: true,
  },
  {
    id: 'marcas',
    titulo: 'Marcar casillas con check o X',
    claves:
      'check, poner check, visto, palomita, aspa, equis, poner equis, poner x, marcar x, marcar casilla*, marcar con x, marcar opcion*, marcar respuesta*, marcar cuadrito*',
    respuesta:
      'Pulsa “Dibujar”, elige Check o Equis y toca cada casilla: puedes marcar muchas seguidas. Si cambias el tamaño de una, las siguientes salen igual. Con Esc terminas',
    accion: ['dibujar', 'Marcar casillas'],
  },
  {
    id: 'elegirvarios',
    titulo: 'Elegir varios objetos',
    claves:
      'elegir varios, seleccionar varios, seleccionar varias, seleccion multiple, mover varios, mover todo junto, mover juntos, borrar varios objeto*, borrar varias cosas, agrupar, seleccionar todo, varios objeto*, alinear objeto*, alinear varios, distribuir, ctrl a',
    respuesta:
      'Arrastra un recuadro desde una zona vacía de la hoja, o suma objetos con Mayús y clic. En el celular, mantén el dedo sobre cada uno. Luego los mueves, alineas, duplicas o borras juntos',
  },
  {
    id: 'emojis',
    titulo: 'Emojis y stickers',
    claves: 'emoji*, simbolo*, sticker*, codigo barra*',
    respuesta:
      'Todavía no se pueden escribir emojis ni crear códigos de barras aquí. Si ya los tienes como imagen, insértalos y colócalos donde quieras',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'qr',
    titulo: 'Crear un código QR',
    claves:
      'codigo qr, qr, crear qr, crear codigo qr, poner qr, poner codigo qr, hacer qr, hacer codigo qr, generar qr, generar codigo qr, agregar qr, agregar codigo qr, insertar qr, insertar codigo qr, qr enlace*, qr link*, qr pagina web, qr documento*, enlace qr, link qr, cambiar qr, cambiar codigo qr, editar qr, qr dice',
    respuesta:
      'Abre “Código QR”, escribe un enlace o un texto y colócalo en la hoja, listo para escanear. Si luego cambia el enlace, haz doble clic en el código y corrígelo',
    accion: ['qr', 'Crear un código QR'],
  },
  {
    id: 'entodas',
    titulo: 'Poner un logo en todas las páginas',
    claves:
      'logo todas pagina*, logo todas hoja*, imagen todas pagina*, imagen todas hoja*, foto todas pagina*, firma todas pagina*, firma todas hoja*, sello todas pagina*, sello todas hoja*, poner todas pagina*, poner todas hoja*, repetir imagen*, repetir logo*, repetir firma*, repetir pagina*, mismo logo*, misma imagen*, logo cada pagina*, logo cada hoja*, firma cada pagina*, firma cada hoja*, igualar*, logo documento completo, logo todo documento',
    respuesta:
      'Ponlo en una página, tócalo y elige “Poner en todas las páginas”. Sirve para logos, firmas, sellos y textos. Si después lo mueves, “Igualar en todas” deja las demás igual que esa',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'cambiarimagen',
    titulo: 'Cambiar una imagen por otra',
    claves:
      'cambiar imagen*, cambiar foto*, cambiar logo*, reemplazar imagen*, reemplazar foto*, reemplazar logo*, sustituir imagen*, sustituir foto*, sustituir logo*, cambiar logo pdf, otra imagen, otra foto, otro logo, actualizar logo*, actualizar foto*, logo antiguo, logo viejo, logo nuevo',
    respuesta:
      'Toca la imagen y elige “Cambiar por otra imagen”. La nueva entra en el mismo lugar y sin deformarse. Funciona también con las que ya traía el PDF',
  },
  {
    id: 'encabezado',
    titulo: 'Encabezado y pie de página',
    claves:
      'encabezado*, pie pagina*, poner encabezado*, poner pie pagina*, membrete*, cabecera*, texto en todas pagina*',
    respuesta:
      'Escríbelo arriba o al pie con “Añadir texto”, tócalo y elige “Poner en todas las páginas”. Para el número de cada página hay una herramienta aparte: “Numerar páginas”. Si el documento lo escribes aquí, todo eso está en el panel “Hoja”',
    accion: ['texto', 'Añadir texto'],
  },
  {
    id: 'recortar',
    titulo: 'Recortar una imagen',
    claves:
      'recortar, recort* imagen*, recort* foto*, recort* logo*, recortar imagen*, recortar foto*, recortar logo*, recortar firma*, cortar imagen*, cortar foto*, editar imagen*, editar foto*',
    respuesta:
      'Haz doble clic en la imagen que pusiste, o tócala y elige “Recortar”. Arrastra los bordes y pulsa “Listo”. Lo que quitas no se pierde: con “Ver completa” vuelve',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'quitarfondo',
    titulo: 'Quitar el fondo de una imagen',
    claves:
      'quitar fondo, quitar fondo imagen*, quitar fondo foto*, quitar fondo firma*, quitar fondo blanco, fondo transparente, sin fondo, fondo blanco, fondo blanco firma*, fondo blanco imagen*, fondo blanco logo*, fondo blanco sello*, quitar fondo logo*, quitar fondo sello*, borrar fondo*, eliminar fondo*, sacar fondo*, quitar blanco, cuadro blanco, recuadro blanco, devolver fondo',
    respuesta:
      'Pon la foto de tu firma, sello o logo, tócala y elige “Quitar el fondo blanco”. Queda solo la tinta, aunque la foto tenga sombras. Si no te convence, “Devolver el fondo” la deja como estaba',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'brillo',
    titulo: 'Brillo y contraste de una imagen',
    claves:
      'brillo, contraste, brillo imagen*, brillo foto*, oscurecer imagen*, oscurecer foto*, filtro*, mejorar foto*, mejorar imagen*',
    respuesta:
      'Todavía no se puede cambiar el brillo aquí. Ajústalo antes en la galería de tu equipo o celular y luego inserta la imagen. Lo que sí puedes es hacerla más transparente',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'capas',
    titulo: 'Poner una imagen detrás del texto',
    claves:
      'detras texto*, imagen detras*, foto detras*, logo detras*, firma detras*, atras texto*, imagen atras*, debajo texto*, imagen debajo*, delante texto*, adelante texto*, imagen delante*, imagen adelante*, imagen encima*, foto encima*, imagen fondo*, foto fondo*, imagen como fondo, poner fondo*, fondo hoja, traer adelante, enviar atras, imagen tapa*, foto tapa*, logo tapa*, tapa texto*, capa*',
    respuesta:
      'Toca la imagen y elige “Detrás del texto”. Lo escrito se lee encima, también en un documento escaneado. Si dos imágenes se cruzan, ahí mismo aparecen “Subir” y “Bajar”',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'transparencia',
    titulo: 'Hacer transparente una imagen',
    claves:
      'transparen*, imagen transparente*, foto transparente*, logo transparente*, transparencia imagen*, opacidad, translucid*, aclarar imagen*, aclarar foto*, imagen mas clara',
    respuesta: 'Toca la imagen que pusiste y mueve la barra “Transparencia” hasta que quede a tu gusto',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'voltear',
    titulo: 'Voltear una imagen',
    claves:
      'voltear imagen*, voltear foto*, voltear logo*, reflejar*, espejo, efecto espejo, espejo imagen*, espejo foto*, espejo logo*, invertir imagen*, invertir foto*, imagen reves, foto reves',
    respuesta:
      'Toca la imagen que pusiste y elige “Voltear”. En el computador también puedes voltearla de arriba abajo',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'guias',
    titulo: 'Centrar o alinear una imagen',
    claves:
      'centrar imagen*, centrar foto*, centrar logo*, centrar firma*, aline* imagen*, aline* foto*, aline* logo*, aline* firma*, linea* guia*, linea* roja*, se pega sola, se mueve sola',
    respuesta:
      'Arrástrala y aparecerá una línea roja cuando quede centrada o alineada con otra cosa. Si no quieres que se pegue, mantén la tecla Ctrl mientras la mueves',
  },
  {
    id: 'multimedia',
    titulo: 'Audio y video',
    claves:
      'agregar video*, insertar video*, poner video*, audio*, agregar audio*, voz alta, leer voz alta, lee voz alta, mp3, mp4, sonido*',
    respuesta:
      'Los documentos aquí llevan texto, imágenes, notas, sellos y firmas. El audio, el video y la lectura en voz alta no están disponibles. La app de Willay para Android sí lee en voz alta el texto que escaneas',
  },
  {
    id: 'escanear',
    titulo: 'Escanear con el celular',
    claves:
      'escaner, escaneres, escanner, scanner, scan, tiene* escaner, willay escaner, app escaner, usar escaner, escanear, escanea, escaneas, escanean, escanearlo, escaneando, quiero escanear, poder escanear, como escaneo, con que escaneo, camara no abre, no abre camara, escaneo hoja*, escaneo documento con celular, escanear texto*, escanear celular, escanear documento*, escanear hoja*, escanear libro*, escanear dni, escanear pdf, digitalizar, digitalizar documento*, tomar foto*, camara, usar camara, sacar foto*, foto con celular, convertir foto*, foto documento a pdf',
    respuesta:
      'Willay tiene escáner en su app para Android. Con la cámara recorta y endereza la hoja, le quita las sombras y la guarda en PDF, Word o imagen. También copia su texto. La app es gratis y no necesitas una cuenta para escanear. Si ya tienes el escaneo en PDF, ábrelo aquí y pulsa “OCR”',
    accion: ['app', 'Ver la app en Google Play'],
    sugerido: true,
  },
  {
    id: 'leerqr',
    titulo: 'Leer un código QR',
    claves:
      'leer qr, leer codigo qr, escanear qr, escanear codigo*, lector qr, lector codigo*, codigo* barra*, leer codigo*',
    respuesta: 'La app de Willay para Android lee códigos QR y de barras con la cámara de tu celular',
    accion: ['app', 'Ver la app en Google Play'],
  },
  {
    id: 'enlaceweb',
    titulo: 'Poner un enlace en el texto',
    claves:
      'agregar enlace*, agregar link*, poner enlace*, poner link*, insertar enlace*, insertar link*, crear enlace*, hipervinculo*, enlace web, enlace pagina web',
    respuesta:
      'Todavía no se pueden crear enlaces que se abran con un clic. Puedes escribir la dirección completa con “Añadir texto”',
    accion: ['texto', 'Añadir texto'],
  },
  {
    id: 'ortografia',
    titulo: 'Corregir la ortografía',
    claves: 'ortografia, corrector, faltas ortografia, revisar ortografia, gramatica, tildes, acentos',
    respuesta:
      'Todavía no tengo corrector ortográfico. Si ves un error, haz clic en el texto y corrígelo. Para uno que se repite usa “Buscar y reemplazar”',
    accion: ['buscar', 'Buscar y reemplazar'],
  },
  {
    id: 'formularios',
    titulo: 'Formularios',
    claves:
      'formulario*, rellenar, llenar, rellenar formulario*, llenar formulario*, crear formulario*, campo*, casilla*, crear campo*, ficha*, completar datos',
    respuesta:
      'En “Estructura”, pestaña “Formularios”, rellenas los campos del PDF o pones nuevos: un espacio para escribir o una casilla para marcar, con su texto al lado. Quien reciba el PDF podrá completarlos',
    accion: ['estructura', 'Abrir Estructura'],
  },
  {
    id: 'lista',
    titulo: 'Un PDF por cada alumno o cliente',
    claves:
      'constancia*, certificado*, diploma*, lista excel, lista alumno*, combinar lista, combinar correspondencia, correspondencia, masivo*, muchos certificado*, muchas constancia*, un pdf cada, cada alumno*, csv, generar varios',
    respuesta:
      'Usa “Combinar con lista”: relleno tu formulario con cada fila de un Excel o CSV y sale un PDF por persona, hasta 300 a la vez',
    accion: ['lista', 'Combinar con lista'],
  },
  // Firma
  {
    id: 'firma',
    titulo: 'Firmar un documento',
    claves:
      'iniciales, poner iniciales, firmar dedo, firmar mouse, firmar celular, firmar desde celular, firma, firmar, firm*, poner firma*, agregar firma*, anadir firma*, dibujar firma*, guardar firma*, rubrica, firmar pdf, firmar documento*, visto bueno',
    respuesta:
      'Dibuja tu firma, colócala y arrástrala hasta su lugar. Puedo recordarla en este dispositivo para la próxima vez',
    accion: ['firma', 'Abrir Firma y sellos'],
    sugerido: true,
  },
  {
    id: 'sellos',
    titulo: 'Poner un sello',
    claves:
      'sello*, poner sello*, fecha, poner fecha, fecha hoy, agregar sello*, sello fecha, recibido, aprobado, anulado, pagado, confidencial, sello confidencial, estampar',
    respuesta:
      'Tienes sellos como RECIBIDO, APROBADO, PAGADO o URGENTE, con la fecha de hoy si quieres. También puedes escribir el tuyo y elegir su color',
    accion: ['firma', 'Abrir Firma y sellos'],
  },
  {
    id: 'sellopropio',
    titulo: 'Usar el sello de mi institución',
    claves:
      'agregar sello colegio, poner sello colegio, agregar sello empresa, poner sello empresa, sello colegio, sello empresa, sello institucion*, sello propio, mi sello, sello direccion, sello escaneado, foto sello, sello imagen',
    respuesta:
      'Si tienes tu sello en una imagen, insértala y ponla en su lugar. Se ve mejor con fondo transparente. También puedes crear uno con tu propio texto en “Firma y sellos”',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'firmaguardada',
    titulo: 'Mi firma guardada',
    claves:
      'firma guardada, mis firmas, recordar firma, no encuentro firma, donde esta firma, desaparecio firma, se perdio firma, firmas guardadas',
    respuesta:
      'Tus firmas se guardan solo en este dispositivo, hasta cuatro, y aparecen en “Firma y sellos”. En otro equipo, o si borraste los datos del navegador, tendrás que dibujarla otra vez',
    accion: ['firma', 'Abrir Firma y sellos'],
  },
  {
    id: 'firmadigital',
    titulo: 'Firma digital con certificado',
    claves:
      'firma digital, firma electronica, certificado digital, firma certificado*, reniec, validez legal, firma legal, token firma, dnie, dni electronico',
    respuesta:
      'Aquí colocas tu firma dibujada, como en papel. No es una firma digital con certificado, así que si tu trámite la exige necesitarás una herramienta autorizada',
  },
  {
    id: 'fotofirma',
    titulo: 'Usar una foto de mi firma',
    claves: 'foto firma, imagen firma, firma escaneada, subir firma, escanear firma, firma en papel',
    respuesta:
      'Insértala como imagen, tócala y elige “Quitar el fondo blanco”. Queda solo la tinta, como si hubieras firmado en la hoja',
    accion: ['imagen', 'Insertar imagen'],
  },
  {
    id: 'falsificar',
    titulo: 'Alterar documentos oficiales',
    claves:
      'falsific*, documento falso, certificado falso, titulo falso, adulterar, alterar documento*, alterar nota*, nota* libreta, libreta nota*, cambiar calificacion*, calificacion*, trucho, truchar',
    respuesta:
      'Con eso no puedo ayudarte: alterar un documento oficial o de otra persona puede ser un delito. Si el tuyo tiene un error, pide la corrección a quien lo emitió',
  },
  // Páginas
  {
    id: 'navegar',
    titulo: 'Ir de una página a otra',
    claves:
      'siguiente pagina, pagina siguiente, pagina anterior, pasar pagina, pasar siguiente pagina, ir a pagina, cambiar pagina, ver pagina*, ver todas pagina*, bajar pagina*, bajar hoja*, bajo otra hoja, bajar otra hoja, bajar otra pagina, pasar otra hoja, pasar otra pagina, ir otra hoja, ir otra pagina, deslizar*, scroll, rueda raton, cuantas paginas tiene, cuantas hojas tiene, total paginas, ir ultima pagina, ir primera pagina',
    respuesta:
      'Desliza con el dedo o con la rueda del ratón: las páginas van una debajo de otra. En el panel “Páginas” ves cuántas tiene tu documento y, si tocas una, vas directo a ella',
  },
  {
    id: 'libro',
    titulo: 'Ver como libro',
    claves:
      'libro, modo libro, ver libro, ver como libro, vista libro, leer, leer libro*, leer pdf, leer documento*, modo lectura, lectura, pasar hoja*, efecto libro, ver dos pagina*, dos paginas, doble pagina, pagina doble, pantalla completa, revista*, cuento*, novela*',
    respuesta:
      'Tu documento se abre como un libro: pasa las hojas con el dedo, el ratón o las flechas, y toca dos veces para acercar. Si tu PDF trae dos páginas en cada hoja, las separo por ti. También se abre con la tecla B',
    accion: ['libro', 'Ver como libro'],
  },
  {
    id: 'unir',
    titulo: 'Unir dos PDF',
    claves:
      'unir, unir pdf*, juntar, juntar pdf*, combinar, combinar pdf*, fusionar, mezclar, unificar, agregar otro pdf, anadir otro pdf, unir documento*, unir archivo*, un solo pdf, uno dos pdf, uno varios pdf, uno dos archivo*, sumar pdf',
    respuesta:
      'Elige el otro documento y lo pongo al final del que tienes abierto. Tus archivos originales no cambian',
    accion: ['unir', 'Unir otro PDF'],
    sugerido: true,
  },
  {
    id: 'paginas',
    titulo: 'Separar páginas',
    claves:
      'separar, separar pagina*, separar hoja*, dividir, dividir pdf*, extraer, extraer pagina*, extraer hoja*, sacar pagina*, sacar hoja*, partir pdf, cortar pdf, solo una pagina, algunas pagina*',
    respuesta:
      'Escribe qué páginas quieres conservar y en qué orden, por ejemplo 1-3, 5. Las demás salen del documento y puedes deshacerlo',
    accion: ['extraer', 'Elegir páginas'],
  },
  {
    id: 'ordenar',
    titulo: 'Ordenar o eliminar páginas',
    claves:
      'quitar pagina blanco, eliminar pagina blanco, borrar pagina blanco, quitar hoja blanco, mezcl* pagina*, pagina*, hoja*, ordenar pagina*, ordenar hoja*, reordenar, mover pagina*, mover hoja*, eliminar pagina*, eliminar hoja*, borrar pagina*, borrar hoja*, quitar pagina*, quitar hoja*, duplicar pagina*, duplicar hoja*, cambiar orden pagina*',
    respuesta:
      'En el panel “Páginas” de la izquierda arrastra una página para cambiar su orden. Con sus tres puntos puedes duplicarla o eliminarla',
  },
  {
    id: 'agregarpagina',
    titulo: 'Agregar una página',
    claves:
      'agregar pagina*, agregar hoja*, anadir pagina*, anadir hoja*, insertar pagina*, insertar hoja*, pagina nueva, hoja nueva, agregar pagina blanco, agregar hoja blanco, otra hoja, otra pagina, mas hojas, mas paginas',
    respuesta:
      'Abre el panel “Páginas” de la izquierda y pulsa “Añadir página”, al final de la lista. Después arrástrala a su lugar',
  },
  {
    id: 'tamanohoja',
    titulo: 'Tamaño de la hoja',
    claves:
      'cambiar tamano hoja*, cambiar tamano pagina*, tamano hoja*, tamano pagina*, tamano papel, a4, hoja oficio, tamano oficio, tamano carta, margen*, medida* hoja, recortar pagina*, recortar hoja*',
    respuesta:
      'En un documento que escribes aquí, sí: el papel, la posición y los márgenes están en el panel “Hoja”. En un PDF que ya existe todavía no, pero puedes ajustarlo al imprimir, desde las opciones de tu impresora',
  },
  {
    id: 'girar',
    titulo: 'Girar páginas',
    claves:
      'girar, girar pagina*, girar hoja*, rotar, rotar pagina*, voltear, voltear pagina*, de cabeza, horizontal, vertical, echado, al reves',
    respuesta: 'Elige qué páginas girar y hacia dónde',
    accion: ['girar', 'Girar páginas'],
  },
  {
    id: 'numerar',
    titulo: 'Numerar páginas',
    claves:
      'numeros pagina*, agregar numero* pagina*, poner numero* pagina*, poner numero* hoja*, numerar, numerar pagina*, numerar hoja*, numeracion, numero pagina*, foliar, folio*, enumerar',
    respuesta: 'Pongo por ti el número al pie de cada página',
    accion: ['numerar', 'Numerar páginas'],
  },
  {
    id: 'marcaagua',
    titulo: 'Poner una marca de agua',
    claves: 'marca agua, poner marca*, agregar marca*, texto diagonal, texto fondo, borrador diagonal',
    respuesta: 'Escribe el texto y lo pongo en diagonal, semitransparente, sobre las páginas',
    accion: ['marca', 'Poner marca de agua'],
  },
  // Documento
  {
    id: 'comprimir',
    titulo: 'Mi PDF pesa mucho',
    claves:
      'liviano, mas liviano, ligero, aligerar, menos mega*, comprimir, comprimir pdf*, comprim*, pesad*, pesa, pese, pesar, pesa mucho, pese menos, menos peso, peso, bajar peso, reducir, reducir peso, reducir tamano, mega*, mb, muy grande, archivo grande, no deja enviar correo, optimizar',
    respuesta:
      'Elige hasta cuántos MB puede pesar y bajo la calidad de las imágenes poco a poco. El texto no cambia',
    accion: ['comprimir', 'Comprimir este PDF'],
    sugerido: true,
  },
  {
    id: 'proteger',
    titulo: 'Poner contraseña',
    claves:
      'contrasena*, poner contrasena*, proteger, proteger pdf*, clave, poner clave, bloquear, cifrar, encriptar, candado, que nadie abra',
    respuesta: 'Puedes pedir una contraseña para abrir tu PDF. Guárdala bien, porque no se puede recuperar',
    accion: ['proteger', 'Proteger con contraseña'],
  },
  {
    id: 'noeditable',
    titulo: 'Que nadie edite mi PDF',
    claves:
      'nadie edite, nadie pueda editar, nadie pueda modificar, no puedan editar, no se pueda editar, que no editen, evitar editen, solo lectura, evitar copien, no puedan copiar, que no copien, nadie copie, bloquear edicion',
    respuesta:
      'Bloquear solo la edición o la copia todavía no está disponible. Lo que sí puedes es ponerle contraseña, para que lo abra únicamente quien tú quieras',
    accion: ['proteger', 'Proteger con contraseña'],
  },
  {
    id: 'sinclave',
    titulo: 'Un PDF con contraseña',
    claves:
      'sale contrasena, mensaje contrasena, olvide contrasena, olvide clave, no se contrasena, no tengo contrasena, quitar contrasena, quitar clave, desbloquear, pide contrasena, tiene contrasena, pdf protegido, pdf bloqueado, pdf contrasena, pdf clave',
    respuesta:
      'Para abrirlo necesito su contraseña y te la pediré al elegirlo. Si no la tienes, solo puede dártela quien creó el archivo',
    accion: ['abrir', 'Abrir un PDF'],
  },
  {
    id: 'censurar',
    titulo: 'Ocultar datos',
    claves:
      'censur*, ocultar, ocultar dato*, ocultar dni, tapar, tapar dato*, tapar dni, tachar, tachar dato*, dato* personal*, dato* sensible*, dni, ruc, anonimizar, borrar dato*, borrar dni',
    respuesta:
      'Con “Censurar datos” lo que queda bajo el recuadro se borra de verdad, no solo se tapa. También encuentro DNI, RUC, celulares y correos. Revisa el resultado antes de compartirlo',
    accion: ['censurar', 'Censurar datos'],
  },
  {
    id: 'comparar',
    titulo: 'Comparar dos versiones',
    claves:
      'compar*, comparar pdf*, comparar contrato*, diferencia*, que cambio, cambio contrato, version anterior, dos version*, versiones, comparar version*',
    respuesta:
      'Abre la versión anterior y elige la nueva. Te muestro primero los montos y fechas que cambiaron',
    accion: ['comparar', 'Comparar versiones'],
  },
  {
    id: 'flujos',
    titulo: 'Repetir pasos en varios PDF',
    claves:
      'flujo*, varios pdf*, varios archivo*, varios documento*, muchos pdf*, muchos archivo*, muchos documento*, lote*, automatiz*, repetir, todos mis pdf, a la vez, renombrar varios, nombre automatico, poner nombre*, nombre* archivo*',
    respuesta:
      'Con “Flujos en 1 clic” eliges los pasos una sola vez y se aplican a todos tus PDF. También puedo proponerles un nombre según su contenido',
    accion: ['flujos', 'Abrir Flujos'],
  },
  {
    id: 'copiartexto',
    titulo: 'Copiar el texto del PDF',
    claves: 'copiar texto*, extraer texto*, sacar texto*, copiar contenido, txt, solo texto',
    respuesta: 'Te muestro todo el texto en orden de lectura para que lo revises y lo copies',
    accion: ['txt', 'Extraer texto'],
  },
  // Abrir y guardar
  {
    id: 'abrir',
    titulo: 'Abrir un PDF',
    claves:
      'como empiezo, empiezo, comienzo, como comienzo, abrir, abrir pdf*, abrir archivo*, abro, cargar, cargar pdf*, importar, subir pdf*, subir archivo*, subir documento*, empezar, comenzar, otro pdf',
    respuesta: 'Elige el archivo o arrástralo a la ventana. Si tiene contraseña, te la pediré al abrirlo',
    accion: ['abrir', 'Abrir un PDF'],
  },
  {
    id: 'blanco',
    titulo: 'Escribir un documento',
    claves:
      'hacer contrato*, crear contrato*, afiche*, hacer afiche*, escribir documento*, escribir desde cero, escribir como word, escribir trabajo*, hacer trabajo*, blanco, pdf blanco, documento blanco, hoja blanco, pagina blanco, crear pdf*, crear documento*, nuevo pdf, nuevo documento, desde cero, hacer pdf*, hacer carta*, hacer documento*, carta, oficio, solicitud, curriculum, cv, redactar carta*',
    respuesta:
      'En “Documento en blanco” escribes directo en la hoja, como en Word, y al terminar lo descargas en PDF o en Word. Puedes empezar con un formato listo: APA 7, ensayo, texto argumentativo, informe o nota periodística',
    accion: ['blanco', 'Empezar un documento'],
    sugerido: true,
  },
  {
    id: 'apa',
    titulo: 'Trabajo en formato APA 7',
    claves:
      'apa, apa 7, formato apa, trabajo* apa, hacer trabajo* apa, hacer documento* apa, documento* apa, norma* apa, apa septima, septima edicion, trabajo universidad, trabajo universitario*, trabajo monografico, monografia*, hacer monografia*, caratula*, hacer caratula*, portada*, hacer portada*',
    respuesta:
      'Elige “APA 7” al crear el documento. Ya trae la portada, Times New Roman 12, doble espacio, sangrías y el número de página. Mientras escribes, la guía te dice qué falta',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'numericas',
    titulo: 'Citar en IEEE o Vancouver',
    claves:
      'ieee, formato ieee, norma* ieee, cita* ieee, citar ieee, referencia* ieee, trabajo* ieee, vancouver, formato vancouver, norma* vancouver, cita* vancouver, citar vancouver, referencia* vancouver, trabajo* vancouver, cita* numero*, cita* numerica*, citar numero*, numero* corchete*, estilo* cita*, cambiar estilo* cita*, pasar apa ieee, pasar apa vancouver, cambiar apa',
    respuesta:
      'Los dos están al crear el documento: “IEEE” numera las citas así [1] y “Vancouver” así (1). Los números y la lista se ordenan solos. En la pestaña “Fuentes” puedes pasar el mismo trabajo a APA, IEEE o Vancouver',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'tesis',
    titulo: 'Escribir una tesis',
    claves:
      'tesis, hacer tesis, escribir tesis, formato tesis, tesina*, proyecto* tesis, plan* tesis, bachiller, licenciatura, capitulo* tesis, marco teorico, planteamiento problema, dedicatoria, agradecimiento*, matriz consistencia, empastar, empastado',
    respuesta:
      'El formato “Tesis” ya trae portada, dedicatoria, resumen, índices, capítulos, referencias y anexos. Los capítulos se numeran solos y la guía te dice qué falta. Compara los márgenes y el orden con la guía de tu universidad, porque cada una pide lo suyo',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'citas',
    titulo: 'Citas y referencias',
    claves:
      'cita*, citar, como cito, hacer cita*, cita* apa, cita* textual*, referencia*, referencia* bibliografica*, bibliografia*, hacer bibliografia*, fuente* consultada*, citar libro*, citar pagina web, citar articulo*, citar video*, citar autor*, lista* referencia*, doi, isbn, bibtex, mendeley, zotero',
    respuesta:
      'Con “Citar” eliges un libro, un artículo o una página web y la cita entra en tu texto. La lista de referencias se escribe y se ordena sola en APA 7, IEEE o Vancouver. Si pegas el DOI, el ISBN o el enlace, busco los datos por ti',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'ensayo',
    titulo: 'Ensayo o texto argumentativo',
    claves:
      'ensayo*, hacer ensayo*, escribir ensayo*, argumentativo*, texto argumentativo*, texto* expositivo*, argumento*, conector*',
    respuesta:
      'Los dos tienen su formato listo. Cada parte trae una pista de qué escribir, que desaparece al empezar, y en la guía hay conectores para unir tus ideas',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'informe',
    titulo: 'Hacer un informe',
    claves: 'informe*, hacer informe*, escribir informe*, reporte*, hacer reporte*, formato informe*, memorando*, memorandum*',
    respuesta:
      'El formato “Informe” ya trae los datos de entrada (para, de, asunto y fecha), el resumen, los hallazgos y las recomendaciones, con los títulos numerados',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'periodismo',
    titulo: 'Escribir una nota periodística',
    claves:
      'nota periodistica*, nota* prensa, escribir noticia*, hacer noticia*, redactar noticia*, periodismo, periodista*, periodistico*, titular*, bajada',
    respuesta:
      'El formato “Nota periodística” trae titular, bajada, firma, entrada y cuerpo. La guía te avisa si falta una parte, si el titular quedó largo o si no citas a ninguna fuente',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'cronica',
    titulo: 'Crónica, entrevista o reportaje',
    claves:
      'cronica*, hacer cronica*, escribir cronica*, entrevista*, hacer entrevista*, escribir entrevista*, transcribir entrevista*, pregunta* respuesta*, reportaje*, hacer reportaje*, escribir reportaje*',
    respuesta:
      'Cada uno tiene su formato, en el grupo “Periodismo”. En la entrevista, un párrafo que empieza con “¿” se vuelve pregunta solo. La guía revisa el titular, las voces que citas y los párrafos muy largos',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'indice',
    titulo: 'Hacer un índice',
    claves:
      'indice*, hacer indice*, crear indice*, insertar indice*, indice automatico, tabla* contenido*, indice* tabla*, indice* figura*, lista* figura*, lista* tabla*',
    respuesta:
      'En un documento que escribes aquí, pulsa “Insertar índice”. Se arma solo con tus títulos y se pone al día cuando cambian de página. Al tocarlo eliges si lista los títulos, las tablas o las figuras. En el PDF y en Word se puede pulsar para ir a cada parte',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'palabras',
    titulo: 'Contar palabras',
    claves:
      'contar palabra*, cuenta palabra*, cuanta* palabra*, contador palabra*, numero palabra*, cantidad palabra*, contar caracter*, cuanto* caracter*',
    respuesta:
      'Al escribir un documento aquí, abajo ves cuántas palabras llevas. Si seleccionas una parte, cuenta solo esa. En la guía también están los caracteres y el tiempo de lectura',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'abrirword',
    titulo: 'Abrir un Word o Excel',
    claves:
      'word a excel, excel a word, abrir epub, epub, word a pdf, excel a pdf, abrir word*, abrir excel, abrir docx, imagen a pdf, foto a pdf, jpg a pdf, pasar word pdf, convertir word pdf, power point, powerpoint, pptx',
    respuesta:
      'Por ahora solo abro archivos PDF. Desde Word o Excel usa “Guardar como” y elige PDF. Si es una foto, crea un documento en blanco e insértala',
    accion: ['blanco', 'Crear uno en blanco'],
  },
  {
    id: 'exportar',
    titulo: 'Guardar y descargar',
    claves:
      'export*, guard*, guardar pdf*, guardar cambio*, descarg*, descargar pdf*, bajar pdf, bajar archivo, donde guarda*, donde descarga*, terminar',
    respuesta:
      '“Exportar PDF” descarga una copia con tus cambios en la carpeta de descargas. Con la flecha de al lado también sale en Word, Excel, imagen o texto',
    accion: ['exportar', 'Exportar ahora'],
    sugerido: true,
  },
  {
    id: 'word',
    titulo: 'Pasar a Word',
    claves:
      'pdf word, convertir pdf word, pasar pdf word, word, a word, pasar word, convertir word, exportar word, docx, pdf a word, pasar pdf a word, convertir pdf a word',
    respuesta:
      'Puedes sacarlo con texto y tablas editables, o como una imagen por página para conservar el diseño exacto',
    accion: ['word', 'Pasar a Word'],
  },
  {
    id: 'excel',
    titulo: 'Pasar a Excel',
    claves:
      'pdf excel, convertir pdf excel, pasar pdf excel, excel, a excel, pasar excel, convertir excel, exportar excel, xlsx, hoja calculo, pdf a excel, pasar pdf a excel, convertir pdf a excel, tabla* a excel',
    respuesta:
      'Sale una hoja por página, con las tablas que detecto. Dale una mirada a los números antes de usarlos',
    accion: ['excel', 'Pasar a Excel'],
  },
  {
    id: 'aimagen',
    titulo: 'Pasar a imagen',
    claves:
      'pdf imagen, pdf jpg, convertir pdf imagen, convertir pdf jpg, jpg, png, jpeg, a imagen, a jpg, a png, convertir imagen*, pasar imagen*, exportar imagen*, pdf a imagen, pdf a jpg, pdf a foto, pasar pdf a imagen, convertir pdf a imagen, convertir pdf a jpg',
    respuesta: 'Sale una imagen por página, en PNG o JPG. Si eliges varias, las descargo juntas en un ZIP',
    accion: ['png', 'Pasar a imagen'],
  },
  {
    id: 'convertir',
    titulo: 'Convertir a otro formato',
    claves:
      'pdf a powerpoint, pdf powerpoint, pdf a ppt, convertir, convertir pdf*, conversion, transformar, formato, cambiar formato, otro formato, convertir formato',
    respuesta:
      'Tu PDF puede salir en Word, Excel, PNG, JPG o texto. Están en la flecha junto a “Exportar PDF”',
    accion: ['word', 'Pasar a Word'],
  },
  {
    id: 'imprimir',
    titulo: 'Imprimir',
    claves:
      'imprimir pagina*, imprimir hoja*, imprimir solo pagina*, imprim*, impresora, impresion, sacar papel',
    respuesta: 'Exporta tu PDF y ábrelo para imprimirlo con Ctrl+P. Así sale tal como lo ves aquí',
    accion: ['exportar', 'Exportar ahora'],
  },
  {
    id: 'proyecto',
    titulo: 'Guardar para seguir después',
    claves:
      'proyecto*, guardar proyecto, seguir despues, seguir editando, continuar despues, continuar luego, terminar luego, otra computadora, otra pc, ctrl mayus s, llevar otra',
    respuesta:
      'Tu trabajo queda solo en “Mis borradores”, en este equipo. Para seguirlo en otra computadora guarda un proyecto y ábrelo allí con “Abrir PDF”',
    accion: ['proyecto', 'Guardar proyecto'],
  },
  {
    id: 'borradores',
    titulo: 'Mis borradores',
    claves:
      'donde estan documentos, donde estan archivos, ver documentos anteriores, archivos anteriores, documentos anteriores, si cierro ventana, si cierro pagina, cierro ventana, guarda automaticamente, guardado automatico, cuanto tiempo guarda, borrador*, mis borradores, donde esta mi trabajo, donde esta mi documento, perdi mi trabajo, perdi mis cambios, perdi todo, se borro mi, se borro todo, recuperar, recuperar archivo*, recuperar documento*, autoguardado, se guarda solo, cerre sin guardar, si recargo, recargar pagina, recargo pagina, actualizar pagina, refrescar pagina, historial',
    respuesta:
      'Tus cambios se guardan solos en este equipo: la nube de arriba se pone verde cuando ya quedaron. Si recargas la página, sigues donde estabas. Si la cerraste, búscalos en el inicio, en “Mis borradores”. Los PDF con contraseña no se guardan ahí, por seguridad',
  },
  {
    id: 'salir',
    titulo: 'Cerrar el documento',
    claves:
      'cerrar, cerrar documento*, cerrar pdf, cerrar archivo, salir, salgo, como salgo, volver inicio, regresar inicio, ir inicio, inicio, volver atras inicio, pantalla inicio',
    respuesta:
      'Pulsa “Inicio”, arriba a la izquierda. Tu trabajo queda guardado en “Mis borradores” para seguirlo después',
  },
  {
    id: 'drive',
    titulo: 'Google Drive y otras nubes',
    claves:
      'drive, google drive, onedrive, dropbox, icloud, conectar gmail, conectar drive, guardar drive, abrir drive, guardar nube, subir nube',
    respuesta:
      'Todavía no me conecto con Drive ni con otras nubes. Descarga el archivo a tu equipo, edítalo aquí y luego súbelo otra vez',
    accion: ['abrir', 'Abrir un PDF'],
  },
  {
    id: 'compartir',
    titulo: 'Compartir el documento',
    claves:
      'compartir, enviar, enviar correo, enviar pdf*, mandar, mandar pdf*, enlace*, link*, compartir enlace*, pasar por wasap, colaborar, trabajar juntos',
    respuesta:
      'Exporta tu PDF y adjúntalo en tu correo o en WhatsApp. Compartir con un enlace todavía no está disponible',
    accion: ['exportar', 'Exportar ahora'],
  },
  {
    id: 'renombrar',
    titulo: 'Cambiar el nombre',
    claves: 'renombrar, cambiar nombre*, nombre documento, nombre pdf, titulo archivo, nombre archivo',
    respuesta: 'Escribe el nombre nuevo y así se llamará el PDF que descargues',
    accion: ['renombrar', 'Cambiar nombre'],
  },
  // Uso del editor
  {
    id: 'herramientas',
    titulo: 'El menú Herramientas',
    claves: 'herramientas, boton herramientas, menu herramientas, donde estan herramientas, mas herramientas',
    respuesta:
      'El botón “Herramientas” está en la barra del editor. Reúne unir, extraer, girar, numerar, marca de agua, contraseña, censurar, comprimir, comparar y los flujos',
  },
  {
    id: 'estructura',
    titulo: 'Para qué sirve Estructura',
    claves:
      'estructura, que es estructura, boton estructura, orden lectura, mover parrafo*, subir parrafo*, bajar parrafo*, cambiar orden parrafo*, reordenar',
    respuesta:
      'Con “Estructura” subes o bajas los párrafos de la hoja, creas o editas tablas con bordes y pones campos para que otros rellenen',
    accion: ['estructura', 'Abrir Estructura'],
  },
  {
    id: 'zoom',
    titulo: 'Acercar y moverme por la hoja',
    claves:
      'zoom, acercar, alejar, ver grande, ver mas grande, agrandar hoja, muy chico, muy pequeno, mano, manito, desplazar*, moverme, ajustar pagina, vista previa',
    respuesta:
      'Usa los botones + y – de arriba, o pellizca la pantalla en el celular. Con la mano te mueves por la hoja sin cambiar nada',
    accion: ['mano', 'Usar la mano'],
  },
  {
    id: 'tema',
    titulo: 'Modo oscuro',
    claves:
      'modo oscuro, oscuro, tema oscuro, modo claro, modo noche, pantalla negra, fondo negro, cambiar tema, cansa vista',
    respuesta:
      'Cambia entre claro y oscuro con el botón del sol o la luna que está arriba. Tu PDF no cambia de color',
  },
  {
    id: 'atajos',
    titulo: 'Atajos de teclado',
    claves: 'atajo*, teclado, tecla*, combinacion tecla*, ctrl, comandos',
    respuesta:
      'Con una sola tecla: H mano, V editar, T texto, I imagen, F firma, R resaltar, L dibujar, N nota y M herramientas. Con Espacio te mueves por la hoja. También puedes copiar y pegar objetos, textos o capturas con Ctrl+C y Ctrl+V. Con la tecla ? ves la lista completa',
    accion: ['atajos', 'Ver ayuda y atajos'],
  },
  {
    id: 'guia',
    titulo: 'Ver la guía',
    claves:
      'guia, tutorial, video*, aprender, ensename, como se usa, como uso, como funciona, no se usar, primera vez, soy nuevo, soy nueva, manual, instrucciones, explicame paso, empezar usar',
    respuesta: 'Te muestro lo principal del editor en un recorrido corto',
    accion: ['guia', 'Ver la guía'],
  },
  {
    id: 'celular',
    titulo: 'Usarlo en el celular',
    claves: 'celular, cel, movil, android, iphone, tablet, ipad, funciona celular, telefono',
    respuesta:
      'Sí funciona. Entra a editor.willayedu.com desde el navegador de tu celular y toca para seleccionar, escribir o firmar',
  },
  {
    id: 'instalar',
    titulo: 'Instalar el editor',
    claves:
      'permiso* administrador, permisos, instal*, instalar programa, instalar editor, descargar programa, descargar editor, programa, requisitos, windows, mac, linux',
    respuesta:
      'No necesitas instalar nada: entra a editor.willayedu.com desde cualquier navegador actualizado',
  },
  {
    id: 'appwillay',
    titulo: 'La app de Willay',
    claves:
      'app, aplicacion, app willay, aplicacion willay, willay tiene* app, tiene* app, hay app, app celular, app android, descargar app, descargar willay, bajar willay, instalar willay, descargar aplicacion, instalar app, instalar aplicacion, bajar app, apk, play store, google play, playstore, que tiene app, para que sirve app',
    respuesta:
      'La app de Willay está en Google Play para Android. Trae escáner de documentos, asistencia con código QR, comunicados y los cursos de Willay Academy. El editor de PDF no se instala: se usa desde el navegador',
    accion: ['app', 'Ver la app en Google Play'],
  },
  {
    id: 'appiphone',
    titulo: 'La app en iPhone',
    claves:
      'app iphone, aplicacion iphone, app store, app ios, app apple, app ipad, escaner iphone, escanear iphone, willay iphone, descargar iphone, instalar iphone',
    respuesta:
      'La app de Willay por ahora está en Android, y la de iPhone llegará pronto. Mientras tanto, el editor sí funciona en el navegador de tu iPhone, y puedes escanear una hoja con la app Notas y abrir ese PDF aquí',
  },
  {
    id: 'version',
    titulo: 'Versión y novedades',
    claves: 'version, que version, novedad*, actualiz*, nueva funcion, que hay nuevo, ultima version',
    respuesta:
      'Al entrar a editor.willayedu.com siempre usas la última versión. Lo más nuevo: notas de colores, “Flujos en 1 clic” y comparar dos versiones de un PDF',
  },
  {
    id: 'limitearchivo',
    titulo: 'Tamaño máximo de un archivo',
    claves:
      'tamano maximo, limite tamano, peso maximo, cuantas paginas, cuanto puede pesar, archivo muy grande, limite paginas, limite megas, pdf muy grande',
    respuesta:
      'Depende de la memoria de tu equipo, porque todo se procesa ahí. Si un PDF muy grande va lento, comprímelo o sepáralo en partes',
    accion: ['comprimir', 'Comprimir este PDF'],
  },
  {
    id: 'navegador',
    titulo: 'Qué navegador usar',
    claves:
      'navegador*, que navegador, chrome, edge, firefox, safari, opera, brave, internet explorer, windows 7, funciona chrome, computadora antigua, pc antigua, laptop antigua',
    respuesta:
      'Te recomiendo Chrome o Edge actualizados, que es donde más lo probamos. En una computadora modesta, cierra otras pestañas y verás que va más rápido',
  },
  {
    id: 'equipos',
    titulo: 'Usarlo en varios equipos',
    claves:
      'cuantas personas, dos computadoras, varias computadoras, varios equipos, dos equipos, usarlo trabajo, usarlo casa, en cuantas computadoras, mi familia',
    respuesta:
      'Úsalo en todos los equipos que quieras, sin instalar nada. Cada uno guarda sus propios borradores y firmas',
  },
  {
    id: 'sininternet',
    titulo: 'Usarlo sin internet',
    claves: 'sin internet, sin conexion, offline, sin wifi, sin datos, necesita internet, gasta datos',
    respuesta:
      'Necesitas internet para abrir la página. Después tu PDF se procesa en tu propio equipo, sin enviarse a ningún lado',
  },
  {
    id: 'idioma',
    titulo: 'Idioma',
    claves: 'idioma*, ingles, english, quechua, portugues, cambiar idioma',
    respuesta:
      'El editor está en español. Puedes editar documentos en otros idiomas, y al reconocer un escaneo eliges el idioma del texto',
  },
  // Cuenta, planes y confianza
  {
    id: 'planes',
    titulo: 'Planes y precios',
    claves:
      'ganan dinero, quien paga, cuantas veces, descuento*, promocion*, oferta*, estudiante*, universitario*, caro, barato, cancelar plan, mi plan, plan, planes, precio*, cuesta, cobran, cuanto cuesta, cuanto vale, cuanto cobran, cuanto es, costo*, pagar, pago*, gratis, gratuito, suscri*, plus, pro, premium, mensual*, anual*, limite*, cuantos documento*, comprar, tarifa*',
    respuesta:
      'Todas las herramientas son gratis, con ' +
      GRATIS_AL_MES +
      ' documentos al mes sin sello de Willay. Después puedes seguir y los nuevos llevan uno pequeño. ' +
      (VENTAS
        ? 'Con Plus no hay sello ni límite: S/ ' +
          PRECIO_PLUS +
          ' al mes o S/ ' +
          PRECIO_PLUS_ANUAL +
          ' al año. Los planes con IA llegarán muy pronto'
        : 'Los planes de pago llegarán pronto'),
    accion: ['planes', 'Ver planes'],
  },
  {
    id: 'sellowillay',
    titulo: 'El sello de Willay en mi PDF',
    claves:
      'mas documentos, acabaron documento*, acabo gratis, cuando reinicia, reinicia conteo, conteo, quitar sello*, quitar marca*, quitar marca agua, sale sello*, sale marca*, sello willay, marca willay, sin marca*, sin sello*, aparece marca*, aparece sello*, sacar sello*, sacar marca*',
    respuesta:
      'Ese sello aparece cuando pasas los ' +
      GRATIS_AL_MES +
      ' documentos gratis del mes. El conteo se reinicia cada mes, y volver a exportar el mismo documento no gasta otro',
    accion: ['planes', 'Ver planes'],
  },
  {
    id: 'mediospago',
    titulo: 'Medios de pago',
    claves:
      'me cobraron, cobraron, mi dinero, quiero dinero, devolver dinero, yape, plin, pagar yape, pagar plin, pagar tarjeta*, como pago, metodo* pago, medio* pago, forma* pago, tarjeta*, visa, mastercard, paypal, transferencia, deposito, factura*, boleta*, recibo, reembolso, devolucion, cancelar suscripcion, ya pague',
    respuesta: VENTAS
      ? 'Se paga con Yape o Plin. En “Planes” elige Plus, escanea el QR y avísanos con el botón “Ya pagué”. Te respondemos con un enlace que activa tu plan. Para boletas, factura o devoluciones, habla con un asesor'
      : 'Todavía no cobramos nada ni pedimos datos de pago. Si alguien te pide un pago a nombre de Willay Editor, avísale a un asesor',
    accion: ['planes', 'Ver planes'],
  },
  {
    id: 'activarplan',
    titulo: 'Activar o renovar mi plan',
    claves:
      'activar plan, activar plus, activar codigo, codigo activacion, tengo codigo, donde pongo codigo, no funciona codigo, codigo no funciona, enlace no funciona, renovar, renovar plan, vencio plan, vence plan, cuando vence, plan vencido, ya soy plus, pasar plan otra computadora',
    respuesta: VENTAS
      ? 'Abre el enlace que te enviamos o pégalo en “Planes”, abajo, donde dice “¿Ya pagaste?”. Ahí también ves hasta cuándo está activo. Si usas otro equipo, abre el mismo enlace en él'
      : 'Los planes de pago todavía no están a la venta. Mientras tanto usas todas las herramientas gratis',
    accion: ['planes', 'Ver planes'],
  },
  {
    id: 'instituciones',
    titulo: 'Para colegios e instituciones',
    claves:
      'colegio*, institucion*, escuela*, empresa*, universidad*, docente*, profesor*, director*, licencia* colegio*, varios usuarios, cotizacion*, cotizar, convenio, demo',
    respuesta:
      'Tenemos un plan para instituciones, y es gratis para las que ya usan el sistema de asistencia de Willay. Un asesor puede ver tu caso. También puedes conocernos en willayedu.com',
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'cuenta',
    titulo: 'Mi cuenta',
    claves:
      'cuenta, cuentas, necesito cuenta, registr*, iniciar sesion, login, crear cuenta, usuario, mi perfil, cerrar sesion, sincronizar, gmail, correo google',
    respuesta:
      'No necesitas una cuenta: abre tu PDF y empieza. Tus borradores se guardan solo en este equipo',
  },
  {
    id: 'privacidad',
    titulo: '¿Mis archivos son privados?',
    claves:
      'estafa, es estafa, fraude, es legal, venden datos, espian, espias, ves pantalla, ver pantalla, puedes ver documento, puedes ver pdf, borrar mis datos, peligros*, riesgo*, guardan informacion, guardan datos, mi informacion, mis datos, privacidad, privad*, segur*, seguridad, es seguro, nube, servidor*, internet, suben, suben archivo*, alguien ve, quien ve, pueden ver, confiable, confianza, confiar, puedo confiar, robar, roban, virus, guardan mis pdf, guardan mis archivos, confidencialidad',
    respuesta:
      'Tus PDF se procesan en tu propio equipo y no se suben a ningún servidor. Nadie de Willay puede verlos',
  },
  {
    id: 'ia',
    titulo: 'Max AI, el asistente',
    claves:
      'cuando asistente, asistente disponible, cuando sale ia, leer pdf, lee pdf, que dice pdf, leer documento, lee documento, que dice documento, de que trata pdf, ia, inteligencia artificial, resum*, resumir pdf*, chatgpt, asistente ia, max ai, max ia, preguntar documento, explicame documento, redactar, analizar documento',
    respuesta:
      'Max AI, el asistente con inteligencia artificial, estará disponible muy pronto. Podrás pedirle resúmenes y hacerle preguntas sobre tu documento',
  },
  {
    id: 'quespdf',
    titulo: '¿Qué es un PDF?',
    claves: 'que es pdf, que significa pdf, para que sirve pdf, que es documento pdf',
    respuesta:
      'Es un tipo de archivo que se ve igual en cualquier equipo o celular. Por eso se usa para contratos, constancias y trámites',
  },
  {
    id: 'plantillas',
    titulo: 'Plantillas y modelos',
    claves:
      'plantilla*, modelo*, modelo contrato, modelo carta, formato contrato, formato carta, necesito formato, tienen formato*',
    respuesta:
      'Al crear un documento puedes empezar con APA 7, ensayo, texto argumentativo, informe o nota periodística. Para un contrato o una carta, usa la hoja en blanco o abre un PDF tuyo como modelo',
    accion: ['blanco', 'Empezar un documento'],
  },
  {
    id: 'legal',
    titulo: 'Términos y privacidad',
    claves:
      'terminos, terminos condiciones, terminos privacidad, condiciones uso, politica*, politica privacidad, aviso legal, proteccion datos',
    respuesta:
      'Los términos y la política de privacidad de Willay están en willayedu.com, al final de la página',
  },
  {
    id: 'redes',
    titulo: 'Redes y página web',
    claves: 'redes sociales, facebook, instagram, tiktok, youtube, linkedin, pagina web, su pagina web',
    respuesta: 'Puedes conocernos en willayedu.com. Ahí está todo lo que hace Willay para los colegios',
  },
  {
    id: 'original',
    titulo: '¿Se cambia mi archivo original?',
    claves: 'original, archivo original, cambia original, modifica original, dana archivo, malogra archivo',
    respuesta:
      'Tu archivo original no se toca. Trabajas sobre una copia y al exportar se descarga un PDF nuevo',
  },
  {
    id: 'willay',
    titulo: '¿Qué es Willay?',
    claves:
      'willay, que es willay, que tiene willay, willay tiene, que hace willay, que ofrece*, ofrece* willay, para que sirve willay, empresa willay, plataforma, plataforma willay, servicio*, que servicio*, producto*, que producto*, que mas tiene*, que mas ofrece*',
    respuesta:
      'Willay ayuda a los colegios e instituciones a controlar la asistencia y avisar a las familias. También tiene una app con escáner de documentos, cursos en Willay Academy y este editor de PDF. Conócelo en willayedu.com',
  },
  {
    id: 'asistencia',
    titulo: 'Control de asistencia',
    claves:
      'asistencia*, como funciona asistencia, control asistencia, sistema asistencia, registrar asistencia, marcar asistencia, tomar asistencia, pasar lista, asistencia qr, asistencia tarjeta*, credencial*, tardanza*, puntualidad, hora entrada, hora ingreso, registrar entrada*, registrar ingreso*',
    respuesta:
      'Willay registra entradas y salidas con código QR o tarjeta y avisa al instante a las familias. Si se corta internet, las lecturas hechas con la cámara se guardan y se envían después. Un asesor puede explicarte cómo sería en tu institución',
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'familias',
    titulo: 'Comunicados y libretas',
    claves:
      'comunicado*, libreta*, ver libreta*, descargar libreta*, ver nota* hijo*, nota* hijo*, nota* hija*, mi hijo*, hijo*, hija*, asistencia hijo*, asistencia hija*, padre* familia, apoderado*, aviso* familia*',
    respuesta:
      'La asistencia, los comunicados y las libretas se ven en la app de Willay con la cuenta de tu institución. Cada institución decide cuáles activa',
    accion: ['app', 'Ver la app en Google Play'],
  },
  {
    id: 'academy',
    titulo: 'Cursos de Willay Academy',
    claves:
      'willay academy, academy, academia, curso*, que curso*, curso* excel, curso* python, aprender excel, aprender python, python, capacitacion*, clase*',
    respuesta:
      'Willay Academy tiene cursos de Excel y Python, con lecciones cortas y ejercicios que se corrigen solos. Están en la app de Willay y entras con tu cuenta personal',
    accion: ['app', 'Ver la app en Google Play'],
  },
  {
    id: 'traducir',
    titulo: 'Traducir un documento',
    claves:
      'traduc*, traducir pdf*, traducir documento*, traducir texto*, traducir ingles, pasar ingles, pasar espanol',
    respuesta:
      'El editor todavía no traduce. La app de Willay para Android sí traduce el texto que escaneas con la cámara',
    accion: ['app', 'Ver la app en Google Play'],
  },
  {
    id: 'quienes',
    titulo: '¿Quién hizo Willay Editor?',
    claves:
      'creador, quien es creador, fundador, dueno, propietario, desarrollador, programador, quien esta detras, quien hizo, quien creo, quien te creo, quienes son, quien hizo willay, quien creo willay, creador willay, dueno willay, de donde son, codigo abierto, codigo fuente, licencia, open source',
    respuesta:
      'Willay Editor es parte de Willay, plataforma para colegios. Está hecho a partir de Pliego, un editor de código abierto. Conócenos en willayedu.com',
  },
  {
    id: 'sugerencia',
    titulo: 'Dar una sugerencia',
    claves:
      'sugerencia*, sugerir, idea*, recomendacion*, falta una opcion, deberian, agreguen, me gustaria que, queja*, reclamo*, reclamar, felicitar',
    respuesta: 'Nos ayuda mucho saberlo. Escríbelo tal como lo piensas y un asesor lo recibirá',
    accion: ['equipo', 'Hablar con un asesor'],
  },
  // Cuando algo sale mal
  {
    id: 'noedita',
    titulo: 'No puedo editar el texto',
    claves:
      'no puedo editar, no deja editar, no puedo cambiar texto*, no puedo escribir, no puedo seleccionar, no selecciona, no puedo modificar, no me deja escribir, no edita',
    respuesta:
      'Lo más probable es que esa página sea un escaneo, es decir, una foto. Reconoce el texto primero y después podrás cambiarlo',
    accion: ['ocr', 'Reconocer texto'],
    problema: true,
  },
  {
    id: 'noabre',
    titulo: 'Mi PDF no abre',
    claves:
      'no abre, no puedo abrir, no abre pdf, no carga pdf, no carga archivo, archivo danado, pdf danado, corrupto, no reconoce archivo, no me deja abrir, no deja subir',
    respuesta:
      'Revisa que termine en .pdf y que se abra en otro programa. Si lo descargaste de un correo o de WhatsApp, descárgalo otra vez, porque puede haber llegado incompleto',
    accion: ['abrir', 'Probar de nuevo'],
    problema: true,
  },
  {
    id: 'nodescarga',
    titulo: 'No se descarga mi PDF',
    claves:
      'no descarga, no se descarga, no exporta, no guarda, no puedo guardar, no puedo exportar, no puedo descargar, no encuentro mi archivo, no encuentro pdf, donde quedo, no me deja descargar, no me deja guardar',
    respuesta:
      'Mira primero en la carpeta Descargas de tu equipo. Si no está, tu navegador puede estar bloqueando la descarga: busca el aviso junto a la dirección, permítela y exporta otra vez',
    accion: ['exportar', 'Exportar otra vez'],
    problema: true,
  },
  {
    id: 'lento',
    titulo: 'El editor va lento',
    claves:
      'no carga, pagina no carga, web no carga, no carga pagina, sale blanco, lento, lenta, va lento, muy lento, demora*, tarda*, se cuelga, colgado, se traba, trabado, congel*, no responde, se queda cargando, pantalla blanca, pantalla en blanco, se cierra solo, se cierra sola, pega',
    respuesta:
      'Cierra otras pestañas y programas, y recarga la página, que sigues donde estabas. Si el PDF es muy pesado, comprimirlo ayuda bastante',
    accion: ['comprimir', 'Comprimir este PDF'],
    problema: true,
  },
  {
    id: 'letradistinta',
    titulo: 'La letra sale distinta',
    claves:
      'letra no parece, no parece letra, letra distinta, letra diferente, letra sale diferente, letra sale distinta, letra cambia sola, letra rara, letra no igual, no misma letra, fuente distinta, fuente diferente, sale simbolos, simbolos raros, letras raras, caracteres raros, cuadraditos',
    respuesta:
      'Pasa cuando el PDF no trae completa su letra original. Haz clic en el texto y elige en propiedades la fuente que más se parezca. Si se ve mal, un asesor puede revisarlo',
    problema: true,
  },
  {
    id: 'encima',
    titulo: 'El texto se junta o se corta',
    claves:
      'encima, letras encima, texto encima, superpuesto*, se cruza*, letras juntas, texto se junta, se corta, texto corta*, no entra, no cabe, texto se sale, sobrepuesto*',
    respuesta:
      'Haz clic en ese texto y estira el cuadro con los controles de los lados, o baja un poco el tamaño de letra. Con Ctrl+Z vuelves a como estaba',
    problema: true,
  },
  {
    id: 'botongris',
    titulo: 'Un botón está gris o no responde',
    claves:
      'boton gris, esta gris, boton desactivado, no deja clic, no deja hacer clic, boton no funciona, no puedo hacer clic, no responde boton, boton no hace nada',
    respuesta:
      'Un botón gris está esperando algo: que elijas un archivo, completes un dato o selecciones un elemento de la hoja. Si aun así no responde, recarga la página, que sigues donde estabas',
    problema: true,
  },
  {
    id: 'aviso',
    titulo: 'Me sale un aviso',
    claves:
      'sale aviso, sale mensaje, sale un mensaje, aparece aviso, aparece mensaje, que significa aviso, que significa mensaje, mensaje error, sale error',
    respuesta:
      'Escríbeme qué dice, tal como aparece, y te digo qué hacer. Si prefieres, un asesor puede revisarlo contigo',
    accion: ['equipo', 'Hablar con un asesor'],
    problema: true,
  },
  {
    id: 'desordenado',
    titulo: 'Se desordenó el diseño',
    claves:
      've feo, ve raro, desorden*, desconfigur*, cambio diseno, diseno cambia, movio todo, se movio, perdio formato, pierde formato, descuadr*, diseno diferente',
    respuesta:
      'Vuelve atrás con Ctrl+Z hasta que quede bien. Si pasó al convertir a Word, elige “una imagen por página”, que conserva el diseño exacto',
    problema: true,
  },
  {
    id: 'borroso',
    titulo: 'Se ve borroso',
    claves:
      'borros*, ve borroso, sale borroso, firma borrosa, imagen borrosa, texto borroso, pixelad*, mala calidad, baja calidad, perdio calidad, se ve mal, no se ve bien, no se lee',
    respuesta:
      'Acerca la hoja con el botón + para verla con detalle. Si se nota después de comprimir, vuelve a tu archivo original y elige un tamaño mayor. En un escaneo depende de la foto',
    problema: true,
  },
  {
    id: 'ocrmal',
    titulo: 'El escaneo se reconoce mal',
    claves:
      'ocr mal, reconoce mal, no reconoce texto, no reconoce letra*, letra a mano, manuscrito, escrito a mano, escaneo borroso, foto borrosa',
    respuesta:
      'El reconocimiento necesita una imagen nítida, derecha y con buena luz. La letra a mano no se reconoce bien. Prueba con otra foto y revisa el idioma elegido',
    accion: ['ocr', 'Reconocer texto'],
    problema: true,
  },
]

/** Conversación que no es sobre una función. `{dia}` y `{hora}` se reemplazan por los de ahora. */
export type Charla = {
  id: string
  claves: string
  textos: string[][]
  accion?: [Accion, string]
  /** Ofrece temas para seguir. */
  sugerir?: boolean
  /** Se contesta aunque de paso se nombre una función del editor. */
  manda?: boolean
}
export const charlas: Charla[] = [
  {
    id: 'hola',
    claves:
      'oye, oye max, oe, max, disculpe, amigo, senor, senorita, estimado*, hola, holi, hey, alo, buenas, buenos dias, buen dia, buenas tardes, buenas noches, que tal, saludos, hi, hello',
    textos: [['¡Hola! Cuéntame, ¿qué quieres hacer con tu PDF?'], ['¡Hola! ¿En qué te ayudo?']],
  },
  {
    id: 'causa',
    manda: true,
    claves:
      'habla causa, causa, causita, habla, habla pues, habla barrio, habla mano, habla max, que fue, que fue causa, que tal causa, broder, brother, bro, hermano, hermanito, mi pata, pata, chochera, bateria, oe causa, que hay causa, que mas pues, manito causa',
    textos: [
      ['¡Habla! Por aquí Max, listo para darte una mano', '¿Qué hacemos con tu PDF?'],
      ['¡Qué fue! Aquí firme', 'Cuéntame qué necesitas y lo sacamos al toque'],
    ],
  },
  {
    id: 'palta',
    claves:
      'que palta, palta, que roche, roche, pucha, puchica, asu, asu mare, asumare, ala, alucina, que pina, salado, estoy salado, la fregue, me fregue, que fea',
    textos: [['Uy, calma, que tiene arreglo', 'Cuéntame qué pasó y lo vemos juntos']],
    sugerir: true,
  },
  {
    id: 'manyas',
    claves: 'manyas, me manyas, captas, me captas, ya manyas, cachas, sabes a que me refiero',
    textos: [['Te sigo. Dime qué quieres hacer con tu documento y te abro la herramienta']],
    sugerir: true,
  },
  {
    id: 'comoestas',
    claves:
      'como estas, como te va, como andas, como te sientes, como amaneciste, como va, que haces, que cuentas, que hay, todo bien, y tu, y tu que tal',
    textos: [
      ['¡Muy bien, gracias por preguntar!', '¿En qué te ayudo hoy?'],
      ['Todo en orden por aquí, listo para ayudarte', '¿Qué tienes para hoy?'],
    ],
  },
  {
    id: 'bien',
    claves: 'bien, muy bien, todo tranquilo, aqui trabajando, estoy bien, yo bien, bien gracias',
    textos: [['¡Qué gusto! ¿Qué quieres hacer con tu PDF?']],
  },
  {
    id: 'ayudas',
    claves:
      'un favor, favor, hazme favor, pedirte algo, pedir favor, cuento algo, contarte algo, contar algo, decirte algo, decir algo, ayudas, tu ayudas, puedes ayudar*, podrias ayudar*, ayudar*, ayudenme, auxilio, socorro, puedo preguntar*, te puedo preguntar, puedo hacerte pregunta, te hago pregunta, hacer consulta, tengo problema, tengo una consulta, estoy perdido, estoy perdida, no se que hacer, no se por donde empezar, por donde empiezo, que hago, que hago ahora, necesito algo, quiero algo, me explicas, me ensenas',
    textos: [
      [
        '¡Claro que sí! Para eso estoy',
        'Cuéntame qué quieres hacer con tu documento, o elige uno de estos temas',
      ],
      ['¡Por supuesto! Dime con confianza', '¿Qué necesitas hacer? Por aquí van los temas que más me piden'],
    ],
    sugerir: true,
  },
  {
    id: 'presente',
    claves:
      'estas ahi, sigues ahi, hay alguien, alguien ahi, me escuchas, me lees, me entiendes, me copias, probando, prueba, test, testing, contesta, respondeme, responde',
    textos: [['Aquí estoy, te leo', '¿En qué te ayudo?'], ['¡Presente! Dime qué necesitas']],
  },
  {
    id: 'noentiendo',
    claves:
      'repite, repitelo, puedes repetir, explicame mejor, mas despacio, ejemplo, dame ejemplo, muestrame, no te entiendo, no entiendo, no entiendo nada, no entendi, no comprendo, me confundes, muy complicado, es dificil, muy dificil, no me sale, no puedo, no se como',
    textos: [
      [
        'Tranquilidad, lo vemos por partes',
        'Dime qué quieres lograr con tu documento, por ejemplo “quiero firmar un contrato”, y te abro lo que necesitas',
      ],
    ],
    sugerir: true,
  },
  {
    id: 'hazlo',
    claves: 'hazlo tu, hacerlo tu, hazlo por mi, puedes hacerlo, lo haces tu, haz tu, hazme',
    textos: [['Yo te abro la herramienta y tú decides cada cambio', '¿Qué necesitas hacer?']],
    sugerir: true,
  },
  {
    id: 'personas',
    manda: true,
    claves: 'conoces a, conocer a, conoces, conocer, quien es, sabes quien es, has visto a, busco a',
    textos: [
      [
        'No comparto información de personas, por respeto a su privacidad',
        'Si buscas a alguien del equipo de Willay, un asesor puede comunicarte',
      ],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'dudando',
    claves:
      'esa, eso, ese, que sigue, ahora que, y ahora, m, hm, mmm, mm, hmm, aja, ah, eh, oh, este, uy, ups, a ver, veamos, nose, no se',
    textos: [['Con calma. Si no sabes por dónde empezar, prueba con uno de estos']],
    sugerir: true,
  },
  {
    id: 'ingles',
    claves:
      'how, please, help, sign, thanks, thank you, can you, what, where, my file, merge, download, i need, i want, do you',
    textos: [
      [
        'Sorry, I only speak Spanish for now',
        'Prueba con una palabra, por ejemplo “firmar”, “unir” o “descargar”',
      ],
    ],
    sugerir: true,
  },
  {
    id: 'documento',
    claves: 'pdf, documento*, archivo*',
    textos: [
      ['Perfecto, ¿qué quieres hacer con tu documento?'],
      ['Muy bien. Dime qué necesita tu documento y te abro la herramienta'],
    ],
    sugerir: true,
  },
  {
    id: 'oficio',
    claves:
      'abogad*, contador*, ingenier*, secretari*, administrativ*, medico*, psicolog*, arquitect*, emprended*, oficina, trabajo oficina, para mi trabajo, tarea*, practica*, tramite*, expediente*',
    textos: [
      [
        '¡Qué bien! Aquí puedes dejar listos tus documentos: corregirlos, firmarlos, unirlos o bajarles el peso',
        '¿Qué necesitas hoy?',
      ],
    ],
    sugerir: true,
  },
  {
    id: 'otracosa',
    claves:
      'otra cosa, es otra cosa, algo mas, no es eso, eso no, no era eso, ninguna esas, ninguno esos, ninguna opcion, no ayudaste, no me ayudaste, no me sirvio, no quiero eso',
    textos: [['De acuerdo. Cuéntame con otras palabras qué necesitas, o te comunico con un asesor']],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'cortesia',
    claves:
      'buen provecho, salud, bendiciones, dios bendiga, cuidate, que descanses, buen fin semana, igualmente, saludos a todos',
    textos: [['¡Igualmente, muchas gracias!', 'Aquí estoy si necesitas algo']],
  },
  {
    id: 'lentomax',
    manda: true,
    claves:
      'eres lento, eres muy lento, respondes lento, contestas lento, escribes lento, por que demoras, demoras mucho, demoras en responder, apurate',
    textos: [['Tienes razón, voy más directo', '¿Qué necesitas hacer con tu PDF?']],
    sugerir: true,
  },
  {
    id: 'espera',
    claves:
      'espera, esperame, un momento, un ratito, un rato, ya vuelvo, ahorita, dame un segundo, un segundo, dejame ver, voy a probar, voy a intentar, dejame intentar',
    textos: [['Claro, tómate tu tiempo. Aquí te espero'], ['Sin apuro. Me avisas cómo te fue']],
  },
  {
    id: 'perdon',
    claves: 'perdon, perdona, disculpa*, lo siento, me confundi, sorry, molestia, no quise',
    textos: [['No hay nada que disculpar', 'Sigamos, ¿qué necesitas?']],
  },
  {
    id: 'risa',
    claves:
      'jaja*, jeje*, jiji*, ja ja, je je, lol, xd, que risa, que gracioso, me haces reir, bromeas, broma',
    textos: [['¡Me alegra sacarte una sonrisa!', '¿Seguimos con tu documento?']],
  },
  {
    id: 'fiestas',
    claves:
      'feliz navidad, navidad, feliz ano nuevo, feliz ano, felices fiestas, prospero ano, fiestas patrias, feliz dia, feliz cumpleanos, es mi cumpleanos, mi cumple',
    textos: [
      [
        '¡Muchas gracias! Que lo pases muy bien con los tuyos',
        'Y si hay un documento pendiente, lo sacamos juntos',
      ],
    ],
  },
  {
    id: 'edad',
    claves: 'cuantos anos tienes, que edad tienes, tu edad, cuando naciste, cuando es tu cumpleanos',
    textos: [['Nací con Willay Editor, así que soy bastante joven', 'Eso sí, de PDF ya sé un montón']],
  },
  {
    id: 'vives',
    claves: 'donde vives, donde estas, de donde eres, donde naciste, de que pais eres',
    textos: [['Vivo dentro del editor, así que siempre me encuentras aquí', '¿Te ayudo con algo?']],
  },
  {
    id: 'animal',
    claves:
      'que animal eres, eres perro, eres un perro, eres zorro, eres un zorro, eres gato, eres un gato, eres hombre, eres mujer, eres nino, tienes novia, tienes novio, tienes hijos, tienes familia, estas casado, estas soltero',
    textos: [
      [
        'Soy Max, el compañero de Willay: naranja, orejón y fanático de los documentos ordenados',
        '¿Ordenamos el tuyo?',
      ],
    ],
  },
  {
    id: 'gustos',
    claves:
      'que te gusta, te gusta, cual es tu favorit*, tu favorit*, color favorito, comida favorita, que comes, que tomas, duermes, descansas, te cansas, te aburres, tienes sentimientos, sientes, eres feliz, que suenas, tienes hambre, tienes sueno, cuanto ganas, te pagan',
    textos: [
      [
        'Como asistente automático no como ni duermo, pero disfruto dejar un PDF impecable',
        '¿Le damos una mirada al tuyo?',
      ],
    ],
  },
  {
    id: 'inteligente',
    claves:
      'eres inteligente, eres listo, que tan inteligente, sabes todo, lo sabes todo, sabes mucho, eres mejor que, aprendes, estas entrenado, usas chatgpt, eres chatgpt, eres claude, eres gemini',
    textos: [
      [
        'Sé bastante de este editor y respondo con lo que el equipo de Willay me enseñó',
        'Si algo se me escapa, un asesor lo ve contigo',
      ],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'consejo',
    claves:
      'consejo*, recomiendas, que me recomiendas, truco*, tip, tips, dato curioso, ensename algo, sorprendeme, dime algo, algo util, que hay interesante',
    textos: [
      [
        'Un truco: si haces siempre los mismos pasos, guárdalos en “Flujos en 1 clic” y repítelos en todos tus PDF',
      ],
      [
        'Un truco: antes de aceptar un contrato corregido, compáralo con el anterior. Te muestro qué montos y fechas cambiaron',
      ],
      [
        'Un truco: para ocultar un DNI usa “Censurar datos”. Un recuadro negro encima solo lo tapa, y el dato sigue ahí',
      ],
      ['Un truco: con la tecla T añades texto y con la N pegas una nota'],
    ],
  },
  {
    id: 'otros',
    manda: true,
    claves:
      'adobe, acrobat, ilovepdf, smallpdf, canva, foxit, sejda, por que usar willay, por que willay, que ventaja*, que los hace diferentes, en que se diferencian, mejor que adobe, competencia',
    textos: [
      [
        'Aquí tus PDF se procesan en tu propio equipo, no se suben a ningún servidor. No necesitas cuenta y todo está en español',
        'Lo mejor es que lo pruebes con un documento tuyo',
      ],
    ],
  },
  {
    id: 'apuro',
    claves:
      'al toque, altoque, de una vez, volando, chamba, tengo chamba, mucha chamba, urgente, es urgente, apurado, apurada, rapido, estoy apurado, no tengo tiempo, para hoy, lo necesito ya, de emergencia',
    textos: [
      [
        'Entiendo, vamos al grano',
        'Dime en pocas palabras qué necesitas hacer con tu PDF y te abro la herramienta',
      ],
    ],
    sugerir: true,
  },
  {
    id: 'animo',
    claves:
      'estoy triste, estoy cansado, estoy cansada, estoy estresado, estoy estresada, estres, mal dia, tuve un mal dia, me siento mal, estoy preocupado, estoy preocupada, estoy aburrido, estoy aburrida, tengo sueno, mucho trabajo',
    textos: [
      [
        'Lamento que estés así. Ojalá tu día mejore',
        'Si te quito un pendiente de encima, me avisas. ¿Hay algún documento que resolver?',
      ],
    ],
  },
  {
    id: 'crisis',
    claves:
      'quiero morir*, me quiero morir, no quiero vivir, quitarme la vida, suicid*, hacerme dano, matarme, me quiero matar',
    textos: [
      [
        'Siento mucho que estés pasando por esto. No tienes que llevarlo a solas',
        'Habla ahora con alguien de confianza. En Perú, la Línea 113, opción 5, atiende gratis y a toda hora. Si hay peligro inmediato, llama al 106',
      ],
    ],
  },
  {
    id: 'gracias',
    claves:
      'eso mismo, a eso me refiero, exactamente, tal cual, ya termine, termine, ya acabe, paja, que paja, bacansote, pajita, que chevere, esta chevere, esta bacan, buena causa, joya, de lujo, gracias, muchas gracias, genial, excelente, perfecto, buenazo, bacan, chevere, listo, ok, okey, vale, super, buena, me sirvio, ya pude, ya quedo, funciono, resuelto, eres lo maximo, entiendo, entendido, ya entendi, de acuerdo, esta bien, interesante, que bueno, wow, increible, te pasaste, crack',
    textos: [
      ['¡Con gusto! ¿Necesitas algo más?'],
      ['¡Me alegra ayudarte! ¿Algo más en lo que te ayude?'],
      ['¡Para eso estoy! ¿Te ayudo con algo más?'],
    ],
  },
  {
    id: 'adios',
    claves:
      'ya fue, me voy, me quito, nos vidrios, ya me voy, adios, chau, chao, hasta luego, hasta manana, nos vemos, bye, eso es todo, eso seria todo, nada mas',
    textos: [
      ['¡Hasta pronto! Que te vaya muy bien'],
      ['¡Gracias por escribir! Aquí estaré cuando me necesites'],
    ],
  },
  {
    id: 'quieneres',
    manda: true,
    claves:
      'quien eres, eres robot, eres un robot, eres maquina, eres automatico, eres un programa, eres bot, eres max, presentate, cuentame de ti, hablame de ti, tu nombre, como te puedo llamar, eres humano, eres persona, eres real, eres una ia, hablo con robot, hablo con persona, hablo con una maquina, como te llamas, que eres',
    textos: [
      [
        'Soy Max, el asistente automático de Willay Editor. Respondo al instante las dudas más comunes',
        'Si tu consulta necesita más detalle, un asesor de Willay puede atenderte',
      ],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'asesor',
    manda: true,
    claves:
      'comunicame, comuniqueme, pasame con, cual es numero, cual es correo, su numero, numero contacto, correo contacto, donde quedan, donde estan ubicados, ubicacion, direccion oficina, tienen oficina, asesor*, persona, humano, tecnico, agente, alguien, hablar alguien, hablar persona, hablar asesor, soporte, soporte tecnico, soporte remoto, remoto, anydesk, teamviewer, conectarse, llamar, llamada, llamenme, whatsapp, wasap, numero telefono, contacto, contactar, correo soporte, atencion cliente, ayuda humana',
    textos: [
      ['Con gusto, te comunico con un asesor', 'Cuéntale tu caso y te responderá a tu celular o correo'],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'horario',
    manda: true,
    claves:
      'trabajan domingo*, trabajan sabado*, cuando atienden, atienden, feriado*, dias atienden, horario*, a que hora atienden, que hora atienden, atienden hoy, atienden domingo*, cuanto demoran responder, cuando responden, tiempo respuesta',
    textos: [
      [
        'Yo respondo a cualquier hora',
        'Para un asesor, déjale tu caso y te contestará a tu celular o correo',
      ],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'puedes',
    claves:
      'para que es pagina, para que sirve pagina, que hace pagina, de que es pagina, que es esto, que hace esto, para que es esto, de que trata, que puedes hacer, que sabes hacer, que sabes, en que ayudas, en que puedes ayudar*, para que estas, para que sirves, que se puede hacer, que opciones hay, funciones, que puedo hacer, que se puede, que ofrece, para que sirve, ayuda, necesito ayuda, tengo una duda, tengo dudas, una duda, una consulta, una pregunta, opciones, menu',
    textos: [
      [
        'Claro, aquí estoy',
        'Puedo explicarte cómo editar, firmar, unir, comprimir, proteger o convertir tu PDF, y abrirte la herramienta. ¿Por dónde empezamos?',
      ],
    ],
    sugerir: true,
  },
  {
    id: 'hora',
    claves:
      'que hora es, que hora son, la hora, hora actual, que dia es, que dia es hoy, que fecha es, que fecha es hoy',
    textos: [['Hoy es {dia} y son las {hora}', '¿Te ayudo con tu PDF?']],
  },
  {
    id: 'carino',
    manda: true,
    claves:
      'casate conmigo, seamos amigos, ser amigo*, amigo mio, quiero ser amigo, te quiero, te amo, eres lindo, eres bonito, eres simpatico, eres gracioso, me caes bien, que lindo, que bonito, eres genial, me gustas, que tierno, me encanta, me gusta, buena app, buena pagina, buen editor, buena herramienta, que bien, eres capo, eres bueno, eres campeon, eres crack, buen trabajo, felicitaciones',
    textos: [['¡Qué amable, gracias!', 'Me alegra acompañarte. ¿Seguimos con tu PDF?']],
  },
  {
    id: 'chiste',
    claves: 'chiste*, cuentame algo, aburrido, hazme reir, algo gracioso',
    textos: [
      [
        '¿Qué le dice un PDF a otro? “No me edites, que soy sensible”',
        'Lo mío son más los documentos. ¿Te ayudo con el tuyo?',
      ],
    ],
  },
  {
    id: 'molestia',
    manda: true,
    claves:
      'callate, vete, largate, largo, aburres, eres feo, te odio, no te quiero, eres malo, fuera, pesimo, horrible, malisimo, app mala, mala app, pagina mala, no me gusta, no me gusta nada, no sirves, basura, porqueria, tonto, tonta, inutil, inservible, sonso, zonzo, burro, bruto, no sabes nada, monse, molesto, harto, que mal, muy malo, no entiendes, no me entiendes, no ayudas',
    textos: [
      [
        'Lamento la molestia, entiendo que quieres resolverlo ya',
        'Un asesor puede revisar tu caso. Le paso lo que me contaste para que no lo repitas',
      ],
    ],
    accion: ['equipo', 'Hablar con un asesor'],
  },
  {
    id: 'ajeno',
    claves:
      'clima, llueve, futbol, partido, peru gano, presidente, politica, noticia*, musica, cancion*, pelicula*, receta*, cocinar, matematica*, resolver ejercicio*, cuanto es 2, capital de, traduceme, horoscopo, dolar, busco empleo, medicina, dolor, amor, novia, novio, juego*, jugar, comida, cocina, viaje*, carro*, celebridad*, cantante*, religion, dios, bitcoin, loteria, numero ganador, netflix, hacer tarea, escribe un poema, poema, cuento',
    textos: [
      ['Eso se me escapa, lo mío son los PDF', 'Si tienes algo que hacer con un documento, ahí sí te ayudo'],
      ['De ese tema sé poquito, soy más de documentos', '¿Te ayudo con alguno?'],
    ],
    sugerir: true,
  },
]
