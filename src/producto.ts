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
