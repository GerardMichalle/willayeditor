// Etiqueta PRO o PLUS: marca lo que trae el plan de pago y el que está activo
import { Crown } from 'lucide-react'
import './planes.css'

export function InsigniaPro({ texto = 'PRO' }: { texto?: string }) {
  return (
    <span className="insigniaPro">
      <Crown aria-hidden="true" />
      {texto}
    </span>
  )
}
