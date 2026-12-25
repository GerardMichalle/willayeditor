import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Square } from 'lucide-react'
import { MaxCara } from './Max'
import { MaxCursor, moverCursor, ponerCursor, tocarCursor } from './MaxCursor'
import { crearTrabajo, escribe, resumen, zonas } from './manosModelo'
import type { Area, Sheet } from './model'
import type { Accion, Hace } from './ordenes'

export type Hecho = { hechas: Accion[]; texto: string; hojas: Sheet[] }
type Props = {
  acciones: Accion[]
  pages: Sheet[]
  /** Pone el documento con el cambio y muestra esa página */
  poner: (hojas: Sheet[], n: number) => void
  ver: (n: number) => void
  terminar: (hecho: Hecho) => void
}

/** Los primeros cambios se ven uno por uno; los demás se aplican juntos para no hacer esperar. */
const CON_CURSOR = 8
const VERBO: Record<Hace, string> = {
  cambia: 'Cambia',
  resalta: 'Resalta',
  subraya: 'Subraya',
  tacha: 'Tacha',
  borra: 'Borra',
  busca: 'Encontró',
}
/** Botón de la barra que usaría una persona para hacer lo mismo. */
const HERRAMIENTA: Partial<Record<Hace, string>> = {
  resalta: '[title^="Resaltar"]',
  subraya: '[title^="Dibujar"]',
  tacha: '[title^="Dibujar"]',
}
const corto = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > 26 ? t.slice(0, 24).trimEnd() + '…' : t
}
type Pintado = Area & { tono: string }

/**
 * Max hace los cambios en el documento abierto como si alguien se conectara: busca, selecciona, escribe y resalta con su
 * cursor. Mientras trabaja nadie más toca el documento; con Esc o «Detener» termina la palabra que va y suelta el control.
 */
export function MaxManos({ acciones, pages, poner, ver, terminar }: Props) {
  const cursor = useRef<HTMLDivElement>(null)
  const parar = useRef(() => {})
  const vivo = useRef({ poner, ver, terminar })
  vivo.current = { poner, ver, terminar }
  const [dice, setDice] = useState('Max entra a tu documento')
  const [marco, setMarco] = useState<Area>()
  const [pinta, setPinta] = useState<{ zonas: Pintado[]; ms: number; clave: number }>()
  /** Barra de escribir, donde va el texto */
  const [barra, setBarra] = useState<Area>()

  useEffect(() => {
    const puntero = cursor.current!
    const superficie = document.querySelector<HTMLElement>('.surface')!
    const hoja = () => superficie.querySelector<HTMLElement>('.paper')!
    const menos = matchMedia('(prefers-reduced-motion: reduce)').matches
    const trabajo = crearTrabajo(pages)
    const hechas: Accion[] = []
    const antes = document.activeElement as HTMLElement | null
    let detenido = false
    let seguir = () => {}
    let fuera = false

    const espera = (ms: number) =>
      new Promise<void>((listo) => {
        if (fuera) return
        const reloj = window.setTimeout(listo, detenido ? 0 : ms)
        seguir = () => {
          clearTimeout(reloj)
          listo()
        }
      })
    parar.current = () => {
      detenido = true
      seguir()
    }
    const medir = () => {
      const r = superficie.getBoundingClientRect()
      setMarco({ x: r.left, y: r.top, w: r.width, h: r.height })
    }
    /** De puntos de la hoja a píxeles de la pantalla. */
    const enPantalla = (p: Sheet, z: Area): Area => {
      const r = hoja().getBoundingClientRect()
      const f = r.width / p.w
      return { x: r.left + z.x * f, y: r.top + z.y * f, w: z.w * f, h: z.h * f }
    }
    /** Espera a que la hoja deje de moverse: al cambiar de página, al desplazarse o al ocultarse el panel. */
    const quieta = async (tope = 900) => {
      let previo = ''
      for (let ms = 0, igual = 0; ms < tope && igual < 2; ms += 50) {
        await espera(50)
        const r = hoja()?.getBoundingClientRect()
        const ahora = r ? [r.left, r.top, r.width].map(Math.round).join() : ''
        igual = ahora && ahora === previo ? igual + 1 : 0
        previo = ahora
      }
    }
    /** Muestra la página y deja el texto hacia el centro. */
    const llevar = async (pagina: number, z: Area) => {
      if (pagina !== actual) {
        actual = pagina
        vivo.current.ver(pagina)
        await quieta()
      }
      const p = trabajo.hojas[pagina]
      const vista = superficie.getBoundingClientRect()
      const e = enPantalla(p, z)
      const alto = e.y < vista.top + 60 || e.y + e.h > vista.bottom - 110
      const ancho = e.x < vista.left + 20 || e.x + e.w > vista.right - 40
      if (!alto && !ancho) return
      superficie.scrollBy({
        top: alto ? e.y + e.h / 2 - (vista.top + vista.height * 0.42) : 0,
        left: ancho ? Math.min(e.x - vista.left - 24, e.x + e.w / 2 - (vista.left + vista.width / 2)) : 0,
        behavior: menos ? 'auto' : 'smooth',
      })
      await quieta()
    }
    let clave = 0
    let actual = -1
    /** Pinta encima lo que se va seleccionando, de izquierda a derecha, a la par del cursor. */
    const arrastrar = async (p: Sheet, lista: (Area & { tono: string })[], ms: number) => {
      const z = lista.map((o) => ({ ...enPantalla(p, o), tono: o.tono }))
      const ultimo = z.at(-1)!
      setPinta({ zonas: z, ms, clave: ++clave })
      moverCursor(puntero, ultimo.x + ultimo.w, ultimo.y + ultimo.h * 0.62, ms, true)
      await espera(ms + 60)
    }
    /** La primera vez que cambia un texto impreso, espera a que la hoja se repinte sin él. */
    const repintada = async (id: string) => {
      const lista = () =>
        hoja().querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] .mirror`)?.style.opacity !== '0'
      for (let ms = 0; ms < 1500 && !detenido && !lista(); ms += 40) await espera(40)
    }

    const aplicar = (a: Accion) => {
      const sitio = trabajo.donde(a)
      if (!sitio) return
      if (escribe(a)) trabajo.escribir(a, sitio)
      else if (a.hace !== 'busca') trabajo.marcar(a, sitio)
      hechas.push(a)
    }
    const conCursor = async (a: Accion, ritmo: number, cuenta: string) => {
      const sitio = trabajo.donde(a)
      if (!sitio) return
      const { b, at, largo } = sitio
      const texto = corto(b.text.slice(at, at + largo))
      setDice(`${VERBO[a.hace]} “${texto}”${a.hace === 'cambia' ? ` por “${corto(a.por!)}”` : ''}${cuenta}`)
      const lugar = zonas(sitio.p, b, at, largo)
      if (!lugar.length) return aplicar(a)
      const boton = HERRAMIENTA[a.hace] && document.querySelector(`.tools ${HERRAMIENTA[a.hace]}`)
      const r = boton && a.hace !== herramienta && boton.getBoundingClientRect()
      herramienta = a.hace
      if (r && r.width && r.right < innerWidth) {
        moverCursor(puntero, r.left + r.width / 2, r.top + r.height * 0.55, 640 * ritmo)
        await espera(640 * ritmo)
        tocarCursor(puntero)
        await espera(170)
      }
      await llevar(a.pagina, lugar[0])
      if (detenido) return
      const inicio = enPantalla(sitio.p, lugar[0])
      moverCursor(puntero, inicio.x, inicio.y + inicio.h * 0.62, 620 * ritmo)
      await espera(620 * ritmo)
      if (detenido) return
      tocarCursor(puntero)
      await espera(90)
      if (!escribe(a) && a.hace !== 'busca') {
        const p = trabajo.hojas[a.pagina]
        const antes = p.blocks.length
        trabajo.marcar(a, sitio)
        hechas.push(a)
        const marcas = trabajo.hojas[a.pagina].blocks.slice(antes).map(({ x, y, w, h, color, kind }) => ({
          x,
          y,
          w,
          h,
          tono: kind === 'mark' ? `color-mix(in srgb, ${color} 42%, transparent)` : color,
        }))
        await arrastrar(p, marcas, 520 * ritmo)
        vivo.current.poner(trabajo.hojas, a.pagina)
        await espera(60)
        setPinta(undefined)
        return espera(220 * ritmo)
      }
      await arrastrar(
        sitio.p,
        lugar.map((z) => ({ ...z, tono: 'var(--max-elige)' })),
        440 * ritmo,
      )
      hechas.push(a)
      if (a.hace === 'busca') return espera(700)
      if (a.hace === 'borra') {
        await espera(160)
        vivo.current.poner(trabajo.escribir(a, sitio), a.pagina)
        await repintada(b.id)
        setPinta(undefined)
        return espera(320 * ritmo)
      }
      // Escribe de a una letra; si el texto es largo, de a varias
      const total = a.por!.length
      const paso = Math.ceil(total / 60)
      const ms = Math.max(18, Math.min(70, 1000 / total)) * ritmo * paso
      for (let n = Math.min(paso, total); ; n = Math.min(total, n + paso)) {
        if (detenido) n = total
        const hojas = trabajo.escribir(a, sitio, n)
        vivo.current.poner(hojas, a.pagina)
        if (n <= paso) await repintada(b.id)
        const p = hojas[a.pagina]
        const nuevo = p.blocks.find((o) => o.id === b.id)!
        const fin = zonas(p, nuevo, at, n).at(-1)
        setPinta(undefined)
        if (fin) {
          const e = enPantalla(p, fin)
          setBarra({ x: e.x + e.w, y: e.y, w: 2, h: e.h })
          moverCursor(puntero, e.x + e.w + 5, e.y + e.h * 0.8, ms, true)
        }
        if (n >= total) break
        await espera(ms)
      }
      await espera(260 * ritmo)
      setBarra(undefined)
    }

    let herramienta: Hace | '' = ''
    const actuar = async () => {
      medir()
      if (menos) {
        acciones.forEach(aplicar)
        if (hechas.length) {
          const a = hechas[0]
          vivo.current.poner(trabajo.hojas, a.pagina)
          actual = a.pagina
          await quieta()
          const b = trabajo.hojas[a.pagina].blocks.find((o) => o.id === a.id)
          if (b) await llevar(a.pagina, b)
        }
      } else {
        await quieta(500)
        medir()
        // Sale de la laptop de Max o, con el panel cerrado, de su botón
        const de = [
          ...document.querySelectorAll('.assistant .maxPC, .assistant .responde .maxCara, .aiLaunch'),
        ]
          .map((el) => el.getBoundingClientRect())
          .find((r) => r.width > 0)
        ponerCursor(
          puntero,
          de ? de.left + de.width / 2 : innerWidth / 2,
          de ? de.top + de.height * 0.66 : innerHeight / 2,
        )
        await espera(260)
        const ritmo = acciones.length > 3 ? 0.6 : 1
        for (const [n, a] of acciones.entries()) {
          if (detenido) break
          if (n >= CON_CURSOR) {
            setDice(`Aplica los demás cambios (${acciones.length - n})`)
            acciones.slice(n).forEach(aplicar)
            vivo.current.poner(trabajo.hojas, a.pagina)
            await espera(500)
            break
          }
          await conCursor(a, ritmo, acciones.length > 1 ? ` (${n + 1} de ${acciones.length})` : '')
        }
      }
      if (fuera) return
      const texto = resumen(hechas, acciones.length, detenido)
      setPinta(undefined)
      setBarra(undefined)
      setDice(texto)
      puntero.classList.remove('esta')
      detenido = false
      await espera(menos ? 0 : 650)
      antes?.focus?.({ preventScroll: true })
      vivo.current.terminar({ hechas, texto, hojas: trabajo.hojas })
    }
    const tecla = (e: KeyboardEvent) => {
      // El único botón disponible es «Detener»: Tab no sale de él
      if (e.key === 'Tab') return e.preventDefault()
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      parar.current()
    }
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('resize', medir)
    void actuar()
    return () => {
      fuera = true
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('resize', medir)
    }
  }, [])

  const caja = ({ x, y, w, h }: Area): CSSProperties => ({ left: x, top: y, width: w, height: h })
  return (
    <div className="maxManos">
      {marco && (
        <div className="maxMarco" style={caja(marco)}>
          <div className="maxAviso">
            <MaxCara trabajando />
            <span role="status">{dice}</span>
            <button autoFocus title="Detener (Esc)" onClick={() => parar.current()}>
              <Square />
              Detener
            </button>
          </div>
        </div>
      )}
      {pinta && (
        <div key={pinta.clave} style={{ '--ms': pinta.ms + 'ms' } as CSSProperties}>
          {pinta.zonas.map((z, n) => (
            <i key={n} className="maxElige" style={{ ...caja(z), background: z.tono }} />
          ))}
        </div>
      )}
      {barra && <i className="maxBarraTexto" style={caja(barra)} />}
      <MaxCursor ref={cursor} />
    </div>
  )
}
