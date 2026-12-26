import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { crearAgua, type Agua } from './agua'
import { MaxEnPC } from './Max'
import { fichas, MaxFicha } from './MaxFichas'

const MENOS = '(prefers-reduced-motion: reduce)'
/** Sitio de Max dentro de .maxOrbita (px) y altura a la que toca el agua. */
const MAX = { x: 53, y: 6, ancho: 134, alto: 100.5, orilla: 102 }
/** Alto de su reflejo (px); termina antes del nombre. */
const ONDULA = 34

/** Lo que tarda un documento en dar su voltereta (ms). */
const VOLTERETA = 1500

/** Centro de un documento en su vuelta, dentro de .maxOrbita (px). */
const enVuelta = (angulo: number) =>
  [
    120 + 106 * Math.cos(angulo),
    87 + 33 * Math.sin(angulo) - 14 * Math.cos(angulo),
    (Math.sin(angulo) + 1) / 2,
  ] as const

/**
 * Deja un documento en su sitio de la vuelta: la mitad de arriba va por detrás de Max, más pequeña y tenue.
 * `atento` (0 a 1): cuánto se vuelve de frente y crece, porque el mouse está cerca.
 */
function colocarFicha(ficha: HTMLElement, angulo: number, dx = 0, dy = 0, giro = 0, atento = 0, vuelta = 0) {
  const [x, y, cerca] = enVuelta(angulo)
  const escala = (0.6 + 0.4 * cerca) * (1 + 0.2 * atento)
  ficha.style.transform = `translate(${(x - 23 + dx).toFixed(2)}px, ${(y - 26 + dy).toFixed(2)}px) scale(${escala.toFixed(3)})`
  ficha.style.opacity = (0.55 + 0.45 * Math.min(1, cerca * 1.7)).toFixed(2)
  const capa = cerca > 0.5 ? '2' : '0'
  if (ficha.style.zIndex !== capa) ficha.style.zIndex = capa
  // Mira hacia afuera de la vuelta, como si colgara de ella
  const lado = Math.cos(angulo) * 34 * (1 - atento) + giro * 1.6 + vuelta * 360
  const cubo = ficha.firstElementChild as HTMLElement
  ficha.classList.toggle('gira', vuelta > 0 && vuelta < 1)
  cubo.style.transform = `perspective(230px) rotateX(${(-9 * (1 - atento)).toFixed(2)}deg) rotateY(${lado.toFixed(2)}deg) rotateZ(${(giro * (1 - atento * 0.7)).toFixed(2)}deg)`
}

/** Centro de un elemento medido desde el panel (px). */
function centroDe(el: Element, caja: Element): [number, number] {
  const a = el.getBoundingClientRect()
  const b = caja.getBoundingClientRect()
  return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2]
}

/**
 * Enciende el agua del panel y hace que Max, su mirada y las hojas respondan a ella y al mouse.
 * @param letrero Cambia cuando hay que volver a pintar lo que va bajo el agua
 * @param animo Para el agua serena: cuánto se mueve ahora (0 a 1). Sin definir, el agua de la presentación
 */
function useAgua(visible: boolean, letrero: string, calma: boolean, animo?: number) {
  const panel = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const agua = useRef<Agua | null>(null)
  const mira = useRef({
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    salto: 0,
    dentro: false,
    /** Dónde tocaron; `libre`: Max empezó a trabajar y gira el documento que vaya delante */
    toque: undefined as { x: number; y: number; libre?: boolean } | undefined,
  })
  const [conAgua, setConAgua] = useState(false)
  /** ¿Giran los documentos? En el agua serena, solo mientras Max prepara algo */
  const giran = useRef(true)
  giran.current = animo === undefined || animo > 0.5

  useEffect(() => {
    const caja = panel.current!
    const orbita = caja.querySelector<HTMLElement>('.maxOrbita')!
    const max = caja.querySelector<SVGSVGElement>('.maxPC')!
    const titulo = caja.querySelector('h2')!
    const estado = caja.querySelector<HTMLElement>('.maxPronto-estado')
    const hojas = [...caja.querySelectorAll<HTMLElement>('.maxFicha')].map((el, i) => ({
      el,
      angulo: 0.5 + (i * Math.PI * 2) / 3,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      atento: 0,
      vuelta: 0,
      roce: 0,
    }))
    // Si no van a moverse, en un sitio donde Max no tape a ninguno
    const aSuSitio = () => hojas.forEach((h, i) => colocarFicha(h.el, [0.35, 2.6, 4.1][i]))
    aSuSitio()
    if (!visible || matchMedia(MENOS).matches) return

    if (!agua.current) {
      const tono = (nombre: string) => getComputedStyle(caja).getPropertyValue('--color-ia-' + nombre)
      const reflejo = new Image()
      // Se miden al cambiar de tamaño, no en cada cuadro
      const sitio = { ox: 0, oy: 0, px: 0, py: 0, heroe: true, papel: null as HTMLElement | null }
      const cabeza = { x: 0, y: 0, alto: 0, ritmo: 0 }
      const papelGiro = { x: 0, y: 0 }
      let visto = giran.current ? 1 : 0
      const luces = new Float32Array(12)
      agua.current = crearAgua(
        lienzo.current!,
        {
          fondo: tono('fondo'),
          calida: tono('luz-1'),
          fria: tono('luz-2'),
          clara: tono('claro'),
          ...Object.fromEntries(fichas.map((f, i) => [`tintes[${i}]`, f.color])),
        },
        luces,
        (c, ancho) => {
          sitio.heroe = orbita.offsetWidth > 0
          sitio.ox = orbita.offsetLeft
          sitio.oy = orbita.offsetTop
          sitio.papel = caja.querySelector('.maxPapel')
          if (sitio.papel) [sitio.px, sitio.py] = centroDe(sitio.papel, caja)
          // El reflejo de Max, boca abajo desde la orilla y cada vez más tenue
          const orilla = sitio.oy + MAX.orilla
          if (reflejo.naturalWidth && sitio.heroe) {
            c.save()
            c.translate(sitio.ox + MAX.x, orilla + MAX.orilla - MAX.y)
            c.scale(1, -1)
            c.drawImage(reflejo, 0, 0, MAX.ancho, MAX.alto)
            c.restore()
            c.globalCompositeOperation = 'destination-in'
            const tenue = c.createLinearGradient(0, orilla, 0, orilla + ONDULA)
            tenue.addColorStop(0, 'rgb(0 0 0 / 0.42)')
            tenue.addColorStop(1, 'transparent')
            c.fillStyle = tenue
            c.fillRect(0, 0, ancho, orilla + ONDULA)
            c.globalCompositeOperation = 'source-over'
            c.clearRect(0, 0, ancho, orilla)
          }
          for (const [el, corte] of [
            [estado, 0.1],
            [titulo, 0.35],
          ] as const) {
            if (!el?.offsetWidth) continue
            const letra = getComputedStyle(el)
            c.font = `${letra.fontWeight} ${letra.fontSize} ${letra.fontFamily}`
            if ('letterSpacing' in c) c.letterSpacing = letra.letterSpacing
            const m = c.measureText(el.textContent!)
            const luz = c.createLinearGradient(el.offsetLeft, 0, el.offsetLeft + el.offsetWidth, 0)
            luz.addColorStop(corte, tono('claro'))
            luz.addColorStop((1 + corte) / 2, tono('titulo-1'))
            luz.addColorStop(1, tono('titulo-2'))
            c.fillStyle = luz
            const sobra = el.offsetHeight - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent
            c.fillText(el.textContent!, el.offsetLeft, el.offsetTop + sobra / 2 + m.fontBoundingBoxAscent)
          }
          return sitio.heroe ? [orilla, orilla + ONDULA] : [-1, -1]
        },
        (ms, dt) => {
          const a = agua.current!
          const s = dt / 1000
          const { ox, oy, papel } = sitio
          if (!sitio.heroe) {
            luces.fill(0)
            return true
          }
          const suave = 1 - Math.exp(-dt / 170)
          visto += ((giran.current ? 1 : 0) - visto) * suave
          cabeza.x += (mira.current.x - cabeza.x) * suave
          cabeza.y += (mira.current.y - cabeza.y) * suave
          // Max flota: el agua lo sube y lo baja, y vuelve despacio a su sitio
          const [mx, my] = a.empuje(ox + 120, oy + MAX.orilla)
          cabeza.ritmo += (-cabeza.alto * 38 - cabeza.ritmo * 3.2 + my * 900 - mira.current.salto * 2600) * s
          cabeza.alto += cabeza.ritmo * s
          mira.current.salto = 0
          const alto = Math.max(-16, Math.min(9, cabeza.alto)) + Math.sin(ms / 900) * 2.4
          const giro = Math.max(-5, Math.min(5, mx * 30)) + Math.sin(ms / 1300) * 0.9
          max.style.transform = `translate(${(cabeza.x * 4).toFixed(2)}px, ${alto.toFixed(2)}px) rotate(${giro.toFixed(2)}deg)`
          max.style.setProperty('--mx', cabeza.x.toFixed(2))
          max.style.setProperty('--my', cabeza.y.toFixed(2))
          const parpadeo = ms % 4300
          max.style.setProperty(
            '--ojo',
            parpadeo < 170 ? Math.max(0.1, Math.abs(1 - parpadeo / 85)).toFixed(2) : '1',
          )
          // La hoja del ejemplo también flota: se inclina con las ondas y un poco hacia el mouse
          if (papel) {
            const [ix, iy] = a.empuje(sitio.px, sitio.py)
            papelGiro.x += (cabeza.x * 5 + Math.max(-1, Math.min(1, ix * 9)) * 7 - papelGiro.x) * suave
            papelGiro.y += (cabeza.y * -3 - Math.max(-1, Math.min(1, iy * 9)) * 7 - papelGiro.y) * suave
            papel.style.transform = `perspective(520px) rotateX(${papelGiro.y.toFixed(2)}deg) rotateY(${papelGiro.x.toFixed(2)}deg)`
          }
          const { toque } = mira.current
          let volando = false
          hojas.forEach((h, i) => {
            const [bx, by, cerca] = enVuelta(h.angulo)
            const px = ox + bx + h.x
            const py = oy + by + h.y
            // Con el mouse encima se detiene a que la miren; la de atrás solo si Max no la tapa
            const cara = mira.current.dentro && Math.hypot(mira.current.px - px, mira.current.py - py) < 34
            h.atento += ((cara ? 1 : 0) - h.atento) * suave
            h.angulo += s * 0.3 * (1 - 0.85 * h.atento)
            const [ex, ey] = a.empuje(px, py)
            h.vx += (-h.x * 9 - h.vx * 2.6 - ex * 1500) * s
            h.vy += (-h.y * 9 - h.vy * 2.6 - ey * 1500) * s
            h.x = Math.max(-46, Math.min(46, h.x + h.vx * s))
            h.y = Math.max(-46, Math.min(46, h.y + h.vy * s))
            // Da una voltereta si la tocan, o la que va delante cuando Max empieza a trabajar
            const elegida =
              toque && (toque.libre ? cerca > 0.74 : Math.hypot(toque.x - px, toque.y - py) < 34)
            if (elegida && !h.vuelta) {
              h.vuelta = ms
              h.vy -= 95
              a.rozar(px, py + 14, toque.libre ? 1 : 0.5, 17)
            }
            const va = h.vuelta ? Math.min(1, (ms - h.vuelta) / VOLTERETA) : 1
            if (va === 1) h.vuelta = 0
            else volando = true
            // Al pasar por delante va rozando el agua
            if (visto > 0.5 && cerca > 0.6 && ms > h.roce) {
              h.roce = ms + 150
              a.rozar(px, py + 24, 0.045, 11)
            }
            const chispa = va < 1 ? Math.sin(va * Math.PI) : 0
            luces.set(
              [
                px,
                py + 24,
                visto * (0.2 + 0.6 * cerca) * (1 + 0.5 * h.atento + 1.3 * chispa),
                1500 * (1 + 1.6 * chispa),
              ],
              i * 4,
            )
            colocarFicha(
              h.el,
              h.angulo,
              h.x,
              h.y,
              Math.sin(ms / 1100 + h.angulo) * 6 + h.vx * 0.2,
              h.atento,
              1 - (1 - va) ** 3,
            )
          })
          mira.current.toque = undefined
          // Que no se quede con los ojos cerrados ni un documento de canto
          return parpadeo >= 170 && !volando
        },
        (hay) => {
          setConAgua(hay)
          if (hay) return
          max.removeAttribute('style')
          sitio.papel?.removeAttribute('style')
          aSuSitio()
        },
      )
      if (!agua.current) return
      reflejo.onload = () => agua.current?.medir()
      reflejo.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          max.outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="474" height="355.5"'),
        )
      document.fonts.ready.then(() => agua.current?.medir())
      setConAgua(true)
    }
    const a = agua.current
    if (animo !== undefined) a.serenar(animo)
    a.abrir(orbita.offsetLeft + 120, orbita.offsetTop + MAX.orilla)
    const tamano = new ResizeObserver(() => a.medir())
    tamano.observe(caja)
    return () => {
      tamano.disconnect()
      a.dormir()
    }
  }, [visible])
  // Entra o sale Max, o cambia lo que se lee: se vuelve a pintar lo que va bajo el agua
  useEffect(() => {
    if (visible) agua.current?.medir()
  }, [letrero])
  useEffect(() => agua.current?.calmar(calma), [calma, conAgua])
  useEffect(() => {
    if (animo !== undefined && visible) agua.current?.serenar(animo)
  }, [animo])

  const punto = (e: React.PointerEvent) => {
    const r = panel.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }
  const alPanel = {
    onPointerMove(e: React.PointerEvent) {
      const [x, y] = punto(e)
      agua.current?.mover(x, y)
      const cara = panel.current!.querySelector<HTMLElement>('.maxOrbita')!
      const dx = x - cara.offsetLeft - 120
      const dy = y - cara.offsetTop - 43
      const lejos = Math.max(70, Math.hypot(dx, dy))
      mira.current.dentro = true
      mira.current.px = x
      mira.current.py = y
      mira.current.x = dx / lejos
      mira.current.y = dy / lejos
    },
    onPointerDown(e: React.PointerEvent) {
      const [x, y] = punto(e)
      if (animo === undefined) agua.current?.gota(x, y)
      mira.current.toque = { x, y }
      if ((e.target as Element).closest('.maxPC')) mira.current.salto = 1
    },
    onPointerLeave() {
      agua.current?.salir()
      mira.current.dentro = false
      mira.current.x = mira.current.y = 0
    },
  }
  /** Max pone manos a la obra: el agua se mueve bajo la hoja y, si nadie juega con él, la mira. */
  const trabajar = (si: boolean) => {
    const caja = panel.current!
    if (si) {
      agua.current?.gota(...centroDe(caja.querySelector('.maxPapel') ?? caja, caja), 2.4, 34)
      mira.current.toque = { x: 0, y: 0, libre: true }
    }
    if (!mira.current.dentro) mira.current.y = si ? 1 : 0
  }
  /** Una onda que sale de Max. */
  const ondear = () => {
    const orbita = panel.current!.querySelector<HTMLElement>('.maxOrbita')!
    if (orbita.offsetWidth)
      agua.current?.gota(orbita.offsetLeft + 120, orbita.offsetTop + MAX.orilla, 1.9, 24)
  }
  return { panel, lienzo, conAgua, alPanel, trabajar, ondear }
}

type Props = {
  visible: boolean
  className?: string
  /** Lo que se lee sobre Max y debajo de su nombre */
  estado: string
  lema: string
  /** Sin Max ni su nombre: queda el agua de fondo y todo el sitio para leer */
  sinHeroe?: boolean
  /** Teclea en su laptop */
  trabajando?: boolean
  /** Prepara una respuesta: salen ondas de él hasta que termina */
  piensa?: boolean
  /** Hay algo que leer: el agua se aquieta pronto si nadie la toca */
  calma?: boolean
  /** Para trabajar encima: el agua es un fondo casi quieto y solo cobra vida, con los documentos, mientras Max prepara algo */
  serena?: boolean
  ref?: Ref<{ trabajar: (si: boolean) => void }>
  children: ReactNode
}
/** Max sobre el agua, con los documentos girando a su alrededor. Es el fondo del asistente, activo o por estrenar. */
export function MaxEscena({
  visible,
  className = '',
  estado,
  lema,
  sinHeroe = false,
  trabajando = false,
  piensa = false,
  calma = false,
  serena = false,
  ref,
  children,
}: Props) {
  const { panel, lienzo, conAgua, alPanel, trabajar, ondear } = useAgua(
    visible,
    estado + sinHeroe,
    calma,
    serena ? (piensa ? 0.8 : sinHeroe ? 0.25 : 0.42) : undefined,
  )
  useImperativeHandle(ref, () => ({ trabajar }))
  useEffect(() => {
    if (!piensa || !conAgua) return
    trabajar(true)
    const reloj = setInterval(ondear, 1500)
    return () => {
      clearInterval(reloj)
      trabajar(false)
    }
  }, [piensa, conAgua])
  return (
    <div
      ref={panel}
      className={`maxPronto ${className}${conAgua ? ' conAgua' : ''}${sinHeroe ? ' sinHeroe' : ''}${serena ? ' serena' : ''}${piensa ? ' piensa' : ''}`}
      {...alPanel}
    >
      <canvas ref={lienzo} className="maxAgua" aria-hidden="true" />
      {!serena && <span className="maxPronto-estado">{estado}</span>}
      <div className="maxOrbita" aria-hidden="true">
        <MaxEnPC trabajando={trabajando || piensa} />
        {fichas.map((f) => (
          <MaxFicha key={f.tipo} {...f} />
        ))}
      </div>
      <h2>{serena ? estado : 'Max AI'}</h2>
      <p>{lema}</p>
      {children}
    </div>
  )
}
