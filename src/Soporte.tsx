import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUp, ExternalLink, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { contactoValido, enlaceEnvio, MEDIO, persona } from './contacto'
import { Enviado, IconoEnvio } from './Envio'
import { MaxAsesor } from './Max'
import { APP_URL, NOMBRE, SOPORTE_HORARIO, VERSION } from './producto'
import {
  contestar,
  cuidar,
  mensajeSolicitud,
  primeros,
  respuestaDe,
  saludos,
  trasCalificar,
  type Accion,
  type Respuesta,
  type Solicitud,
  type Tema,
} from './soporteModelo'

type Mensaje = { de: 'yo' | 'max'; texto: string } & Omit<Partial<Respuesta>, 'textos'>

const vacia: Solicitud = {
  nombre: '',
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

/** En el celular, enfocar una casilla abriría el teclado encima de la ventana. */
const CON_TECLADO = matchMedia('(pointer: fine)').matches

const deMax = ({ textos, ...resto }: Respuesta): Mensaje[] =>
  textos.map((texto, n) => ({
    de: 'max',
    texto,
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
  // El nombre y el contacto pueden venir de la compra de un plan
  const [solicitud, setSolicitud] = useState<Solicitud>({ ...memoria.solicitud, ...persona })
  const [conexion, setConexion] = useState(!!memoria.solicitud.anydesk)
  const [revisar, setRevisar] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const formulario = useRef<HTMLDivElement>(null)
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
    if (!memoria.mensajes.length) {
      // El saludo ya está al abrir; lo demás lo escribe, y con él llegan los temas más pedidos
      const [hola, ...resto] = deMax({
        textos: saludos(new Date().getHours(), documento),
        espera: 'algo',
        opciones: primeros,
      })
      agregar(hola)
      setPorDecir(resto)
    }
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
    memoria.solicitud = { ...solicitud, [clave]: valor }
    persona.nombre = memoria.solicitud.nombre
    persona.contacto = memoria.solicitud.contacto
    setSolicitud(memoria.solicitud)
    setEnviado(false)
  }
  const campo = (clave: keyof Solicitud) => ({
    className: 'field',
    'aria-invalid': revisar && !!falta[clave],
    value: solicitud[clave],
    onChange: (e: { target: { value: string } }) => cambiar(clave, e.target.value),
  })
  // En el orden en que se ven. El celular es opcional: la respuesta va a quien envía el mensaje
  const falta: Partial<Record<keyof Solicitud, string | false>> = {
    problema: !solicitud.problema.trim() && 'Cuéntanos qué necesitas',
    nombre: !solicitud.nombre.trim() && 'Escribe tu nombre',
    contacto:
      !!solicitud.contacto.trim() &&
      !contactoValido(solicitud.contacto) &&
      'Un celular tiene 9 dígitos. También puedes dejarlo vacío',
  }
  const error = (clave: keyof Solicitud) =>
    revisar && falta[clave] && <small className="falta">{falta[clave]}</small>
  const cuerpo = mensajeSolicitud(
    conexion ? solicitud : { ...solicitud, anydesk: '' },
    NOMBRE + ' ' + VERSION,
    consultas.filter((c) => c !== solicitud.problema.trim()).slice(-5),
  )
  const asunto = 'Soporte · ' + NOMBRE

  const escribiendo = porDecir.length > 0
  // Sin un documento abierto, lo primero es abrir uno
  const boton = (accion: [Accion, string]): [Accion, string] =>
    documento || ['abrir', 'blanco', 'atajos', 'planes', 'equipo'].includes(accion[0])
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
            <MaxAsesor trabajando={vista === 'chat' && escribiendo} />
          </span>
          <div>
            <strong>Soporte Willay</strong>
            <small>
              {vista === 'chat'
                ? escribiendo
                  ? 'Max está escribiendo…'
                  : 'Asistente automático las 24 horas'
                : SOPORTE_HORARIO || 'Un asesor atenderá tu caso'}
            </small>
          </div>
          <button title="Cerrar soporte" onClick={close}>
            <X />
          </button>
        </div>
        <div className="segments soporteTabs">
          <button aria-pressed={vista === 'chat'} onClick={() => setVista('chat')}>
            Chat con Max
          </button>
          <button aria-pressed={vista === 'equipo'} onClick={() => ejecutar('equipo')}>
            Hablar con un asesor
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
                    </div>
                  </div>
                )
              })}
              {escribiendo && (
                <div className="soporteFila max">
                  <div className="soporteMensaje puntos" role="status" aria-label="Max está escribiendo">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              )}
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
                autoFocus={CON_TECLADO}
                aria-label="Escribe tu duda"
                placeholder="Escríbele a Max"
                maxLength={200}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
              <button aria-label="Enviar" disabled={!texto.trim()}>
                <ArrowUp />
              </button>
            </form>
          </>
        ) : (
          <div className="toolBody soporteForm" ref={formulario}>
            <label className="soporteProblema">
              ¿En qué te ayudamos?
              <textarea
                autoFocus={CON_TECLADO && !solicitud.problema}
                maxLength={600}
                rows={4}
                placeholder="Cuéntanos qué quieres hacer o qué salió mal"
                {...campo('problema')}
              />
              {error('problema')}
            </label>
            <div className="soporteDatos">
              <label>
                Tu nombre
                <input
                  autoFocus={CON_TECLADO && !!solicitud.problema && !solicitud.nombre}
                  maxLength={60}
                  autoComplete="name"
                  {...campo('nombre')}
                />
                {error('nombre')}
              </label>
              <label>
                Celular (opcional)
                <input maxLength={80} autoComplete="tel" {...campo('contacto')} />
                {error('contacto')}
              </label>
            </div>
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
            {enviado ? (
              <Enviado asunto={asunto} cuerpo={cuerpo} />
            ) : (
              <a
                className="primary compraEnviar"
                href={enlaceEnvio(asunto, cuerpo)}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  if (!Object.values(falta).some(Boolean)) return setEnviado(true)
                  e.preventDefault()
                  setRevisar(true)
                  const n = Object.values(falta).findIndex(Boolean)
                  formulario.current?.querySelectorAll<HTMLElement>('.field')[n]?.focus()
                }}
              >
                <IconoEnvio /> Enviar por {MEDIO}
              </a>
            )}
            {!enviado && (
              <p className="soporteAviso">
                {MEDIO === 'WhatsApp'
                  ? 'Te respondemos en el mismo chat. Tu documento no se envía'
                  : 'Te respondemos al correo desde el que escribes. Tu documento no se envía'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
