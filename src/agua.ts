// Agua del panel de Max AI. Las ondas se calculan en una cuadrícula pequeña (una celda cada 4 px) y la tarjeta gráfica pinta la
// superficie: luces, reflejos y lo que se ve por debajo (el nombre y el reflejo de Max), torcido por las ondas.
// Si el equipo no tiene WebGL 2 o lo haría con el procesador, crearAgua devuelve null y se queda el fondo de degradados.
const CELDA = 4
/** Pasos de la simulación por segundo: fijan la velocidad de las ondas sea cual sea la pantalla. Más rápido cansa la vista. */
const PASO = 1000 / 54
/** Sin nadie moviendo el agua, se calma y deja de pintar pasado este tiempo; antes si hay algo que leer encima. */
const REPOSO = 120000
const REPOSO_LEYENDO = 12000

const VERTICES = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`

const PIXELES = `#version 300 es
precision highp float;
uniform vec2 tam, centro, franja;
uniform vec3 raton, fondo, calida, fria, clara;
// viva (0 a 1): cuánto se nota la red de luz. Baja, queda un fondo profundo que no compite con lo que se lee
uniform float t, luz, nace, viva;
// Cada documento que gira tiñe el agua: dónde (px), con qué fuerza y hasta dónde llega
uniform vec4 luces[3];
uniform vec3 tintes[3];
uniform sampler2D ondas, dibujo;
in vec2 uv; out vec4 color;

vec2 azar(vec2 c) {
  vec3 q = fract(vec3(c.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
// Red de luz del fondo de una piscina: brilla donde se juntan las celdas
float red(vec2 p, float v) {
  vec2 c = floor(p), f = p - c; float cerca = 8.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), r = azar(c + o);
    r = o + .5 + .42 * vec2(sin(v + 6.283 * r.x), cos(v * .9 + 6.283 * r.y)) - f;
    cerca = min(cerca, dot(r, r));
  }
  return cerca;
}
vec4 debajo(vec2 px) { return texture(dibujo, px / tam); }

void main() {
  vec2 px = uv * tam, g = texture(ondas, uv).xy;
  // Marea lenta: el agua nunca está del todo plana
  vec2 marea = vec2(sin(px.y * .021 + t * .55) + sin(px.x * .017 - t * .4), cos(px.x * .019 + t * .5) + sin(px.y * .026 - t * .45));
  vec2 dobla = 13. * tanh(g * 2.6), q = px + dobla * 1.7 + marea * 7.;
  vec2 c1 = tam * vec2(.16 + .1 * sin(t * .21), .3 + .07 * cos(t * .17)), c2 = tam * vec2(.92 + .08 * cos(t * .19), .76 + .08 * sin(t * .23));
  float r = tam.x, a = exp(-dot(q - c1, q - c1) / (r * r * .3)), b = exp(-dot(q - c2, q - c2) / (r * r * .42));
  float m = raton.z * exp(-dot(q - raton.xy, q - raton.xy) / 7200.);
  // La luz se abre desde donde cae la primera gota
  float abre = smoothstep(0., 170., luz * (length(tam) + 170.) - distance(px, centro));
  // Estirada a lo ancho y rizada, para que parezca agua y no un panal
  vec2 z = (q + 11. * vec2(sin(q.y * .047 + t * .6), sin(q.x * .039 - t * .5))) / vec2(1.55, 1.);
  float brillo = min(red(z / 54., t * .55), red(z / 37. + 7.3, -t * .45) * 1.35);
  brillo = min(brillo * brillo * 1.25, 1.3);
  vec3 tono = calida * a + fria * b + mix(calida, fria, clamp(px.x / tam.x * .6 + px.y / tam.y * .5, 0., 1.)) * m * .55;
  vec3 c = fondo + (tono * (mix(.4, .56, viva) + .85 * viva * brillo) + clara * brillo * (.015 * viva + .16 * m)) * abre;
  // Se ve a lo ancho y se parte con las ondas, como la luz de un cartel sobre un charco
  vec3 tinte = vec3(0.); float cubre = 0.;
  for (int i = 0; i < 3; i++) {
    vec2 v = (q + dobla * 1.6 - luces[i].xy) * vec2(1., 1.5);
    float f = luces[i].z * exp(-dot(v, v) / luces[i].w);
    tinte += tintes[i] * f; cubre += f;
  }
  // Aparta el color de la escena para que el suyo salga limpio
  c = c * (1. - .62 * min(cubre, 1.) * abre) + tinte * (.34 + 1.05 * brillo) * abre;
  // Caras de cada onda: una mira a la luz y la otra queda en sombra
  float cara = tanh(dot(g, vec2(-.55, -.83)) * 2.4);
  c += (tono * 1.1 + clara * .09) * (cara > 0. ? cara : cara * .5) * abre;
  // Lo que está bajo el agua se dobla con ella, con un filo de color en los bordes
  float enReflejo = step(franja.x, px.y) * step(px.y, franja.y);
  // Las letras apenas ceden, para que siempre se lean; el reflejo sí ondula
  vec2 d = dobla * mix(.22, 1., enReflejo) + (1. - nace) * (1. - nace) * 30. * vec2(sin(px.y * .11 + t * 3.), cos(px.x * .07 + t * 2.4));
  d.x += enReflejo * sin(px.y * .3 + t * 1.5) * (.5 + (px.y - franja.x) * .05);
  vec4 s = debajo(px + d); s.r = debajo(px + d * .93).r; s.b = debajo(px + d * 1.07).b;
  // Un destello recorre las letras de vez en cuando
  float k = (px.x + px.y * .3 - mod(t * 120., tam.x * 3.4)) / 24.;
  s.rgb += clara * s.a * exp(-k * k) * .55 * viva;
  s *= nace;
  c = c * (1. - s.a) + s.rgb;
  vec3 n = normalize(vec3(-g * 5. - marea * .035, 1.));
  c += clara * pow(max(dot(n, normalize(vec3(-.42, -.62, 1.))), 0.), 60.) * .55 * viva * abre;
  color = vec4(c, 1.);
}`

export type Agua = ReturnType<typeof crearAgua> & object

/**
 * @param lienzo Donde se pinta; ocupa todo el panel
 * @param luces Lo que tiñe el agua, de a cuatro números: x, y, fuerza y alcance. Se lee en cada cuadro
 * @param dibujar Pinta lo que va bajo el agua y devuelve entre qué alturas (px) está el reflejo, que siempre ondula
 * @param cadaCuadro Se llama tras mover el agua, para que lo que flota la siga. Devuelve si es buen momento para quedarse quieto
 * @param alCambiar El equipo perdió la tarjeta gráfica (false) o la recuperó (true): sin ella no hay agua que mostrar
 */
export function crearAgua(
  lienzo: HTMLCanvasElement,
  tonos: { fondo: string; calida: string; fria: string; clara: string } & Record<`tintes[${number}]`, string>,
  luces: Float32Array,
  dibujar: (c: CanvasRenderingContext2D, ancho: number, alto: number) => [number, number],
  cadaCuadro: (ms: number, dt: number) => boolean,
  alCambiar: (hay: boolean) => void,
) {
  const gl = lienzo.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  })
  const tarjeta = gl?.getExtension('WEBGL_debug_renderer_info')
  if (
    !gl ||
    (tarjeta && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(tarjeta.UNMASKED_RENDERER_WEBGL)))
  )
    return null
  const papel = document.createElement('canvas')
  const pincel = papel.getContext('2d', { willReadFrequently: true })!
  let [uTam, uCentro, uFranja, uRaton, uT, uLuz, uNace, uLuces, uViva]: (WebGLUniformLocation | null)[] = []
  /** Lo que vive en la tarjeta gráfica. Si se reinicia, hay que volver a crearlo. */
  const preparar = () => {
    const programa = gl.createProgram()
    for (const [tipo, texto] of [
      [gl.VERTEX_SHADER, VERTICES],
      [gl.FRAGMENT_SHADER, PIXELES],
    ] as const) {
      const s = gl.createShader(tipo)!
      gl.shaderSource(s, texto)
      gl.compileShader(s)
      gl.attachShader(programa, s)
    }
    gl.linkProgram(programa)
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return false
    gl.useProgram(programa)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(programa, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const u = (nombre: string) => gl.getUniformLocation(programa, nombre)
    ;[uTam, uCentro, uFranja, uRaton, uT, uLuz, uNace, uLuces, uViva] = [
      'tam',
      'centro',
      'franja',
      'raton',
      't',
      'luz',
      'nace',
      'luces',
      'viva',
    ].map(u)
    const textura = (unidad: number) => {
      gl.activeTexture(gl.TEXTURE0 + unidad)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, e, gl.CLAMP_TO_EDGE)
      for (const e of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, e, gl.LINEAR)
    }
    textura(0)
    textura(1)
    gl.uniform1i(u('ondas'), 0)
    gl.uniform1i(u('dibujo'), 1)
    pincel.setTransform(1, 0, 0, 1, 0, 0)
    papel.width = papel.height = 1
    for (const [nombre, tono] of Object.entries(tonos)) {
      pincel.fillStyle = tono
      pincel.fillRect(0, 0, 1, 1)
      const [r, g, b] = pincel.getImageData(0, 0, 1, 1).data
      gl.uniform3f(u(nombre), r / 255, g / 255, b / 255)
    }
    return true
  }
  if (!preparar()) return null

  let ancho = 0
  let alto = 0
  let nx = 0
  let ny = 0
  let altura = new Float32Array()
  let ritmo = new Float32Array()
  let pendiente = new Float32Array()
  const plena = Math.min(devicePixelRatio || 1, 2)
  let escala = plena
  let cuadro = 0
  let antes = 0
  let resto = 0
  let reloj = 0
  let inicio = 0
  let ultimoToque = 0
  let proximaGota = 0
  let lentos = 0
  /** Desde cuándo va holgado y cuánto hay que esperar así para devolverle nitidez (ms) */
  let holgado = 0
  let espera = 6000
  /** El equipo no llegaba: descansa con su última imagen hasta `vuelve`. Si vuelve a pasar enseguida, descansa el doble */
  let cansada = false
  let vuelve = 0
  let descanso = 2000
  let perdida = false
  let reposo = REPOSO
  /** Agua serena: sin gotas sueltas ni estela del mouse. `viva` va hacia `meta` poco a poco. */
  let serena = false
  let viva = 1
  let meta = 1
  let centro: [number, number] = [0, 0]
  // La luz (lx, ly) va detrás del mouse, sin prisa
  const raton = { x: 0, y: 0, lx: 0, ly: 0, fuerza: 0, meta: 0 }

  const pintarDebajo = () => {
    papel.width = Math.round(ancho * escala)
    papel.height = Math.round(alto * escala)
    pincel.setTransform(escala, 0, 0, escala, 0, 0)
    const [desde, hasta] = dibujar(pincel, ancho, alto)
    gl.uniform2f(uFranja, desde, hasta)
    gl.activeTexture(gl.TEXTURE1)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, papel)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }
  const medir = () => {
    const w = lienzo.clientWidth
    const h = lienzo.clientHeight
    if (!w || !h || perdida) return
    if (w !== ancho || h !== alto) {
      ancho = w
      alto = h
      nx = Math.ceil(w / CELDA) + 1
      ny = Math.ceil(h / CELDA) + 1
      altura = new Float32Array(nx * ny)
      ritmo = new Float32Array(nx * ny)
      pendiente = new Float32Array(nx * ny * 2)
    }
    lienzo.width = Math.round(w * escala)
    lienzo.height = Math.round(h * escala)
    gl.viewport(0, 0, lienzo.width, lienzo.height)
    gl.uniform2f(uTam, w, h)
    pintarDebajo()
    // Al medir se borra lo pintado: si estaba en reposo, hay que volver a pintarlo
    despertar(true)
  }

  /** Hunde el agua en un punto (px); `radio` en px. */
  const gota = (x: number, y: number, fuerza: number, radio: number) => {
    const cx = x / CELDA
    const cy = y / CELDA
    const r = radio / CELDA
    const lejos = Math.ceil(r * 2.4)
    for (let j = Math.max(1, Math.floor(cy) - lejos); j <= Math.min(ny - 2, cy + lejos); j++)
      for (let i = Math.max(1, Math.floor(cx) - lejos); i <= Math.min(nx - 2, cx + lejos); i++) {
        const d = ((i - cx) ** 2 + (j - cy) ** 2) / (r * r)
        altura[j * nx + i] -= fuerza * (1 - d) * Math.exp(-d)
      }
  }
  const avanzar = () => {
    for (let j = 1; j < ny - 1; j++)
      for (let i = j * nx + 1, fin = i + nx - 2; i < fin; i++)
        ritmo[i] =
          (ritmo[i] +
            (altura[i - 1] + altura[i + 1] + altura[i - nx] + altura[i + nx] - 4 * altura[i]) * 0.24) *
          0.978
    for (let i = nx; i < altura.length - nx; i++) altura[i] = (altura[i] + ritmo[i]) * 0.999
    // En los bordes la onda rebota, como en una piscina
    for (let i = 0, f = nx * (ny - 1); i < nx; i++) {
      altura[i] = altura[i + nx]
      altura[f + i] = altura[f + i - nx]
    }
    for (let j = 0; j < ny; j++) {
      altura[j * nx] = altura[j * nx + 1]
      altura[j * nx + nx - 1] = altura[j * nx + nx - 2]
    }
  }

  const pintar = (ms: number) => {
    cuadro = requestAnimationFrame(pintar)
    const quieta = ms - ultimoToque
    // Sin mouse, o serena, basta la mitad de cuadros
    const lento = quieta > 2500 || (serena && meta < 0.5)
    if (ms - antes < (lento ? 30 : 11)) return
    const dt = Math.min(ms - antes, 60)
    // Si el equipo no llega, se baja la nitidez dos veces; si aun así no llega, el agua descansa un rato.
    // A 30 cuadros por segundo sí llega: es lo que da el navegador cuando ahorra batería
    if (ms - antes > (lento ? 55 : 40)) lentos++
    else if (lentos > 0) lentos -= 0.25
    antes = ms
    if (lentos > 14 && !cansada) {
      lentos = 0
      if (escala <= 0.6) {
        cansada = true
        descanso = ms - vuelve > 30000 ? 4000 : Math.min(REPOSO, descanso * 2)
        vuelve = ms + descanso
      } else {
        escala = Math.max(0.6, escala * 0.7)
        medir()
      }
    }
    // Fue algo pasajero: recupera la nitidez de a poco. Si no la aguanta, la próxima vez espera el doble
    if (lentos > 0 || cansada || escala >= plena) holgado = ms
    else if (ms - holgado > espera) {
      holgado = ms
      espera *= 2
      escala = Math.min(plena, escala / 0.7)
      medir()
    }
    viva += (meta - viva) * (1 - Math.exp(-dt / 600))
    reloj += (dt / 1000) * (0.4 + 0.6 * viva)
    if (!serena && ms > proximaGota && quieta > 1600) {
      gota(
        ancho * (0.12 + Math.random() * 0.76),
        alto * (0.08 + Math.random() * 0.8),
        0.4 + Math.random() * 0.3,
        16,
      )
      proximaGota = ms + 1700 + Math.random() * 1600
    }
    for (resto += dt; resto >= PASO; resto -= PASO) avanzar()
    for (let j = 1; j < ny - 1; j++)
      for (let i = j * nx + 1, fin = i + nx - 2; i < fin; i++) {
        pendiente[i * 2] = altura[i + 1] - altura[i - 1]
        pendiente[i * 2 + 1] = altura[i + nx] - altura[i - nx]
      }
    raton.fuerza += (raton.meta - raton.fuerza) * (1 - Math.exp(-dt / 420))
    const sigue = 1 - Math.exp(-dt / 380)
    raton.lx += (raton.x - raton.lx) * sigue
    raton.ly += (raton.y - raton.ly) * sigue
    gl.activeTexture(gl.TEXTURE0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, nx, ny, 0, gl.RG, gl.FLOAT, pendiente)
    const vida = ms - inicio
    gl.uniform1f(uT, reloj)
    gl.uniform1f(uViva, viva)
    gl.uniform1f(uLuz, 1 - (1 - Math.min(1, vida / 1900)) ** 3)
    gl.uniform1f(uNace, Math.min(1, Math.max(0, (vida - 450) / 1300)) ** 0.7)
    gl.uniform2f(uCentro, ...centro)
    gl.uniform3f(uRaton, raton.lx, raton.ly, raton.fuerza)
    gl.uniform4fv(uLuces, luces)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (cadaCuadro(ms, dt) && (quieta > reposo || (cansada && vida > 1900))) dormir()
  }
  /** Vuelve a moverla y dice si pudo. Con `repinta` solo renueva la imagen: si estaba quieta, sigue quieta. */
  const despertar = (repinta = false) => {
    const ahora = performance.now()
    if (!lienzo.clientWidth || perdida) return false
    if (cansada && !cuadro) {
      if (ahora >= vuelve) cansada = false
      else if (!repinta) return false
    }
    if (!repinta) ultimoToque = ahora
    if (!cuadro) {
      antes = holgado = ahora
      cuadro = requestAnimationFrame(pintar)
    }
    return true
  }
  const dormir = () => {
    cancelAnimationFrame(cuadro)
    cuadro = 0
  }
  lienzo.addEventListener('webglcontextlost', (e) => {
    // Así el navegador la devuelve cuando la tarjeta vuelve a estar lista
    e.preventDefault()
    perdida = true
    dormir()
    alCambiar(false)
  })
  lienzo.addEventListener('webglcontextrestored', () => {
    if (!preparar()) return
    perdida = false
    alCambiar(true)
    medir()
  })

  return {
    medir,
    dormir,
    /** Empieza de cero: cae una gota en ese punto y con ella se enciende la escena. */
    abrir(x: number, y: number) {
      cansada = false
      lentos = 0
      medir()
      altura.fill(0)
      ritmo.fill(0)
      centro = [x, y]
      inicio = performance.now()
      proximaGota = inicio + 3200
      raton.meta = raton.fuerza = 0
      viva = meta
      gota(x, y, serena ? 1.1 : 2.6, 26)
      despertar()
    },
    gota(x: number, y: number, fuerza = 0.9, radio = 22) {
      if (despertar()) gota(x, y, fuerza, radio)
    },
    /** Una caricia al agua que no la despierta: la que deja un documento al pasar. */
    rozar: gota,
    /** El mouse roza el agua: una estela ancha y tenue, casi igual de suave aunque vaya rápido. */
    mover(x: number, y: number) {
      if (!despertar() || serena) return
      const nuevo = !raton.meta
      const dx = nuevo ? 0 : x - raton.x
      const dy = nuevo ? 0 : y - raton.y
      const largo = Math.hypot(dx, dy)
      const pasos = Math.min(12, Math.ceil(largo / 14))
      for (let i = 1; i <= pasos; i++)
        gota(raton.x + (dx * i) / pasos, raton.y + (dy * i) / pasos, Math.min(0.05, 0.02 + largo * 0.001), 20)
      raton.x = x
      raton.y = y
      if (nuevo && raton.fuerza < 0.05) [raton.lx, raton.ly] = [x, y]
      raton.meta = 0.5
    },
    salir() {
      raton.meta = 0
    },
    /** Fondo sereno para trabajar encima: 0 es casi quieto y 1, el agua de siempre. */
    serenar(cuanto: number) {
      serena = true
      meta = cuanto
      despertar()
    },
    /** Con algo que leer encima se aquieta antes; al quitarlo, vuelve a moverse. */
    calmar(si: boolean) {
      reposo = si ? REPOSO_LEYENDO : REPOSO
      if (!si) despertar()
    },
    /** Hacia dónde empuja el agua en un punto. */
    empuje(x: number, y: number): [number, number] {
      const i = Math.min(nx - 1, Math.max(0, Math.round(x / CELDA)))
      const j = Math.min(ny - 1, Math.max(0, Math.round(y / CELDA)))
      return [pendiente[(j * nx + i) * 2] || 0, pendiente[(j * nx + i) * 2 + 1] || 0]
    },
  }
}
