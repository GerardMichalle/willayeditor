// Escribirle al equipo: qué se abre al pulsar enviar y los datos de la persona, para no pedirlos dos veces.
import { SOPORTE_CORREO, SOPORTE_WHATSAPP } from './producto'

export const EN_CELULAR = import.meta.env.MODE === 'android' || /Android|iPhone|iPad/i.test(navigator.userAgent)
/** Qué se abre al enviar. En la PC es Gmail: muchas no tienen programa de correo y ahí un enlace mailto no hace nada. */
export const MEDIO = SOPORTE_WHATSAPP ? 'WhatsApp' : EN_CELULAR ? 'tu correo' : 'Gmail'
export const enlaceCorreo = (asunto: string, cuerpo: string) =>
  'mailto:' +
  SOPORTE_CORREO +
  '?subject=' +
  encodeURIComponent(asunto) +
  '&body=' +
  encodeURIComponent(cuerpo)
export function enlaceEnvio(asunto: string, cuerpo: string) {
  if (SOPORTE_WHATSAPP) return 'https://wa.me/' + SOPORTE_WHATSAPP + '?text=' + encodeURIComponent(cuerpo)
  if (EN_CELULAR) return enlaceCorreo(asunto, cuerpo)
  return (
    'https://mail.google.com/mail/?view=cm&fs=1&to=' +
    SOPORTE_CORREO +
    '&su=' +
    encodeURIComponent(asunto) +
    '&body=' +
    encodeURIComponent(cuerpo)
  )
}

/** Un celular de 9 dígitos o un correo: sin eso no hay cómo responder. */
export const contactoValido = (texto: string) =>
  /^\S+@\S+\.\S{2,}$/.test(texto.trim()) || texto.replace(/\D/g, '').length >= 9

/** Se recuerdan mientras el editor siga abierto. */
export const persona = { nombre: '', contacto: '' }
