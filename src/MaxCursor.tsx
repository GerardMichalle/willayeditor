import type { Ref } from 'react'

/** El cursor de Max. Van uno dentro del otro: el de fuera lleva el ancho y el de dentro el alto. */
export function MaxCursor({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div className="maxCursor" ref={ref}>
      <div>
        <i />
        <svg viewBox="0 0 20 22">
          <path d="M2 2 17.5 10.2 10.4 12.3 6.7 18.8Z" />
        </svg>
        <b>Max</b>
      </div>
    </div>
  )
}

/** Lleva el cursor a un punto. El ancho y el alto van a ritmos distintos: así traza una curva, como una mano. */
export function moverCursor(cursor: HTMLElement, x: number, y: number, ms: number, recto = false) {
  const alto = cursor.firstElementChild as HTMLElement
  cursor.style.transition = `transform ${ms}ms cubic-bezier(${recto ? '0.4, 0, 0.3, 1' : '0.5, 0, 0.2, 1'}), opacity 0.25s`
  alto.style.transition = `transform ${ms}ms cubic-bezier(${recto ? '0.4, 0, 0.3, 1' : '0.25, 0.4, 0.3, 1'})`
  cursor.style.transform = `translateX(${x.toFixed(1)}px)`
  alto.style.transform = `translateY(${y.toFixed(1)}px)`
}
/** Aparece en un punto, sin viajar hasta él. */
export function ponerCursor(cursor: HTMLElement, x: number, y: number) {
  moverCursor(cursor, x, y, 0)
  void cursor.offsetWidth
  cursor.classList.add('esta')
}
/** Anillo que se abre al hacer clic. */
export const tocarCursor = (cursor: HTMLElement) =>
  cursor.querySelector('i')!.animate(
    [
      { transform: 'scale(0.2)', opacity: 0.9 },
      { transform: 'scale(1.5)', opacity: 0 },
    ],
    { duration: 450, easing: 'ease-out' },
  )
