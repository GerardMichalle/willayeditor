import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Check, Eraser, PenLine, ShieldCheck, Stamp, Undo2, X } from 'lucide-react'
import {
  COLORES_SELLO,
  SELLOS,
  TINTAS,
  borrarFirma,
  dibujarSello,
  dibujarTrazos,
  firmasGuardadas,
  guardarFirma,
  recortar,
  type Trazo,
} from './firmaModelo'

type Props = {
  /** Inserta la imagen en la página actual. `parte` es la fracción del ancho de página que ocupará. */
  colocar: (png: string, parte: number) => Promise<void>
  close: () => void
}

const ANCHO = 1200,
  ALTO = 400

export function Firma({ colocar, close }: Props) {
  const [tab, setTab] = useState<'firma' | 'sello'>('firma')
  const [tinta, setTinta] = useState<string>(TINTAS[0][1])
  const [trazos, setTrazos] = useState<Trazo[]>([])
  const [recordar, setRecordar] = useState(true)
  const [guardadas, setGuardadas] = useState(firmasGuardadas)
  const [texto, setTexto] = useState(SELLOS[0]),
    [color, setColor] = useState<string>(COLORES_SELLO[0][1]),
    [fecha, setFecha] = useState(true),
    [inclinado, setInclinado] = useState(true)
  const [vista, setVista] = useState<string | null>(null)
  const [error, setError] = useState(''),
    [ocupado, setOcupado] = useState(false)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const actual = useRef<Trazo | null>(null)

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ocupado) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [ocupado, close])

  useEffect(() => {
    if (tab === 'firma' && lienzo.current) dibujarTrazos(lienzo.current, trazos, tinta)
  }, [tab, trazos, tinta])

  useEffect(() => {
    if (tab !== 'sello') return
    let vigente = true
    dibujarSello({ texto, color, fecha, inclinado }).then((png) => vigente && setVista(png))
    return () => {
      vigente = false
    }
  }, [tab, texto, color, fecha, inclinado])

  const punto = (
    ev: { clientX: number; clientY: number; pointerType: string; pressure: number },
    el: HTMLCanvasElement,
  ) => {
    const caja = el.getBoundingClientRect()
    return {
      x: ((ev.clientX - caja.left) * ANCHO) / caja.width,
      y: ((ev.clientY - caja.top) * ALTO) / caja.height,
      w: ev.pointerType === 'pen' && ev.pressure > 0 ? 3.5 + ev.pressure * 7 : 6.5,
    }
  }
  const empezar = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button > 0) return
    setError('')
    e.currentTarget.setPointerCapture(e.pointerId)
    actual.current = [punto(e, e.currentTarget)]
    dibujarTrazos(e.currentTarget, [...trazos, actual.current], tinta)
  }
  const seguir = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!actual.current) return
    const eventos = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const ev of eventos.length ? eventos : [e.nativeEvent])
      actual.current.push(punto(ev, e.currentTarget))
    dibujarTrazos(e.currentTarget, [...trazos, actual.current], tinta)
  }
  const terminar = () => {
    if (!actual.current) return
    const hecho = actual.current
    actual.current = null
    setTrazos((t) => [...t, hecho])
  }

  async function usar(png: string | null, parte: number) {
    if (!png) return
    setOcupado(true)
    try {
      await colocar(png, parte)
      close()
    } catch (e) {
      setError((e as Error).message)
      setOcupado(false)
    }
  }
  async function colocarFirma() {
    const recorte = lienzo.current && trazos.length ? recortar(lienzo.current, 14) : null
    if (!recorte) {
      setError('Dibuja tu firma en el recuadro.')
      return
    }
    const png = recorte.toDataURL('image/png')
    if (recordar) setGuardadas(guardarFirma(png))
    await usar(png, 0.26)
  }

  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (!ocupado && e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox toolStep firmaBox" role="dialog" aria-modal="true" aria-label="Firma y sellos">
        <div className="dialogTitle">
          <PenLine />
          Firma y sellos
          <button title="Cerrar" disabled={ocupado} onClick={close}>
            <X />
          </button>
        </div>
        <div className="toolBody">
          <div className="segments firmaTabs" role="group" aria-label="Qué colocar">
            <button aria-pressed={tab === 'firma'} onClick={() => setTab('firma')}>
              <PenLine /> Firma
            </button>
            <button aria-pressed={tab === 'sello'} onClick={() => setTab('sello')}>
              <Stamp /> Sello
            </button>
          </div>

          {tab === 'firma' ? (
            <div key="firma" className="cambia">
              {!!guardadas.length && (
                <>
                  <span className="firmaTitulo">Tus firmas guardadas en este dispositivo</span>
                  <div className="firmaGuardadas">
                    {guardadas.map((png, n) => (
                      <div key={png} className="firmaGuardada">
                        <button
                          title="Usar esta firma"
                          aria-label={'Usar firma guardada ' + (n + 1)}
                          disabled={ocupado}
                          onClick={() => usar(png, 0.26)}
                        >
                          <img src={png} alt="" />
                        </button>
                        <button
                          className="firmaBorrar"
                          title="Quitar de este dispositivo"
                          aria-label={'Quitar firma guardada ' + (n + 1)}
                          onClick={() => setGuardadas(borrarFirma(png))}
                        >
                          <X />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <span className="firmaTitulo">Dibuja una firma nueva</span>
              <canvas
                ref={lienzo}
                className="firmaLienzo"
                width={ANCHO}
                height={ALTO}
                aria-label="Recuadro para dibujar la firma"
                onPointerDown={empezar}
                onPointerMove={seguir}
                onPointerUp={terminar}
                onPointerCancel={terminar}
              />
              <div className="firmaBarra">
                <div className="segments firmaTintas" role="group" aria-label="Color de la tinta">
                  {TINTAS.map(([nombre, hex]) => (
                    <button key={hex} aria-pressed={tinta === hex} onClick={() => setTinta(hex)}>
                      <i style={{ background: hex }} />
                      {nombre}
                    </button>
                  ))}
                </div>
                <button
                  className="outline"
                  disabled={!trazos.length}
                  onClick={() => setTrazos((t) => t.slice(0, -1))}
                >
                  <Undo2 /> Deshacer trazo
                </button>
                <button className="outline" disabled={!trazos.length} onClick={() => setTrazos([])}>
                  <Eraser /> Borrar
                </button>
              </div>
              <label className="firmaOpcion">
                <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} />
                Recordar esta firma en este dispositivo
              </label>
            </div>
          ) : (
            <div key="sello" className="cambia">
              <span className="firmaTitulo">Texto del sello</span>
              <div className="sellosLista">
                {SELLOS.map((s) => (
                  <button key={s} aria-pressed={texto === s} onClick={() => setTexto(s)}>
                    {s}
                  </button>
                ))}
              </div>
              <label>
                O escribe el tuyo
                <input
                  className="field"
                  maxLength={24}
                  value={texto}
                  aria-label="Texto del sello"
                  onChange={(e) => setTexto(e.target.value)}
                />
              </label>
              <span className="firmaTitulo">Color</span>
              <div className="sellosColores" role="group" aria-label="Color del sello">
                {COLORES_SELLO.map(([nombre, hex]) => (
                  <button
                    key={hex}
                    title={nombre}
                    aria-label={nombre}
                    aria-pressed={color === hex}
                    style={{ background: hex }}
                    onClick={() => setColor(hex)}
                  >
                    {color === hex && <Check />}
                  </button>
                ))}
              </div>
              <label className="firmaOpcion">
                <input type="checkbox" checked={fecha} onChange={(e) => setFecha(e.target.checked)} />
                Incluir la fecha de hoy
              </label>
              <label className="firmaOpcion">
                <input type="checkbox" checked={inclinado} onChange={(e) => setInclinado(e.target.checked)} />
                Inclinado, como un sello de tinta
              </label>
              <div className="sellosVista" aria-label="Vista previa del sello">
                {vista ? <img src={vista} alt="Vista previa del sello" /> : <small>Escribe un texto</small>}
              </div>
            </div>
          )}

          <p className="toolNote">
            <ShieldCheck />
            Se coloca como una imagen en la página actual: puedes moverla y cambiar su tamaño. Es una firma
            visible, no una firma digital con certificado.
          </p>
          {error && (
            <div role="alert" className="error2">
              {error}
            </div>
          )}
          <div className="buttons">
            <button className="toolCancel" disabled={ocupado} onClick={close}>
              Cancelar
            </button>
            {tab === 'firma' ? (
              <button className="primary" disabled={ocupado} onClick={colocarFirma}>
                <Check /> Colocar firma
              </button>
            ) : (
              <button className="primary" disabled={ocupado || !vista} onClick={() => usar(vista, 0.3)}>
                <Check /> Colocar sello
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
