// Guía corta de la primera vez: señala los botones principales, uno por uno. Se puede saltar y volver a ver desde el menú del archivo.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NOMBRE } from './producto'
import './guia.css'

const VISTA = 'willay-guia'

/** ¿Toca mostrarla sola? Una vez por dispositivo. En las pruebas automáticas no aparece, salvo que se pida con ?guia. */
export function guiaPendiente() {
  if (new URLSearchParams(location.search).has('guia')) return true
  if (navigator.webdriver) return false
  try {
    return !localStorage.getItem(VISTA)
  } catch {
    return false
  }
}

const PASOS = [
  {
    en: 'button[title="Abrir PDF o proyecto (Ctrl+O)"]',
    titulo: 'Abre tu PDF',
    texto: 'Desde aquí abres otro documento o proyecto cuando quieras',
  },
  {
    en: 'button[title^="Editar texto"]',
    titulo: 'Corrige el texto',
    texto: 'Con esta opción activa, haz clic sobre cualquier texto del documento y escribe encima',
  },
  {
    en: 'button[title^="Firma y sellos"]',
    titulo: 'Firma y sella',
    texto: 'Dibuja tu firma o crea un sello y colócalo donde lo necesites',
  },
  {
    en: 'button[title^="Herramientas PDF"]',
    titulo: 'Más herramientas',
    texto: 'Aquí están unir, comprimir, proteger y convertir tus documentos',
  },
  {
    en: 'button[title="Exportar PDF (Ctrl+S)"]',
    titulo: 'Guarda el resultado',
    texto: 'Descarga tu copia terminada. El archivo original no se modifica',
  },
  {
    en: 'footer button[title="Soporte"]',
    titulo: '¿Necesitas ayuda?',
    texto: 'Pregúntale a Max o habla con un asesor desde este botón',
  },
]

const visible = (el: Element | null) => {
  if (!el) return false
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

export function Guia({ close }: { close: () => void }) {
  // Solo los pasos cuyo botón existe en esta pantalla (en el celular algunos no se muestran)
  const [pasos] = useState(() => PASOS.filter((p) => visible(document.querySelector(p.en))))
  const [n, setN] = useState(0)
  const [lugar, setLugar] = useState<{ marco: DOMRect; x: number; y: number }>()
  const carta = useRef<HTMLDivElement>(null)
  const siguiente = useRef<HTMLButtonElement>(null)
  const paso = pasos[n]

  const terminar = () => {
    try {
      localStorage.setItem(VISTA, '1')
    } catch {
      /* sin almacenamiento: se volverá a mostrar */
    }
    close()
  }
  const avanzar = () => (n < pasos.length - 1 ? setN(n + 1) : terminar())

  useLayoutEffect(() => {
    if (!paso) return
    const colocar = () => {
      const el = document.querySelector(paso.en)
      if (!el || !carta.current) return
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const marco = el.getBoundingClientRect()
      const { offsetWidth: ancho, offsetHeight: alto } = carta.current
      const x = Math.max(12, Math.min(marco.left + marco.width / 2 - ancho / 2, innerWidth - ancho - 12))
      const debajo = marco.bottom + 16
      const y = debajo + alto < innerHeight - 12 ? debajo : Math.max(12, marco.top - alto - 16)
      setLugar({ marco, x, y })
    }
    colocar()
    siguiente.current?.focus()
    window.addEventListener('resize', colocar)
    return () => window.removeEventListener('resize', colocar)
  }, [paso])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') terminar()
      if (e.key === 'ArrowRight') avanzar()
      if (e.key === 'ArrowLeft') setN((v) => Math.max(0, v - 1))
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  if (!paso) return null
  return (
    <div className="guia" role="dialog" aria-modal="true" aria-label={'Guía de ' + NOMBRE}>
      {lugar && (
        <div
          className="guiaMarco"
          style={{ left: lugar.marco.left - 6, top: lugar.marco.top - 6, width: lugar.marco.width + 12, height: lugar.marco.height + 12 }}
        />
      )}
      <div ref={carta} className="guiaCarta" style={{ left: lugar?.x, top: lugar?.y }}>
        <small>
          Paso {n + 1} de {pasos.length}
        </small>
        <h2>{paso.titulo}</h2>
        <p aria-live="polite">{paso.texto}</p>
        <div className="guiaBotones">
          <button className="guiaSaltar" onClick={terminar}>
            Saltar
          </button>
          {n > 0 && <button onClick={() => setN(n - 1)}>Atrás</button>}
          <button ref={siguiente} className="guiaSigue" onClick={avanzar}>
            {n < pasos.length - 1 ? 'Siguiente' : 'Empezar'}
          </button>
        </div>
      </div>
    </div>
  )
}
