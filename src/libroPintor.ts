// Dibuja el libro en un solo lienzo. La tarjeta gráfica calcula la hoja que se dobla punto por punto, así que pasar la página,
// acercar o mover cuesta lo mismo: un solo dibujo por cuadro, y ninguno con el libro quieto.
// Sin WebGL 2, o si lo haría el procesador, queda una versión sencilla en 2D.
import type { Doblez } from './libroModelo'

/** Imagen de una página lista para dibujarse; `esc` son sus píxeles por punto del PDF. */
export type Lamina = {
  w: number
  h: number
  esc: number
  /** De 0 a 1, mientras aparece. */
  alfa: number
  textura?: WebGLTexture
  foto?: ImageBitmap
}
/** Una cara con su imagen: `m` lleva un punto de la cara a la imagen (escala y desplazamiento) y `z` es la parte que se ve. */
export type Plano = { lamina: Lamina; m: number[]; z: number[] } | 'blanco' | undefined
export type Escena = {
  /** Medida de una cara, y dónde cae en el lienzo el extremo de arriba del lomo. */
  w: number
  h: number
  x: number
  y: number
  zoom: number
  izq: Plano
  der: Plano
  /** Grosor de las hojas que quedan a cada lado. */
  cantos: [number, number]
  /** Una sola cara a la vista: la hoja se va y por detrás se le transparenta la tinta. */
  una: boolean
  giro?: Doblez & { lado: 1 | -1; frente: Plano; dorso: Plano; opaca: number }
}
export type Pintor = {
  lamina: (foto: ImageBitmap, esc: number) => Lamina
  borrar: (l: Lamina) => void
  pintar: (e: Escena) => void
  cerrar: () => void
}

const VERTICES = `#version 300 es
in vec2 p; out vec2 q;
uniform vec4 caja; uniform vec3 origen; uniform vec2 lienzo;
void main() {
  q = mix(caja.xy, caja.zw, p);
  vec2 s = (origen.xy + q * origen.z) / lienzo;
  gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., 0., 1.);
}`

const PIXELES = `#version 300 es
precision highp float;
const float PI = 3.14159265;
uniform vec3 origen;
uniform vec2 cara, cantos;
// La hoja que gira: lado (1 derecha, -1 izquierda, 0 ninguna), radio, fuerza de la sombra y opacidad
uniform vec4 giro, eje;
uniform bool una;
// En este orden: izquierda, derecha, frente y dorso de la hoja. hay: 0 nada, 1 papel, hasta 2 con su imagen
uniform vec4 mapa[4], zona[4];
uniform float hay[4];
uniform sampler2D t0, t1, t2, t3;
in vec2 q; out vec4 sale;

float caja(vec2 p, vec2 a, vec2 b) {
  vec2 d = max(a - p, p - b);
  return length(max(d, 0.)) + min(max(d.x, d.y), 0.);
}
float cubre(float d) { return clamp(.5 - d * origen.z, 0., 1.); }
vec3 imagen(sampler2D t, int k, vec2 p) {
  vec2 uv = p * mapa[k].xy + mapa[k].zw, dentro = step(zona[k].xy, uv) * step(uv, zona[k].zw);
  vec2 medio = .5 / vec2(textureSize(t, 0));
  vec3 c = textureLod(t, clamp(uv, zona[k].xy + medio, zona[k].zw - medio), 0.).rgb;
  return mix(vec3(1.), c, dentro.x * dentro.y * clamp(hay[k] - 1., 0., 1.));
}
// La hoja se hunde hacia el lomo
float lomo(float u) {
  float f = u / cara.x;
  return 1. - (una ? .35 : 1.) * (.14 * exp(-f * 26.) + .05 * exp(-f * 8.));
}
void encima(inout vec4 c, vec3 color, float a) { c = vec4(color, 1.) * a + c * (1. - a); }

void main() {
  bool izquierda = q.x < 0.;
  float u = abs(q.x), canto = izquierda ? cantos.x : cantos.y;
  float d = 1e4;
  if (hay[0] > 0.) d = min(d, caja(q, vec2(-cara.x - cantos.x, 0.), vec2(0., cara.y)));
  if (hay[1] > 0.) d = min(d, caja(q, vec2(0.), vec2(cara.x + cantos.y, cara.y)));

  // La hoja que gira, vista con el lomo en 0 y su borde libre hacia la derecha
  float lado = giro.x, r = giro.y, a = 0., sombra = 0., bajo = 0., alto = 0., curva = 0.;
  vec2 pb, pa;
  if (lado != 0.) {
    vec2 v = vec2(q.x * lado, q.y);
    a = dot(v - eje.xy, eje.zw);
    float arco = asin(clamp(a / r, 0., 1.)), filo = clamp((r - a) * origen.z + .5, 0., 1.);
    // Lo que sigue sobre la mesa o empieza a subir, y lo que ya se dobló por encima
    float sb = a <= 0. ? a : r * arco;
    curva = a <= 0. ? PI : PI - arco;
    float sa = a <= 0. ? PI * r - a : r * curva;
    pb = v + (sb - a) * eje.zw;
    pa = v + (sa - a) * eje.zw;
    float db = caja(pb, vec2(-9., 0.), cara), da = caja(pa, vec2(-9., 0.), cara);
    bajo = cubre(db) * filo * step(0., pb.x);
    alto = cubre(da) * filo * step(0., pa.x) * giro.w;
    float lejos = length(vec2(max(caja(pa, vec2(0.), cara), 0.), max(a - r, 0.)));
    sombra = giro.z * .4 * exp(-lejos / (r * .8 + cara.x * .012)) * giro.w;
    if (a < r) d = min(d, min(pb.x < 0. ? 1e4 : db, mix(1e4, da, step(.5, giro.w))));
  }

  float fuera = max(d, 0.) / cara.y, suelo = .15 * exp(-fuera * 90.) + .085 * exp(-fuera * 21.);
  vec4 c = vec4(0., 0., 0., d > 9e3 ? 0. : suelo);
  float papel = izquierda ? hay[0] : hay[1];
  if (papel > 0.) {
    if (canto > 0. && u > cara.x) {
      float e = (u - cara.x) / canto;
      encima(c, vec3(.96 - .1 * e - .05 * sin(u * origen.z * 2.1)), cubre(caja(vec2(u, q.y), vec2(0., e * 2.), vec2(cara.x + canto, cara.y - e))));
    }
    vec3 k = izquierda ? imagen(t0, 0, vec2(cara.x + q.x, q.y)) : imagen(t1, 1, q);
    encima(c, k * lomo(u), cubre(caja(vec2(u, q.y), vec2(-9., 0.), cara)));
  }
  if (lado != 0.) {
    // Sobre la mesa la sombra se pierde enseguida
    sombra *= exp(-fuera * 24.);
    c = vec4(c.rgb * (1. - sombra), c.a + (1. - c.a) * sombra);
    if (bajo > 0.) {
      vec3 k = imagen(t2, 2, vec2(lado > 0. ? pb.x : cara.x - pb.x, pb.y)) * lomo(pb.x);
      float sube = a <= 0. ? 1. : cos(PI - curva);
      encima(c, k * mix(.74, 1., sube) * (1. - sombra * .85), bajo);
    }
    if (alto > 0.) {
      vec3 k = una
        ? mix(vec3(.985), imagen(t2, 2, pa), .09)
        : imagen(t3, 3, vec2(lado > 0. ? cara.x - pa.x : pa.x, pa.y));
      float cae = -cos(curva), brillo = giro.z * .05 * smoothstep(.35, .8, cae) * (1. - smoothstep(.8, 1., cae));
      // Del doblez hacia afuera la luz vuelve de a poco
      float resto = a < 0. ? 1. - giro.z * .1 * exp(a / (r * .9)) : 1. - giro.z * .1;
      encima(c, min(k * lomo(pa.x) * mix(.8, 1., smoothstep(0., 1., cae)) * resto + brillo, 1.), alto);
    }
  }
  sale = c;
}`

const NADA = [0, 0, 0, 0]

export function crearPintor(lienzo: HTMLCanvasElement): Pintor {
  const gl = lienzo.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true,
  })
  return (gl && conGrafica(gl)) || sencillo(lienzo)
}

function conGrafica(gl: WebGL2RenderingContext): Pintor | undefined {
  const programa = gl.createProgram()
  for (const [tipo, fuente] of [
    [gl.VERTEX_SHADER, VERTICES],
    [gl.FRAGMENT_SHADER, PIXELES],
  ] as const) {
    const s = gl.createShader(tipo)!
    gl.shaderSource(s, fuente)
    gl.compileShader(s)
    gl.attachShader(programa, s)
  }
  gl.linkProgram(programa)
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return
  gl.useProgram(programa)
  const u = (nombre: string) => gl.getUniformLocation(programa, nombre)
  const uCaja = u('caja'),
    uOrigen = u('origen'),
    uLienzo = u('lienzo'),
    uCara = u('cara'),
    uCantos = u('cantos'),
    uGiro = u('giro'),
    uEje = u('eje'),
    uUna = u('una'),
    uMapa = u('mapa'),
    uZona = u('zona'),
    uHay = u('hay')
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(programa, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  for (let n = 0; n < 4; n++) gl.uniform1i(u('t' + n), n)
  const nueva = () => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [clave, valor] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, clave, valor)
    return t
  }
  const papel = nueva()
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  )
  const mapas = new Float32Array(16),
    zonas = new Float32Array(16),
    hay = new Float32Array(4)
  return {
    lamina(foto, esc) {
      const textura = nueva(),
        { width: w, height: h } = foto
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, foto)
      foto.close()
      return { w, h, esc, alfa: 0, textura }
    },
    borrar: (l) => gl.deleteTexture(l.textura ?? null),
    pintar(e) {
      const { width, height } = gl.canvas,
        g = e.giro
      gl.viewport(0, 0, width, height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      ;[e.izq, e.der, g?.frente, g?.dorso].forEach((plano, n) => {
        const con = typeof plano === 'object' ? plano : undefined
        gl.activeTexture(gl.TEXTURE0 + n)
        gl.bindTexture(gl.TEXTURE_2D, con?.lamina.textura ?? papel)
        mapas.set(con?.m ?? NADA, n * 4)
        zonas.set(con?.z ?? NADA, n * 4)
        hay[n] = con ? 1 + con.lamina.alfa : plano ? 1 : 0
      })
      gl.uniform4fv(uMapa, mapas)
      gl.uniform4fv(uZona, zonas)
      gl.uniform1fv(uHay, hay)
      // Solo se dibuja la parte del lienzo donde puede haber libro o sombra
      const aire = e.h * 0.16
      gl.uniform4f(uCaja, -e.w - aire, -aire, e.w + aire, e.h + aire)
      gl.uniform3f(uOrigen, e.x, e.y, e.zoom)
      gl.uniform2f(uLienzo, width, height)
      gl.uniform2f(uCara, e.w, e.h)
      gl.uniform2f(uCantos, ...e.cantos)
      gl.uniform1i(uUna, e.una ? 1 : 0)
      if (g) {
        gl.uniform4f(uGiro, g.lado, g.r, Math.min(1, g.r / (e.w * 0.035)), g.opaca)
        gl.uniform4f(uEje, g.ax, g.ay, g.nx, g.ny)
      } else gl.uniform4f(uGiro, 0, 1, 0, 1)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    cerrar: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}

/** La hoja gira como una tapa, sin curvarse: se entiende igual y lo mueve cualquier equipo. */
function sencillo(lienzo: HTMLCanvasElement): Pintor {
  const c = lienzo.getContext('2d')!
  function cara(plano: Plano, e: Escena, x: number, ancho: number, oscuro: number, haciaLomo: number) {
    if (!plano || ancho < 0.5) return
    c.fillStyle = '#fff'
    c.fillRect(x, 0, ancho, e.h)
    if (typeof plano === 'object' && plano.lamina.foto) {
      const { lamina: l, m, z } = plano,
        k = ancho / e.w,
        x0 = (z[0] - m[2]) / m[0],
        y0 = (z[1] - m[3]) / m[1]
      c.globalAlpha = l.alfa
      c.drawImage(
        l.foto!,
        z[0] * l.w,
        z[1] * l.h,
        (z[2] - z[0]) * l.w,
        (z[3] - z[1]) * l.h,
        x + x0 * k,
        y0,
        ((z[2] - z[0]) / m[0]) * k,
        (z[3] - z[1]) / m[1],
      )
      c.globalAlpha = 1
    }
    const luz = c.createLinearGradient(haciaLomo > 0 ? x : x + ancho, 0, haciaLomo > 0 ? x + ancho : x, 0)
    luz.addColorStop(0, `rgb(0 0 0 / ${Math.min(0.6, oscuro + 0.14)})`)
    luz.addColorStop(0.12, `rgb(0 0 0 / ${oscuro})`)
    luz.addColorStop(1, `rgb(0 0 0 / ${oscuro * 0.6})`)
    c.fillStyle = luz
    c.fillRect(x, 0, ancho, e.h)
  }
  return {
    lamina: (foto, esc) => ({ w: foto.width, h: foto.height, esc, alfa: 0, foto }),
    borrar: (l) => l.foto?.close(),
    pintar(e) {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, lienzo.width, lienzo.height)
      c.setTransform(e.zoom, 0, 0, e.zoom, e.x, e.y)
      const de = e.izq ? -e.w : 0,
        a = e.der ? e.w : 0
      if (a > de) {
        c.shadowColor = 'rgb(0 0 0 / 0.25)'
        c.shadowBlur = e.h * 0.03 * e.zoom
        c.fillStyle = '#fff'
        c.fillRect(de, 0, a - de, e.h)
        c.shadowColor = 'transparent'
      }
      cara(e.izq, e, -e.w, e.w, 0, -1)
      cara(e.der, e, 0, e.w, 0, 1)
      const g = e.giro
      if (!g) return
      const avance = (e.w - g.x) / (2 * e.w),
        ancho = e.w * Math.abs(Math.cos(avance * Math.PI)),
        pasada = avance > 0.5,
        oscuro = 0.3 * Math.sin(avance * Math.PI),
        derecha = g.lado > 0 !== pasada
      c.globalAlpha = 1
      if (e.una && pasada) c.globalAlpha = g.opaca
      cara(
        pasada ? (e.una ? 'blanco' : g.dorso) : g.frente,
        e,
        derecha ? 0 : -ancho,
        ancho,
        oscuro,
        derecha ? 1 : -1,
      )
      c.globalAlpha = 1
    },
    cerrar() {},
  }
}
