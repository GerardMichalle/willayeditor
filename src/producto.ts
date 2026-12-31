// Nombre y versión que se muestran en pantalla. Es el único sitio donde cambiarlos.
export const NOMBRE = 'Willay Editor'
/** Versión para navegador publicada: procesa en el equipo como Android, sin servidor ni asistente de IA. */
export const WEB = import.meta.env.MODE === 'web'
export const VERSION = '1.1.0'

// Contactos de soporte. Deja WHATSAPP vacío mientras no haya un número real: el botón no se muestra.
export const SOPORTE_CORREO = 'willaysoporte@gmail.com'
export const SOPORTE_WHATSAPP = '' // solo dígitos con código de país, p. ej. 519XXXXXXXX
/** Horario en que responde el equipo, p. ej. «Lunes a viernes, 9 a. m. a 6 p. m.». Vacío mientras no se confirme. */
export const SOPORTE_HORARIO = ''

/** App de Willay para Android: asistencia, escáner de documentos y cursos. */
export const APP_URL = 'https://play.google.com/store/apps/details?id=com.willay.app'

// Plan gratis: documentos al mes que salen sin marca, y el texto de la marca desde el siguiente.
export const GRATIS_AL_MES = 5
export const MARCA_TEXTO = 'Willay · willayedu.com'

export const EN_ESTA_PC = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
/**
 * Venta del plan Plus. Por ahora solo se ve al probar en esta PC: poner en true cuando haya WhatsApp, RUC y hosting.
 * Los programas de Windows y Android también abren en localhost: si se empaquetan antes de vender, poner en false.
 */
export const VENTAS: boolean = EN_ESTA_PC
export const PRECIO_PLUS = '9.90'
export const PRECIO_PLUS_ANUAL = '89.90'
export const AHORRO_PLUS = (Number(PRECIO_PLUS) * 12 - Number(PRECIO_PLUS_ANUAL)).toFixed(2)
/** Lo que dice el QR de Yape donde se paga. No lleva nombre ni celular. Para cambiarlo: leer el QR nuevo y pegar su texto. */
export const YAPE_QR =
  '000201010211393246c7a3b267635182824fe9d9957aa2cd5204561153036045802PE5906YAPERO6004Lima63048E7C'

// Servidor de IA de la versión web. En local se usa el de servidor-ia/; al publicar se define VITE_IA_URL.
/** Preguntas de IA al mes. El límite real lo aplica el servidor (servidor-ia). */
export const IA_GRATIS = 5
export const IA_PLUS = 150
export const IA_PRO = 400
export const IA_AVANZADAS = 20
export const IA_INSTITUCION = 100
export const IA_URL: string =
  import.meta.env.VITE_IA_URL || (!WEB ? '' : EN_ESTA_PC ? 'http://127.0.0.1:5500/ia' : '/api/ia')
/** El asistente se muestra como «muy pronto» mientras no haya clave de IA. Se activa con VITE_IA=si (docs/ACTIVAR-IA.md). */
export const IA_PRONTO: boolean = import.meta.env.VITE_IA !== 'si'
/** Archivos que Max crea al mes (Word, PDF o Excel). El límite real está en servidor-ia/planes.mjs. */
export const CREAR_GRATIS = 1
export const CREAR_PLUS = 5
/** Solo en esta PC, y mientras Max no esté activo: se puede probar «Crear con Max» con ejemplos ya escritos. */
export const IA_PRUEBA = IA_PRONTO && EN_ESTA_PC && /^(5193|5300)$/.test(location.port)
/** ¿Se puede crear con Max? Con la IA activa y su servidor, o en la prueba de esta PC. */
export const CREAR = IA_PRUEBA || (!IA_PRONTO && !!IA_URL)
/** En el navegador sin servidor de IA, el asistente se oculta (salvo que se anuncie como próximo). */
export const SIN_IA = WEB && !IA_URL && !IA_PRONTO
/** Aviso de privacidad. Con la IA encendida se envía texto a un servidor, así que la frase deja de ser tan rotunda. */
export const PRIVACIDAD =
  IA_PRONTO || SIN_IA ? 'Tus archivos no salen de tu equipo' : 'Tus archivos se procesan en tu equipo'

// Lo exige la licencia AGPL del motor de PDF (MuPDF): quien usa la versión web debe poder ver el código
export const CODIGO_URL = 'https://github.com/GerardMichalle/willayeditor'
