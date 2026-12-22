import { useEffect, useState } from 'react'

export type Tema = 'claro' | 'oscuro'

const CLAVE = 'pliego-tema'

function guardado(): Tema | null {
  try {
    const v = localStorage.getItem(CLAVE)
    return v === 'oscuro' || v === 'claro' ? v : null
  } catch {
    return null
  }
}

const sistemaOscuro = () => window.matchMedia('(prefers-color-scheme: dark)').matches
export const temaActual = (): Tema => (document.documentElement.classList.contains('dark') ? 'oscuro' : 'claro')

function pintar(tema: Tema) {
  document.documentElement.classList.toggle('dark', tema === 'oscuro')
  // La app de Android escucha esto para pintar sus barras del sistema (ver android/src/pliego-native.js)
  window.dispatchEvent(new CustomEvent('pliego-tema', { detail: tema }))
}

/**
 * Cambia el tema y lo recuerda. El fundido es uno solo para toda la pantalla (View Transitions) en vez de decenas de
 * transiciones sueltas; sin soporte, o con "reducir movimiento", el cambio es directo.
 */
export function cambiarTema(tema: Tema) {
  try {
    localStorage.setItem(CLAVE, tema)
  } catch {
    /* sin almacenamiento: el tema vale solo para esta sesión */
  }
  const raiz = document.documentElement
  const aplicar = () => pintar(tema)
  const terminar = () => raiz.classList.remove('cambiando-tema')
  raiz.classList.add('cambiando-tema')
  const vista = (document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<unknown> } })
    .startViewTransition
  if (vista && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    vista.call(document, aplicar).finished.then(terminar, terminar)
  } else {
    aplicar()
    requestAnimationFrame(terminar)
  }
}

/** El tema en uso. Si la persona nunca eligió uno, sigue al sistema aunque cambie con la aplicación abierta. */
export function useTema(): Tema {
  const [tema, setTema] = useState<Tema>(temaActual)
  useEffect(() => {
    const alCambiar = () => setTema(temaActual())
    window.addEventListener('pliego-tema', alCambiar)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const alSistema = () => {
      if (!guardado()) pintar(sistemaOscuro() ? 'oscuro' : 'claro')
    }
    media.addEventListener('change', alSistema)
    alCambiar()
    return () => {
      window.removeEventListener('pliego-tema', alCambiar)
      media.removeEventListener('change', alSistema)
    }
  }, [])
  return tema
}
