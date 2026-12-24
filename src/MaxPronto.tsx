import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { crearAgua, type Agua } from './agua'
import { MaxEnPC } from './Max'
import { MaxDemo, muestras } from './MaxDemo'

/** Lo que dura cada ejemplo (ms), igual que maxFalta en max.css. */
const CADA = 6400
const MENOS = '(prefers-reduced-motion: reduce)'
/** Sitio de Max dentro de .maxOrbita (px) y altura a la que toca el agua. */
const MAX = { x: 41, y: 8, ancho: 158, alto: 118.5, orilla: 121 }
/** Alto de su reflejo (px); termina antes del nombre. */
const ONDULA = 44

/** Deja una hoja en su sitio de la vuelta: la mitad de arriba va por detrás de Max, más pequeña y tenue. */
function colocarHoja(hoja: SVGSVGElement, angulo: number, dx = 0, dy = 0, giro = 0) {
  const cerca = (Math.sin(angulo) + 1) / 2
  const x = 107 + 103 * Math.cos(angulo) + dx
  const y = 93 + 38 * Math.sin(angulo) - 16 * Math.cos(angulo) + dy
  hoja.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${giro.toFixed(2)}deg) scale(${(0.66 + 0.36 * cerca).toFixed(3)})`
  hoja.style.opacity = (0.4 + 0.6 * cerca).toFixed(2)
  const capa = cerca > 0.5 ? '2' : '0'
  if (hoja.style.zIndex !== capa) hoja.style.zIndex = capa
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
  const mira = useRef({ x: 0, y: 0, salto: 0, dentro: false })
  const [conAgua, setConAgua] = useState(false)

  useEffect(() => {
    const caja = panel.current!
    const orbita = caja.querySelector<HTMLElement>('.maxOrbita')!
    const max = caja.querySelector<SVGSVGElement>('.maxPC')!
    const titulo = caja.querySelector('h2')!
    const estado = caja.querySelector<HTMLElement>('.maxPronto-estado')!
    const hojas = [...caja.querySelectorAll<SVGSVGElement>('.maxHoja')].map((el, i) => ({
      el,
      angulo: 0.5 + (i * Math.PI * 2) / 3,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    }))
    const papel = caja.querySelector<HTMLElement>('.maxPapel')!
    for (const h of hojas) colocarHoja(h.el, h.angulo)
    if (!visible || matchMedia(MENOS).matches) return

    if (!agua.current) {
      const tono = (nombre: string) => getComputedStyle(caja).getPropertyValue('--color-ia-' + nombre)
      const reflejo = new Image()
      // Se miden al cambiar de tamaño, no en cada cuadro
      const sitio = { ox: 0, oy: 0, px: 0, py: 0 }
      const cabeza = { x: 0, y: 0, alto: 0, ritmo: 0 }
      const papelGiro = { x: 0, y: 0 }
      agua.current = crearAgua(
        lienzo.current!,
        { fondo: tono('fondo'), calida: tono('luz-1'), fria: tono('luz-2'), clara: tono('claro') },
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
          for (const h of hojas) {
            h.angulo += s * 0.3
            const px = 120 + 103 * Math.cos(h.angulo) + h.x
            const py = 109 + 38 * Math.sin(h.angulo) - 16 * Math.cos(h.angulo) + h.y
            const [ex, ey] = a.empuje(ox + px, oy + py)
            h.vx += (-h.x * 9 - h.vx * 2.6 - ex * 1500) * s
            h.vy += (-h.y * 9 - h.vy * 2.6 - ey * 1500) * s
            h.x = Math.max(-46, Math.min(46, h.x + h.vx * s))
            h.y = Math.max(-46, Math.min(46, h.y + h.vy * s))
            colocarHoja(h.el, h.angulo, h.x, h.y, Math.sin(ms / 1100 + h.angulo) * 7 + h.vx * 0.28)
          }
          // Que no se quede con los ojos cerrados
          return parpadeo >= 170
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
      mira.current.x = dx / lejos
      mira.current.y = dy / lejos
    },
    onPointerDown(e: React.PointerEvent) {
      const [x, y] = punto(e)
      agua.current?.gota(x, y)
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
    if (si) agua.current?.gota(...centroDe(caja.querySelector('.maxPapel')!, caja), 2.4, 34)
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
        {[0, 1, 2].map((h) => (
          <svg key={h} className="maxHoja" viewBox="0 0 26 32">
            <path className="papel" d="M4 1h13l8 8v19a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z" />
            <path className="doblez" d="M17 1v5a3 3 0 0 0 3 3h5" />
            <path className="linea" d="M6 15h14M6 20h14" />
            <path className="acento" d="M6 25h8" />
          </svg>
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
