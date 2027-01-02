// Mueve el libro: gestos, hoja que se pasa, zoom y qué páginas tener listas. Dibuja solo mientras algo se mueve, y prepara las
// páginas vecinas solo con el libro quieto, para que ninguna animación se trabe.
import { doblar, hojaDe, type Apertura, type Cara } from './libroModelo'
import { crearPintor, type Lamina, type Plano } from './libroPintor'
import { clamp } from './model'

export const ZOOM_MAX = 5
type Avisos = {
  /** Cambió lo que se ve; llega al empezar a pasar la hoja. */
  cambio: (k: number) => void
  zoom: (z: number) => void
  /** Un toque en medio de la página, que no pasa la hoja. */
  tocar: () => void
}
type Hoja = { w: number; h: number }
type Giro = {
  /** Apertura a la que lleva. */
  a: number
  lado: 1 | -1
  /** Con una sola cara a la vista, volver es ver llegar la hoja anterior. */
  inverso: boolean
  frente: Cara
  dorso: Cara
  izq: Cara
  der: Cara
  /** Altura del borde de donde se tomó, y dónde está ahora ese punto: el lomo en 0 y el borde libre en el ancho de la cara. */
  gy: number
  x: number
  y: number
  /** Una punta levantada al acercar el ratón, la que lleva la mano, la que pasa sola o la que se acaba de soltar. */
  modo: 'asoma' | 'mano' | 'sola' | 'suelta'
  mx: number
  my: number
  vx: number
  vy: number
  t: number
  dura: number
  /** Lo que se espera, como mucho, a que estén sus páginas. */
  espera: number
  fin: boolean
}
type Gesto = {
  x0: number
  y0: number
  x: number
  y: number
  t0: number
  raton: boolean
  tipo?: 'hoja' | 'mover' | 'nada'
  /** Dónde estaba el dedo en la hoja, dónde el borde, y cuánto avanza el borde por cada píxel del dedo. */
  p0: number
  bx: number
  by: number
  k: number
  rastro: [number, number, number][]
}
const suave = (e: number) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2)

export class Motor {
  aps: Apertura[] = []
  k = 0
  zoom = 1
  private una = false
  private w = 1
  private h = 1
  private ancho = 1
  private alto = 1
  private dpr = 1
  /** Parte de la resolución que se usa mientras se anima; baja sola en equipos lentos. */
  private res = 1
  private lento = false
  private ritmo: number[] = []
  private o0y = 0
  private px = 0
  private py = 0
  private meta: { z: number; px: number; py: number } | undefined
  private inercia: [number, number] | undefined
  private giro: Giro | undefined
  private cuadro = 0
  private antes = 0
  private pintor
  private laminas = new Map<number, { l: Lamina; pedida: number }>()
  private finas = new Map<number, { l: Lamina; pedida: number }>()
  private fallidas = new Set<string>()
  private ocupado = false
  private turno = 0
  private dedos = new Map<number, [number, number]>()
  private gesto: Gesto | undefined
  private pinza: { d: number; z: number } | undefined
  private toque = { t: 0, x: 0, y: 0 }
  private rueda = { suma: 0, t: 0, pasada: false }
  private cerrado = false
  private quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  private limpiar: (() => void)[] = []

  constructor(
    private lienzo: HTMLCanvasElement,
    private hojas: Hoja[],
    private cargar: (hoja: number, escala: number) => Promise<ImageBitmap>,
    private avisos: Avisos,
  ) {
    this.pintor = crearPintor(lienzo)
    const oir = <T extends Event>(tipo: string, f: (e: T) => void) => {
      lienzo.addEventListener(tipo, f as EventListener, { passive: false })
      this.limpiar.push(() => lienzo.removeEventListener(tipo, f as EventListener))
    }
    oir('pointerdown', this.baja)
    oir('pointermove', this.mueve)
    oir('pointerup', this.sube)
    oir('pointercancel', this.sube)
    oir('pointerleave', () => this.asomar())
    oir('wheel', this.gira)
    oir('webglcontextlost', (e) => e.preventDefault())
    oir('webglcontextrestored', () => {
      this.laminas.clear()
      this.finas.clear()
      this.pintor = crearPintor(lienzo)
      this.mover()
    })
  }
  cerrar() {
    this.cerrado = true
    this.limpiar.forEach((f) => f())
    cancelAnimationFrame(this.cuadro)
    clearTimeout(this.turno)
    for (const { l } of [...this.laminas.values(), ...this.finas.values()]) this.pintor.borrar(l)
    this.pintor.cerrar()
  }

  /** Cambia el libro o el espacio disponible. Lo ya dibujado se sigue viendo hasta tener lo nuevo. */
  acomodar(
    aps: Apertura[],
    k: number,
    una: boolean,
    forma: number,
    caja: { x: number; y: number; w: number; h: number },
  ) {
    const { clientWidth, clientHeight } = this.lienzo
    this.dpr = Math.min(2, devicePixelRatio || 1)
    this.ancho = Math.round(clientWidth * this.dpr)
    this.alto = Math.round(clientHeight * this.dpr)
    const ancho = (caja.w * this.dpr) / (una ? 1 : 2)
    this.w = Math.max(40, Math.floor(Math.min(ancho, caja.h * this.dpr * forma)))
    this.h = Math.round(this.w / forma)
    this.o0y = Math.round((caja.y + caja.h / 2) * this.dpr - this.h / 2)
    this.aps = aps
    this.k = clamp(k, 0, aps.length - 1)
    this.una = una
    this.giro = this.meta = this.inercia = undefined
    this.zoom = 1
    this.px = this.py = 0
    this.soltarFinas()
    this.lienzo.width = this.ancho
    this.lienzo.height = this.alto
    this.res = 1
    this.avisos.zoom(1)
    this.pintar()
    this.mover()
  }

  // ---------- Páginas listas para dibujarse ----------

  /** Cuánto ocupa la imagen dentro de la cara. Si casi calza, la llena: un filo blanco junto a una portada oscura se nota. */
  private medida(c: Exclude<Cara, 'blanco' | undefined>) {
    const p = this.hojas[c.hoja],
      pw = c.zona[2] * p.w,
      ph = c.zona[3] * p.h,
      s = Math.min(this.w / pw, this.h / ph),
      dw = pw * s > this.w * 0.955 ? this.w : Math.round(pw * s),
      dh = ph * s > this.h * 0.955 ? this.h : Math.round(ph * s)
    return { dw, dh, esc: Math.max(dw / pw, dh / ph) }
  }
  private plano(c: Cara): Plano {
    if (!c || c === 'blanco') return c
    const fina = this.finas.get(c.hoja)?.l,
      l = fina && fina.alfa >= 1 ? fina : (this.laminas.get(c.hoja)?.l ?? fina)
    if (!l) return 'blanco'
    const p = this.hojas[c.hoja],
      [zx, zy, zw, zh] = c.zona,
      { dw, dh } = this.medida(c),
      // Píxeles de la imagen por cada píxel de la cara: al tamaño justo es 1, y se ve tan nítida como en el editor
      kx = ((zw * p.w) / dw) * l.esc,
      ky0 = ((zh * p.h) / dh) * l.esc,
      ky = Math.abs(ky0 / kx - 1) < 0.004 ? kx : ky0,
      ox = Math.round(zx * p.w * l.esc),
      oy = Math.round(zy * p.h * l.esc),
      dx = Math.round((this.w - dw) / 2),
      dy = Math.round((this.h - dh) / 2)
    return {
      lamina: l,
      m: [kx / l.w, ky / l.h, (ox - dx * kx) / l.w, (oy - dy * ky) / l.h],
      z: [ox / l.w, oy / l.h, Math.min(1, (ox + dw * kx) / l.w), Math.min(1, (oy + dh * ky) / l.h)],
    }
  }
  private carasDe(k: number) {
    const a = this.aps[k]
    return a ? [a.der, a.izq] : []
  }
  private deGiro = (g: Giro) => [g.frente, g.dorso, g.der, g.izq]
  private falta(c: Cara) {
    if (!c || c === 'blanco') return
    const esc = this.medida(c).esc,
      hay = this.laminas.get(c.hoja)
    if (hay && Math.abs(hay.pedida / esc - 1) < 0.002) return
    if (!this.fallidas.has(c.hoja + '/' + esc)) return { hoja: c.hoja, esc, donde: this.laminas }
  }
  private siguiente() {
    const g = this.giro
    for (const c of [...this.carasDe(this.k), ...(g ? this.deGiro(g) : [])]) {
      const f = this.falta(c)
      // Mientras algo se mueve solo se prepara lo que no tiene nada que mostrar
      if (f && (!this.cuadro || !this.laminas.has(f.hoja))) return f
    }
    if (this.cuadro || this.dedos.size) return
    if (this.zoom > 1.05)
      for (const c of this.carasDe(this.k)) {
        if (!c || c === 'blanco') continue
        const esc = this.medida(c).esc * this.zoom,
          hay = this.finas.get(c.hoja)
        if ((!hay || Math.abs(hay.pedida / esc - 1) > 0.002) && !this.fallidas.has(c.hoja + '/' + esc))
          return { hoja: c.hoja, esc, donde: this.finas }
      }
    for (const n of [1, -1, 2])
      for (const c of this.carasDe(this.k + n)) {
        const f = this.falta(c)
        if (f) return f
      }
  }
  private programar(ms = 24) {
    clearTimeout(this.turno)
    if (!this.cerrado) this.turno = window.setTimeout(this.trabajar, ms)
  }
  private trabajar = async () => {
    const s = !this.ocupado && !this.cerrado && this.siguiente()
    if (!s) return
    this.ocupado = true
    try {
      const foto = await this.cargar(s.hoja, s.esc)
      if (this.cerrado) return foto.close()
      // El motor limita las hojas enormes: entonces manda lo que llegó
      const ancho = this.hojas[s.hoja].w * s.esc,
        l = this.pintor.lamina(
          foto,
          Math.abs(foto.width - ancho) < 2.5 ? s.esc : foto.width / this.hojas[s.hoja].w,
        ),
        antes = s.donde.get(s.hoja)
      if (antes) this.pintor.borrar(antes.l)
      s.donde.delete(s.hoja)
      s.donde.set(s.hoja, { l, pedida: s.esc })
      if (antes || s.donde === this.finas) l.alfa = 1
      if (this.seVe(s.hoja)) this.mover()
      else l.alfa = 1
      this.podar()
    } catch {
      this.fallidas.add(s.hoja + '/' + s.esc)
    } finally {
      this.ocupado = false
      this.programar()
    }
  }
  private seVe(hoja: number) {
    const g = this.giro
    return [...this.carasDe(this.k), ...(g ? this.deGiro(g) : [])].some((c) => hojaDe(c) === hoja)
  }
  /** Solo se guardan las páginas cercanas: un libro de mil páginas pesa lo mismo que uno de diez. */
  private podar() {
    const cerca = new Set<number | undefined>()
    for (let n = -2; n <= 3; n++) for (const c of this.carasDe(this.k + n)) cerca.add(hojaDe(c))
    if (this.giro) this.deGiro(this.giro).forEach((c) => cerca.add(hojaDe(c)))
    for (const [hoja, { l }] of this.laminas)
      if (!cerca.has(hoja) && this.laminas.size > 8) {
        this.pintor.borrar(l)
        this.laminas.delete(hoja)
      }
  }
  private soltarFinas() {
    for (const { l } of this.finas.values()) this.pintor.borrar(l)
    this.finas.clear()
  }

  // ---------- Dibujo ----------

  /** Dónde va el centro del libro: cerrado se ve al medio, y se corre al abrirse. */
  private corrida(k: number) {
    const a = this.aps[k]
    if (this.una) return -this.w / 2
    return !a || (a.izq && a.der) ? 0 : a.der ? -this.w / 2 : this.w / 2
  }
  private avance(g: Giro) {
    const v = clamp((this.w - g.x) / (2 * this.w), 0, 1)
    return g.inverso ? 1 - v : v
  }
  /** El extremo de arriba del lomo, en píxeles del lienzo. */
  private origen(z = this.zoom, px = this.px, py = this.py) {
    const g = this.giro,
      e = g ? this.avance(g) : 0,
      corre =
        this.corrida(this.k) + (g ? (this.corrida(g.a) - this.corrida(this.k)) * e * e * (3 - 2 * e) : 0),
      cx = this.ancho / 2,
      cy = this.o0y + this.h / 2
    return [cx + corre * z + px, cy - (this.h / 2) * z + py]
  }
  private pintar() {
    const g = this.giro,
      a = this.aps[this.k],
      r = this.res,
      quieta = !this.cuadro
    if (!a) return
    let [x, y] = this.origen()
    if (quieta) [x, y] = [Math.round(x), Math.round(y)]
    const canto = (n: number) => (this.una ? 0 : Math.min(7, n * 0.45) * Math.min(1.5, this.dpr)),
      izq = g ? g.izq : a.izq,
      der = g ? g.der : a.der,
      de = g ? Math.min(this.k, g.a) : this.k,
      hasta = g ? Math.max(this.k, g.a) : this.k,
      dobla = g && doblar(g.gy, g.x, g.y, this.w, this.h)
    this.pintor.pintar({
      w: this.w,
      h: this.h,
      x: x * r,
      y: y * r,
      zoom: this.zoom * r,
      // Una hoja apenas apoyada todavía no se dobla: se ve la página de siempre
      izq: this.plano(g && !dobla && g.lado < 0 ? g.frente : izq),
      der: this.plano(g && !dobla && g.lado > 0 && g.x > 0 ? g.frente : der),
      cantos: [izq ? canto(de) : 0, der ? canto(this.aps.length - 1 - hasta) : 0],
      una: this.una,
      giro: dobla && {
        ...dobla,
        lado: g.lado,
        frente: this.plano(g.frente),
        dorso: this.plano(g.dorso),
        opaca: this.una ? 1 - clamp(((this.w - g.x) / (2 * this.w) - 0.58) / 0.38, 0, 1) ** 2 : 1,
      },
    })
  }
  private calidad(r: number) {
    if (this.res === r) return
    this.res = r
    this.lienzo.width = Math.round(this.ancho * r)
    this.lienzo.height = Math.round(this.alto * r)
  }
  private mover() {
    if (this.cuadro || this.cerrado) return
    this.antes = 0
    this.cuadro = requestAnimationFrame(this.paso)
  }
  private paso = (t: number) => {
    const real = this.antes ? t - this.antes : 16,
      dt = Math.min(34, real)
    this.antes = t
    let sigue = false
    for (const c of [...this.carasDe(this.k), ...(this.giro ? this.deGiro(this.giro) : [])]) {
      const l = this.laminas.get(hojaDe(c) ?? -1)?.l
      if (l && l.alfa < 1) {
        l.alfa = Math.min(1, l.alfa + dt / 170)
        sigue = true
      }
    }
    if (this.giro) {
      if (this.giro.modo !== 'asoma') this.ritmo.push(real)
      sigue = this.avanzar(this.giro, dt) || sigue
    }
    if (this.meta) {
      const m = this.meta,
        e = 1 - Math.exp(-dt / 85)
      this.zoom += (m.z - this.zoom) * e
      this.px += (m.px - this.px) * e
      this.py += (m.py - this.py) * e
      if (Math.abs(m.z - this.zoom) < 0.002 && Math.hypot(m.px - this.px, m.py - this.py) < 0.6) {
        this.zoom = m.z
        this.px = m.px
        this.py = m.py
        this.meta = undefined
      } else sigue = true
      this.avisos.zoom(this.zoom)
    }
    if (this.inercia) {
      const v = this.inercia
      ;[this.px, this.py] = this.limites(this.zoom, this.px + v[0] * dt, this.py + v[1] * dt)
      v[0] *= Math.exp(-dt / 260)
      v[1] *= Math.exp(-dt / 260)
      if (Math.hypot(...v) < 0.03) this.inercia = undefined
      else sigue = true
    }
    if (sigue) {
      this.cuadro = requestAnimationFrame(this.paso)
      this.pintar()
      return
    }
    this.cuadro = 0
    if (!this.dedos.size) this.calidad(1)
    this.pintar()
    this.programar()
  }

  // ---------- Pasar la hoja ----------

  /** A dónde se está yendo, aunque la hoja todavía vaya en camino. */
  get destino() {
    return this.giro?.fin ? this.giro.a : this.k
  }
  private levantar(a: number, gy: number): Giro {
    const { k, aps, una, w } = this,
      de = aps[k],
      al = aps[a],
      inverso = una && a < k,
      lado = una || a > k ? 1 : -1
    return {
      a,
      lado,
      inverso,
      gy,
      frente: inverso ? al.der : lado > 0 ? de.der : de.izq,
      dorso: una ? 'blanco' : lado > 0 ? al.izq : al.der,
      izq: lado > 0 ? de.izq : al.izq,
      der: inverso ? de.der : lado > 0 ? al.der : de.der,
      x: inverso ? -w : w,
      y: gy,
      mx: inverso ? -w : w,
      my: gy,
      vx: 0,
      vy: 0,
      modo: 'mano',
      t: 0,
      dura: 0,
      espera: 220,
      fin: false,
    }
  }
  /** Deja todo como si la hoja que va en camino ya hubiera llegado. */
  private asentar() {
    if (this.giro?.fin) this.k = this.giro.a
    this.giro = undefined
  }
  pasar(a: number) {
    a = clamp(a, 0, this.aps.length - 1)
    if (a === this.destino) return
    // Pasando rápido varias seguidas, cada una va más ligera
    const seguidas = this.giro?.modo === 'sola' || this.giro?.modo === 'suelta',
      asoma = this.giro?.modo === 'asoma' && this.giro.a === a ? this.giro : undefined
    if (!asoma) this.asentar()
    this.avisos.cambio(a)
    if (this.quieto) {
      this.giro = undefined
      this.k = a
      return this.mover()
    }
    const g = asoma ?? this.levantar(a, this.h * 0.93)
    this.giro = g
    g.modo = 'sola'
    g.fin = true
    g.t = 0
    g.dura = seguidas ? 380 : this.una ? 640 : 820
    // Lo que ya estaba levantada la punta se reparte en el camino
    g.mx = g.x - (g.inverso ? -this.w : this.w)
    g.my = g.y - g.gy
    this.empezar()
  }
  private empezar() {
    this.ritmo = []
    if (this.lento) this.calidad(0.6)
    this.mover()
    this.programar(0)
  }
  private faltan(g: Giro) {
    return this.deGiro(g).some((c) => c && c !== 'blanco' && !this.laminas.has(c.hoja) && this.falta(c))
  }
  /** Devuelve si la hoja sigue moviéndose. */
  private avanzar(g: Giro, dt: number) {
    const { w, h } = this
    if (g.modo === 'sola') {
      if (!g.t && this.faltan(g) && (g.espera -= dt) > 0) return true
      g.t += dt
      const t = Math.min(1, g.t / g.dura),
        e = suave(t),
        queda = (1 - t) ** 3,
        sube = Math.sin(Math.PI * e) * h * 0.095 * (g.gy > h / 2 ? -1 : 1)
      g.x = (g.inverso ? -w : w) * (1 - 2 * e) + g.mx * queda
      g.y = g.gy + sube + g.my * queda
      if (t < 1) return true
      this.acabar()
      return true
    }
    if (g.modo === 'suelta') {
      const o = 0.0105
      for (let n = 0; n < 2; n++) {
        const s = dt / 2
        g.vx += (-o * o * (g.x - g.mx) - 2 * o * g.vx) * s
        g.vy += (-o * o * (g.y - g.my) - 2 * o * g.vy) * s
        g.x = clamp(g.x + g.vx * s, -w, w)
        g.y += g.vy * s
      }
      if (Math.hypot(g.x - g.mx, g.y - g.my) > 1.2) return true
      this.acabar()
      return true
    }
    const e = 1 - Math.exp(-dt / (g.modo === 'mano' ? 34 : 105))
    g.x += (g.mx - g.x) * e
    g.y += (g.my - g.y) * e
    if (Math.hypot(g.mx - g.x, g.my - g.y) > 0.4) return true
    if (g.modo === 'asoma' && g.mx === w) this.giro = undefined
    return false
  }
  private acabar() {
    this.asentar()
    const orden = this.ritmo.sort((a, b) => a - b)
    if (orden.length > 10 && orden[orden.length >> 1] > 25) this.lento = true
    this.soltarFinas()
    this.podar()
  }
  /** La punta de la hoja se levanta un poco al acercar el ratón al borde. */
  private asomar(e?: PointerEvent) {
    const g = this.giro
    if (g && g.modo !== 'asoma') return
    const [x, y] = e ? this.enLibro(e) : [0, -1],
      { w, h } = this,
      lado = this.una || x > 0 ? 1 : -1,
      a = this.k + lado,
      cara = lado > 0 ? this.aps[this.k]?.der : this.aps[this.k]?.izq,
      borde = Math.abs(x) / w,
      toca = !!e && this.zoom < 1.02 && y > 0 && y < h && !!cara,
      zona = toca && !!this.aps[a] && borde > 0.84 && borde < 1.01 && x * lado > 0
    if (e) this.lienzo.style.cursor = this.zoom > 1.02 ? 'grab' : this.haciaDonde(x) ? 'pointer' : ''
    if (this.quieto || e?.pointerType === 'touch') return
    if (!zona || (g && g.a !== a)) {
      if (g && (g.mx !== w || g.my !== g.gy)) {
        g.mx = w
        g.my = g.gy
        this.mover()
      }
      return
    }
    const abajo = y > h / 2
    if (!g) {
      const nuevo = this.levantar(a, abajo ? h * 0.985 : h * 0.015)
      if (this.deGiro(nuevo).some((c) => this.falta(c))) return
      nuevo.modo = 'asoma'
      this.giro = nuevo
    } else if (g.gy > h / 2 !== abajo) {
      g.mx = w
      g.my = g.gy
      return this.mover()
    }
    const ahora = this.giro!
    ahora.mx = w * 0.9
    ahora.my = ahora.gy + (abajo ? -1 : 1) * h * 0.045
    this.mover()
  }

  // ---------- Zoom ----------

  private limites(z: number, px: number, py: number): [number, number] {
    if (z < 1.001) return [0, 0]
    const a = this.aps[this.destino],
      [ox, oy] = this.origen(z, 0, 0),
      izq = ox - (a?.izq && !this.una ? this.w * z : 0),
      der = ox + (a?.der ? this.w * z : 0),
      aire = 20 * this.dpr,
      aireY = 76 * this.dpr,
      cabe = (de: number, a: number, total: number, p: number, m: number) =>
        a - de <= total - 2 * m ? 0 : clamp(p, total - m - a, m - de)
    return [cabe(izq, der, this.ancho, px, aire), cabe(oy, oy + this.h * z, this.alto, py, aireY)]
  }
  /** Acerca o aleja dejando quieto ese punto de la pantalla; sin punto, el centro. */
  acercar(z: number, punto?: { x: number; y: number }, animado = true) {
    z = clamp(z, 1, ZOOM_MAX)
    if (this.giro && this.giro.modo !== 'sola' && this.giro.modo !== 'suelta') this.giro = undefined
    const de = this.meta ?? { z: this.zoom, px: this.px, py: this.py },
      [x, y] = punto ? this.enLienzo(punto.x, punto.y) : [this.ancho / 2, this.alto / 2],
      [ox, oy] = this.origen(de.z, de.px, de.py),
      [bx, by] = this.origen(z, 0, 0),
      k = z / de.z,
      [px, py] = this.limites(z, x - (x - ox) * k - bx, y - (y - oy) * k - by)
    this.inercia = undefined
    if (animado && !this.quieto) this.meta = { z, px, py }
    else {
      this.meta = undefined
      this.zoom = z
      this.px = px
      this.py = py
      this.avisos.zoom(z)
    }
    this.mover()
  }

  // ---------- Gestos ----------

  private enLienzo(x: number, y: number): [number, number] {
    const r = this.lienzo.getBoundingClientRect()
    return [(x - r.left) * this.dpr, (y - r.top) * this.dpr]
  }
  private enLibro(e: { clientX: number; clientY: number }): [number, number] {
    const [x, y] = this.enLienzo(e.clientX, e.clientY),
      [ox, oy] = this.origen()
    return [(x - ox) / this.zoom, (y - oy) / this.zoom]
  }
  /** Qué hace un clic en esa parte del libro: pasar a la siguiente (1), a la anterior (-1) o nada (0). */
  private haciaDonde(x: number) {
    const a = this.aps[this.k],
      u = x / this.w
    let d = 0
    if (this.una) d = u > 0.7 ? 1 : u < 0.3 ? -1 : 0
    else if (!a?.izq) d = u > 0 ? 1 : 0
    else if (!a.der) d = u < 0 ? -1 : 0
    else d = u > 0.55 ? 1 : u < -0.55 ? -1 : 0
    return this.aps[this.k + d] ? d : 0
  }
  private baja = (e: PointerEvent) => {
    if (e.button > 0) return
    e.preventDefault()
    this.lienzo.focus({ preventScroll: true })
    try {
      this.lienzo.setPointerCapture(e.pointerId)
    } catch {
      // El puntero ya se soltó
    }
    this.dedos.set(e.pointerId, [e.clientX, e.clientY])
    this.inercia = undefined
    if (this.dedos.size === 2) {
      this.devolver()
      const [a, b] = [...this.dedos.values()]
      this.gesto = undefined
      this.pinza = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.zoom }
      this.meta = undefined
      return
    }
    if (this.dedos.size > 2) return
    this.gesto = {
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      t0: e.timeStamp,
      raton: e.pointerType === 'mouse',
      p0: 0,
      bx: 0,
      by: 0,
      k: 1,
      rastro: [],
    }
  }
  private mueve = (e: PointerEvent) => {
    const g = this.gesto
    if (!this.dedos.has(e.pointerId)) return this.asomar(e)
    const antes = this.dedos.get(e.pointerId)!
    this.dedos.set(e.pointerId, [e.clientX, e.clientY])
    if (this.pinza && this.dedos.size === 2) {
      const [a, b] = [...this.dedos.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1])
      // Los dos dedos también mueven la hoja
      this.px += ((e.clientX - antes[0]) / 2) * this.dpr
      this.py += ((e.clientY - antes[1]) / 2) * this.dpr
      this.acercar((this.pinza.z * d) / this.pinza.d, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }, false)
      return
    }
    if (!g) return
    const dx = e.clientX - g.x0,
      dy = e.clientY - g.y0
    g.rastro.push([e.timeStamp, e.clientX, e.clientY])
    if (g.rastro.length > 6) g.rastro.shift()
    if (!g.tipo) {
      if (this.zoom > 1.02) {
        if (Math.hypot(dx, dy) < 4) return
        g.tipo = 'mover'
        this.meta = undefined
        this.lienzo.style.cursor = 'grabbing'
      } else {
        if (Math.abs(dx) < 6) return
        g.tipo = this.tomar(g, dx < 0 ? 1 : -1) ? 'hoja' : 'nada'
      }
    }
    if (g.tipo === 'mover') {
      ;[this.px, this.py] = this.limites(
        this.zoom,
        this.px + (e.clientX - g.x) * this.dpr,
        this.py + (e.clientY - g.y) * this.dpr,
      )
      this.mover()
    } else if (g.tipo === 'hoja' && this.giro) {
      const h = this.giro,
        p = ((e.clientX - g.x0) * this.dpr * h.lado) / this.zoom,
        inclina = Math.sin(Math.PI * this.avance(h)) * this.h * 0.05 * (h.gy > this.h / 2 ? -1 : 1)
      h.mx = clamp(g.bx + p * g.k, -this.w, this.w)
      h.my = g.by + ((e.clientY - g.y0) * this.dpr * 0.6) / this.zoom + inclina
      this.mover()
    }
    g.x = e.clientX
    g.y = e.clientY
  }
  /** La mano toma la hoja para llevarla a ese lado. */
  private tomar(g: Gesto, d: number) {
    const a = this.destino + d
    if (!this.aps[a]) return false
    const asoma = this.giro?.modo === 'asoma' && this.giro.a === a ? this.giro : undefined
    if (!asoma) this.asentar()
    const [x, y] = this.enLibro({ clientX: g.x0, clientY: g.y0 }),
      h = asoma ?? this.levantar(a, clamp(y, this.h * 0.03, this.h * 0.97)),
      w = this.w,
      p = clamp(x * h.lado, -w, w)
    // El borde llega al otro lado justo cuando llega el dedo
    g.k = clamp((2 * w) / (h.inverso ? w - p : p + w), 1, 2.6)
    g.bx = h.x
    g.by = h.y
    h.modo = 'mano'
    this.giro = h
    this.lienzo.style.cursor = 'grabbing'
    this.empezar()
    return true
  }
  /** Suelta la hoja para que vuelva a su sitio. */
  private devolver() {
    const g = this.giro
    if (!g || g.modo === 'sola' || g.modo === 'suelta') return
    g.modo = 'suelta'
    g.fin = false
    g.mx = g.inverso ? -this.w : this.w
    g.my = g.gy
    this.mover()
  }
  private sube = (e: PointerEvent) => {
    if (!this.dedos.delete(e.pointerId)) return
    const g = this.gesto
    if (this.pinza) {
      if (this.dedos.size < 2) {
        this.pinza = undefined
        if (this.zoom < 1.06) this.acercar(1)
      }
      this.mover()
      return
    }
    this.gesto = undefined
    if (!g) return
    this.lienzo.style.cursor = ''
    const cancelado = e.type === 'pointercancel',
      viejo = g.rastro.find((r) => e.timeStamp - r[0] < 90) ?? g.rastro.at(-1),
      dt = viejo ? Math.max(12, e.timeStamp - viejo[0]) : 1,
      vx = viejo ? ((e.clientX - viejo[1]) * this.dpr) / dt : 0,
      vy = viejo ? ((e.clientY - viejo[2]) * this.dpr) / dt : 0
    if (g.tipo === 'mover') {
      if (!cancelado && !this.quieto) this.inercia = [vx, vy]
      this.mover()
    } else if (g.tipo === 'hoja') {
      const h = this.giro
      if (!h || h.modo !== 'mano') return
      const v = (vx * h.lado * g.k) / this.zoom,
        // Hacia el final es positivo
        empuje = (h.inverso ? v : -v) / this.w,
        pasa = !cancelado && (empuje > 0.00045 || (this.avance(h) > 0.3 && empuje > -0.0003))
      if (!pasa) this.devolver()
      else {
        h.modo = 'suelta'
        h.fin = true
        h.mx = h.inverso ? this.w : -this.w
        h.my = h.gy
        this.avisos.cambio(h.a)
      }
      h.vx = clamp(v, -6, 6)
      if (this.quieto) this.acabar()
      this.mover()
    } else if (!g.tipo && !cancelado && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 8) this.tocar(e, g)
  }
  private tocar(e: PointerEvent, g: Gesto) {
    if (e.timeStamp - g.t0 > 500) return
    const doble =
      e.timeStamp - this.toque.t < 320 && Math.hypot(e.clientX - this.toque.x, e.clientY - this.toque.y) < 28
    const d = this.zoom > 1.02 ? 0 : this.haciaDonde(this.enLibro(e)[0])
    if (d) return this.pasar(this.destino + d)
    this.toque = { t: doble ? 0 : e.timeStamp, x: e.clientX, y: e.clientY }
    if (doble) this.acercar(this.zoom > 1.02 ? 1 : 2.2, { x: e.clientX, y: e.clientY })
    else this.avisos.tocar()
  }
  private gira = (e: WheelEvent) => {
    e.preventDefault()
    const paso = e.deltaMode ? 32 : 1,
      dx = e.deltaX * paso,
      dy = e.deltaY * paso
    if (e.ctrlKey || e.metaKey) {
      const z =
        (this.meta?.z ?? this.zoom) * Math.exp(-clamp(dy, -120, 120) * (Math.abs(dy) < 50 ? 0.01 : 0.0022))
      return this.acercar(z < 1.03 ? 1 : z, { x: e.clientX, y: e.clientY }, Math.abs(dy) >= 50)
    }
    if (this.zoom > 1.02) {
      this.meta = this.inercia = undefined
      ;[this.px, this.py] = this.limites(
        this.zoom,
        this.px - (e.shiftKey ? dy : dx) * this.dpr,
        this.py - (e.shiftKey ? 0 : dy) * this.dpr,
      )
      return this.mover()
    }
    // Un giro de la rueda, una hoja. El impulso con que sigue llegando un panel táctil no cuenta como otro
    const r = this.rueda,
      d = Math.abs(dx) > Math.abs(dy) ? dx : dy,
      pausa = e.timeStamp - r.t > 160
    r.t = e.timeStamp
    if (pausa) {
      r.suma = 0
      r.pasada = false
    }
    if (this.giro?.modo === 'sola' && this.giro.t < this.giro.dura * 0.6) return
    if (r.pasada && Math.abs(d) < 90) return
    r.suma += d
    if (Math.abs(r.suma) < 40) return
    const hacia = Math.sign(r.suma)
    r.suma = 0
    r.pasada = true
    this.pasar(this.destino + hacia)
  }
}
