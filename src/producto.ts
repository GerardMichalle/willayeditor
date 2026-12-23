// Nombre y versión que se muestran en pantalla. Es el único sitio donde cambiarlos.
export const NOMBRE = 'Willay Editor'
/** Versión para navegador publicada: procesa en el equipo como Android, sin servidor ni asistente de IA. */
export const WEB = import.meta.env.MODE === 'web'
export const VERSION = '1.1.0'

// Contactos de soporte. Deja WHATSAPP vacío mientras no haya un número real: el botón no se muestra.
export const SOPORTE_CORREO = 'willaysoporte@gmail.com'
export const SOPORTE_WHATSAPP = '' // solo dígitos con código de país, p. ej. 519XXXXXXXX

// Plan gratis: documentos al mes que salen sin marca, y el texto de la marca desde el siguiente.
export const GRATIS_AL_MES = 5
export const MARCA_TEXTO = 'Willay · willayedu.com'

// Servidor de IA de la versión web. En local se usa el de servidor-ia/; al publicar se define VITE_IA_URL.
/** Preguntas de IA al mes. El límite real lo aplica el servidor (servidor-ia). */
export const IA_GRATIS = 5
export const IA_PLUS = 150
export const IA_PRO = 400
export const IA_AVANZADAS = 20
export const IA_INSTITUCION = 100
export const IA_URL: string =
  import.meta.env.VITE_IA_URL ||
  (WEB && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:5500/ia' : '')
/** El asistente se muestra como «muy pronto» mientras no haya clave de IA. Poner en false para activarlo. */
export const IA_PRONTO = true
/** En el navegador sin servidor de IA, el asistente se oculta (salvo que se anuncie como próximo). */
export const SIN_IA = WEB && !IA_URL && !IA_PRONTO

// Lo exige la licencia AGPL del motor de PDF (MuPDF): quien usa la versión web debe poder ver el código
export const CODIGO_URL = 'https://github.com/GerardMichalle/willayeditor'
