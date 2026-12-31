import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Check, CircleAlert, ImageUp, LoaderCircle } from 'lucide-react'
import { leerCaptura } from './capturaModelo'

type Estado = { paso: 'leyendo' | 'bien' | 'revisar'; titulo: string; detalle: string }
type Props = {
  /** Lo que cuesta el plan, para avisar si la captura dice otra cosa. */
  precio: string
  leida: (operacion: string) => void
}
/** Captura del pago: se elige, se arrastra o se pega, y de ahí sale el número de operación. */
export function Captura({ precio, leida }: Props) {
  const [foto, setFoto] = useState('')
  const [estado, setEstado] = useState<Estado>()
  /** Si llega otra captura mientras se lee la anterior, solo cuenta la última. */
  const turno = useRef(0)

  async function leer(imagen?: File | null) {
    if (!imagen?.type.startsWith('image/')) return
    const este = ++turno.current
    setFoto(URL.createObjectURL(imagen))
    setEstado({ paso: 'leyendo', titulo: 'Leyendo tu captura', detalle: 'Toma unos segundos' })
    const pago = await leerCaptura(imagen).catch(() => undefined)
    if (este !== turno.current) return
    if (pago?.operacion) leida(pago.operacion)
    if (pago?.monto !== undefined && pago.monto !== Number(precio))
      setEstado({
        paso: 'revisar',
        titulo: 'Revisa el monto',
        detalle: `La captura dice S/ ${pago.monto.toFixed(2)} y tu plan cuesta S/ ${precio}`,
      })
    else if (pago?.operacion)
      setEstado({ paso: 'bien', titulo: 'Número leído', detalle: 'Comprueba que sea el correcto' })
    else
      setEstado({
        paso: 'revisar',
        titulo: 'No encontramos el número',
        detalle: 'Escríbelo abajo o prueba con otra captura',
      })
  }
  const ultima = useRef(leer)
  ultima.current = leer

  useEffect(() => () => URL.revokeObjectURL(foto), [foto])
  useEffect(() => {
    // Antes que el editor: si no, la captura pegada terminaría dentro del documento
    const pegar = (e: ClipboardEvent) => {
      const imagen = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (!imagen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      void ultima.current(imagen)
    }
    window.addEventListener('paste', pegar, true)
    return () => {
      turno.current++
      window.removeEventListener('paste', pegar, true)
    }
  }, [])
  const encima = (e: DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <label
      className={'captura' + (estado ? ' ' + estado.paso : '')}
      onDragOver={encima}
      onDrop={(e) => {
        encima(e)
        void leer(e.dataTransfer.files[0])
      }}
    >
      <input
        type="file"
        accept="image/*"
        onChange={(e) => {
          void leer(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {foto ? <img src={foto} alt="" /> : <ImageUp />}
      <span role="status">
        <b>{estado?.titulo ?? 'Sube la captura de tu pago'}</b>
        <small>{estado?.detalle ?? 'Leemos el número por ti'}</small>
      </span>
      {estado?.paso === 'leyendo' && <LoaderCircle className="spin" />}
      {estado?.paso === 'bien' && <Check />}
      {estado?.paso === 'revisar' && <CircleAlert />}
    </label>
  )
}
