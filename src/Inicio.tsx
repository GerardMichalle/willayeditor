// Panel de inicio: lo primero que ve la persona, en lugar de un documento de prueba.
import { useEffect, useState } from 'react'
import { Crown, FilePlus2, FileText, FolderOpen, Headset, ShieldCheck, Trash2 } from 'lucide-react'
import { alGuardarse, completarVista, eliminarBorrador, listarBorradores, type Borrador } from './borradores'
import { DibujoCensurar, DibujoComprimir, DibujoFirmar, DibujoLista, DibujoUnir } from './IconosAtajos'
import { MaxCara, MaxEnPC } from './Max'
import { ThemeToggle } from './ThemeToggle'
import { CODIGO_URL, NOMBRE, PRIVACIDAD } from './producto'
import mark from './mark.svg'
import './max.css'
import './inicio.css'

export type Atajo = 'sign' | 'merge' | 'compress' | 'batch' | 'redact'

/** ¿Se abre el ejemplo sin preguntar? Con ?ejemplo y en las pruebas automáticas; a las personas se les muestra el panel. */
export function abrirEjemploDirecto() {
  const q = new URLSearchParams(location.search)
  // Los robots de internet (como el que toma la miniatura en Vercel) ven el panel, igual que las personas
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  return q.has('ejemplo') || (local && navigator.webdriver && !q.has('inicio'))
}

const atajos = [
  ['sign', DibujoFirmar, 'Firmar', 'Coloca tu firma o un sello'],
  ['merge', DibujoUnir, 'Unir PDF', 'Junta varios documentos'],
  ['compress', DibujoComprimir, 'Comprimir', 'Reduce el peso del archivo'],
  ['batch', DibujoLista, 'Rellenar con lista', 'Un PDF por cada fila de Excel'],
  ['redact', DibujoCensurar, 'Censurar', 'Borra datos sensibles'],
] as const

type Props = {
  abrir: (atajo?: Atajo) => void
  nuevo: () => void
  ejemplo: () => void
  planes: () => void
  soporte: () => void
  /** Crear un documento o un Excel con Max; sin definir mientras no esté activo. */
  crear?: () => void
  continuar: (id: string, escrito?: boolean) => void
}

const fecha = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function Vista({ mini }: { mini?: Blob }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!mini) return
    const u = URL.createObjectURL(mini)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [mini])
  return <span className="vista">{url ? <img src={url} alt="" /> : <FileText />}</span>
}

function MisBorradores({ continuar }: Pick<Props, 'continuar'>) {
  const [lista, setLista] = useState<Borrador[]>([])
  const [borrar, setBorrar] = useState('')
  const [todos, setTodos] = useState(false)
  useEffect(() => {
    let vigente = true
    async function cargar() {
      const todas = await listarBorradores()
      if (!vigente) return
      setLista(todas)
      // Una por una, para no exigirle demasiado a una PC modesta
      for (const b of todas.filter((b) => !b.mini).slice(0, 8)) {
        const mini = await completarVista(b.id).catch(() => undefined)
        if (!vigente) return
        if (mini) setLista((l) => l.map((x) => (x.id === b.id ? { ...x, mini } : x)))
      }
    }
    cargar().catch(() => {})
    const callar = alGuardarse(() => {
      listarBorradores().then((l) => vigente && setLista(l), () => {})
    })
    return () => {
      vigente = false
      callar()
    }
  }, [])
  if (!lista.length) return null
  async function eliminar(id: string) {
    await eliminarBorrador(id)
    setLista((l) => l.filter((b) => b.id !== id))
  }
  return (
    <div aria-label="Mis borradores">
      <h2>Mis borradores</h2>
      <ul className="inicioBorradores">
        {(todos ? lista : lista.slice(0, 8)).map((b) => (
          <li key={b.id}>
            <button className="abrirBorrador" onClick={() => continuar(b.id, b.escrito)} title={(b.escrito ? 'Seguir escribiendo ' : 'Continuar ') + b.nombre}>
              <Vista mini={b.mini} />
              <strong>{b.nombre}</strong>
              <small>{fecha.format(b.actualizado)}</small>
              <small>
                {b.paginas} {b.paginas === 1 ? 'página' : 'páginas'}
              </small>
            </button>
            {borrar === b.id ? (
              <div className="confirmarBorrar">
                <span>¿Eliminar este borrador?</span>
                <button className="confirmar" onClick={() => eliminar(b.id)}>
                  Sí, eliminar
                </button>
                <button onClick={() => setBorrar('')}>No</button>
              </div>
            ) : (
              <button
                className="quitar"
                onClick={() => setBorrar(b.id)}
                title="Eliminar borrador"
                aria-label={'Eliminar ' + b.nombre}
              >
                <Trash2 />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!todos && lista.length > 8 && (
        <button className="verTodos" onClick={() => setTodos(true)}>
          Ver todos ({lista.length})
        </button>
      )}
    </div>
  )
}

export function Inicio({ abrir, nuevo, ejemplo, planes, soporte, crear, continuar }: Props) {
  return (
    <div className="inicio" role="main">
      <div className="inicioBarra">
        <span className="inicioMarca">
          <img src={mark} alt="" />
          {NOMBRE}
        </span>
        <div className="grow" />
        <button onClick={planes}>
          <Crown />
          Planes
        </button>
        <button onClick={soporte}>
          <Headset />
          Soporte
        </button>
        <ThemeToggle />
      </div>

      <div className="inicioCuerpo">
        <div className="inicioSoltar">
          <MaxEnPC />
          <h1>¿Qué quieres hacer hoy?</h1>
          <p>Arrastra aquí tu PDF o búscalo en tu equipo</p>
          <button className="primary" onClick={() => abrir()}>
            <FolderOpen />
            Abrir PDF
          </button>
          <div className="inicioOtros">
            <button onClick={nuevo}>
              <FilePlus2 />
              Documento en blanco
            </button>
            {crear && (
              <button className="conMax" onClick={crear} title="Pídele a Max un documento de Word o un Excel">
                <MaxCara />
                Crear con Max
              </button>
            )}
            <button onClick={ejemplo}>
              <FileText />
              Probar con un ejemplo
            </button>
          </div>
          <p className="inicioPrivado">
            <ShieldCheck />
            <b>Procesamiento local seguro</b>
            <span>{PRIVACIDAD}</span>
          </p>
        </div>

        <MisBorradores continuar={continuar} />

        <div aria-label="Accesos directos">
          <h2>Accesos directos</h2>
          <div className="inicioAtajos">
            {atajos.map(([id, Icono, titulo, detalle]) => (
              <button key={id} onClick={() => abrir(id)}>
                <Icono />
                <strong>{titulo}</strong>
                <small>{detalle}</small>
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="inicioNota">
        <a href={CODIGO_URL} target="_blank" rel="noopener noreferrer">
          Código fuente (AGPL)
        </a>
      </p>
    </div>
  )
}
