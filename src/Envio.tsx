import { useState } from 'react'
import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { enlaceCorreo, MEDIO } from './contacto'
import { SOPORTE_CORREO } from './producto'

export const IconoEnvio = MEDIO === 'WhatsApp' ? MessageCircle : Mail

/** Lo que falta después de enviar: el mensaje se abrió en otra ventana y la persona todavía tiene que mandarlo. */
export function Enviado({ asunto, cuerpo }: { asunto: string; cuerpo: string }) {
  const [copiado, setCopiado] = useState('')
  async function copiar() {
    try {
      await navigator.clipboard.writeText(cuerpo)
      setCopiado('Copiado. Envíalo a ' + SOPORTE_CORREO)
    } catch {
      setCopiado('Escríbenos a ' + SOPORTE_CORREO)
    }
  }
  return (
    <div className="envioListo" role="status">
      <strong>
        <Check /> Falta un paso: pulsa enviar en {MEDIO}
      </strong>
      <p>
        Tu mensaje ya está escrito. ¿No se abrió?{' '}
        {MEDIO === 'Gmail' && (
          <>
            <a href={enlaceCorreo(asunto, cuerpo)}>Usa otro correo</a> o{' '}
          </>
        )}
        <button type="button" onClick={copiar}>
          <Copy /> copia el mensaje
        </button>
      </p>
      {copiado && <small>{copiado}</small>}
    </div>
  )
}
