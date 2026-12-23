import { useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, Headset, Mail, MessageCircle, Monitor, Send, X } from 'lucide-react'
import { NOMBRE, SOPORTE_CORREO, SOPORTE_WHATSAPP, VERSION } from './producto'
import { buscarTema, mensajeSolicitud, pidePersona, temas, type Solicitud, type Tema } from './soporteModelo'

type Mensaje = { de: 'yo' | 'soporte'; texto: string; remoto?: boolean }

const saludo: Mensaje = {
  de: 'soporte',
  texto: 'Hola, soy la ayuda automática del editor. Elige un tema o escribe tu duda.',
}
const vacia: Solicitud = { nombre: '', institucion: '', contacto: '', problema: '', anydesk: '' }

export function Soporte({ close }: { close: () => void }) {
  const [vista, setVista] = useState<'chat' | 'remoto'>('chat')
  const [mensajes, setMensajes] = useState<Mensaje[]>([saludo])
  const [texto, setTexto] = useState('')
  const [solicitud, setSolicitud] = useState(vacia)
  const [aviso, setAviso] = useState('')
  const fin = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  useEffect(() => {
    if (mensajes.length > 1) fin.current?.scrollIntoView({ block: 'nearest' })
  }, [mensajes])

  const responder = (pregunta: string, tema?: Tema) => {
    const persona = !tema && pidePersona(pregunta)
    const hallado = tema ?? (persona ? undefined : buscarTema(pregunta))
    const respuesta: Mensaje = hallado
      ? { de: 'soporte', texto: hallado.respuesta }
      : {
          de: 'soporte',
          texto: persona
            ? 'Puedes pedir que una persona te ayude con soporte remoto.'
            : 'No tengo una respuesta para eso. Puedes pedir soporte remoto y lo revisamos contigo.',
          remoto: true,
        }
    setMensajes((m) => [...m, { de: 'yo', texto: pregunta }, respuesta])
  }

  const campo = (clave: keyof Solicitud) => ({
    className: 'field',
    value: solicitud[clave],
    onChange: (e: { target: { value: string } }) => {
      setSolicitud((s) => ({ ...s, [clave]: e.target.value }))
      setAviso('')
    },
  })
  const completa = !!(solicitud.nombre.trim() && solicitud.contacto.trim() && solicitud.problema.trim())
  const cuerpo = mensajeSolicitud(solicitud, NOMBRE + ' ' + VERSION)
  const correo =
    'mailto:' +
    SOPORTE_CORREO +
    '?subject=' +
    encodeURIComponent('Soporte remoto · ' + NOMBRE) +
    '&body=' +
    encodeURIComponent(cuerpo)
  const whatsapp = 'https://wa.me/' + SOPORTE_WHATSAPP + '?text=' + encodeURIComponent(cuerpo)
  async function copiar() {
    try {
      await navigator.clipboard.writeText(cuerpo)
      setAviso('Mensaje copiado. Envíalo a ' + SOPORTE_CORREO)
    } catch {
      setAviso('No se pudo copiar. Escribe a ' + SOPORTE_CORREO)
    }
  }

  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox soporteBox" role="dialog" aria-modal="true" aria-label="Soporte">
        <div className="dialogTitle">
          <Headset />
          Soporte
          <button title="Cerrar soporte" onClick={close}>
            <X />
          </button>
        </div>
        <div className="segments soporteTabs">
          <button aria-pressed={vista === 'chat'} onClick={() => setVista('chat')}>
            <MessageCircle /> Chat de ayuda
          </button>
          <button aria-pressed={vista === 'remoto'} onClick={() => setVista('remoto')}>
            <Monitor /> Soporte remoto
          </button>
        </div>
        {vista === 'chat' ? (
          <>
            <div className="soporteChat" role="log" aria-label="Conversación de ayuda">
              {mensajes.map((m, n) => (
                <div key={n} className={'soporteMensaje ' + m.de}>
                  {m.texto}
                  {m.remoto && (
                    <button className="outline" onClick={() => setVista('remoto')}>
                      <Monitor /> Pedir soporte remoto
                    </button>
                  )}
                </div>
              ))}
              <div ref={fin} />
            </div>
            <div className="soporteTemas">
              {temas.map((t) => (
                <button key={t.id} onClick={() => responder(t.titulo, t)}>
                  {t.titulo}
                </button>
              ))}
            </div>
            <form
              className="soporteEnvio"
              onSubmit={(e) => {
                e.preventDefault()
                if (!texto.trim()) return
                responder(texto.trim())
                setTexto('')
              }}
            >
              <input
                autoFocus
                className="field"
                aria-label="Escribe tu duda"
                placeholder="Escribe tu duda"
                maxLength={200}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
              <button className="primary" aria-label="Enviar" disabled={!texto.trim()}>
                <Send />
              </button>
            </form>
          </>
        ) : (
          <div className="toolBody">
            <p>Cuéntanos qué pasa y envía la solicitud. Te responderemos para coordinar la conexión.</p>
            <label>
              Nombre
              <input maxLength={60} autoComplete="name" {...campo('nombre')} />
            </label>
            <label>
              Institución (opcional)
              <input maxLength={80} {...campo('institucion')} />
            </label>
            <label>
              Celular o correo
              <input maxLength={80} {...campo('contacto')} />
            </label>
            <label>
              ¿Qué problema tienes?
              <textarea maxLength={600} rows={3} {...campo('problema')} />
            </label>
            <label>
              Código de AnyDesk (opcional)
              <input maxLength={20} inputMode="numeric" {...campo('anydesk')} />
              <small>
                Es el número que muestra AnyDesk al abrirlo.{' '}
                <a href="https://anydesk.com/es/downloads" target="_blank" rel="noreferrer">
                  Descargar AnyDesk <ExternalLink />
                </a>
              </small>
            </label>
            <p className="toolNote">
              No envíes contraseñas. Acepta una conexión remota solo después de coordinarla con nosotros.
            </p>
            {aviso && (
              <div className="toolSuccess" role="status">
                {aviso}
              </div>
            )}
            {!completa && <small>Completa nombre, contacto y problema para enviar.</small>}
            <div className="buttons">
              <button className="outline" disabled={!completa} onClick={copiar}>
                <Copy /> Copiar
              </button>
              {SOPORTE_WHATSAPP && (
                <a
                  className="outline"
                  aria-disabled={!completa}
                  href={completa ? whatsapp : undefined}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle /> WhatsApp
                </a>
              )}
              <a className="primary" aria-disabled={!completa} href={completa ? correo : undefined}>
                <Mail /> Enviar por correo
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
