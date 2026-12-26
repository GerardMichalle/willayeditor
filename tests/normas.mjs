// Reglas de IEEE y Vancouver: cómo sale cada cita y cada referencia con números.
// No necesita el editor abierto: node tests/normas.mjs
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents:
      "export { fuente } from './fuentes'; export { contextoDe, aTexto } from './apa'; export * from './normas'; export { direcciones } from './direcciones'",
    resolveDir: 'src/escribir',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const { fuente, contextoDe, referenciaEn, citaDe, traeNumero, vaEnLista, direcciones } = m

/** Con las cursivas entre asteriscos, para comprobarlas también. */
const ver = (x) =>
  x
    .map((t) => (t.i ? `*${t.t}*` : t.t))
    .join('')
    .replace(/\u00a0/g, ' ')
const p = (apellidos, nombres = '') => ({ apellidos, nombres })
const g = (grupo, sigla = '') => ({ grupo, sigla })
let n = 0
const fallas = []
const igual = (a, b) => {
  n++
  if (a !== b) fallas.push(`  salió:    ${a}\n  esperaba: ${b}`)
}
const SIN = contextoDe([], 'y')
/** La misma fuente, escrita en los dos estilos. */
const lista = (x, ieee, vancouver) => {
  const f = fuente(x)
  igual(ver(referenciaEn('ieee', f, SIN)), ieee)
  if (vancouver) igual(ver(referenciaEn('vancouver', f, SIN)), vancouver)
}

// ---------- La lista ----------
const micro = {
  tipo: 'libro',
  autores: [
    p('Murray', 'Patrick R.'),
    p('Rosenthal', 'Ken S.'),
    p('Kobayashi', 'G. S.'),
    p('Pfaller', 'M. A.'),
  ],
  fecha: '2002',
  titulo: 'Microbiología médica',
  edicion: '4',
  lugar: 'Madrid',
  editorial: 'Mosby',
}
lista(
  micro,
  'P. R. Murray, K. S. Rosenthal, G. S. Kobayashi y M. A. Pfaller, *Microbiología médica*, 4.ª ed. Madrid: Mosby, 2002.',
  'Murray PR, Rosenthal KS, Kobayashi GS, Pfaller MA. Microbiología médica. 4.ª ed. Madrid: Mosby; 2002.',
)
lista(
  {
    ...micro,
    autores: [p('Klaus', 'Berthold'), p('Ibáñez', 'Luis')],
    edicion: '1',
    lugar: '',
    editorial: '',
  },
  'B. Klaus y L. Ibáñez, *Microbiología médica*, 2002.',
  'Klaus B, Ibáñez L. Microbiología médica. 2002.',
)
lista(
  { ...micro, autores: [p('Gómez Tolón', 'Jesús')], coordina: true, edicion: '' },
  'J. Gómez Tolón, Ed., *Microbiología médica*. Madrid: Mosby, 2002.',
  'Gómez Tolón J, editor. Microbiología médica. Madrid: Mosby; 2002.',
)
lista(
  { ...micro, autores: [p('Soto', 'Ana')], url: 'libros.pe/x', consulta: '2024-04-18' },
  'A. Soto, *Microbiología médica*, 4.ª ed. Madrid: Mosby, 2002. Accedido: 18 de abril de 2024. [En línea]. Disponible en: https://libros.pe/x',
  'Soto A. Microbiología médica [Internet]. 4.ª ed. Madrid: Mosby; 2002 [citado 18 abr 2024]. Disponible en: https://libros.pe/x',
)
// Más de seis autores: IEEE deja al primero y Vancouver a los seis primeros
const siete = 'Rose Huerta Galindo Berry Soares Fishbein Diez'.split(' ').map((a) => p(a, 'Marco'))
const revista = {
  tipo: 'articulo',
  fecha: '2002',
  titulo: 'Trasplante de órganos',
  en: 'Rev Med Hered',
  volumen: '347',
  numero: '4',
  paginas: '284-287',
}
lista(
  { ...revista, autores: siete },
  'M. Rose et al., “Trasplante de órganos”, *Rev Med Hered*, vol. 347, n.º 4, pp. 284–287, 2002.',
  'Rose M, Huerta M, Galindo M, Berry M, Soares M, Fishbein M, et al. Trasplante de órganos. Rev Med Hered. 2002;347(4):284-7.',
)
lista(
  { ...revista, autores: siete.slice(0, 6) },
  'M. Rose, M. Huerta, M. Galindo, M. Berry, M. Soares y M. Fishbein, “Trasplante de órganos”, *Rev Med Hered*, vol. 347, n.º 4, pp. 284–287, 2002.',
  'Rose M, Huerta M, Galindo M, Berry M, Soares M, Fishbein M. Trasplante de órganos. Rev Med Hered. 2002;347(4):284-7.',
)
lista(
  {
    ...revista,
    autores: [p('Halpern', 'S. D.')],
    paginas: 'e0290767',
    url: 'https://doi.org/10.1056/nejm123',
  },
  'S. D. Halpern, “Trasplante de órganos”, *Rev Med Hered*, vol. 347, n.º 4, Art. n.º e0290767, 2002, doi: 10.1056/nejm123.',
  'Halpern SD. Trasplante de órganos. Rev Med Hered. 2002;347(4):e0290767. doi: 10.1056/nejm123',
)
lista(
  { ...revista, autores: [p('Halpern', 'S. D.')], url: 'https://rmh.pe/4', consulta: '2024-05-02' },
  'S. D. Halpern, “Trasplante de órganos”, *Rev Med Hered*, vol. 347, n.º 4, pp. 284–287, 2002. Accedido: 2 de mayo de 2024. [En línea]. Disponible en: https://rmh.pe/4',
  'Halpern SD. Trasplante de órganos. Rev Med Hered [Internet]. 2002 [citado 2 may 2024];347(4):284-7. Disponible en: https://rmh.pe/4',
)
lista(
  {
    tipo: 'capitulo',
    autores: [p('Meltzer', 'P. S.'), p('Kallioniemi', 'A.')],
    fecha: '2002',
    titulo: 'Alteraciones en tumores',
    editores: [p('Vogelstein', 'B.'), p('Kinzler', 'K. W.')],
    en: 'La base genética del cáncer',
    lugar: 'Barcelona',
    editorial: 'McGraw-Hill',
    paginas: '93-113',
  },
  'P. S. Meltzer y A. Kallioniemi, “Alteraciones en tumores”, en *La base genética del cáncer*, B. Vogelstein y K. W. Kinzler, Eds. Barcelona: McGraw-Hill, 2002, pp. 93–113.',
  'Meltzer PS, Kallioniemi A. Alteraciones en tumores. En: Vogelstein B, Kinzler KW, editores. La base genética del cáncer. Barcelona: McGraw-Hill; 2002. p. 93-113.',
)
lista(
  {
    tipo: 'web',
    autores: [g('Organización Mundial de la Salud', 'OMS')],
    fecha: '2023-03-31',
    titulo: 'Depresión',
    en: 'Organización Mundial de la Salud',
    url: 'https://www.who.int/es/depression',
    consulta: '2024-04-18',
  },
  'Organización Mundial de la Salud, “Depresión”, 31 de marzo de 2023. Accedido: 18 de abril de 2024. [En línea]. Disponible en: https://www.who.int/es/depression',
  'Organización Mundial de la Salud. Depresión [Internet]. 31 mar 2023 [citado 18 abr 2024]. Disponible en: https://www.who.int/es/depression',
)
lista(
  {
    tipo: 'noticia',
    autores: [p('Quispe', 'Rosa')],
    fecha: '2024-02-05',
    titulo: 'Sube el dengue en el norte',
    en: 'El Comercio',
    url: 'https://elcomercio.pe/1',
    consulta: '2024-02-06',
  },
  'R. Quispe, “Sube el dengue en el norte”, *El Comercio*, 5 de febrero de 2024. Accedido: 6 de febrero de 2024. [En línea]. Disponible en: https://elcomercio.pe/1',
  'Quispe R. Sube el dengue en el norte. El Comercio [Internet]. 5 feb 2024 [citado 6 feb 2024]. Disponible en: https://elcomercio.pe/1',
)
lista(
  {
    tipo: 'tesis',
    autores: [p('Borkowski', 'M. M.')],
    fecha: '2002',
    titulo: 'Sueño y alimentación',
    grado: 'maestría',
    editorial: 'Universidad Nacional Mayor de San Marcos',
    lugar: 'Lima',
  },
  'M. M. Borkowski, “Sueño y alimentación”, tesis de maestría, Universidad Nacional Mayor de San Marcos, Lima, 2002.',
  'Borkowski MM. Sueño y alimentación [tesis de maestría]. Lima: Universidad Nacional Mayor de San Marcos; 2002.',
)
lista(
  {
    tipo: 'informe',
    autores: [g('Instituto Nacional de Estadística e Informática', 'INEI')],
    fecha: '2023',
    titulo: 'Evolución de la pobreza',
    editorial: 'Instituto Nacional de Estadística e Informática',
    lugar: 'Lima',
    numero: '12',
  },
  'Instituto Nacional de Estadística e Informática, “Evolución de la pobreza”, Lima, Inf. n.º 12, 2023.',
)
// Una conversación solo va en la lista de IEEE
const charla = fuente({ tipo: 'entrevista', autores: [p('Rojas', 'Elena')], fecha: '2024-06-01' })
igual(ver(referenciaEn('ieee', charla, SIN)), 'E. Rojas, comunicación personal, 1 de junio de 2024.')
igual(vaEnLista(charla, 'ieee'), true)
igual(vaEnLista(charla, 'vancouver'), false)

// ---------- En el texto ----------
const f = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
  ...fuente({ ...micro, autores: [p(['Soto', 'Díaz', 'Ibarra', 'Ruiz', 'Vega'][i], 'Ana')] }),
  id,
}))
f.push({ ...charla, id: 'z' })
f.push({
  ...fuente({ tipo: 'web', titulo: 'x', autores: [g('Organización Mundial de la Salud', 'OMS')] }),
  id: 'o',
})
const orden = ['a', 'b', 'c', 'd', 'e', 'o']
const cita = (items, ieee, vancouver, modo = 'parentesis') => {
  const vistas = () => new Set()
  const buscar = (id) => f.find((x) => x.id === id)
  const numero = (id) => (orden.includes(id) ? orden.indexOf(id) + 1 : undefined)
  const que = items.map((x) => (typeof x === 'string' ? { id: x } : x)).map((x) => ({ pagina: '', ...x }))
  igual(ver(citaDe('ieee', que, modo, buscar, SIN, numero, vistas())), ieee)
  igual(ver(citaDe('vancouver', que, modo, buscar, SIN, numero, vistas())), vancouver)
}
cita(['a'], '[1]', '(1)')
cita(['b', 'a'], '[1], [2]', '(1, 2)')
cita(['c', 'a', 'b'], '[1]–[3]', '(1-3)')
cita(['a', 'c', 'd', 'e'], '[1], [3]–[5]', '(1, 3-5)')
cita([{ id: 'a', pagina: '15' }], '[1, p. 15]', '(1, p. 15)')
cita([{ id: 'a', pagina: '15-18' }], '[1, pp. 15–18]', '(1, p. 15-18)')
cita([{ id: 'a', pagina: '15' }, 'c'], '[1, p. 15], [3]', '(1, p. 15; 3)')
cita(['a'], 'Soto [1]', 'Soto (1)', 'narrativa')
cita(['a', 'c'], 'Soto [1] e Ibarra [3]', 'Soto (1) e Ibarra (3)', 'narrativa')
cita(
  ['o'],
  'Organización Mundial de la Salud (OMS) [6]',
  'Organización Mundial de la Salud (OMS) (6)',
  'narrativa',
)
cita(
  [{ id: 'a', original: 'Freire, 1970' }],
  '(Freire, 1970, como se citó en [1])',
  '(Freire, 1970, como se citó en 1)',
)

// ---------- Lo escrito a mano ----------
for (const [t, si] of [
  ['[3] A. García, “Título”', true],
  ['3. García A. Título', true],
  ['12) García A. Título', true],
  ['García A. 3. Título', false],
  ['2020 fue un año', false],
])
  igual(traeNumero(t), si)
const toca = (t) => direcciones(t).map((d) => t.slice(d.desde, d.hasta) + ' → ' + d.url)
igual(toca('2002, doi: 10.1056/nejm123.').join(), '10.1056/nejm123 → https://doi.org/10.1056/nejm123')
igual(
  toca('https://doi.org/10.1/x y versión 10.1234/5').join(),
  'https://doi.org/10.1/x → https://doi.org/10.1/x',
)

assert.equal(fallas.length, 0, `${fallas.length} de ${n} no salieron como se esperaba\n` + fallas.join('\n'))
console.log(`Normas OK: ${n} comprobaciones`)
