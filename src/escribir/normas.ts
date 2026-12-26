// Citas con número: IEEE y Vancouver. Se guarda la fuente una sola vez y aquí se escribe como la pide cada
// estilo; el de APA está en su propio archivo. Son reglas puras, igual que aquellas: no tocan el documento.
import {
  alDerecho,
  anioDe,
  contextoDe,
  DOI,
  edicion,
  enlace,
  fechaLarga,
  iniciales,
  juntar,
  nombres,
  pagina,
  partes,
  punto,
  referencia,
  textoCita,
  y,
  type Contexto,
  type Item,
  type Modo,
  type Trozo,
} from './apa'
import { conNumeros, type Norma } from './formatos'
import { esGrupo, FICHAS, plano, type Autor, type Fuente } from './fuentes'

export const NORMAS: Record<Norma, { nombre: string; ejemplo: string }> = {
  apa: { nombre: 'APA 7', ejemplo: '(García, 2020)' },
  ieee: { nombre: 'IEEE', ejemplo: '[1]' },
  vancouver: { nombre: 'Vancouver', ejemplo: '(1)' },
}
/** Una conversación o un mensaje solo va en la lista de IEEE; en los demás, se cita y nada más. */
export const vaEnLista = (f: Fuente, norma: Norma) => !FICHAS[f.tipo].soloTexto || norma === 'ieee'
/** Número que se pone solo delante de cada referencia. */
export const rotuloDe = (norma: Norma, n: number) => (norma === 'ieee' ? `[${n}]` : `${n}.`)
/** Ya lo escribieron a mano: “[3] García…” o “3. García…”. */
export const traeNumero = (texto: string) => /^\s*(\[\d+\]|\(?\d{1,3}[.)]\s)/.test(texto)

/** Espacio que no se parte al final del renglón. */
const F = '\u00a0'
const SIN: Contexto = contextoDe([], 'y')
const lugarDe = (f: Fuente) => f.lugar ?? ''
const doiDe = (f: Fuente) =>
  enlace(f.url).startsWith('https://doi.org/') ? (f.url.match(DOI)?.[0].replace(/[.,;)]+$/, '') ?? '') : ''
/** ¿Quien lo publica es el mismo autor? */
const esAutor = (f: Fuente, x: string) =>
  f.autores.some(
    (a) => esGrupo(a) && (plano(a.grupo) === plano(x) || (a.sigla && plano(a.sigla) === plano(x))),
  )
/** Un artículo de internet puede no tener páginas, sino un número: e0290767. */
const SUELTO = /^[a-z]{1,4}\d{3,}$/i
const hojasDe = (f: Fuente) => f.paginas.replace(/^pp?\.\s*/i, '').replace(/\s*[-–—]\s*/g, '-')

// ---------- IEEE ----------
type Parte = string | Trozo | false | undefined
/** Junta las partes que hay, separadas por comas. */
function conComas(p: Parte[]): Trozo[] {
  const hay = p.filter((x) => x && (typeof x === 'string' ? x : x.t)) as (string | Trozo)[]
  return hay.flatMap((x, i) => [...(i ? [{ t: ', ' }] : []), ...(typeof x === 'string' ? [{ t: x }] : [x])])
}
const cierre = (x: Trozo[]): Trozo[] => {
  const t = x.map((r) => r.t).join('')
  return t ? [...x, { t: punto(t).slice(t.length) }] : []
}
/** Oraciones seguidas, cada una con su punto. */
const oraciones = (l: Trozo[][]) =>
  l.filter((x) => x.some((r) => r.t)).flatMap((x, i) => [...(i ? [{ t: ' ' }] : []), ...cierre(x)])

function autoresIeee(autores: Autor[]) {
  const n = autores.map(alDerecho)
  if (n.length > 6) return `${n[0]} et${F}al.`
  if (n.length < 2) return n.join('')
  const ultimo = n.at(-1)!
  return `${n.slice(0, -1).join(', ')} ${y(ultimo)} ${ultimo}`
}
/** En IEEE los rangos llevan guion largo: pp. 45–60. */
const rayas = (s: string) => s.replace(/(?<=[\divxlcdm])-(?=[\divxlcdm])/gi, '–')

function ieee(f: Fuente): Trozo[] {
  const doi = doiDe(f)
  const url = doi ? '' : enlace(f.url)
  const anio = anioDe(f) || `s.${F}f.`
  const autores =
    autoresIeee(f.autores) +
    (f.coordina && f.tipo === 'libro' ? (f.autores.length > 1 ? ', Eds.' : ', Ed.') : '')
  const imprenta = [lugarDe(f), f.editorial || (lugarDe(f) && siglaDe(f))].filter(Boolean).join(': ')
  const titulo = { t: f.titulo, i: true }
  const entre = `“${f.titulo}”`
  const vol = f.volumen && `vol.${F}${f.volumen}`
  const conDoi = doi && `doi: ${doi}`
  const cuando = fechaLarga(f.fecha)
  const visto = f.consulta && `Accedido: ${fechaLarga(f.consulta)}`
  /** Lo que se lee en internet termina con la dirección, sin punto para que se pueda copiar. */
  const enLinea = (tipo = 'En línea'): Trozo[] =>
    url ? [{ t: ` ${visto ? visto + '. ' : ''}[${tipo}]. Disponible en: ${url}` }] : []

  switch (f.tipo) {
    case 'libro': {
      const datos = [edicion(f.edicion), vol]
      return juntar([
        ...(imprenta
          ? oraciones([conComas([autores, titulo, ...datos]), conComas([imprenta, anio, conDoi])])
          : oraciones([conComas([autores, titulo, ...datos, anio, conDoi])])),
        ...enLinea(),
      ])
    }
    case 'capitulo': {
      const editores =
        f.editores.length && `${autoresIeee(f.editores)}, ${f.editores.length > 1 ? 'Eds.' : 'Ed.'}`
      const antes = conComas([autores, entre])
      const libro = f.en ? [{ t: ', en ' }, { t: f.en, i: true }] : []
      const datos = conComas([editores || '', edicion(f.edicion)])
      const cabeza = [...antes, ...libro, ...(datos.length ? [{ t: ', ' }, ...datos] : [])]
      const fin = conComas([imprenta, anio, rayas(pagina(hojasDe(f))), conDoi])
      return juntar([
        ...(imprenta ? oraciones([cabeza, fin]) : oraciones([[...cabeza, { t: ', ' }, ...fin]])),
        ...enLinea(),
      ])
    }
    case 'articulo': {
      const h = hojasDe(f)
      return juntar([
        ...oraciones([
          conComas([
            autores,
            entre,
            { t: f.en, i: true },
            vol,
            f.numero && `n.º${F}${f.numero}`,
            SUELTO.test(h) ? `Art. n.º${F}${h}` : rayas(pagina(h)),
            anio,
            conDoi,
          ]),
        ]),
        ...enLinea(),
      ])
    }
    case 'web': {
      const sitio = f.en && !esAutor(f, f.en) ? f.en : ''
      const fecha = cuando || (f.consulta && url ? '' : anio)
      return juntar([
        ...(sitio
          ? oraciones([conComas([autores, entre]), conComas([sitio, fecha, conDoi])])
          : oraciones([conComas([autores, entre, fecha, conDoi])])),
        ...enLinea(),
      ])
    }
    case 'noticia':
      return juntar([
        ...oraciones([
          conComas([
            autores,
            entre,
            f.en && !esAutor(f, f.en) && { t: f.en, i: true },
            cuando || anio,
            conDoi,
          ]),
        ]),
        ...enLinea(),
      ])
    case 'tesis':
      return juntar([
        ...oraciones([
          conComas([
            autores,
            entre,
            `tesis de ${f.grado || 'licenciatura'}`,
            f.editorial,
            lugarDe(f),
            anio,
            conDoi,
          ]),
        ]),
        ...enLinea(),
      ])
    case 'informe':
      return juntar([
        ...oraciones([
          conComas([
            autores,
            entre,
            !esAutor(f, f.editorial) && f.editorial,
            lugarDe(f),
            f.numero && (/\D{3}/.test(f.numero) ? f.numero : `Inf. n.º${F}${f.numero}`),
            anio,
            conDoi,
          ]),
        ]),
        ...enLinea(),
      ])
    case 'video':
      return juntar([
        ...oraciones([
          ...(autores ? [[{ t: autores }]] : []),
          [titulo, { t: ` (${cuando || anio})` }],
          ...(url ? [] : [[{ t: '[Video]' }], [{ t: f.en }]]),
        ]),
        ...enLinea('Video en línea'),
      ])
    case 'ley':
      return juntar([...oraciones([conComas([autores, titulo, f.en, cuando || anio, conDoi])]), ...enLinea()])
    case 'entrevista':
      return juntar(oraciones([conComas([autores, 'comunicación personal', cuando])]))
  }
}
const siglaDe = (f: Fuente) => {
  const a = f.autores[0]
  return a && esGrupo(a) ? a.sigla || a.grupo : ''
}

// ---------- Vancouver ----------
const CORTOS = 'ene feb mar abr may jun jul ago sept oct nov dic'.split(' ')
/** 18 abr 2024 */
const fechaCorta = (s: string) => {
  const p = partes(s)
  if (!p) return s
  return [p[3] && Number(p[3]), CORTOS[Number(p[2]) - 1], p[1]].filter(Boolean).join(F)
}
/** 112-119 pasa a 112-9 y 1023-1156 a 1023-156. */
export const abreviar = (s: string) =>
  s.replace(/\b(\d+)-(\d+)\b/g, (todo, a: string, b: string) => {
    if (a.length !== b.length || Number(a) >= Number(b)) return todo
    let k = 0
    while (k < b.length - 1 && a[k] === b[k]) k++
    return `${a}-${b.slice(k)}`
  })
/** Apellidos e iniciales pegadas y sin puntos: Gómez Tolón J, Pérez JM. */
const nombreVancouver = (a: Autor) => {
  if (esGrupo(a)) return a.grupo
  const letras = iniciales(a.nombres)
    .split(F)
    .filter((x) => /^\p{Lu}/u.test(x))
    .join('')
    .replace(/[.-]/g, '')
  return [a.apellidos, letras].filter(Boolean).join(F)
}
const autoresVancouver = (l: Autor[]) =>
  [...l.slice(0, 6).map(nombreVancouver), ...(l.length > 6 ? [`et${F}al`] : [])].join(', ')

function vancouver(f: Fuente): Trozo[] {
  const url = enlace(f.url)
  const doi = f.tipo === 'articulo' ? doiDe(f) : ''
  const internet = url && !doi ? ' [Internet]' : ''
  const citado = url && !doi && f.consulta ? `[citado ${fechaCorta(f.consulta)}]` : ''
  const edita = (n: number) => (n > 1 ? ', editores' : ', editor')
  const autores =
    autoresVancouver(f.autores) +
    (f.coordina && f.tipo === 'libro' && f.autores.length ? edita(f.autores.length) : '')
  const fecha = (FICHAS[f.tipo].dia ? fechaCorta(f.fecha) : anioDe(f)) || (citado ? '' : `s.${F}f.`)
  const cuando = [fecha, citado].filter(Boolean).join(' ')
  /** Ciudad: Editorial; año */
  const imprenta = (editorial: string) => {
    const casa = [lugarDe(f), editorial || (lugarDe(f) && siglaDe(f))].filter(Boolean).join(': ')
    return casa ? casa + (fecha ? '; ' : ' ') + cuando : cuando
  }
  const partesDe = (): (string | false | undefined)[] => {
    switch (f.tipo) {
      case 'libro':
        return [
          f.titulo + internet,
          edicion(f.edicion),
          f.volumen && `Vol.${F}${f.volumen}`,
          imprenta(f.editorial),
        ]
      case 'capitulo':
        return [
          f.titulo,
          f.en
            ? `En: ${f.editores.length ? autoresVancouver(f.editores) + edita(f.editores.length) + '. ' : ''}${f.en}${internet}`
            : internet.trim(),
          edicion(f.edicion),
          imprenta(f.editorial),
          f.paginas && `p.${F}${abreviar(hojasDe(f))}`,
        ]
      case 'articulo': {
        const h = hojasDe(f)
        const tomo = f.volumen + (f.numero && `(${f.numero})`)
        const donde = tomo + (h && ':' + (SUELTO.test(h) ? h : abreviar(h)))
        return [f.titulo, f.en && f.en + internet, cuando + (donde && (tomo ? ';' : '') + donde)]
      }
      case 'noticia':
      case 'ley':
        return f.en && !esAutor(f, f.en) ? [f.titulo, f.en + internet, cuando] : [f.titulo + internet, cuando]
      case 'web':
        return [f.titulo + internet, imprenta(esAutor(f, f.en) ? '' : f.en)]
      case 'tesis':
        return [
          `${f.titulo} [tesis de ${f.grado || 'licenciatura'}${internet && ' en Internet'}]`,
          imprenta(f.editorial),
        ]
      case 'informe':
        return [
          f.titulo + internet,
          imprenta(f.editorial),
          f.numero && (/\D{3}/.test(f.numero) ? f.numero : `Informe n.º${F}${f.numero}`),
        ]
      case 'video':
        return [`${f.titulo} [video${internet && ' en Internet'}]`, imprenta(f.en)]
      case 'entrevista':
        return ['Comunicación personal', fecha]
    }
  }
  const texto = [autores, ...partesDe()]
    .filter(Boolean)
    .map((x) => punto(x as string))
    .join(' ')
  // La dirección va al final y sin punto, para poder copiarla
  const fin = doi ? ` doi: ${doi}` : url ? ` Disponible en: ${url}` : ''
  return juntar([{ t: texto + fin }])
}

// ---------- En el texto ----------
/** 1, 2, 3 y 5 pasan a 1-3, 5. Dos seguidos se escriben los dos. */
function tramos(numeros: number[]): [number, number][] {
  const s: [number, number][] = []
  for (const n of [...new Set(numeros)].sort((a, b) => a - b)) {
    const u = s.at(-1)
    if (u && n === u[1] + 1) u[1] = n
    else s.push([n, n])
  }
  return s.flatMap(([a, b]) =>
    b === a + 1
      ? ([
          [a, a],
          [b, b],
        ] as [number, number][])
      : [[a, b]],
  )
}

function citaNumerada(
  norma: Norma,
  items: Item[],
  modo: Modo,
  buscar: (id: string) => Fuente | undefined,
  numeroDe: (id: string) => number | undefined,
  vistas: Set<string>,
): Trozo[] {
  const esIeee = norma === 'ieee'
  const puestos = items.flatMap((item) => {
    const f = buscar(item.id)
    if (!f) return []
    const hojas = pagina(item.pagina)
    const o = item.original?.trim().match(/^(.*?)[,\s(]+([^,\s()]*\d{3,4}[a-z]?|s\.\s?f\.)\)?$/)
    return [
      {
        f,
        // Sin lista no hay número: una conversación se explica en el mismo texto
        n: vaEnLista(f, norma) ? (numeroDe(f.id) ?? 0) : undefined,
        hojas: esIeee ? rayas(hojas) : hojas.replace(/^pp\./, 'p.'),
        otro: o ? [o[1], o[2]] : item.original?.trim() ? [item.original.trim(), ''] : undefined,
      },
    ]
  })
  type Puesto = (typeof puestos)[number]
  const num = (n: number) => (n ? String(n) : '?')
  /** El número con su página, y con sus corchetes en IEEE. */
  const suyo = (p: Puesto) => {
    const s = num(p.n!) + (p.hojas && `,${F}${p.hojas}`)
    return esIeee ? `[${s}]` : s
  }
  const personal = (f: Fuente) => `comunicación personal, ${fechaLarga(f.fecha)}`

  if (modo === 'narrativa') {
    const salida: Trozo[] = []
    puestos.forEach((p, i) => {
      const { n, sigla } = nombres(p.f, SIN, 'narrativa', vistas)
      const quien = p.otro ? p.otro[0] : n[0].t
      if (i) salida.push({ t: i < puestos.length - 1 ? ', ' : ` ${y(quien)} ` })
      if (p.otro) salida.push({ t: `${quien} (${p.otro[1] && p.otro[1] + ', '}como se citó en ${suyo(p)})` })
      else if (p.n === undefined) salida.push(...n, { t: ` (${personal(p.f)})` })
      else salida.push(...n, { t: `${sigla && ` (${sigla})`}${F}${esIeee ? suyo(p) : `(${suyo(p)})`}` })
    })
    return juntar(salida)
  }

  const solos = tramos(puestos.filter((p) => p.n !== undefined && !p.hojas && !p.otro).map((p) => p.n!))
  const partes: [orden: number, texto: string][] = solos.map(([a, b]) => [
    a,
    a === b ? (esIeee ? `[${num(a)}]` : num(a)) : esIeee ? `[${a}]–[${b}]` : `${a}-${b}`,
  ])
  for (const p of puestos) {
    if (p.otro) {
      const s = `${p.otro.filter(Boolean).join(', ')}, como se citó en ${suyo(p)}`
      partes.push([p.n ?? Infinity, esIeee ? `(${s})` : s])
    } else if (p.n === undefined)
      partes.push([Infinity, [...p.f.autores.slice(0, 1).map(alDerecho), personal(p.f)].join(', ')])
    else if (p.hojas) partes.push([p.n, suyo(p)])
  }
  partes.sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0]))
  if (esIeee) return [{ t: partes.map((p) => p[1]).join(', ') }]
  const simples = partes.every((p) => /^[\d?-]+$/.test(p[1]))
  return [{ t: `(${partes.map((p) => p[1]).join(simples ? ', ' : '; ')})` }]
}

// ---------- La que toque ----------
export const referenciaEn = (norma: Norma, f: Fuente, c: Contexto): Trozo[] =>
  norma === 'ieee' ? ieee(f) : norma === 'vancouver' ? vancouver(f) : referencia(f, c)

export const citaDe = (
  norma: Norma,
  items: Item[],
  modo: Modo,
  buscar: (id: string) => Fuente | undefined,
  c: Contexto,
  numeroDe: (id: string) => number | undefined,
  /** Instituciones que ya se presentaron con su sigla. */
  vistas: Set<string>,
): Trozo[] =>
  conNumeros(norma)
    ? citaNumerada(norma, items, modo, buscar, numeroDe, vistas)
    : textoCita(items, modo, buscar, c, vistas)
