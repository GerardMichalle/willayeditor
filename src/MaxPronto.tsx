import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { crearAgua, type Agua } from './agua'
import { MaxEnPC } from './Max'
import { MaxDemo, muestras } from './MaxDemo'
import { fichas, MaxFicha } from './MaxFichas'

/** Lo que dura cada ejemplo (ms), igual que maxFalta en max.css. */
const CADA = 6400
const MENOS = '(prefers-reduced-motion: reduce)'
/** Sitio de Max dentro de .maxOrbita (px) y altura a la que toca el agua. */
const MAX = { x: 41, y: 8, ancho: 158, alto: 118.5, orilla: 121 }
/** Alto de su reflejo (px); termina antes del nombre. */
const ONDULA = 44

/** Lo que tarda un documento en dar su voltereta (ms). */
const VOLTERETA = 1500

/** Centro de un documento en su vuelta, dentro de .maxOrbita (px). */
const enVuelta = (angulo: number) =>
  [
    120 + 106 * Math.cos(angulo),
    104 + 38 * Math.sin(angulo) - 16 * Math.cos(angulo),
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

/** Enciende el agua del panel y hace que Max, su mirada y las hojas respondan a ella y al mouse. */
function useAgua(visible: boolean) {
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

  useEffect(() => {
    const caja = panel.current!
    const orbita = caja.querySelector<HTMLElement>('.maxOrbita')!
    const max = caja.querySelector<SVGSVGElement>('.maxPC')!
    const titulo = caja.querySelector('h2')!
    const estado = caja.querySelector<HTMLElement>('.maxPronto-estado')!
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
    const papel = caja.querySelector<HTMLElement>('.maxPapel')!
    // Si no van a moverse, en un sitio donde Max no tape a ninguno
    hojas.forEach((h, i) => colocarFicha(h.el, [0.35, 2.6, 4.1][i]))
    if (!visible || matchMedia(MENOS).matches) return

    if (!agua.current) {
      const tono = (nombre: string) => getComputedStyle(caja).getPropertyValue('--color-ia-' + nombre)
      const reflejo = new Image()
      // Se miden al cambiar de tamaño, no en cada cuadro
      const sitio = { ox: 0, oy: 0, px: 0, py: 0 }
      const cabeza = { x: 0, y: 0, alto: 0, ritmo: 0 }
      const papelGiro = { x: 0, y: 0 }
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
          // El reflejo de Max, boca abajo desde la orilla y cada vez más tenue
          sitio.ox = orbita.offsetLeft
          sitio.oy = orbita.offsetTop
          ;[sitio.px, sitio.py] = centroDe(papel, caja)
          const orilla = sitio.oy + MAX.orilla
          if (reflejo.naturalWidth) {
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
          return [orilla, orilla + ONDULA]
        },
        (ms, dt) => {
          const a = agua.current!
          const s = dt / 1000
          const { ox, oy } = sitio
          const suave = 1 - Math.exp(-dt / 170)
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
          const [ix, iy] = a.empuje(sitio.px, sitio.py)
          papelGiro.x += (cabeza.x * 5 + Math.max(-1, Math.min(1, ix * 9)) * 7 - papelGiro.x) * suave
          papelGiro.y += (cabeza.y * -3 - Math.max(-1, Math.min(1, iy * 9)) * 7 - papelGiro.y) * suave
          papel.style.transform = `perspective(520px) rotateX(${papelGiro.y.toFixed(2)}deg) rotateY(${papelGiro.x.toFixed(2)}deg)`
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
            if (cerca > 0.6 && ms > h.roce) {
              h.roce = ms + 150
              a.rozar(px, py + 24, 0.045, 11)
            }
            const chispa = va < 1 ? Math.sin(va * Math.PI) : 0
            luces.set(
              [
                px,
                py + 24,
                (0.2 + 0.6 * cerca) * (1 + 0.5 * h.atento + 1.3 * chispa),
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
        () => {
          max.removeAttribute('style')
          papel.removeAttribute('style')
          setConAgua(false)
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
    a.abrir(orbita.offsetLeft + 120, orbita.offsetTop + MAX.orilla)
    const tamano = new ResizeObserver(() => a.medir())
    tamano.observe(caja)
    return () => {
      tamano.disconnect()
      a.dormir()
    }
  }, [visible])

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
      const dy = y - cara.offsetTop - 52
      const lejos = Math.max(70, Math.hypot(dx, dy))
      mira.current.dentro = true
      mira.current.px = x
      mira.current.py = y
      mira.current.x = dx / lejos
      mira.current.y = dy / lejos
    },
    onPointerDown(e: React.PointerEvent) {
      const [x, y] = punto(e)
      agua.current?.gota(x, y)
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
      agua.current?.gota(...centroDe(caja.querySelector('.maxPapel')!, caja), 2.4, 34)
      mira.current.toque = { x: 0, y: 0, libre: true }
    }
    if (!mira.current.dentro) mira.current.y = si ? 1 : 0
  }
  return { panel, lienzo, conAgua, alPanel, trabajar }
}

/** Presentación de Max AI mientras no está disponible. Lo que muestra son ejemplos escritos a mano, y así lo dice. */
export function MaxPronto({ visible }: { visible: boolean }) {
  const [n, setN] = useState(0)
  /** Al tocar un botón se vuelve a ver su ejemplo, aunque sea el mismo */
  const [vez, setVez] = useState(0)
  // Recorre las cuatro una vez y descansa en la primera; al elegir una, ya no avanza sola
  const [sola, setSola] = useState(() => !matchMedia(MENOS).matches)
  const { panel, lienzo, conAgua, alPanel, trabajar } = useAgua(visible)
  const [teclea, setTeclea] = useState(false)
  useEffect(() => {
    if (!visible || !sola) return
    const reloj = window.setTimeout(() => {
      setN((n + 1) % muestras.length)
      if (n === muestras.length - 1) setSola(false)
    }, CADA)
    return () => clearTimeout(reloj)
  }, [n, visible, sola])
  useEffect(() => {
    if (!visible) return
    const relojes = [1000, 2700].map((ms, i) =>
      window.setTimeout(() => {
        setTeclea(!i)
        trabajar(!i)
      }, ms),
    )
    return () => {
      relojes.forEach(clearTimeout)
      setTeclea(false)
    }
  }, [n, vez, visible])
  return (
    <div ref={panel} className={'maxPronto' + (conAgua ? ' conAgua' : '')} {...alPanel}>
      <canvas ref={lienzo} className="maxAgua" aria-hidden="true" />
      <span className="maxPronto-estado">Muy pronto</span>
      <div className="maxOrbita" aria-hidden="true">
        <MaxEnPC trabajando={teclea} />
        {fichas.map((f) => (
          <MaxFicha key={f.tipo} {...f} />
        ))}
      </div>
      <h2>Max AI</h2>
      <p>Lee, resume y mejora tus documentos contigo</p>
      <MaxDemo n={n} vez={vez} />
      <div
        className="maxPuede"
        role="group"
        aria-label="Lo que podrá hacer Max"
        style={{ '--n': n } as CSSProperties}
      >
        <i className="maxGota">
          <i key={`${n}-${vez}`}>{sola && <i />}</i>
        </i>
        {muestras.map(({ nombre, icono: Icono }, i) => (
          <button
            key={nombre}
            aria-pressed={i === n}
            onClick={() => {
              setN(i)
              setVez(vez + 1)
              setSola(false)
            }}
          >
            <Icono />
            {nombre}
          </button>
        ))}
      </div>
    </div>
  )
}
