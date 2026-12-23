// Panel de inicio: lo primero que ve la persona, en lugar de un documento de prueba.
import { Combine, Crown, EyeOff, FilePlus2, FileDown, FolderOpen, Headset, PenLine, Sparkles, TableProperties } from 'lucide-react'
import { MaxEnPC } from './Max'
import { ThemeToggle } from './ThemeToggle'
import { NOMBRE } from './producto'
import mark from './mark.svg'
import './max.css'
import './inicio.css'

export type Atajo = 'sign' | 'merge' | 'compress' | 'batch' | 'redact'

/** ¿Se abre el ejemplo sin preguntar? Con ?ejemplo y en las pruebas automáticas; a las personas se les muestra el panel. */
export function abrirEjemploDirecto() {
  const q = new URLSearchParams(location.search)
  return q.has('ejemplo') || (navigator.webdriver && !q.has('inicio'))
}

const atajos = [
  ['sign', PenLine, 'Firmar', 'Coloca tu firma o un sello'],
  ['merge', Combine, 'Unir PDF', 'Junta varios documentos'],
  ['compress', FileDown, 'Comprimir', 'Reduce el peso del archivo'],
  ['batch', TableProperties, 'Rellenar con lista', 'Un PDF por cada fila de Excel'],
  ['redact', EyeOff, 'Censurar', 'Borra datos sensibles'],
] as const

type Props = {
  abrir: (atajo?: Atajo) => void
  nuevo: () => void
  ejemplo: () => void
  planes: () => void
  soporte: () => void
}

export function Inicio({ abrir, nuevo, ejemplo, planes, soporte }: Props) {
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
            <button onClick={ejemplo}>
              <Sparkles />
              Probar con un ejemplo
            </button>
          </div>
        </div>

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

        <p className="inicioNota">Tus archivos se procesan en tu equipo</p>
      </div>
    </div>
  )
}
