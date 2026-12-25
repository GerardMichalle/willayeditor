// Ventana para crear un código QR o cambiar lo que dice uno que ya está en la hoja.
import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { IconoQr } from './IconosHerramientas'
import { contenidoQr, dibujarQr, efectoQr, LARGO_QR } from './qrModelo'
import './qr.css'

type Props = {
  /** Texto del código que se está cambiando; vacío para uno nuevo. */
  inicial: string
  colocar: (texto: string, png: string, lado: number) => void
  close: () => void
}

export function CodigoQR({ inicial, colocar, close }: Props) {
  const [texto, setTexto] = useState(inicial),
    [vista, setVista] = useState<{ de: string; png: string; lado: number }>(),
    [error, setError] = useState('')
  const limpio = texto.trim()
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  useEffect(() => {
    let vigente = true
    setError('')
    if (!limpio) return setVista(undefined)
    dibujarQr(limpio).then(
      (nueva) => vigente && setVista({ de: limpio, ...nueva }),
      () => vigente && setError('No se pudo crear el código. Prueba con un texto más corto'),
    )
    return () => {
      vigente = false
    }
  }, [limpio])
  const lista = vista?.de === limpio ? vista : undefined
  const terminar = () => lista && colocar(limpio, lista.png, lista.lado)
  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox toolStep" role="dialog" aria-modal="true" aria-label="Código QR">
        <div className="dialogTitle">
          <IconoQr />
          Código QR
          <button title="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        <div className="toolBody">
          <p>Escribe un enlace o un texto y colócalo en la hoja, listo para escanear con el celular</p>
          <div className="qrPartes">
            <label>
              Enlace o texto
              <textarea
                className="field"
                rows={4}
                autoFocus
                maxLength={LARGO_QR}
                placeholder="willayedu.com"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  terminar()
                }}
              />
            </label>
            <div className="qrVista">
              {vista ? (
                <img src={vista.png} alt="Vista previa del código QR" />
              ) : (
                <span>Aquí verás tu código</span>
              )}
            </div>
          </div>
          <p className="qrEfecto" aria-live="polite">
            {limpio && efectoQr(limpio)}
          </p>
          {contenidoQr(limpio).length > 180 && (
            <small>
              Con un texto tan largo los cuadritos son muy finos: ponlo grande para que se lea bien
            </small>
          )}
          {error && (
            <div role="alert" className="error2">
              {error}
            </div>
          )}
          <div className="buttons">
            <button className="toolCancel" onClick={close}>
              Cancelar
            </button>
            <button className="primary" disabled={!lista} onClick={terminar}>
              <Check />
              {inicial ? 'Guardar cambio' : 'Poner en la hoja'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
