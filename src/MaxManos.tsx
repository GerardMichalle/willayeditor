import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Square } from 'lucide-react'
import { MaxCara } from './Max'
import { MaxCursor, moverCursor, ponerCursor, tocarCursor } from './MaxCursor'
import type { Area } from './model'
import { escribe, resumen, type Accion, type Hace } from './ordenes'

/** `version`: el documento tal como lo dejó. Si alguien lo toca después, ya es otro. */
export type Hecho = { hechas: Accion[]; texto: string; version: unknown }
export type Zona = Area & { tono: string }
/**
 * Lo que Max necesita de un documento para trabajar en él a la vista: el PDF abierto (MaxEnPdf.tsx) o la hoja que se está
 * escribiendo (escribir/manos.ts). Las zonas van en píxeles de la pantalla.
 */
export type Manejo = {
  /** Donde se desplaza la hoja */
  superficie: HTMLElement
  /** Sitio que deja a cada lado del texto antes de mover la hoja a lo ancho */
  lados: [number, number]
  hoja: () => Element | null
  /** El texto que hay que tocar, como está ahora; sin definir si ya no existe */
  texto: (a: Accion) => string | undefined
  /** Lo que ocupa ese texto, un rectángulo por renglón */
  zonas: (a: Accion) => Area[]
  /** El cuadro o el párrafo donde está */
  cuadro: (a: Accion) => Area | undefined
  /** Muestra su página. Dice si tuvo que cambiar. */
  pasar: (a: Accion) => boolean
  /** Hace el cambio entero; se ve al `mostrar` */
  aplicar: (a: Accion) => void
  mostrar: (a: Accion) => void
  /** Prepara la marca y dice qué pintar mientras Max la traza; queda puesta al `mostrar` */
  marcar: (a: Accion) => Zona[]
  /** Escribe o borra a la vista. Con `letras`, solo las primeras del texto nuevo: así se ve teclear. */
  escribir: (a: Accion, letras?: number) => void
  /** Dónde termina lo último que se escribió */
  punta: () => Area | undefined
  /** ¿Ya se ve la hoja con el primer cambio? */
  asentado: (a: Accion) => boolean
  /** Botón de la barra que usaría una persona para hacer lo mismo */
  boton: (hace: Hace) => Element | null
  version: () => unknown
  cerrar?: () => void
}
type Props = {
  acciones: Accion[]
  manejar: () => Manejo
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
const corto = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > 26 ? t.slice(0, 24).trimEnd() + '…' : t
}

/**
 * Max hace los cambios en el documento abierto como si alguien se conectara: busca, selecciona, escribe y resalta con su
 * cursor. Mientras trabaja nadie más toca el documento; con Esc o «Detener» termina la palabra que va y suelta el control.
 */
export function MaxManos({ acciones, manejar, terminar }: Props) {
  const cursor = useRef<HTMLDivElement>(null)
  const parar = useRef(() => {})
  const alTerminar = useRef(terminar)
  alTerminar.current = terminar
  const [dice, setDice] = useState('Max entra a tu documento')
  const [marco, setMarco] = useState<Area>()
  const [pinta, setPinta] = useState<{ zonas: Zona[]; ms: number; clave: number }>()
  /** Barra de escribir, donde va el texto */
  const [barra, setBarra] = useState<Area>()

  useEffect(() => {
    const puntero = cursor.current!
    const doc = manejar()
    const { superficie } = doc
    const menos = matchMedia('(prefers-reduced-motion: reduce)').matches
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
    /** Espera a que la hoja deje de moverse: al cambiar de página, al desplazarse o al ocultarse el panel. */
    const quieta = async (tope = 900) => {
      let previo = ''
      for (let ms = 0, igual = 0; ms < tope && igual < 2; ms += 50) {
        await espera(50)
        const r = doc.hoja()?.getBoundingClientRect()
        const ahora = r ? [r.left, r.top, r.width].map(Math.round).join() : ''
        igual = ahora && ahora === previo ? igual + 1 : 0
        previo = ahora
      }
    }
    /** Muestra la página y deja el texto hacia el centro. */
    const llevar = async (a: Accion, donde: () => Area | undefined) => {
      if (doc.pasar(a)) await quieta()
      const vista = superficie.getBoundingClientRect()
      const e = donde()
      if (!e) return
      const alto = e.y < vista.top + 60 || e.y + e.h > vista.bottom - 110
      const ancho = e.x < vista.left + doc.lados[0] || e.x + e.w > vista.right - doc.lados[1]
      if (!alto && !ancho) return
      superficie.scrollBy({
        top: alto ? e.y + e.h / 2 - (vista.top + vista.height * 0.42) : 0,
        left: ancho ? Math.min(e.x - vista.left - 24, e.x + e.w / 2 - (vista.left + vista.width / 2)) : 0,
        behavior: menos ? 'auto' : 'smooth',
      })
      await quieta()
    }
    let clave = 0
    /** Pinta encima lo que se va seleccionando, de izquierda a derecha, a la par del cursor. */
    const arrastrar = async (zonas: Zona[], ms: number) => {
      const ultimo = zonas.at(-1)
      if (!ultimo) return
      setPinta({ zonas, ms, clave: ++clave })
      moverCursor(puntero, ultimo.x + ultimo.w, ultimo.y + ultimo.h * 0.62, ms, true)
      await espera(ms + 60)
    }
    /** La primera vez que cambia un texto impreso, espera a que la hoja se repinte sin él. */
    const repintada = async (a: Accion) => {
      for (let ms = 0; ms < 1500 && !detenido && !doc.asentado(a); ms += 40) await espera(40)
    }

    const aplicar = (a: Accion) => {
      if (doc.texto(a) === undefined) return
      if (a.hace !== 'busca') doc.aplicar(a)
      hechas.push(a)
    }
    const conCursor = async (a: Accion, ritmo: number, cuenta: string) => {
      const texto = doc.texto(a)
      if (texto === undefined) return
      setDice(
        `${VERBO[a.hace]} “${corto(texto)}”${a.hace === 'cambia' ? ` por “${corto(a.por!)}”` : ''}${cuenta}`,
      )
      if (!doc.zonas(a).length) {
        aplicar(a)
        return a.hace === 'busca' ? undefined : doc.mostrar(a)
      }
      const r = a.hace !== herramienta && doc.boton(a.hace)?.getBoundingClientRect()
      herramienta = a.hace
      if (r && r.width && r.right < innerWidth) {
        moverCursor(puntero, r.left + r.width / 2, r.top + r.height * 0.55, 640 * ritmo)
        await espera(640 * ritmo)
        tocarCursor(puntero)
        await espera(170)
      }
      await llevar(a, () => doc.zonas(a)[0])
      const [inicio] = doc.zonas(a)
      if (detenido || !inicio) return
      moverCursor(puntero, inicio.x, inicio.y + inicio.h * 0.62, 620 * ritmo)
      await espera(620 * ritmo)
      if (detenido) return
      tocarCursor(puntero)
      await espera(90)
      if (!escribe(a) && a.hace !== 'busca') {
        const marcas = doc.marcar(a)
        hechas.push(a)
        await arrastrar(marcas, 520 * ritmo)
        doc.mostrar(a)
        await espera(60)
        setPinta(undefined)
        return espera(220 * ritmo)
      }
      await arrastrar(
        doc.zonas(a).map((z) => ({ ...z, tono: 'var(--max-elige)' })),
        440 * ritmo,
      )
      hechas.push(a)
      if (a.hace === 'busca') return espera(700)
      if (a.hace === 'borra') {
        await espera(160)
        doc.escribir(a)
        await repintada(a)
        setPinta(undefined)
        return espera(320 * ritmo)
      }
      // Escribe de a una letra; si el texto es largo, de a varias
      const total = a.por!.length
      const paso = Math.ceil(total / 60)
      const ms = Math.max(18, Math.min(70, 1000 / total)) * ritmo * paso
      for (let n = Math.min(paso, total); ; n = Math.min(total, n + paso)) {
        if (detenido) n = total
        doc.escribir(a, n)
        if (n <= paso) await repintada(a)
        const e = doc.punta()
        setPinta(undefined)
        if (e) {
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
          if (hechas.some((h) => h.hace !== 'busca')) doc.mostrar(a)
          await quieta()
          await llevar(a, () => doc.cuadro(a))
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
            doc.mostrar(a)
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
      alTerminar.current({ hechas, texto, version: doc.version() })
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
      doc.cerrar?.()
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
