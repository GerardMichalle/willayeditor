// Menú desplegable de la barra: se abre con clic o con el teclado y nunca quita el texto elegido.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type Props = {
  id: string
  abierto: string
  abrir: (id: string) => void
  titulo: string
  boton: ReactNode
  children: ReactNode
  clase?: string
  flecha?: boolean
  fin?: boolean
  disabled?: boolean
  /** El contenido no es una lista de acciones, sino un panel con controles. */
  panel?: boolean
}
export function Menu({
  id,
  abierto,
  abrir,
  titulo,
  boton,
  children,
  clase = '',
  flecha = true,
  fin,
  disabled,
  panel,
}: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const visible = abierto === id
  useEffect(() => {
    if (!visible) return
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) abrir('')
    }
    // Abierto con el mouse, el cursor sigue en la hoja: las flechas entran al menú y escribir lo cierra
    const tecla = (e: KeyboardEvent) => {
      if (caja.current?.contains(e.target as Node) || /^(Shift|Control|Alt|Meta|AltGraph)$/.test(e.key))
        return
      const flecha = !panel && (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      if (flecha || e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
      if (flecha) enfocar(e.key === 'ArrowDown' ? 1 : -1)
      else abrir('')
    }
    document.addEventListener('pointerdown', fuera, true)
    document.addEventListener('keydown', tecla, true)
    return () => {
      document.removeEventListener('pointerdown', fuera, true)
      document.removeEventListener('keydown', tecla, true)
    }
  }, [visible])
  // Una lista larga se abre mostrando la opción puesta
  useLayoutEffect(() => {
    const menu = caja.current?.querySelector<HTMLElement>('.menu')
    const puesta = menu?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (visible && menu && puesta && menu.scrollHeight > menu.clientHeight)
      menu.scrollTop +=
        puesta.getBoundingClientRect().top -
        menu.getBoundingClientRect().top -
        (menu.clientHeight - puesta.offsetHeight) / 2
  }, [visible])
  // En pantallas chicas la barra se desliza de lado y recortaría el menú: se suelta y se acomoda bajo su botón
  useLayoutEffect(() => {
    const menu = caja.current?.querySelector<HTMLElement>('.menu')
    if (!visible || !menu || innerWidth > 860) return
    const b = caja.current!.getBoundingClientRect()
    menu.style.position = 'fixed'
    menu.style.right = 'auto'
    menu.style.top = b.bottom + 6 + 'px'
    menu.style.maxHeight = innerHeight - b.bottom - 14 + 'px'
    menu.style.left = Math.max(8, Math.min(b.left, innerWidth - menu.offsetWidth - 8)) + 'px'
  }, [visible])
  const enfocar = (n: number) => {
    const lista = [
      ...(caja.current?.querySelectorAll<HTMLElement>('.menu button:not(:disabled), .menu input') ?? []),
    ]
    if (!lista.length) return
    const i = lista.indexOf(document.activeElement as HTMLElement)
    // Al entrar se empieza por la opción puesta
    const puesta = lista.find((b) => b.getAttribute('aria-checked') === 'true')
    if (i < 0 && puesta && n !== Infinity) return puesta.focus()
    lista[
      n === Infinity
        ? lista.length - 1
        : i < 0
          ? n < 0
            ? lista.length - 1
            : 0
          : (i + n + lista.length) % lista.length
    ].focus()
  }
  return (
    <div
      className={'popover ' + clase}
      ref={caja}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && visible) {
          e.preventDefault()
          e.stopPropagation()
          abrir('')
          caja.current?.querySelector('button')?.focus()
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if ((e.target as HTMLElement).tagName === 'INPUT' && !panel) return
          if (panel && visible) return
          e.preventDefault()
          if (!visible) abrir(id)
          setTimeout(() => enfocar(e.key === 'ArrowDown' ? 1 : -1))
        } else if (visible && !panel && /^\p{L}$/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // Escribir una letra salta a la opción que empieza con ella
          e.preventDefault()
          const lista = [...caja.current!.querySelectorAll<HTMLElement>('.menu button:not(:disabled)')]
          const i = lista.indexOf(document.activeElement as HTMLElement) + 1
          const empieza = (b: HTMLElement) =>
            (b.getAttribute('aria-label') ?? b.textContent ?? '')
              .trim()
              .toLowerCase()
              .startsWith(e.key.toLowerCase())
          ;[...lista.slice(i), ...lista.slice(0, i)].find(empieza)?.focus()
        }
      }}
    >
      <button
        title={titulo}
        aria-haspopup={panel ? 'dialog' : 'menu'}
        aria-expanded={visible}
        disabled={disabled}
        onClick={() => abrir(visible ? '' : id)}
      >
        {boton}
        {flecha && <ChevronDown className="caret" />}
      </button>
      {visible && (
        <div
          className={'menu' + (fin ? ' end' : '') + (panel ? ' panel' : '')}
          role={panel ? 'dialog' : 'menu'}
          aria-label={titulo}
        >
          {children}
        </div>
      )}
    </div>
  )
}
