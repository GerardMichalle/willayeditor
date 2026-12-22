import { Moon, Sun } from 'lucide-react'
import { cambiarTema, useTema } from './theme'

/** Alterna entre el modo claro y el oscuro. */
export function ThemeToggle() {
  const oscuro = useTema() === 'oscuro'
  const nombre = oscuro ? 'Modo claro' : 'Modo oscuro'
  return (
    <button title={nombre} aria-label={nombre} onClick={() => cambiarTema(oscuro ? 'claro' : 'oscuro')}>
      {oscuro ? <Sun /> : <Moon />}
    </button>
  )
}
