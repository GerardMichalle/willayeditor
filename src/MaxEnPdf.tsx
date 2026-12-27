import { useRef } from 'react'
import { crearTrabajo, zonas } from './manosModelo'
import { MaxManos, type Hecho, type Manejo } from './MaxManos'
import type { Area, Sheet } from './model'
import type { Accion, Hace } from './ordenes'

type Props = {
  acciones: Accion[]
  pages: Sheet[]
  /** Pone el documento con el cambio y muestra esa página */
  poner: (hojas: Sheet[], n: number) => void
  ver: (n: number) => void
  terminar: (hecho: Hecho) => void
}

const HERRAMIENTA: Partial<Record<Hace, string>> = {
  resalta: '[title^="Resaltar"]',
  subraya: '[title^="Dibujar"]',
  tacha: '[title^="Dibujar"]',
}

/** Max trabajando en el PDF abierto. */
export function MaxEnPdf({ acciones, pages, poner, ver, terminar }: Props) {
  const vivo = useRef({ poner, ver })
  vivo.current = { poner, ver }

  function manejar(): Manejo {
    const superficie = document.querySelector<HTMLElement>('.surface')!
    const hoja = () => superficie.querySelector<HTMLElement>('.paper')!
    const trabajo = crearTrabajo(pages)
    let actual = -1
    /** De puntos de la hoja a píxeles de la pantalla. */
    const enPantalla = (p: Sheet, z: Area): Area => {
      const r = hoja().getBoundingClientRect()
      const f = r.width / p.w
      return { x: r.left + z.x * f, y: r.top + z.y * f, w: z.w * f, h: z.h * f }
    }
    /** Lo que se está escribiendo: cada letra parte del texto que había al empezar */
    let abierto:
      | { a: Accion; sitio: NonNullable<ReturnType<typeof trabajo.donde>>; letras: number }
      | undefined
    const mostrar = (a: Accion) => {
      actual = a.pagina
      vivo.current.poner(trabajo.hojas, a.pagina)
    }
    return {
      superficie,
      lados: [20, 40],
      hoja,
      texto(a) {
        const s = trabajo.donde(a)
        return s && s.b.text.slice(s.at, s.at + s.largo)
      },
      zonas(a) {
        const s = trabajo.donde(a)
        return s ? zonas(s.p, s.b, s.at, s.largo).map((z) => enPantalla(s.p, z)) : []
      },
      cuadro(a) {
        const p = trabajo.hojas[a.pagina]
        const b = p.blocks.find((o) => o.id === a.id)
        return b && enPantalla(p, b)
      },
      pasar(a) {
        if (a.pagina === actual) return false
        actual = a.pagina
        vivo.current.ver(a.pagina)
        return true
      },
      aplicar(a) {
        const s = trabajo.donde(a)
        if (!s) return
        if (a.hace === 'cambia' || a.hace === 'borra') trabajo.escribir(a, s)
        else trabajo.marcar(a, s)
      },
      mostrar,
      marcar(a) {
        const s = trabajo.donde(a)
        if (!s) return []
        const antes = s.p.blocks.length
        return trabajo
          .marcar(a, s)
          [a.pagina].blocks.slice(antes)
          .map((b) => ({
            ...enPantalla(s.p, b),
            tono: b.kind === 'mark' ? `color-mix(in srgb, ${b.color} 42%, transparent)` : b.color,
          }))
      },
      escribir(a, letras) {
        if (abierto?.a !== a) {
          const sitio = trabajo.donde(a)
          if (!sitio) return
          abierto = { a, sitio, letras: 0 }
        }
        abierto.letras = letras ?? 0
        trabajo.escribir(a, abierto.sitio, letras)
        mostrar(a)
      },
      punta() {
        if (!abierto) return
        const { a, sitio, letras } = abierto
        const p = trabajo.hojas[a.pagina]
        const b = p.blocks.find((o) => o.id === a.id)
        const fin = b && zonas(p, b, sitio.at, letras).at(-1)
        return fin && enPantalla(p, fin)
      },
      asentado: (a) =>
        hoja().querySelector<HTMLElement>(`[data-id="${CSS.escape(a.id)}"] .mirror`)?.style.opacity !== '0',
      boton: (hace) => (HERRAMIENTA[hace] ? document.querySelector(`.tools ${HERRAMIENTA[hace]}`) : null),
      version: () => trabajo.hojas,
    }
  }
  return <MaxManos acciones={acciones} manejar={manejar} terminar={terminar} />
}
