// Lo que Max hace en la tarjeta de su plan. MaxTravieso.tsx pone las piezas y decide cuándo; aquí está cómo se mueven.
// Todo va con transform y opacity, que no obligan a volver a acomodar la página. Nunca toca el precio ni las cantidades.
import { moverCursor, ponerCursor, tocarCursor } from './MaxCursor'

type Esquina = 'derecha' | 'izquierda' | 'techo'
type Punto = { x: number; y: number }

const CARA = 46
const GRANDE = 150
const FOTO = { w: 70, h: 80 }
const SELLO = 82
/** Centro de la corona dentro de su dibujo. */
const CORONA = { x: 12, y: 8.6 }
const SALTA = 'cubic-bezier(0.34, 1.5, 0.64, 1)'
const SE_ESCONDE = 'cubic-bezier(0.5, 0, 0.8, 0.4)'
const ARRASTRA = 'cubic-bezier(0.4, 0, 0.3, 1)'
const PAPELITOS = ['brand', 'pro-1', 'ia-violeta', 'pro-2']

/** `caja` es la capa que cubre la tarjeta. Cada visita termina sola y deja todo como estaba. */
export function travesuras(caja: HTMLElement) {
  const tarjeta = caja.parentElement!
  const pieza = <T extends Element = HTMLElement>(clase: string) => caja.querySelector<T>('.' + clase)!
  const puntero = pieza('maxCursor'),
    max = pieza('asomado'),
    gigante = pieza('gigante'),
    globo = pieza('globo'),
    marca = pieza('elegido'),
    foto = pieza('retrato'),
    sello = pieza('sello'),
    suya = pieza<SVGSVGElement>('corona-suelta'),
    aro = pieza<SVGSVGElement>('aro'),
    bigote = pieza<SVGSVGElement>('bigote')
  const dibujo = tarjeta.querySelector('.dibujo')!,
    original = dibujo.querySelector<SVGElement>('.corona')!,
    nombre = tarjeta.querySelector('b')!.firstChild as Text,
    estado = tarjeta.querySelector('.planEstado')!.firstChild as Text
  const linea = (dice: string) =>
    [...tarjeta.querySelectorAll('li')].map((l) => l.lastChild as Text).find((t) => t.data.includes(dice))

  let reloj = 0
  // Si se cierra la ventana, la espera no termina nunca y la travesura se queda ahí
  const espera = (ms: number) => new Promise<void>((sigue) => (reloj = window.setTimeout(sigue, ms)))
  const dentro = (r: DOMRect) => {
    const c = caja.getBoundingClientRect()
    return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }
  }
  const ver = (e: HTMLElement | SVGElement, si: boolean) => void (e.style.opacity = si ? '1' : '0')

  // Max y su corona
  let esquina: Esquina = 'derecha'
  let conCorona = false
  /** Dónde está el dibujo del plan. Se mide al empezar, con la tarjeta derecha. */
  let casa: Punto = { x: 0, y: 0 }
  const lugar = (fuera = false): Punto => {
    const { offsetWidth: w, offsetHeight: h } = caja
    if (esquina === 'techo') return { x: w - CARA - 18, y: fuera ? -CARA - 6 : -CARA * 0.24 }
    return { x: esquina === 'derecha' ? w - CARA - 14 : 14, y: fuera ? h + 26 : h - CARA * 0.8 }
  }
  const cabeza = (fuera = false) => ({ x: lugar(fuera).x + CARA / 2, y: lugar(fuera).y + 1 })
  const suCara = () => ({ x: lugar().x + CARA / 2, y: lugar().y + CARA / 2 })
  /** Lleva la corona a un punto; con `puesta`, derecha y del tamaño de su cabeza. */
  const ponerCorona = (p: Punto, ms: number, curva = ARRASTRA, puesta = true) => {
    suya.style.transition = `transform ${ms}ms ${curva}`
    suya.style.transform =
      `translate(${p.x - casa.x - CORONA.x}px, ${p.y - casa.y - CORONA.y}px)` +
      (puesta ? ' rotate(14deg) scale(1.3)' : '')
  }
  const ponerCara = (fuera: boolean, ms: number, curva = SALTA) => {
    const { x, y } = lugar(fuera)
    max.style.transition = `transform ${ms}ms ${curva}`
    max.style.transform = `translate(${x}px, ${y}px) rotate(${esquina === 'techo' ? 180 : 0}deg)`
    if (conCorona) ponerCorona(cabeza(fuera), ms, curva)
  }
  /** Parpadea y sacude una oreja: solo al asomarse, no todo el tiempo. */
  const gesto = (quien: Element) => {
    const cierra = { transform: 'scaleY(0.1)' },
      abre = { transform: 'none' }
    quien
      .querySelector('.maxOjos')!
      .animate([abre, cierra, abre, cierra, abre], { duration: 520, delay: 380 })
    quien.querySelector('.maxOreja')!.animate(
      [0, -14, 9, -5, 0].map((g) => ({ transform: `rotate(${g}deg)` })),
      { duration: 480, delay: 900 },
    )
  }
  const reir = (quien: Element) =>
    quien.firstElementChild!.animate(
      [0, -8, 7, -6, 5, -3, 0].map((g) => ({ transform: `rotate(${g}deg)` })),
      { duration: 760, easing: 'ease-in-out' },
    )
  const callar = () => globo.classList.remove('esta')
  const asomar = async (por: Esquina) => {
    esquina = por
    ponerCara(true, 0)
    void max.offsetWidth
    ver(max, true)
    ponerCara(false, 560)
    gesto(max)
    await espera(620)
  }
  const esconder = async () => {
    callar()
    ponerCara(true, 280, SE_ESCONDE)
    await espera(340)
  }
  const pasar = async (a: Esquina) => {
    await esconder()
    await asomar(a)
  }
  const hablar = (x: number, y: number) => {
    globo.style.left = x + 'px'
    globo.style.top = y + 'px'
    globo.classList.add('esta')
  }
  const dice = async (texto: string, ms: number) => {
    const p = lugar()
    globo.textContent = texto
    hablar(
      esquina === 'izquierda' ? p.x : p.x + CARA - globo.offsetWidth,
      esquina === 'techo' ? p.y + CARA + 6 : p.y - globo.offsetHeight - 15,
    )
    reir(max)
    await espera(ms)
    callar()
  }

  // El cursor
  /** Cerca del borde derecho la etiqueta del cursor pasa al otro lado, para que no se corte. */
  const mover = (p: Punto, ms: number, recto = false) => {
    puntero.classList.toggle('al-reves', p.x > caja.offsetWidth - 60)
    moverCursor(puntero, p.x, p.y, ms, recto)
  }
  const ir = async (p: Punto, ms = 720) => {
    mover(p, ms)
    await espera(ms + 40)
  }
  /** Donde el cursor no tapa nada escrito mientras Max habla. */
  const apartar = () => mover({ x: 92, y: 50 }, 760)
  const entrar = async (por: Esquina) => {
    const d = dentro(dibujo.getBoundingClientRect())
    casa = { x: d.x, y: d.y }
    await asomar(por)
    await espera(250)
    const { x, y } = suCara()
    mover({ x, y }, 0)
    ponerCursor(puntero, x, y)
    caja.classList.add('manda')
    await espera(220)
  }
  const salir = async () => {
    await ir(suCara(), 600)
    puntero.classList.remove('esta')
    caja.classList.remove('manda')
    await espera(300)
    await esconder()
    ver(max, false)
  }

  // Lo que escribe
  /** Lo que cambió y cómo quedó, para devolverlo con Ctrl + Z o si se cierra la ventana a la mitad. */
  const cambios = new Map<Text, { antes: string; ahora: string; letras: Range }>()
  /** Las letras que no van ahí se ven de otro color, sin añadir nada a la tarjeta (en navegadores que lo permiten). */
  const senalar = () => {
    if ('highlights' in CSS)
      CSS.highlights.set('travesura', new Highlight(...[...cambios.values()].map((c) => c.letras)))
  }
  /** Cambia `de` por `a` como una persona: selecciona las letras que sobran y escribe las que faltan. */
  const cambiar = async (nodo: Text, de: string, a: string, ritmo = 1) => {
    const palabra = nodo.data.lastIndexOf(de)
    let igual = 0
    while (de[igual] === a[igual]) igual++
    let cola = 0
    // Si no empiezan igual es otra palabra: se escribe entera
    while (igual && cola < Math.min(de.length, a.length) - igual && de.at(-1 - cola) === a.at(-1 - cola))
      cola++
    const desde = palabra + igual,
      sobran = de.length - igual - cola,
      nuevas = a.slice(igual, a.length - cola)
    const rango = document.createRange()
    const zona = (inicio: number, final: number) => {
      rango.setStart(nodo, inicio)
      rango.setEnd(nodo, final)
      return dentro(rango.getBoundingClientRect())
    }
    const z = zona(desde, desde + sobran)
    const renglon = z.y + z.h * 0.6
    await ir({ x: z.x, y: renglon }, 720 * ritmo)
    tocarCursor(puntero)
    await espera(160)
    if (sobran) {
      marca.style.cssText = `left:${z.x}px;top:${z.y}px;width:${z.w}px;height:${z.h}px;opacity:1`
      marca.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], {
        duration: 300 * ritmo,
        easing: ARRASTRA,
      })
      mover({ x: z.x + z.w, y: renglon }, 300 * ritmo, true)
      await espera(480 * ritmo)
      ver(marca, false)
    }
    const texto = nodo.data
    const antes = cambios.get(nodo)?.antes ?? texto
    for (let n = 0; n <= nuevas.length; n++) {
      const ahora = texto.slice(0, desde) + nuevas.slice(0, n) + texto.slice(desde + sobran)
      nodo.data = ahora
      const letras = document.createRange()
      letras.setStart(nodo, desde)
      letras.setEnd(nodo, ahora === antes ? desde : desde + n)
      cambios.set(nodo, { antes, ahora, letras })
      senalar()
      // Sigue a lo que escribe, al final de la palabra
      const e = zona(palabra, desde + n + cola)
      mover({ x: e.x + e.w + 3, y: e.y + e.h * 0.6 }, 100, true)
      await espera(120 * ritmo)
    }
    await espera(350 * ritmo)
  }
  const devolver = (nodo: Text) => {
    const c = cambios.get(nodo)
    // Si ya no dice lo que él escribió, lo cambió la página
    if (c && nodo.data === c.ahora) nodo.data = c.antes
    cambios.delete(nodo)
    senalar()
  }

  // Lo que dibuja
  /** Traza una línea con el cursor recorriéndola a la par. Los puntos van en la capa; `desde`, donde empieza el dibujo. */
  const trazar = async (trazo: SVGPathElement, puntos: Punto[], ms: number) => {
    trazo.style.strokeDashoffset = '1'
    await ir(puntos[0])
    tocarCursor(puntero)
    const tiempo = { duration: ms, easing: 'ease-in-out' }
    trazo.style.strokeDashoffset = '0'
    trazo.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], tiempo)
    puntero.animate(
      puntos.map((p) => ({ transform: `translateX(${p.x}px)` })),
      tiempo,
    )
    puntero.firstElementChild!.animate(
      puntos.map((p) => ({ transform: `translateY(${p.y}px)` })),
      tiempo,
    )
    mover(puntos.at(-1)!, 0)
    await espera(ms + 100)
  }
  /** Encierra una palabra con lapicero. Devuelve dónde terminó. */
  const rodear = async (nodo: Text, palabra: string) => {
    const rango = document.createRange()
    rango.setStart(nodo, nodo.data.indexOf(palabra))
    rango.setEnd(nodo, nodo.data.indexOf(palabra) + palabra.length)
    const z = dentro(rango.getBoundingClientRect())
    const w = z.w + 20,
      h = z.h + 13,
      x = z.x - 10,
      y = z.y - 6.5
    const puntos = Array.from({ length: 25 }, (_, n) => {
      const g = -0.35 * Math.PI + (n / 24) * 2.15 * Math.PI
      return {
        x: w / 2 + (w / 2 - 2) * Math.cos(g) * (1 - n * 0.0016),
        y: h / 2 + (h / 2 - 2) * Math.sin(g) * (1 - n * 0.004),
      }
    })
    const trazo = aro.firstElementChild as SVGPathElement
    aro.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;opacity:1`
    trazo.setAttribute('d', 'M' + puntos.map((p) => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L'))
    const enCapa = puntos.map((p) => ({ x: x + p.x, y: y + p.y }))
    await trazar(trazo, enCapa, 900)
    return enCapa.at(-1)!
  }
  /** Mueve la foto por su esquina superior derecha, que es la que se queda quieta al agrandarla. */
  const ponerFoto = (p: Punto, tamano: number, giro: number, ms: number, curva = ARRASTRA) => {
    foto.style.transition = `transform ${ms}ms ${curva}, opacity 0.2s`
    foto.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${giro}deg) scale(${tamano})`
  }

  // La tarjeta
  /** Cuelga de su esquina derecha y se balancea hasta quedarse en el último ángulo. */
  const ladear = (grados: number[], ms: number) => {
    tarjeta.style.transformOrigin = '100% 0'
    tarjeta.style.transform = grados.at(-1) ? `rotate(${grados.at(-1)}deg)` : ''
    tarjeta.animate(
      grados.map((g) => ({ transform: `rotate(${g}deg)` })),
      { duration: ms, easing: 'ease-in-out' },
    )
  }
  const golpe = () =>
    tarjeta.animate(
      [0, 5, -2, 1, 0].map((y) => ({ transform: `translateY(${y}px)` })),
      { duration: 300, easing: 'ease-out' },
    )
  const confeti = () => {
    const { offsetWidth: w, offsetHeight: h } = caja
    for (let n = 0; n < 22; n++) {
      const papel = document.createElement('i')
      papel.className = 'papelito'
      papel.style.background = `var(--color-${PAPELITOS[n % PAPELITOS.length]})`
      caja.append(papel)
      const x = w * (0.04 + 0.92 * ((n * 0.618) % 1)),
        alto = h * (0.35 + 0.6 * ((n * 0.367) % 1)),
        gira = (n % 2 ? 1 : -1) * (260 + n * 24)
      papel.animate(
        [
          {
            transform: `translate(${w / 2}px, ${h - 70}px) rotate(0deg)`,
            easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)',
          },
          {
            offset: 0.34,
            transform: `translate(${(x + w / 2) / 2}px, ${h - alto}px) rotate(${gira / 2}deg)`,
            easing: 'cubic-bezier(0.5, 0, 0.9, 0.7)',
          },
          { transform: `translate(${x}px, ${h + 14}px) rotate(${gira}deg)` },
        ],
        { duration: 1900 + (n % 6) * 170 },
      ).onfinish = () => papel.remove()
    }
  }

  const visitas = [
    // Cambia su nombre y se señala
    async () => {
      await entrar('derecha')
      await cambiar(nombre, 'Pro', 'Perro')
      await pasar('techo')
      await dice('¡Guau!', 2300)
      const suNombre = linea('Max AI')
      if (suNombre) {
        const punta = await rodear(suNombre, 'Max AI')
        apartar()
        await pasar('izquierda')
        await dice('¡Ese soy yo!', 2600)
        await ir(punta, 560)
        tocarCursor(puntero)
        ver(aro, false)
        await espera(260)
      }
      await cambiar(nombre, 'Perro', 'Pro', 0.8)
      cambios.clear()
      await salir()
    },
    // Pega su foto, la agranda y le pinta un bigote
    async () => {
      await entrar('izquierda')
      const sitio = { x: caja.offsetWidth - FOTO.w - 20, y: 18 }
      const centro = (t: number) => ({
        x: sitio.x + FOTO.w - (FOTO.w / 2) * t,
        y: sitio.y + (FOTO.h / 2) * t,
      })
      const yo = suCara()
      ponerFoto({ x: yo.x - FOTO.w + FOTO.w * 0.15, y: yo.y - FOTO.h * 0.15 }, 0.3, -20, 0)
      void foto.offsetWidth
      ver(foto, true)
      ponerFoto(sitio, 0.7, 0, 1000)
      mover(centro(0.7), 1000, true)
      await espera(1060)
      foto.classList.add('elegida')
      tocarCursor(puntero)
      await espera(500)
      // La agranda desde una esquina, como se hace en el editor
      await ir({ x: sitio.x + FOTO.w * 0.3, y: sitio.y + FOTO.h * 0.7 }, 460)
      tocarCursor(puntero)
      ponerFoto(sitio, 1, 0, 700)
      mover({ x: sitio.x, y: sitio.y + FOTO.h }, 700, true)
      await espera(900)
      foto.classList.remove('elegida')
      await dice('¿Salí guapo?', 2200)
      const cuadro = dentro(bigote.getBoundingClientRect()),
        trazo = bigote.firstElementChild as SVGPathElement,
        largo = trazo.getTotalLength()
      const puntos = Array.from({ length: 13 }, (_, n) => {
        const p = trazo.getPointAtLength((largo * n) / 12)
        return { x: cuadro.x + ((p.x - 10) * cuadro.w) / 80, y: cuadro.y + ((p.y - 5) * cuadro.h) / 87 }
      })
      ver(bigote, true)
      await trazar(trazo, puntos, 900)
      apartar()
      await pasar('derecha')
      await dice('¡Mucho mejor!', 2400)
      // Se suelta y se cae
      await ir(centro(1), 620)
      tocarCursor(puntero)
      ponerFoto(sitio, 1, 9, 260, SALTA)
      await espera(420)
      ponerFoto({ x: sitio.x - 30, y: caja.offsetHeight + 30 }, 1, -38, 760, 'cubic-bezier(0.5, 0, 0.9, 0.6)')
      await espera(560)
      await dice('¡Uy!', 1300)
      ver(foto, false)
      ver(bigote, false)
      await salir()
    },
    // Se prueba la corona y tumba la tarjeta
    async () => {
      await entrar('izquierda')
      const sitio = { x: casa.x + CORONA.x, y: casa.y + CORONA.y }
      await ir(sitio)
      tocarCursor(puntero)
      ponerCorona(sitio, 0, ARRASTRA, false)
      ver(suya, true)
      ver(original, false)
      await espera(220)
      ponerCorona(cabeza(), 900)
      mover(cabeza(), 900, true)
      await espera(960)
      conCorona = true
      apartar()
      await dice('¿Me queda?', 2600)
      await ir({ x: 9, y: 13 }, 640)
      tocarCursor(puntero)
      ladear([0, -2.5, -1, -2.1, -1.4, -1.7], 1100)
      await espera(450)
      await dice('¡Ups!', 2100)
      tocarCursor(puntero)
      ladear([-1.7, 0.7, -0.3, 0], 620)
      await espera(700)
      await pasar('derecha')
      await espera(1300)
      await ir(cabeza(), 700)
      tocarCursor(puntero)
      await espera(120)
      conCorona = false
      ponerCorona(sitio, 900, ARRASTRA, false)
      mover(sitio, 900, true)
      await espera(960)
      original.style.opacity = ''
      ver(suya, false)
      await salir()
    },
    // Lo pone fácil, lo sella y lo deshace todo
    async () => {
      await entrar('derecha')
      const dificiles = linea('difíciles')
      if (dificiles) {
        await cambiar(dificiles, 'difíciles', 'facilitos')
        await pasar('techo')
        await dice('¡Pan comido!', 2300)
      }
      await cambiar(estado, 'pronto', 'prontito')
      await pasar('izquierda')
      await dice('¡Ya casi!', 2000)
      const p = { x: caja.offsetWidth - SELLO - 14, y: 14 }
      await ir({ x: p.x + SELLO / 2, y: p.y + SELLO / 2 })
      sello.style.transform = `translate(${p.x}px, ${p.y}px)`
      ver(sello, true)
      sello.firstElementChild!.animate(
        [
          { transform: 'scale(2.6) rotate(-30deg)', opacity: 0 },
          { transform: 'scale(1) rotate(-12deg)', opacity: 1 },
        ],
        { duration: 240, easing: 'ease-in' },
      )
      await espera(230)
      tocarCursor(puntero)
      golpe()
      await espera(420)
      apartar()
      await dice('¡Aprobado!', 2300)
      await pasar('derecha')
      void dice('Ctrl + Z', 1900)
      await espera(600)
      ver(sello, false)
      await espera(450)
      devolver(estado)
      await espera(450)
      if (dificiles) devolver(dificiles)
      await espera(700)
      await salir()
    },
    // Se asoma en grande
    async () => {
      await asomar('derecha')
      await espera(900)
      await esconder()
      ver(max, false)
      await espera(650)
      const { offsetWidth: w, offsetHeight: h } = caja
      const poner = (fuera: boolean, ms: number, curva: string) => {
        gigante.style.transition = `transform ${ms}ms ${curva}`
        gigante.style.transform = `translate(${(w - GRANDE) / 2}px, ${fuera ? h + 12 : h - GRANDE * 0.74}px)`
      }
      const decir = async (texto: string, ms: number) => {
        globo.textContent = texto
        hablar((w - globo.offsetWidth) / 2, h - GRANDE * 0.74 - globo.offsetHeight - 6)
        reir(gigante)
        await espera(ms)
      }
      globo.classList.add('grande')
      poner(true, 0, 'linear')
      void gigante.offsetWidth
      ver(gigante, true)
      caja.classList.add('manda')
      poner(false, 520, SALTA)
      gesto(gigante)
      await espera(280)
      golpe()
      await decir('¡Buu!', 2100)
      confeti()
      golpe()
      await decir('¡Ya vengo!', 3000)
      callar()
      caja.classList.remove('manda')
      poner(true, 420, SE_ESCONDE)
      await espera(500)
      ver(gigante, false)
      globo.classList.remove('grande')
    },
  ]
  /** Se cerró la ventana: lo que estuviera a medias vuelve a su sitio. */
  const cortar = () => {
    clearTimeout(reloj)
    for (const nodo of [...cambios.keys()]) devolver(nodo)
    if ('highlights' in CSS) CSS.highlights.delete('travesura')
    original.style.opacity = tarjeta.style.transform = tarjeta.style.transformOrigin = ''
  }
  return { visitas, espera, cortar }
}
