// Cómo se escriben las citas y las referencias en APA 7, con las costumbres del español.
// Son reglas puras: reciben los datos de una fuente y devuelven texto. No tocan el documento.
import { esGrupo, FICHAS, plano, type Autor, type Fuente } from './fuentes'

export type Trozo = { t: string; i?: boolean }
/** Una fuente dentro de una cita. */
export type Item = {
  id: string
  /** 15, 15-20, párr. 3, cap. 2, 1:25… */
  pagina?: string
  /** Lo leíste citado en esta fuente: “Ayala, 1983”. */
  original?: string
}
export type Modo = 'parentesis' | 'narrativa'
/** Lo que une al último autor. En el texto corrido siempre es “y”. */
export type Union = '&' | 'y'

/** Espacio que no se parte al final del renglón. */
const F = '\u00a0'
const MESES =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')

export const aTexto = (x: Trozo[]) => x.map((r) => r.t).join('')
/** Une los trozos seguidos con la misma apariencia. */
export function juntar(x: Trozo[]): Trozo[] {
  const s: Trozo[] = []
  for (const { t, i } of x) {
    if (!t) continue
    const u = s.at(-1)
    if (u && !!u.i === !!i) u.t += t
    else s.push(i ? { t, i } : { t })
  }
  return s
}
export const punto = (s: string) => (!s || /[.!?…]["”’]?$/.test(s) ? s : s + '.')

// ---------- Fechas ----------
export const partes = (fecha: string) => fecha.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/)
export const anioDe = (f: Fuente) => partes(f.fecha)?.[1] ?? f.fecha
/** El año con su letra: 2020a, s. f.-a */
function anioCon(f: Fuente, letra = '') {
  const a = anioDe(f)
  return a
    ? /^\d{4}$/.test(a)
      ? a + letra
      : a + (letra && '-' + letra)
    : `s.${F}f.` + (letra && '-' + letra)
}
const diaMes = (f: string) => {
  const p = partes(f)
  const mes = MESES[Number(p?.[2]) - 1]
  return !mes ? '' : p?.[3] ? `${Number(p[3])}${F}de ${mes}` : mes
}
export const fechaLarga = (f: string) => {
  const p = partes(f)
  const d = diaMes(f)
  return !p ? f : d ? `${d} de ${p[1]}` : p[1]
}
/** Lo que va entre paréntesis en la lista. */
export function fechaDe(f: Fuente, letra = '') {
  const d = FICHAS[f.tipo].dia ? diaMes(f.fecha) : ''
  return anioCon(f, letra) + (d && ', ' + d)
}

// ---------- Nombres ----------
const PARTICULA = /^(de|del|la|las|los|y|e|da|das|do|dos|van|von|der|den)$/
export const iniciales = (nombres: string) =>
  nombres
    .replace(/\.(?=\S)/g, '. ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => {
      if (PARTICULA.test(w)) return [w]
      // “JR” ya son iniciales; “ANA” es un nombre en mayúsculas
      if (/^\p{Lu}{2}$/u.test(w)) return [...w].map((c) => c + '.')
      const guion = w
        .split('-')
        .filter((p) => /^\p{L}/u.test(p))
        .map((p) => [...p][0].toLocaleUpperCase('es') + '.')
        .join('-')
      return guion ? [guion] : []
    })
    .join(F)
const alReves = (a: Autor) =>
  esGrupo(a) ? a.grupo : a.apellidos + (a.nombres ? ',' + F + iniciales(a.nombres) : '')
export const alDerecho = (a: Autor) =>
  esGrupo(a) ? a.grupo : (a.nombres ? iniciales(a.nombres) + F : '') + a.apellidos
/** “y” pasa a “e” antes del sonido i: García e Ibáñez. */
export const y = (sigue: string) => (/^h?i(?![aeou])/i.test(plano(sigue)) ? 'e' : 'y')

function listaAutores(autores: Autor[], union: Union): string {
  let n = autores.map(alReves)
  if (n.length > 20) return [...n.slice(0, 19), '… ' + n.at(-1)].join(', ')
  if (n.length < 2) return n.join('')
  const ultimo = n.at(-1)!
  n = n.slice(0, -1)
  if (union === 'y') return `${n.join(', ')} ${y(ultimo)} ${ultimo}`
  const grupos = n.length === 1 && esGrupo(autores[0])
  return `${n.join(', ')}${grupos ? '' : ','} &${F}${ultimo}`
}
function listaEditores(editores: Autor[], union: Union): string {
  const n = editores.map(alDerecho)
  const ultimo = n.at(-1)!
  const antes = n.slice(0, -1)
  const juntos = !antes.length
    ? ultimo
    : union === 'y'
      ? `${antes.join(', ')} ${y(ultimo)} ${ultimo}`
      : `${antes.join(', ')}${antes.length > 1 ? ',' : ''} &${F}${ultimo}`
  return `${juntos} (${editores.length > 1 ? 'Eds.' : 'Ed.'})`
}

// ---------- Lo que depende de las demás fuentes ----------
export type Contexto = {
  union: Union
  /** a, b, c… en las obras del mismo autor y año. */
  letra: Map<string, string>
  /** Su primer autor comparte apellido con otra persona: se cita con iniciales. */
  conIniciales: Set<string>
  /** Cuántos apellidos hacen falta para no confundirla con otra. */
  cuantos: Map<string, number>
}
const firma = (f: Fuente) =>
  plano(f.autores.length ? f.autores.map(alReves).join('|') : f.titulo) + '|' + anioDe(f)

export function contextoDe(fuentes: Fuente[], union: Union): Contexto {
  const c: Contexto = { union, letra: new Map(), conIniciales: new Set(), cuantos: new Map() }
  const enLista = fuentes.filter((f) => !FICHAS[f.tipo].soloTexto)
  const agrupar = (lista: Fuente[], clave: (f: Fuente) => string) => {
    const g = new Map<string, Fuente[]>()
    for (const f of lista) g.set(clave(f), [...(g.get(clave(f)) ?? []), f])
    return [...g.values()].filter((x) => x.length > 1)
  }
  for (const iguales of agrupar(enLista, firma))
    iguales
      // Primero las que solo tienen año, después por fecha y al final por título
      .sort((a, b) => fechaClave(a).localeCompare(fechaClave(b)) || comparar(a.titulo, b.titulo))
      .forEach((f, i) => c.letra.set(f.id, String.fromCharCode(97 + (i % 26))))

  const apellido = (f: Fuente) => {
    const a = f.autores[0]
    return a && !esGrupo(a) ? plano(a.apellidos) : ''
  }
  for (const mismos of agrupar(fuentes, apellido)) {
    if (!apellido(mismos[0])) continue
    const quienes = new Set(mismos.map((f) => plano(alReves(f.autores[0]))))
    if (quienes.size > 1) for (const f of mismos) c.conIniciales.add(f.id)
  }
  const corta = (f: Fuente) => (f.autores.length > 2 ? plano(alReves(f.autores[0])) + anioDe(f) : f.id)
  for (const parecidas of agrupar(enLista, corta))
    for (const f of parecidas) {
      const otras = parecidas.filter((o) => firma(o) !== firma(f))
      const hasta = (o: Fuente, k: number) => plano(o.autores.slice(0, k).map(alReves).join('|'))
      let k = 1
      while (k < f.autores.length && otras.some((o) => hasta(o, k) === hasta(f, k))) k++
      if (k > 1) c.cuantos.set(f.id, k)
    }
  return c
}
const fechaClave = (f: Fuente) => (FICHAS[f.tipo].dia ? f.fecha : anioDe(f))

// ---------- Orden ----------
/** Compara dos referencias como APA: primero el apellido entero, después lo que sigue. */
export function comparar(a: string, b: string) {
  const [x, z] = [a, b].map((s) => {
    const p = plano(s).replace(/^["“”«»¿¡'‘]+/, '')
    // Sin fecha va antes que con fecha
    const [, apellido, resto] = p.match(/^(.*?)(,.*|\.?\s*\(.*|$)/s)!
    return [apellido, resto.replace(/\(s\.\s?f\./, '(0')]
  })
  return x[0].localeCompare(z[0], 'es') || x[1].localeCompare(z[1], 'es', { numeric: true })
}

// ---------- En el texto ----------
const MENUDAS = /\s+(a|al|ante|con|de|del|e|el|en|la|las|lo|los|o|para|por|que|se|su|un|una|y|the|of|and)$/i
/** Sin autor se cita por el título, recortado si es largo. */
function porTitulo(f: Fuente): Trozo {
  if (f.tipo === 'ley') return { t: f.titulo.split(/,|\s[-–—]\s/)[0].trim() }
  let t = f.titulo.split(/[:.]\s/)[0]
  const palabras = t.split(/\s+/)
  if (palabras.length > 6) t = palabras.slice(0, 5).join(' ')
  while (MENUDAS.test(t)) t = t.replace(MENUDAS, '')
  t = t.replace(/[,;:]$/, '')
  return /^(articulo|noticia|capitulo)$/.test(f.tipo) && (f.en || f.tipo !== 'noticia')
    ? { t: `“${t}”` }
    : { t, i: true }
}

/** Nombres con los que se cita. `sigla`: la institución se presenta por primera vez con su nombre completo. */
export function nombres(
  f: Fuente,
  c: Contexto,
  modo: Modo,
  vistas: Set<string>,
): { n: Trozo[]; sigla: string } {
  if (!f.autores.length) return { n: [porTitulo(f)], sigla: '' }
  const persona = !!FICHAS[f.tipo].soloTexto
  let sigla = ''
  const uno = (a: Autor, i: number) => {
    if (!esGrupo(a)) return persona || (!i && c.conIniciales.has(f.id)) ? alDerecho(a) : a.apellidos
    if (!a.sigla) return a.grupo
    const clave = plano(a.grupo)
    if (vistas.has(clave)) return a.sigla
    vistas.add(clave)
    if (modo === 'narrativa' && f.autores.length === 1) {
      sigla = a.sigla
      return a.grupo
    }
    return `${a.grupo} [${a.sigla}]`
  }
  const e = modo === 'narrativa' ? 'y' : c.union
  const unir = (l: string[]) => {
    const u = l.at(-1)!
    const antes = l.slice(0, -1).join(', ')
    if (e === 'y') return `${antes} ${y(u)} ${u}`
    return `${antes}${l.length > 2 ? ',' : ''} &${F}${u}`
  }
  const total = f.autores.length
  if (total === 1) return { n: [{ t: uno(f.autores[0], 0) }], sigla }
  if (total === 2) return { n: [{ t: unir(f.autores.map(uno)) }], sigla }
  const k = c.cuantos.get(f.id) ?? 1
  if (k >= total - 1 && k > 1) return { n: [{ t: unir(f.autores.map(uno)) }], sigla }
  const algunos = f.autores.slice(0, k).map(uno)
  return { n: [{ t: `${algunos.join(', ')}${k > 1 ? ',' : ''} et${F}al.` }], sigla }
}

/** “15” pasa a “p. 15” y “15-20” a “pp. 15-20”. Lo demás se respeta. */
export function pagina(s = '') {
  const x = s.trim().replace(/\s*[-–—]\s*/g, '-')
  if (/^[\divxlcdm]+$/i.test(x)) return `p.${F}${x}`
  if (/^[\divxlcdm]+([-,y\s]+[\divxlcdm]+)+$/i.test(x)) return `pp.${F}${x.replace(/\s*,\s*/g, ', ')}`
  return x.replace(/^(pp?|párrs?|parrs?|caps?)\.?\s*(?=\d)/i, (_, p) => {
    const q = p.toLowerCase().replace('parr', 'párr')
    return `${q}.${F}`
  })
}

type Pieza = { n: Trozo[]; sigla: string; fecha: string; extra: string; original?: [string, string] }
export function textoCita(
  items: Item[],
  modo: Modo,
  buscar: (id: string) => Fuente | undefined,
  c: Contexto,
  /** Instituciones que ya se presentaron con su sigla. */
  vistas: Set<string>,
): Trozo[] {
  let juntos = items.flatMap((item) => {
    const f = buscar(item.id)
    return f ? [{ item, f }] : []
  })
  // Dentro de un paréntesis van en el mismo orden que en la lista
  if (modo === 'parentesis' && juntos.length > 1)
    juntos = [...juntos].sort((a, b) => comparar(aTexto(referencia(a.f, c)), aTexto(referencia(b.f, c))))
  const piezas = juntos.map(({ item, f }): Pieza => {
    const { n, sigla } = nombres(f, c, modo, vistas)
    const personal = FICHAS[f.tipo].soloTexto
    const o = item.original?.trim().match(/^(.*?)[,\s(]+([^,\s()]*\d{3,4}[a-z]?|s\.\s?f\.)\)?$/)
    return {
      n,
      sigla,
      fecha: personal ? `comunicación personal, ${fechaLarga(f.fecha)}` : anioCon(f, c.letra.get(f.id)),
      extra: pagina(item.pagina),
      original: o ? [o[1], o[2]] : item.original?.trim() ? [item.original.trim(), ''] : undefined,
    }
  })
  /** Del mismo autor, seguidas y sin página: basta con sumar el año. */
  const grupos: Pieza[][] = []
  for (const p of piezas) {
    const previo = grupos.at(-1)?.at(-1)
    const igual = (a?: Pieza) => a && !a.extra && !a.original && !a.sigla
    if (igual(p) && igual(previo) && nombreSolo(previo!) === nombreSolo(p)) grupos.at(-1)!.push(p)
    else grupos.push([p])
  }
  const salida: Trozo[] = []
  grupos.forEach((g, i) => {
    const [p] = g
    const fechas = g.map((x) => x.fecha).join(', ') + (p.extra && ', ' + p.extra)
    if (modo === 'parentesis') {
      if (i) salida.push({ t: '; ' })
      if (p.original) salida.push({ t: `${p.original.filter(Boolean).join(', ')}, como se citó en ` })
      salida.push(...p.n, { t: ', ' + fechas })
      return
    }
    if (i)
      salida.push({
        t: i < grupos.length - 1 ? ', ' : ` ${y(aTexto((p.original && [{ t: p.original[0] }]) || p.n))} `,
      })
    if (p.original)
      return salida.push(
        { t: `${p.original[0]} (${p.original[1] && p.original[1] + ', '}como se citó en ` },
        ...p.n,
        { t: `, ${fechas})` },
      )
    salida.push(...p.n, { t: ` (${p.sigla && p.sigla + ', '}${fechas})` })
  })
  return juntar(modo === 'parentesis' ? [{ t: '(' }, ...salida, { t: ')' }] : salida)
}
const nombreSolo = (p: Pieza) => aTexto(p.n).replace(/ \[.*?\]$/, '')

// ---------- En la lista ----------
const ORDINAL = /^(\d+)\s*(\.?\s*[ªa°º])?(\s*ed(ici[oó]n)?\.?)?$/i
export const edicion = (s: string) => {
  const n = s.match(ORDINAL)?.[1]
  return !s || n === '1' ? '' : n ? `${n}.ª${F}ed.` : s
}
export const DOI = /\b10\.\d{4,9}\/[^\s"<>]+/i
/** Un DOI siempre se escribe como enlace. */
export function enlace(s: string) {
  const doi = !/^https?:\/\/(?!(dx\.)?doi\.org)/i.test(s) && s.match(DOI)?.[0].replace(/[.,;)]+$/, '')
  if (doi) return 'https://doi.org/' + doi
  return !s || /^https?:\/\//i.test(s) ? s : 'https://' + s
}

/** La fuente tal como va en la lista de referencias. */
export function referencia(f: Fuente, c: Contexto): Trozo[] {
  const s: Trozo[] = []
  const poner = (t: string, i = false) => void (t && s.push({ t: s.length ? ' ' : '' }, { t, i }))
  /** Título en cursiva; sus datos y el punto final van en redonda. */
  const conDatos = (t: string, datos = '') => {
    poner(t, true)
    const fin = punto(datos ? `${t} ${datos}` : t).slice(t.length)
    if (t) s.push({ t: fin })
  }

  const edita = f.coordina && f.tipo === 'libro'
  const autores =
    listaAutores(f.autores, c.union) + (edita ? (f.autores.length > 1 ? ' (Eds.)' : ' (Ed.)') : '')
  const fecha = `(${fechaDe(f, c.letra.get(f.id))}).`
  const url = enlace(f.url)
  const igualAutor = (x: string) =>
    f.autores.some(
      (a) => esGrupo(a) && (plano(a.grupo) === plano(x) || (a.sigla && plano(a.sigla) === plano(x))),
    )
  // Una noticia firmada por el propio medio va como página web: sin repetirlo y con el titular en cursiva
  const suya = f.tipo === 'noticia' && (!f.en || igualAutor(f.en))
  const cursiva = suya || !/^(articulo|noticia|capitulo|ley)$/.test(f.tipo)
  const publica = f.editorial && !igualAutor(f.editorial) ? f.editorial : ''
  const datos = {
    libro: [edicion(f.edicion), f.volumen && `Vol.${F}${f.volumen}`].filter(Boolean).join(', '),
    informe: f.numero && (/\D{3}/.test(f.numero) ? f.numero : `Informe N.°${F}${f.numero}`),
    tesis: '',
    video: '',
  }[f.tipo as 'libro']
  const corchete =
    f.tipo === 'video'
      ? '[Video]'
      : f.tipo === 'tesis'
        ? url
          ? `[Tesis de ${f.grado || 'licenciatura'}${f.editorial && ', ' + f.editorial}]`
          : `[Tesis de ${f.grado || 'licenciatura'} no publicada]`
        : ''
  const extra = [datos && `(${datos})`, corchete].filter(Boolean).join(' ')
  const titulo = () => (cursiva ? conDatos(f.titulo, extra) : poner(punto(f.titulo)))

  if (f.autores.length) {
    poner(punto(autores))
    poner(fecha)
    titulo()
  } else {
    // Sin autor, el título pasa al primer lugar
    titulo()
    poner(fecha)
  }
  switch (f.tipo) {
    case 'articulo': {
      if (!f.en) break
      poner(f.en, true)
      if (f.volumen) {
        s.push({ t: ', ' }, { t: f.volumen, i: true })
        if (f.numero) s.push({ t: `(${f.numero})` })
      } else if (f.numero) s.push({ t: `, (${f.numero})` })
      const hojas = f.paginas.replace(/^pp?\.\s*/i, '').replace(/\s*[-–—]\s*/g, '-')
      // En internet muchos artículos no tienen páginas, sino un número: e0290767
      if (hojas) s.push({ t: ', ' + (/^[a-z]{1,4}\d{3,}$/i.test(hojas) ? `Artículo${F}${hojas}` : hojas) })
      s.push({ t: '.' })
      break
    }
    case 'capitulo': {
      if (f.en) {
        poner('En' + (f.editores.length ? ` ${listaEditores(f.editores, c.union)},` : ''))
        conDatos(
          f.en,
          [[edicion(f.edicion), pagina(f.paginas)].filter(Boolean).join(', ')].map((x) => x && `(${x})`)[0],
        )
      }
      poner(punto(f.editorial))
      break
    }
    case 'noticia':
      if (!suya) conDatos(f.en)
      break
    case 'web':
    case 'ley':
    case 'video':
      if (f.en && !igualAutor(f.en)) poner(punto(f.en))
      break
    case 'tesis':
      poner(punto(url ? f.en : f.editorial))
      break
    default:
      poner(punto(publica))
  }
  if (url)
    poner(
      f.tipo === 'web' && !f.fecha && f.consulta ? `Recuperado el ${fechaLarga(f.consulta)}, de ${url}` : url,
    )
  return juntar(s)
}

/** Nombre corto para mostrarla en una lista: García Márquez, 1967. */
export const resumenDe = (f: Fuente) => {
  const c: Contexto = { union: 'y', letra: new Map(), conIniciales: new Set(), cuantos: new Map() }
  const { n } = nombres(f, c, 'parentesis', new Set(f.autores.map((a) => (esGrupo(a) ? plano(a.grupo) : ''))))
  return `${aTexto(n)}, ${FICHAS[f.tipo].soloTexto ? fechaLarga(f.fecha) : anioCon(f)}`
}
