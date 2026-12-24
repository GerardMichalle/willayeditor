import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Copy,
  ExternalLink,
  Headset,
  Mail,
  MessageCircle,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react'
import { MaxCara } from './Max'
import { APP_URL, NOMBRE, SOPORTE_CORREO, SOPORTE_HORARIO, SOPORTE_WHATSAPP, VERSION } from './producto'
import {
  contestar,
  cuidar,
  mensajeSolicitud,
  respuestaDe,
  saludos,
  temas,
  trasCalificar,
  type Accion,
  type Respuesta,
  type Solicitud,
  type Tema,
} from './soporteModelo'

type Mensaje = { de: 'yo' | 'max'; texto: string; hora: string } & Omit<Partial<Respuesta>, 'textos'>

const vacia: Solicitud = {
  nombre: '',
  institucion: '',
  contacto: '',
  problema: '',
  anydesk: '',
}
// La conversación sigue ahí al cerrar y volver a abrir la ventana; se borra al salir del editor
const memoria: {
  mensajes: Mensaje[]
  solicitud: Solicitud
  turno: number
  faltas: number
} = {
  mensajes: [],
  solicitud: vacia,
  turno: 0,
  faltas: 0,
}

const reloj = new Intl.DateTimeFormat('es-PE', {
  hour: 'numeric',
  minute: '2-digit',
})
const deMax = ({ textos, ...resto }: Respuesta): Mensaje[] =>
  textos.map((texto, n) => ({
    de: 'max',
    texto,
    hora: reloj.format(new Date()),
    // El botón y la pregunta van en el último mensaje
    ...(n === textos.length - 1 ? resto : {}),
  }))

type Props = {
  close: () => void
  /** Nombre del documento abierto, si hay uno. */
  documento?: string
  hacer: (accion: Accion) => void
}
export function Soporte({ close, documento, hacer }: Props) {
  const [vista, setVista] = useState<'chat' | 'equipo'>('chat')
  const [mensajes, setMensajes] = useState<Mensaje[]>(memoria.mensajes)
  const [porDecir, setPorDecir] = useState<Mensaje[]>([])
  const [texto, setTexto] = useState('')
  const [solicitud, setSolicitud] = useState(memoria.solicitud)
  const [conexion, setConexion] = useState(!!memoria.solicitud.anydesk)
  const [aviso, setAviso] = useState('')
  const chat = useRef<HTMLDivElement>(null)
  const cola = useRef(porDecir)
  cola.current = porDecir

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  useEffect(() => {
    if (!memoria.mensajes.length)
      setPorDecir(
        deMax({
          textos: saludos(new Date().getHours(), documento),
          espera: 'algo',
        }),
      )
    // Si se cierra mientras Max escribe, su respuesta queda en la conversación
    return () => void memoria.mensajes.push(...cola.current)
  }, [])
  // Max escribe un mensaje a la vez, con una pausa según lo largo que sea
  useEffect(() => {
    if (!porDecir.length) return
    const espera = Math.min(1300, 420 + porDecir[0].texto.length * 7)
    const reloj = window.setTimeout(() => {
      agregar(porDecir[0])
      setPorDecir(porDecir.slice(1))
    }, espera)
    return () => clearTimeout(reloj)
  }, [porDecir])
  useEffect(() => {
    chat.current?.scrollTo({
      top: chat.current.scrollHeight,
      behavior: 'smooth',
    })
    // Si algo interrumpe el desplazamiento suave, el último mensaje igual queda completo a la vista
    const reloj = window.setTimeout(() => chat.current?.scrollTo({ top: chat.current.scrollHeight }), 450)
    return () => clearTimeout(reloj)
  }, [mensajes, porDecir.length, vista])

  function agregar(...nuevos: Mensaje[]) {
    memoria.mensajes = [...memoria.mensajes, ...nuevos]
    setMensajes(memoria.mensajes)
  }
  function decir(pregunta: string, respuesta: Respuesta) {
    // Lo que faltaba por decir se muestra antes de la nueva pregunta
    agregar(...porDecir, {
      de: 'yo',
      texto: pregunta,
      hora: reloj.format(new Date()),
      consulta: respuesta.consulta,
    })
    setPorDecir(deMax(respuesta))
  }
  function preguntar(pregunta: string, tema?: Tema) {
    const turno = memoria.turno++
    const previo = [...mensajes, ...porDecir].filter((m) => m.de === 'max').at(-1)
    const respuesta = tema ? respuestaDe(tema, turno) : contestar(pregunta, turno, previo, memoria.faltas)
    if (respuesta.falta) memoria.faltas++
    if (respuesta.nombre && !solicitud.nombre) cambiar('nombre', respuesta.nombre)
    decir(cuidar(pregunta).texto, respuesta)
  }
  const calificar = (bien: boolean) =>
    decir(bien ? 'Sí, me sirvió' : 'No me sirvió', trasCalificar(bien, memoria.turno++))
  // Solo las dudas: un «hola» o un «no» no le dicen nada al asesor
  const consultas = mensajes.filter((m) => m.de === 'yo' && m.consulta).map((m) => m.texto)
  function ejecutar(accion: Accion) {
    if (accion !== 'equipo') return hacer(accion)
    // Lo último que contó pasa al formulario, para no escribirlo dos veces
    if (!solicitud.problema.trim() && consultas.length) cambiar('problema', consultas.at(-1)!)
    setVista('equipo')
  }

  function cambiar(clave: keyof Solicitud, valor: string) {
    memoria.solicitud = { ...memoria.solicitud, [clave]: valor }
    setSolicitud(memoria.solicitud)
    setAviso('')
  }
  const campo = (clave: keyof Solicitud) => ({
    className: 'field',
    value: solicitud[clave],
    onChange: (e: { target: { value: string } }) => cambiar(clave, e.target.value),
  })
  const nombre = solicitud.nombre.trim().split(/\s+/)[0]
  const faltan = [
    !solicitud.nombre.trim() && 'tu nombre',
    !solicitud.contacto.trim() && 'tu celular o correo',
    !solicitud.problema.trim() && 'qué necesitas',
  ].filter(Boolean)
  const completa = !faltan.length
  const cuerpo = mensajeSolicitud(
    conexion ? solicitud : { ...solicitud, anydesk: '' },
    NOMBRE + ' ' + VERSION,
    consultas.filter((c) => c !== solicitud.problema.trim()).slice(-5),
  )
  const correo =
    'mailto:' +
    SOPORTE_CORREO +
    '?subject=' +
    encodeURIComponent('Soporte · ' + NOMBRE) +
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
  const avisar = (donde: string) =>
    setAviso(
      '¡Gracias, ' +
        nombre +
        '! Se abrió ' +
        donde +
        ' con tu mensaje listo. Pulsa enviar para que un asesor lo reciba',
    )

  const escribiendo = porDecir.length > 0
  // Sin un documento abierto, lo primero es abrir uno
  const boton = (accion: [Accion, string]): [Accion, string] =>
    documento || ['abrir', 'blanco', 'planes', 'equipo'].includes(accion[0])
      ? accion
      : ['abrir', 'Abrir un PDF']

  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox soporteBox" role="dialog" aria-modal="true" aria-label="Soporte">
        <div className="soporteCabecera">
          <span className="soporteAvatar">
            {vista === 'chat' ? <MaxCara trabajando={escribiendo} /> : <Headset />}
          </span>
          <div>
            <strong>{vista === 'chat' ? 'Max' : 'Soporte Willay'}</strong>
            <small>
              {vista === 'chat'
                ? escribiendo
                  ? 'Escribiendo…'
                  : 'Asistente automático, las 24 horas'
                : SOPORTE_HORARIO || 'Un asesor atenderá tu caso'}
            </small>
          </div>
          <button title="Cerrar soporte" onClick={close}>
            <X />
          </button>
        </div>
        <div className="segments soporteTabs">
          <button aria-pressed={vista === 'chat'} onClick={() => setVista('chat')}>
            <MessageCircle /> Chat con Max
          </button>
          <button aria-pressed={vista === 'equipo'} onClick={() => ejecutar('equipo')}>
            <Headset /> Hablar con un asesor
          </button>
        </div>
        {vista === 'chat' ? (
          <>
            <div className="soporteChat" ref={chat} role="log" aria-label="Conversación con Max">
              {mensajes.map((m, n) => {
                const sigue =
                  mensajes[n + 1]?.de === m.de || (m.de === 'max' && escribiendo && n === mensajes.length - 1)
                return (
                  <div key={n} className={'soporteFila ' + m.de + (sigue ? ' sigue' : '')}>
                    {m.de === 'max' && <span className="soporteCarita">{!sigue && <MaxCara />}</span>}
                    <div>
                      <div className="soporteMensaje">{m.texto}</div>
                      {!!m.opciones?.length && (
                        <div className="soporteOpciones">
                          {m.opciones.map((t) => (
                            <button key={t.id} onClick={() => preguntar(t.titulo, t)}>
                              {t.titulo}
                            </button>
                          ))}
                        </div>
                      )}
                      {m.accion?.[0] === 'app' ? (
                        <a className="soporteAccion" href={APP_URL} target="_blank" rel="noopener noreferrer">
                          {m.accion[1]}
                          <ExternalLink />
                        </a>
                      ) : (
                        m.accion && (
                          <button className="soporteAccion" onClick={() => ejecutar(boton(m.accion!)[0])}>
                            {boton(m.accion)[1]}
                            <ArrowRight />
                          </button>
                        )
                      )}
                      {m.espera === 'sirvio' && n === mensajes.length - 1 && !escribiendo && (
                        <div className="soporteSirvio">
                          ¿Te sirvió?
                          <button aria-label="Sí, me sirvió" onClick={() => calificar(true)}>
                            <ThumbsUp /> Sí
                          </button>
                          <button aria-label="No me sirvió" onClick={() => calificar(false)}>
                            <ThumbsDown /> No
                          </button>
                        </div>
                      )}
                      {!sigue && <time>{m.hora}</time>}
                    </div>
                  </div>
                )
              })}
              {escribiendo && (
                <div className="soporteFila max">
                  <span className="soporteCarita">
                    <MaxCara trabajando />
                  </span>
                  <div className="soporteMensaje puntos" role="status" aria-label="Max está escribiendo">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              )}
            </div>
            <div className="soporteTemas" role="group" aria-label="Preguntas frecuentes">
              {temas
                .filter((t) => t.sugerido)
                .map((t) => (
                  <button key={t.id} onClick={() => preguntar(t.titulo, t)}>
                    {t.titulo}
                  </button>
                ))}
            </div>
            <form
              className="soporteEnvio"
              onSubmit={(e) => {
                e.preventDefault()
                if (!texto.trim()) return
                preguntar(texto.trim())
                setTexto('')
              }}
            >
              <input
                autoFocus
                className="field"
                aria-label="Escribe tu duda"
                placeholder="Escríbele a Max"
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
            <p>
              {nombre ? 'Hola, ' + nombre + '. ' : ''}Cuéntanos tu caso y un asesor te responderá a tu celular
              o correo
            </p>
            <label>
              ¿Cómo te llamas?
              <input maxLength={60} autoComplete="name" {...campo('nombre')} />
            </label>
            <label>
              ¿Dónde te respondemos?
              <input maxLength={80} placeholder="Celular o correo" {...campo('contacto')} />
            </label>
            <label>
              ¿En qué te ayudamos?
              <textarea maxLength={600} rows={3} {...campo('problema')} />
            </label>
            <label>
              Institución (opcional)
              <input maxLength={80} {...campo('institucion')} />
            </label>
            <label className="firmaOpcion">
              <input type="checkbox" checked={conexion} onChange={(e) => setConexion(e.target.checked)} />
              Necesito que un asesor se conecte a mi equipo
            </label>
            {conexion && (
              <div className="cambia soporteConexion">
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
                  Primero coordinamos la hora contigo. No aceptes conexiones que no esperabas ni compartas
                  contraseñas
                </p>
              </div>
            )}
            {aviso && (
              <div className="toolSuccess" role="status">
                {aviso}
              </div>
            )}
            {!completa && (
              <small>
                Solo falta{faltan.length > 1 ? 'n' : ''} {faltan.join(', ').replace(/, ([^,]*)$/, ' y $1')}
              </small>
            )}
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
                  onClick={() => avisar('WhatsApp')}
                >
                  <MessageCircle /> WhatsApp
                </a>
              )}
              <a
                className="primary"
                aria-disabled={!completa}
                href={completa ? correo : undefined}
                onClick={() => avisar('tu correo')}
              >
                <Mail /> Enviar por correo
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
