// Reglas de APA 7: cómo sale cada cita y cada referencia, y qué se entiende al pegar una.
// No necesita el editor abierto: node tests/apa.mjs
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: "export * from './apa'; export * from './fuentes'; export * from './importar'",
    resolveDir: 'src/escribir',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const {
  fuente,
  contextoDe,
  referencia,
  textoCita,
  aTexto,
  leerReferencia,
  leerBibtex,
  leerRis,
  claseDe,
  isbnDe,
} = m

const normal = (s) => s.replace(/\u00a0/g, ' ')
/** Con las cursivas entre asteriscos, para comprobarlas también. */
const ver = (x) => normal(x.map((t) => (t.i ? `*${t.t}*` : t.t)).join(''))
const p = (apellidos, nombres = '') => ({ apellidos, nombres })
const g = (grupo, sigla = '') => ({ grupo, sigla })
let n = 0
const fallas = []
const igual = (a, b) => {
  n++
  if (a !== b) fallas.push(`  salió:    ${a}\n  esperaba: ${b}`)
}

// ---------- La lista ----------
const lista = (x, union = '&') => {
  const f = fuente(x)
  return ver(referencia(f, contextoDe([f], union)))
}
const gabo = {
  tipo: 'libro',
  autores: [p('García Márquez', 'Gabriel José')],
  fecha: '1967',
  titulo: 'Cien años de soledad',
  editorial: 'Sudamericana',
}
igual(lista(gabo), 'García Márquez, G. J. (1967). *Cien años de soledad*. Sudamericana.')
igual(
  lista({ ...gabo, edicion: '23a', volumen: '2', url: 'libros.pe/x' }),
  'García Márquez, G. J. (1967). *Cien años de soledad* (23.ª ed., Vol. 2). Sudamericana. https://libros.pe/x',
)
igual(lista({ ...gabo, edicion: '1' }), 'García Márquez, G. J. (1967). *Cien años de soledad*. Sudamericana.')
const dos = [p('McCauley', 'S. M.'), p('Christiansen', 'Morten H.')]
const art = {
  tipo: 'articulo',
  autores: dos,
  fecha: '2019-01',
  titulo: 'Uso del aprendizaje de lenguas.',
  en: 'Psychological Review',
  volumen: '126',
  numero: '1',
  paginas: '1–51',
  url: '10.1037/rev0000126',
}
igual(
  lista(art),
  'McCauley, S. M., & Christiansen, M. H. (2019). Uso del aprendizaje de lenguas. *Psychological Review*, *126*(1), 1-51. https://doi.org/10.1037/rev0000126',
)
igual(
  lista(art, 'y'),
  'McCauley, S. M. y Christiansen, M. H. (2019). Uso del aprendizaje de lenguas. *Psychological Review*, *126*(1), 1-51. https://doi.org/10.1037/rev0000126',
)
igual(
  lista({ ...gabo, autores: [p('Smith', 'J. J.'), p('Lucas', 'G.'), p('Ibáñez', 'C.')] }, 'y'),
  'Smith, J. J., Lucas, G. e Ibáñez, C. (1967). *Cien años de soledad*. Sudamericana.',
)
const muchos = Array.from({ length: 23 }, (_, i) => p('Autor' + String.fromCharCode(65 + i), 'N.'))
const larga = lista({ ...gabo, autores: muchos })
assert(larga.includes('AutorS, N., … AutorW, N. (1967)') && !larga.includes('AutorT') && !larga.includes('&'))
assert(lista({ ...gabo, autores: muchos.slice(0, 20) }).includes('AutorS, N., & AutorT, N.'))
igual(
  lista({
    tipo: 'web',
    autores: [g('Organización Mundial de la Salud', 'OMS')],
    fecha: '2024-04-23',
    titulo: 'Dengue y dengue grave',
    en: 'OMS',
    url: 'https://www.who.int/es/x',
  }),
  'Organización Mundial de la Salud. (2024, 23 de abril). *Dengue y dengue grave*. https://www.who.int/es/x',
)
igual(
  lista({
    tipo: 'web',
    autores: [g('Universidad de Santiago de Chile')],
    titulo: 'Biblioteca Digital',
    url: 'https://biblioteca.usach.cl',
    consulta: '2020-08-05',
  }),
  'Universidad de Santiago de Chile. (s. f.). *Biblioteca Digital*. Recuperado el 5 de agosto de 2020, de https://biblioteca.usach.cl',
)
igual(
  lista({
    tipo: 'noticia',
    autores: [p('Pérez Luna', 'Ana')],
    fecha: '2024-5-3',
    titulo: '¿Más áreas verdes?',
    en: 'El Comercio',
    url: 'https://elcomercio.pe/a',
  }),
  'Pérez Luna, A. (2024, 3 de mayo). ¿Más áreas verdes? *El Comercio*. https://elcomercio.pe/a',
)
// Firmada por el mismo medio: no se repite, y la cursiva pasa al titular
for (const en of ['', 'Agencia Andina'])
  igual(
    lista({
      tipo: 'noticia',
      autores: [g('Agencia Andina')],
      fecha: '2023-6-15',
      titulo: 'Lluvias en el norte',
      en,
      url: 'https://andina.pe/a',
    }),
    'Agencia Andina. (2023, 15 de junio). *Lluvias en el norte*. https://andina.pe/a',
  )
igual(
  lista({
    tipo: 'capitulo',
    autores: [p('Rojas', 'Luz')],
    fecha: '2011',
    titulo: 'La acreditación',
    editores: [p('Díaz', 'E.'), p('Careaga', 'R.')],
    en: 'Buenas prácticas',
    paginas: '15-32',
    edicion: '2',
    editorial: 'CINDA',
  }),
  'Rojas, L. (2011). La acreditación. En E. Díaz & R. Careaga (Eds.), *Buenas prácticas* (2.ª ed., pp. 15-32). CINDA.',
)
const tesis = {
  tipo: 'tesis',
  autores: [p('Soto', 'María del Carmen')],
  fecha: '2021',
  titulo: 'Hábitos de lectura',
  editorial: 'Universidad Nacional Mayor de San Marcos',
}
igual(
  lista(tesis),
  'Soto, M. del C. (2021). *Hábitos de lectura* [Tesis de licenciatura no publicada]. Universidad Nacional Mayor de San Marcos.',
)
igual(
  lista({ ...tesis, grado: 'maestría', en: 'Cybertesis', url: 'https://cybertesis.unmsm.edu.pe/1' }),
  'Soto, M. del C. (2021). *Hábitos de lectura* [Tesis de maestría, Universidad Nacional Mayor de San Marcos]. Cybertesis. https://cybertesis.unmsm.edu.pe/1',
)
igual(
  lista({
    tipo: 'video',
    autores: [g('Schaerer Dirección')],
    fecha: '2020-01-30',
    titulo: 'How to diagram a sentence',
    url: 'https://www.youtube.com/watch?v=1',
  }),
  'Schaerer Dirección. (2020, 30 de enero). *How to diagram a sentence* [Video]. YouTube. https://www.youtube.com/watch?v=1',
)
const ley = {
  tipo: 'ley',
  fecha: '2011-07-03',
  titulo: 'Ley N.° 29733, Ley de Protección de Datos Personales',
}
igual(
  lista(ley),
  'Ley N.° 29733, Ley de Protección de Datos Personales. (2011, 3 de julio). Diario Oficial El Peruano.',
)
igual(
  lista({
    tipo: 'informe',
    autores: [g('Instituto Nacional de Estadística e Informática', 'INEI')],
    fecha: '2023',
    titulo: 'Perú: indicadores',
    numero: '12',
    editorial: 'INEI',
  }),
  'Instituto Nacional de Estadística e Informática. (2023). *Perú: indicadores* (Informe N.° 12).',
)
igual(
  lista({ ...gabo, autores: [p('Uno', 'A.'), p('Dos', 'B.')], coordina: true }),
  'Uno, A., & Dos, B. (Eds.). (1967). *Cien años de soledad*. Sudamericana.',
)
igual(lista({ ...gabo, autores: [] }), '*Cien años de soledad*. (1967). Sudamericana.')

// ---------- En el texto ----------
const cita = (fs, items, modo = 'parentesis', union = '&', vistas = new Set()) => {
  const todas = fs.map((f, i) => fuente({ id: 'f' + i, ...f }))
  return ver(
    textoCita(
      items.map((x, i) => ({ id: 'f' + i, ...x })),
      modo,
      (id) => todas.find((f) => f.id === id),
      contextoDe(todas, union),
      vistas,
    ),
  )
}
const N = 'narrativa'
igual(cita([gabo], [{}]), '(García Márquez, 1967)')
igual(cita([gabo], [{ pagina: '15' }]), '(García Márquez, 1967, p. 15)')
igual(cita([gabo], [{ pagina: '15 – 20' }], N), 'García Márquez (1967, pp. 15-20)')
igual(cita([gabo], [{ pagina: 'parr 3' }]), '(García Márquez, 1967, párr. 3)')
igual(cita([gabo], [{ pagina: '1:25' }]), '(García Márquez, 1967, 1:25)')
igual(cita([art], [{}]), '(McCauley & Christiansen, 2019)')
igual(cita([art], [{}], N), 'McCauley y Christiansen (2019)')
igual(cita([art], [{}], 'parentesis', 'y'), '(McCauley y Christiansen, 2019)')
const tres = { ...gabo, autores: [p('Baeza', 'A.'), p('Sanz', 'C.'), p('Mora', 'N.')], fecha: '2008' }
igual(cita([tres], [{}]), '(Baeza et al., 2008)')
igual(cita([tres], [{}], N), 'Baeza et al. (2008)')
const oms = {
  tipo: 'web',
  autores: [g('Organización Mundial de la Salud', 'OMS')],
  fecha: '2020',
  titulo: 'Dengue',
}
const vistas = new Set()
igual(cita([oms], [{}], 'parentesis', '&', vistas), '(Organización Mundial de la Salud [OMS], 2020)')
igual(cita([oms], [{}], 'parentesis', '&', vistas), '(OMS, 2020)')
igual(cita([oms], [{}], N), 'Organización Mundial de la Salud (OMS, 2020)')
igual(cita([oms], [{}], N, '&', vistas), 'OMS (2020)')
igual(cita([{ ...gabo, fecha: '' }], [{}]), '(García Márquez, s. f.)')
igual(cita([{ ...gabo, autores: [] }], [{}]), '(*Cien años de soledad*, 1967)')
igual(
  cita([{ ...art, autores: [], titulo: 'El uso de los celulares en la escuela primaria del Perú' }], [{}]),
  '(“El uso de los celulares”, 2019)',
)
igual(cita([ley], [{}]), '(Ley N.° 29733, 2011)')
igual(cita([gabo, art], [{}, {}]), '(García Márquez, 1967; McCauley & Christiansen, 2019)')
igual(cita([art, gabo], [{}, {}]), '(García Márquez, 1967; McCauley & Christiansen, 2019)')
igual(cita([art, gabo], [{}, {}], N), 'McCauley y Christiansen (2019) y García Márquez (1967)')
igual(cita([gabo, { ...gabo, titulo: 'Otra', fecha: '1970' }], [{}, {}]), '(García Márquez, 1967, 1970)')
igual(cita([gabo, { ...gabo, titulo: 'Amor' }], [{}]), '(García Márquez, 1967b)')
igual(cita([gabo, { ...gabo, titulo: 'Amor' }], [{}, {}]), '(García Márquez, 1967a, 1967b)')
igual(
  cita(
    [
      { ...gabo, fecha: '' },
      { ...gabo, titulo: 'Amor', fecha: '' },
    ],
    [{}],
  ),
  '(García Márquez, s. f.-b)',
)
igual(
  cita([gabo, { ...gabo, autores: [p('García Márquez', 'Luis')], titulo: 'X' }], [{}]),
  '(G. J. García Márquez, 1967)',
)
igual(
  cita([tres, { ...tres, autores: [p('Baeza', 'A.'), p('Lima', 'C.'), p('Mora', 'N.')], titulo: 'Z' }], [{}]),
  '(Baeza, Sanz, & Mora, 2008)',
)
const cuatro = (x) => ({
  ...tres,
  titulo: x,
  autores: [p('Baeza', 'A.'), p(x, 'C.'), p('Mora', 'N.'), p('Paz', 'O.')],
})
igual(cita([cuatro('Sanz'), cuatro('Lima')], [{}]), '(Baeza, Sanz, et al., 2008)')
igual(
  cita([gabo], [{ original: 'Ayala, 1983', pagina: '9' }]),
  '(Ayala, 1983, como se citó en García Márquez, 1967, p. 9)',
)
igual(cita([gabo], [{ original: 'Ayala, 1983' }], N), 'Ayala (1983, como se citó en García Márquez, 1967)')
const ent = { tipo: 'entrevista', autores: [p('Tennant', 'David')], fecha: '2020-04-18' }
igual(cita([ent], [{}]), '(D. Tennant, comunicación personal, 18 de abril de 2020)')
igual(cita([ent], [{}], N), 'D. Tennant (comunicación personal, 18 de abril de 2020)')

// ---------- El orden ----------
const orden = [
  'García Márquez, G. (1967).',
  'García, B. (2001).',
  'García, A., & Paz, O. (1999).',
  'García, A. (2020).',
  'García, A. (s. f.).',
  'Álvarez, Z. (1990).',
  'Ñahui, P. (2000).',
  'Nuñez, P. (2000).',
  'OMS. (2020).',
]
igual(
  orden
    .sort(m.comparar)
    .map((s) => s.slice(0, 17))
    .join('|'),
  [
    'Álvarez, Z. (1990',
    'García, A. (s. f.',
    'García, A. (2020)',
    'García, A., & Paz',
    'García, B. (2001)',
    'García Márquez, G',
    'Ñahui, P. (2000).',
    'Nuñez, P. (2000).',
    'OMS. (2020).',
  ].join('|'),
)

// ---------- Lo pegado ----------
igual(claseDe('https://doi.org/10.1037/rev0000126'), 'doi')
igual(claseDe('doi: 10.1037/rev0000126'), 'doi')
igual(claseDe('978-0-307-47472-8'), 'isbn')
igual(isbnDe('9780307474721'), '')
igual(isbnDe('0-306-40615-2'), '0306406152')
igual(claseDe('https://rpp.pe/lima/actualidad/una-noticia-1550'), 'enlace')
igual(claseDe('Cien años de soledad'), 'titulo')
igual(claseDe('@article{a, title={x}}'), 'archivo')

/** Una referencia bien escrita se entiende y vuelve a salir idéntica. */
const ida = (s) => {
  const f = leerReferencia(s)
  assert(f, 'no se leyó: ' + s)
  igual(normal(aTexto(referencia(f, contextoDe([f], s.includes('&') ? '&' : 'y')))), s)
  return f
}
igual(ida('García Márquez, G. J. (1967). Cien años de soledad (23.ª ed.). Sudamericana.').tipo, 'libro')
igual(
  ida(
    'McCauley, S. M., & Christiansen, M. H. (2019). Uso del aprendizaje. Psychological Review, 126(1), 1-51. https://doi.org/10.1037/rev0000126',
  ).tipo,
  'articulo',
)
igual(ida('Smith, J. J., Lucas, G. e Ibáñez, C. (1967). Un libro. Planeta.').autores.length, 3)
igual(
  ida(
    'Organización Mundial de la Salud. (2024, 23 de abril). Dengue y dengue grave. https://www.who.int/es/x',
  ).tipo,
  'web',
)
igual(
  ida('Pérez Luna, A. (2024, 3 de mayo). ¿Más áreas verdes? El Comercio. https://elcomercio.pe/a').tipo,
  'noticia',
)
igual(
  ida(
    'Rojas, L. (2011). La acreditación. En E. Díaz & R. Careaga (Eds.), Buenas prácticas (2.ª ed., pp. 15-32). CINDA.',
  ).tipo,
  'capitulo',
)
igual(
  ida(
    'Soto, M. del C. (2021). Hábitos de lectura [Tesis de maestría, Universidad Nacional Mayor de San Marcos]. Cybertesis. https://cybertesis.unmsm.edu.pe/1',
  ).tipo,
  'tesis',
)
igual(
  ida(
    'Soto, M. (2021). Hábitos de lectura [Tesis de licenciatura no publicada]. Universidad Nacional Mayor de San Marcos.',
  ).tipo,
  'tesis',
)
igual(
  ida('Schaerer. (2020, 30 de enero). How to diagram [Video]. YouTube. https://www.youtube.com/watch?v=1')
    .tipo,
  'video',
)
igual(
  ida('Ley N.° 29733, Ley de Protección de Datos Personales. (2011, 3 de julio). Diario Oficial El Peruano.')
    .tipo,
  'ley',
)
igual(
  ida(
    'Universidad de Chile. (s. f.). Biblioteca Digital. Recuperado el 5 de agosto de 2020, de https://biblioteca.usach.cl',
  ).consulta,
  '2020-08-05',
)
igual(leerReferencia('esto no es una referencia'), undefined)

// En el navegador esto limpia las etiquetas que traen algunos títulos; estos casos no las tienen
globalThis.DOMParser = class {
  parseFromString = (s) => ({ body: { textContent: s } })
}
// Lo que mandan los catálogos: “n/a” en vez de páginas, encabezados como subtítulo y artículos con número
const csl = (x) => {
  const f = m.deCsl({
    type: 'article-journal',
    author: [{ family: 'Paz', given: 'Eva' }],
    issued: { 'date-parts': [[2011]] },
    title: 'ENSO regimes',
    'container-title': 'Letters',
    volume: '38',
    issue: '10',
    ...x,
  })
  return ver(referencia(f, contextoDe([f], '&')))
}
const enCartas = 'Paz, E. (2011). ENSO regimes. *Letters*, *38*(10)'
igual(csl({ page: 'n/a-n/a', subtitle: ['REINTERPRETING ENSO MODES'] }), enCartas + '.')
igual(csl({ page: 'e0290767' }), enCartas + ', Artículo e0290767.')
igual(csl({ 'article-number': '10704' }), enCartas + ', Artículo 10704.')
igual(csl({ page: 'S15' }), enCartas + ', S15.')
igual(
  csl({ page: '5-9', subtitle: ['A new view'] }),
  'Paz, E. (2011). ENSO regimes: A new view. *Letters*, *38*(10), 5-9.',
)
for (const [escrito, queda] of [
  ['Artículo e0290767', 'e0290767'],
  ['Article 10704', 'Article 10704'],
  ['15-30', '15-30'],
])
  igual(leerReferencia(`Paz, E. (2011). Los mares. Letras, 38(10), ${escrito}.`).paginas, queda)

const [b1, b2] = leerBibtex(`@article{lopez2020,
  author = {L{\\'o}pez Ruiz, Mar{\\'\\i}a and {Ministerio de Salud} and Juan P{\\'e}rez},
  title = "El {COVID-19} en el {Per\\'u}", journal={Revista M\\'edica}, year = 2020, volume=12, number={3}, pages={45--60}, doi={10.1000/ABC}
}
@phdthesis{x, author={Quispe, Rosa}, title={Danza}, school={PUCP}, year={2018}}`)
igual(
  ver(referencia(b1, contextoDe([b1], '&'))),
  'López Ruiz, M., Ministerio de Salud, & Pérez, J. (2020). El COVID-19 en el Perú. *Revista Médica*, *12*(3), 45-60. https://doi.org/10.1000/ABC',
)
igual(
  ver(referencia(b2, contextoDe([b2], '&'))),
  'Quispe, R. (2018). *Danza* [Tesis de doctorado no publicada]. PUCP.',
)
const [r1] = leerRis(
  'TY  - JOUR\r\nAU  - Ramos, Luis\r\nAU  - Paz, Eva\r\nTI  - Agua\r\nJO  - Ciencia\r\nPY  - 2015/03/01\r\nVL  - 4\r\nSP  - 10\r\nEP  - 19\r\nER  - \r\n',
)
igual(ver(referencia(r1, contextoDe([r1], '&'))), 'Ramos, L., & Paz, E. (2015). Agua. *Ciencia*, *4*, 10-19.')
igual(JSON.stringify(m.leerNombre('Gabriel García Márquez')), JSON.stringify(p('García Márquez', 'Gabriel')))
igual(JSON.stringify(m.leerNombre('José María Arguedas')), JSON.stringify(p('Arguedas', 'José María')))
igual(
  JSON.stringify(m.leerNombre('ARGUEDAS ALTAMIRANO, JOSÉ')),
  JSON.stringify(p('Arguedas Altamirano', 'José')),
)
assert(!fallas.length, `${fallas.length} de ${n} fallaron\n${fallas.join('\n\n')}`)
console.log(`apa ok: ${n} comprobaciones`)
