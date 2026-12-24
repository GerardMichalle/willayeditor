import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, LoaderCircle, ShieldCheck, Trash2, X } from 'lucide-react'
import { IconoCensurar } from './IconosHerramientas'
import { api, prepareDoc, spec, type Doc, type Sheet } from './model'

type Zona = { page: number; x: number; y: number; w: number; h: number }
type Props = {
  doc: Doc
  pages: Sheet[]
  current: number
  commit: (next: Doc, index: number, info: string) => void
  close: () => void
}

const TIPOS = [
  ['dni', 'DNI', '8 dígitos'],
  ['correo', 'Correo electrónico', 'nombre@dominio'],
  ['telefono', 'Celular', '9 dígitos, con o sin +51'],
  ['ruc', 'RUC', '11 dígitos'],
  ['tarjeta', 'Tarjeta', '13 a 19 dígitos'],
] as const

export function Censura({ doc, pages, current, commit, close }: Props) {
  const [index, setIndex] = useState(Math.min(current, pages.length - 1))
  const [zonas, setZonas] = useState<Zona[]>([])
  const [tipos, setTipos] = useState<string[]>([])
  const [frases, setFrases] = useState('')
  const [url, setUrl] = useState('')
  const [trazo, setTrazo] = useState<{ x: number; y: number; w: number; h: number }>()
  const [ocupado, setOcupado] = useState(false),
    [error, setError] = useState(''),
    [aviso, setAviso] = useState('')
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const lienzo = useRef<HTMLDivElement>(null)
  const p = pages[index]

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ocupado) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [ocupado, close])

  // Vista de la página tal como quedaría al exportar, con las ediciones pendientes.
  useEffect(() => {
    const aborto = new AbortController()
    let objeto = ''
    setUrl('')
    api(
      'render',
      { key: doc.key, page: spec(p, undefined, true), preview: true, scale: Math.min(3, 900 / p.w) },
      aborto.signal,
    )
      .then((r) => r.blob())
      .then((blob) => {
        if (aborto.signal.aborted) return
        objeto = URL.createObjectURL(blob)
        setUrl(objeto)
      })
      .catch((e) => !aborto.signal.aborted && setError((e as Error).message))
    return () => {
      aborto.abort()
      if (objeto) URL.revokeObjectURL(objeto)
    }
  }, [index])

  const punto = (e: PointerEvent) => {
    const caja = lienzo.current!.getBoundingClientRect()
    return {
      x: Math.min(p.w, Math.max(0, ((e.clientX - caja.left) * p.w) / caja.width)),
      y: Math.min(p.h, Math.max(0, ((e.clientY - caja.top) * p.h) / caja.height)),
    }
  }
  const empezar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button > 0 || (e.target as HTMLElement).closest('.zonaCensura')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    inicio.current = punto(e)
    setError('')
    setAviso('')
  }
  const seguir = (e: PointerEvent<HTMLDivElement>) => {
    const a = inicio.current
    if (!a) return
    const b = punto(e)
    setTrazo({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
  }
  const terminar = () => {
    if (!inicio.current) return
    inicio.current = null
    const t = trazo
    setTrazo(undefined)
    if (t && t.w > 5 && t.h > 5) setZonas((z) => [...z, { page: index, ...t }])
  }

  const lista = frases
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const vacio = !zonas.length && !tipos.length && !lista.length
  const aqui = zonas.filter((z) => z.page === index)

  async function aplicar() {
    if (ocupado || vacio) return
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      const data = new FormData()
      data.set('key', doc.key)
      data.set('pages', new Blob([JSON.stringify(pages.map((s) => spec(s)))]))
      data.set('options', JSON.stringify({ areas: zonas, terms: lista, presets: tipos }))
      data.set('action', 'redact')
      data.set('current', String(current))
      data.set('apply', '1')
      const res = await api('tools', data)
      const result = await res.json()
      if (result.unchanged) {
        setAviso('No se encontró nada que censurar. Revisa las frases o dibuja un recuadro sobre el dato')
        return
      }
      const n = result.redacted as number
      commit(prepareDoc(result.document), index, 'Censurado · ' + n + (n === 1 ? ' zona' : ' zonas'))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  const rect = (z: { x: number; y: number; w: number; h: number }) => ({
    left: (z.x / p.w) * 100 + '%',
    top: (z.y / p.h) * 100 + '%',
    width: (z.w / p.w) * 100 + '%',
    height: (z.h / p.h) * 100 + '%',
  })
  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (!ocupado && e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox censuraBox" role="dialog" aria-modal="true" aria-label="Censurar datos">
        <div className="dialogTitle">
          <IconoCensurar />
          Censurar datos
          <button title="Cerrar" disabled={ocupado} onClick={close}>
            <X />
          </button>
        </div>
        <div className="censuraCuerpo">
          <div className="censuraVista">
            <div className="censuraPaginas">
              <button title="Página anterior" disabled={index === 0} onClick={() => setIndex(index - 1)}>
                <ChevronLeft />
              </button>
              <span>
                Página {index + 1} de {pages.length}
              </span>
              <button
                title="Página siguiente"
                disabled={index === pages.length - 1}
                onClick={() => setIndex(index + 1)}
              >
                <ChevronRight />
              </button>
              <span className="censuraCuenta">
                {aqui.length} {aqui.length === 1 ? 'recuadro' : 'recuadros'} aquí
              </span>
            </div>
            <div className="censuraMarco">
              <div
                key={index}
                ref={lienzo}
                className="censuraLienzo cambia"
                aria-label="Página para censurar. Arrastra para dibujar un recuadro"
                style={{ aspectRatio: p.w + ' / ' + p.h }}
                onPointerDown={empezar}
                onPointerMove={seguir}
                onPointerUp={terminar}
                onPointerCancel={terminar}
              >
                {url ? (
                  <img src={url} alt="" draggable={false} />
                ) : (
                  <LoaderCircle className="spin cargando" />
                )}
                {aqui.map((z, n) => (
                  <div key={n} className="zonaCensura" style={rect(z)}>
                    <button
                      title="Quitar recuadro"
                      aria-label="Quitar recuadro"
                      onClick={() => setZonas((todas) => todas.filter((o) => o !== z))}
                    >
                      <X />
                    </button>
                  </div>
                ))}
                {trazo && <div className="zonaCensura trazando" style={rect(trazo)} />}
              </div>
            </div>
            <small>
              Arrastra sobre la página para tapar una zona. Pulsa la X de un recuadro para quitarlo
            </small>
          </div>

          <div className="censuraOpciones toolBody">
            <span className="firmaTitulo">Buscar en todo el documento</span>
            <div className="censuraTipos">
              {TIPOS.map(([id, nombre, ayuda]) => (
                <label key={id} className="firmaOpcion" title={ayuda}>
                  <input
                    type="checkbox"
                    checked={tipos.includes(id)}
                    onChange={(e) =>
                      setTipos(e.target.checked ? [...tipos, id] : tipos.filter((t) => t !== id))
                    }
                  />
                  {nombre}
                </label>
              ))}
            </div>
            <label>
              Palabras o frases, una por línea
              <textarea
                className="field censuraFrases"
                aria-label="Palabras o frases"
                value={frases}
                maxLength={4000}
                placeholder={'Ej. Marta Ruiz\nAv. Los Olivos 123'}
                onChange={(e) => setFrases(e.target.value)}
              />
            </label>
            <small>
              La búsqueda solo encuentra texto digital. En un escaneo, dibuja recuadros o usa OCR antes
            </small>
            <p className="toolNote">
              <ShieldCheck />
              Se borra de verdad el texto y los píxeles bajo cada zona, y se vacían los metadatos del PDF. Al
              aplicar puedes deshacer con Ctrl+Z; el PDF exportado ya no conserva lo censurado
            </p>
            {aviso && <div className="toolSuccess aviso">{aviso}</div>}
            {error && (
              <div role="alert" className="error2">
                {error}
              </div>
            )}
            <div className="censuraResumen">
              {zonas.length} {zonas.length === 1 ? 'recuadro' : 'recuadros'} · {tipos.length}{' '}
              {tipos.length === 1 ? 'tipo de dato' : 'tipos de dato'} · {lista.length}{' '}
              {lista.length === 1 ? 'frase' : 'frases'}
              {!!zonas.length && (
                <button className="outline" disabled={ocupado} onClick={() => setZonas([])}>
                  <Trash2 /> Quitar recuadros
                </button>
              )}
            </div>
            <div className="buttons">
              <button className="toolCancel" disabled={ocupado} onClick={close}>
                Cancelar
              </button>
              <button className="primary" disabled={ocupado || vacio} onClick={aplicar}>
                {ocupado ? <LoaderCircle className="spin" /> : <Check />}
                Censurar y aplicar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
