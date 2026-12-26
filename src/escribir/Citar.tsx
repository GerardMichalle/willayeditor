// Ventana para citar: se elige una fuente que ya se tiene, se trae con su DOI, ISBN o enlace, o se escriben sus datos.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as Tecla, type ReactNode } from 'react'
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  FileText,
  Globe,
  GraduationCap,
  Landmark,
  LoaderCircle,
  Mic,
  Newspaper,
  Pencil,
  Plus,
  Scale,
  Search,
  SquarePlay,
  Quote,
  X,
} from 'lucide-react'
import type { Node } from 'prosemirror-model'
import { aTexto, contextoDe, resumenDe, type Item, type Modo, type Trozo } from './apa'
import {
  entradasAMano,
  fuentesDe,
  normaDe,
  numerosCon,
  resumir,
  unionDe,
  vecesCitada,
  type AtributosCita,
} from './citas'
import { conNumeros, type Norma } from './formatos'
import {
  cambiarTipo,
  coincideCon,
  esGrupo,
  faltaEn,
  FICHAS,
  fuente,
  GRADOS,
  limpiarFuente,
  misFuentes,
  misma,
  olvidarFuente,
  plano,
  recordarFuentes,
  TIPOS,
  type Autor,
  type Fuente,
  type TipoFuente,
} from './fuentes'
import type { Escrita } from './guia'
import {
  claseDe,
  INSTITUCION,
  leerAutores,
  leerNombre,
  leerReferencia,
  quienes,
  reconocer,
  type Clase,
} from './importar'
import { citaDe, NORMAS, referenciaEn, vaEnLista } from './normas'
import './citar.css'

export const ICONOS: Record<TipoFuente, typeof BookOpen> = {
  libro: BookOpen,
  articulo: FileText,
  web: Globe,
  noticia: Newspaper,
  tesis: GraduationCap,
  informe: Landmark,
  capitulo: BookMarked,
  video: SquarePlay,
  ley: Scale,
  entrevista: Mic,
}
/** Las que más se citan aquí: al escribir el nombre o la sigla se completa lo que falta. */
const SIGLAS: [string, string][] = [
  ['INEI', 'Instituto Nacional de Estadística e Informática'],
  ['Minedu', 'Ministerio de Educación'],
  ['Minsa', 'Ministerio de Salud'],
  ['MEF', 'Ministerio de Economía y Finanzas'],
  ['Minam', 'Ministerio del Ambiente'],
  ['MIMP', 'Ministerio de la Mujer y Poblaciones Vulnerables'],
  ['MTPE', 'Ministerio de Trabajo y Promoción del Empleo'],
  ['BCRP', 'Banco Central de Reserva del Perú'],
  ['Sunedu', 'Superintendencia Nacional de Educación Superior Universitaria'],
  [
    'Indecopi',
    'Instituto Nacional de Defensa de la Competencia y de la Protección de la Propiedad Intelectual',
  ],
  ['OMS', 'Organización Mundial de la Salud'],
  ['OPS', 'Organización Panamericana de la Salud'],
  ['ONU', 'Organización de las Naciones Unidas'],
  ['Unesco', 'Organización de las Naciones Unidas para la Educación, la Ciencia y la Cultura'],
  ['Unicef', 'Fondo de las Naciones Unidas para la Infancia'],
  ['OIT', 'Organización Internacional del Trabajo'],
  ['Cepal', 'Comisión Económica para América Latina y el Caribe'],
  ['BID', 'Banco Interamericano de Desarrollo'],
  ['APA', 'American Psychological Association'],
]
const MESES =
  'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ')
const TRAER: Partial<Record<Clase, string>> = {
  doi: 'Traer los datos de este DOI',
  isbn: 'Traer los datos de este ISBN',
  enlace: 'Usar este enlace',
  referencia: 'Leer esta referencia',
  archivo: 'Agregar estas fuentes',
}
const hoy = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

const persona = (): Autor => ({ apellidos: '', nombres: '' })
const grupo = (): Autor => ({ grupo: '', sigla: '' })
const enBlanco = (a: Autor) => !(esGrupo(a) ? a.grupo + a.sigla : a.apellidos + a.nombres).trim()
function nueva(tipo: TipoFuente, x: Partial<Fuente> = {}) {
  const f = fuente({ tipo, ...x, consulta: x.consulta || hoy() })
  if (!f.autores.length && tipo !== 'ley')
    f.autores = [/^(web|informe|video)$/.test(tipo) ? grupo() : persona()]
  return f
}
/** De “García y Pérez, 2020” escrito a mano a una ficha empezada. */
function deEscrita(e: Escrita): Fuente {
  const autores = e.quien
    .replace(/\s*et\s+al\.?/i, '')
    .replace(/\[.*?\]/g, '')
    .split(/\s*,\s*|\s+(?:y|e|&)\s+/)
    .filter(Boolean)
    .map((n): Autor => {
      const sigla = SIGLAS.find(([s, g]) => plano(s) === plano(n) || plano(g) === plano(n))
      return sigla
        ? { grupo: sigla[1], sigla: sigla[0] }
        : INSTITUCION.test(n)
          ? { grupo: n, sigla: '' }
          : { apellidos: n, nombres: '' }
    })
  return nueva('libro', { autores, fecha: e.anio.match(/\d{4}/)?.[0] ?? '' })
}

const Texto = ({ x }: { x: Trozo[] }) =>
  x.map((r, i) => (r.i ? <em key={i}>{r.t}</em> : <span key={i}>{r.t}</span>))

export type PedidoCita = {
  /** Una cita del documento que se va a cambiar. */
  cita?: AtributosCita & { pos: number }
  /** Una escrita a mano que se va a completar. */
  escrita?: Escrita
  /** Solo la ficha: una fuente para corregir, o una nueva sin citarla todavía. */
  ficha?: Fuente | 'nueva'
  /** Dónde va a ir: con números, de ahí sale cuál le toca. */
  donde?: number
}
type Props = {
  doc: Node
  pedido: PedidoCita
  citar: (items: Item[], modo: Modo, nuevas: Fuente[]) => void
  guardar: (f: Fuente[]) => void
  close: () => void
}

export function Citar({ doc, pedido, citar, guardar, close }: Props) {
  const { cita, escrita } = pedido
  const union = unionDe(doc)
  const norma = normaDe(doc)
  const enLista = (f: Fuente) => vaEnLista(f, norma)
  const delTrabajo = useMemo(() => {
    const propias = fuentesDe(doc)
    // Las que se escribieron a mano en la lista también se pueden citar, si se leen sin perder nada
    const aMano = entradasAMano(doc).flatMap((t) => {
      const f = leerReferencia(t)
      const igual = f && plano(aTexto(referenciaEn(norma, f, contextoDe([f], union)))) === plano(t)
      return igual && !propias.some((p) => misma(p, f)) ? [f] : []
    })
    return [...propias, ...aMano]
  }, [doc])
  const [mias, setMias] = useState(misFuentes)
  const [nuevas, setNuevas] = useState<Fuente[]>([])
  const todas = [...nuevas, ...delTrabajo, ...mias]
  const de = (id: string) => todas.find((f) => f.id === id)

  /** ¿La cita escrita a mano es de una fuente que ya se tiene? */
  const [conocida] = useState(() => {
    if (!escrita) return
    const f = deEscrita(escrita)
    const primero = (x: Fuente) =>
      plano(x.autores[0] ? (esGrupo(x.autores[0]) ? x.autores[0].grupo : x.autores[0].apellidos) : x.titulo)
    return todas.find((x) => x.fecha.slice(0, 4) === f.fecha && primero(x) === primero(f))
  })
  const [elegidas, setElegidas] = useState<Item[]>(
    () => cita?.items ?? (conocida ? [{ id: conocida.id, pagina: escrita!.pagina }] : []),
  )
  const [modo, setModo] = useState<Modo>(cita?.modo ?? escrita?.modo ?? 'parentesis')
  const [ficha, setFicha] = useState<Fuente | undefined>(() =>
    pedido.ficha === 'nueva'
      ? nueva('libro')
      : (pedido.ficha ?? (escrita && !conocida ? deEscrita(escrita) : undefined)),
  )
  const directa = !!pedido.ficha || (!!escrita && !conocida)
  const [pagina, setPagina] = useState(escrita?.pagina ?? '')
  const [busca, setBusca] = useState('')
  const [red, setRed] = useState<{ de: string; lista: Fuente[] }>()
  const [cargando, setCargando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const caja = useRef<HTMLDivElement>(null)
  const turno = useRef(0)
  useEffect(() => () => void turno.current++, [])

  const volver = () => {
    if (!ficha || directa) return close()
    setFicha(undefined)
    setAviso('')
    setError('')
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      volver()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  })
  // Al pasar de la lista a la ficha, y al volver, se sigue escribiendo sin tocar el mouse
  const pantalla = ficha ? ficha.id : ''
  useEffect(() => {
    const vacio = [
      ...(caja.current?.querySelectorAll<HTMLInputElement>('input.field:not([type=date])') ?? []),
    ]
    ;(vacio.find((i) => !i.value) ?? vacio[0])?.focus()
  }, [pantalla])

  const clase = busca.trim() ? claseDe(busca) : 'titulo'
  const texto = clase === 'titulo' ? busca.trim() : ''
  const filtrar = (l: Fuente[]) => (texto ? l.filter((f) => coincideCon(f, texto)) : l)
  const grupos: [string, Fuente[], 'trabajo' | 'mias' | 'red'][] =
    clase === 'titulo'
      ? [
          [
            'En este trabajo',
            filtrar([...nuevas.filter((n) => !delTrabajo.some((d) => d.id === n.id)), ...delTrabajo]),
            'trabajo',
          ],
          [
            'Mis fuentes',
            filtrar(
              mias.filter((m) => !delTrabajo.some((d) => misma(d, m)) && !nuevas.some((n) => n.id === m.id)),
            ).slice(0, 40),
            'mias',
          ],
          ['En internet', red && red.de === texto ? red.lista : [], 'red'],
        ]
      : []
  const hayAlgo = delTrabajo.length + mias.length + nuevas.length > 0
  const primera = grupos.flatMap(([, l, que]) => l.map((f) => [f, que] as const))[0]

  async function traer(q: string, enFicha = false) {
    const mio = ++turno.current
    setCargando(true)
    setError('')
    setAviso('')
    try {
      const r = await reconocer(q)
      if (mio !== turno.current) return
      setAviso(r.aviso ?? '')
      if (claseDe(q) === 'titulo') {
        setRed({ de: q.trim(), lista: r.fuentes })
        if (!r.fuentes.length) setAviso('No apareció en los catálogos. Escribe sus datos con “Fuente nueva”')
      } else if (r.fuentes.length > 1) {
        recordarFuentes(r.fuentes)
        setMias(misFuentes())
        setBusca('')
        setAviso(`${r.fuentes.length} fuentes agregadas`)
      } else if (r.fuentes[0]) {
        const f = r.fuentes[0]
        const ya = todas.find((x) => misma(x, f))
        if (ya && !enFicha) {
          setBusca('')
          return elegir(ya, true)
        }
        if (!r.aviso) setAviso('Revisa que todo esté bien escrito')
        const lista = nueva(f.tipo, f)
        setFicha(enFicha && ficha ? { ...lista, id: ficha.id } : lista)
      }
    } catch (e) {
      if (mio === turno.current) setError((e as Error).message)
    } finally {
      if (mio === turno.current) setCargando(false)
    }
  }

  function elegir(f: Fuente, soloPoner = false) {
    setError('')
    setElegidas((l) =>
      l.some((i) => i.id === f.id) ? (soloPoner ? l : l.filter((i) => i.id !== f.id)) : [...l, { id: f.id }],
    )
    // Lista para poner la página, o para dar Enter y terminar
    if (!elegidas.some((i) => i.id === f.id))
      setTimeout(() => {
        const pie = caja.current?.querySelector('.citarPie')
        const fila = [...(pie?.querySelectorAll('.citarElegida') ?? [])].at(-1)
        ;(fila?.querySelector('input') ?? pie?.querySelector<HTMLElement>('.primary'))?.focus()
      })
  }
  const tocar = (f: Fuente, que: string) => {
    if (que !== 'red') return elegir(f)
    setAviso('Revisa que todo esté bien escrito')
    setFicha(nueva(f.tipo, f))
  }
  const cambiarItem = (id: string, x: Partial<Item>) =>
    setElegidas((l) => l.map((i) => (i.id === id ? { ...i, ...x } : i)))

  /** Cierra el trato: pone la cita con las fuentes que el documento aún no tiene. */
  function poner(items: Item[], extra: Fuente[] = []) {
    const usadas = items.flatMap((i) => extra.find((f) => f.id === i.id) ?? de(i.id) ?? [])
    const propias = fuentesDe(doc)
    recordarFuentes(usadas)
    citar(
      items.map(({ id, pagina, original }) => ({
        id,
        ...(pagina?.trim() && { pagina: pagina.trim() }),
        ...(original?.trim() && { original: original.trim() }),
      })),
      modo,
      usadas.filter((f) => extra.includes(f) || !propias.some((p) => p.id === f.id)),
    )
  }
  function guardarFicha() {
    const falta = faltaEn(ficha!)
    if (falta) {
      setError(falta)
      caja.current
        ?.querySelector<HTMLElement>(
          FICHAS[ficha!.tipo].soloTexto ? '.citarAutor input' : '.citarTitulo input',
        )
        ?.focus()
      return
    }
    let f = limpiarFuente(ficha!)
    const estaba = de(f.id)
    // Si ya la tenía, se completa esa y no se repite
    const repetida = !estaba && delTrabajo.find((x) => misma(x, f))
    if (repetida) f = { ...f, id: repetida.id, siempre: repetida.siempre }
    if (pedido.ficha) {
      recordarFuentes([f])
      guardar([f])
      return close()
    }
    if (estaba) {
      recordarFuentes([f])
      setMias(misFuentes())
      if (fuentesDe(doc).some((x) => x.id === f.id)) guardar([f])
      else setNuevas((l) => [f, ...l.filter((x) => x.id !== f.id)])
      return volver()
    }
    poner([...elegidas.filter((i) => i.id !== f.id), { id: f.id, pagina }], [f])
  }

  // Cómo quedaría, contando lo que ya se cita en el documento
  const muestra = (items: Item[], como: Modo, extra?: Fuente) => {
    const mapa = new Map<string, Fuente>()
    const citadas = vecesCitada(doc)
    for (const f of fuentesDe(doc)) if (citadas.has(f.id)) mapa.set(f.id, f)
    for (const i of items) {
      const f = i.id === extra?.id ? extra : de(i.id)
      if (f) mapa.set(f.id, limpiarFuente(f))
    }
    const vistas = new Set(
      resumir(doc)
        .citas.filter((c) => !cita || c.pos < cita.pos)
        .flatMap((c) => (c.node.attrs.items as Item[]).flatMap((i) => mapa.get(i.id)?.autores ?? []))
        .flatMap((a) => (esGrupo(a) ? [plano(a.grupo)] : [])),
    )
    const buscar = (id: string) => mapa.get(id) ?? de(id)
    const lugar = cita?.pos ?? escrita?.en?.desde ?? pedido.donde ?? Infinity
    const hasta = cita ? cita.pos + 1 : (escrita?.en?.hasta ?? lugar)
    const numeros = conNumeros(norma)
      ? numerosCon(doc, items, { desde: lugar, hasta }, buscar)
      : new Map<string, number>()
    return citaDe(
      norma,
      items,
      como,
      buscar,
      contextoDe([...mapa.values()], union),
      (id) => numeros.get(id),
      vistas,
    )
  }
  const modos = (items: Item[], extra?: Fuente) => (
    <div className="citarModos" role="radiogroup" aria-label="Cómo se cita">
      {(
        [
          ['parentesis', conNumeros(norma) ? 'Solo el número' : 'Entre paréntesis'],
          ['narrativa', conNumeros(norma) ? 'Con el autor' : 'Dentro de la oración'],
        ] as const
      ).map(([id, n]) => (
        <button key={id} type="button" role="radio" aria-checked={modo === id} onClick={() => setModo(id)}>
          <span>
            <Texto x={muestra(items, id, extra)} />
          </span>
          <small>{n}</small>
        </button>
      ))}
    </div>
  )

  const titulo = ficha
    ? de(ficha.id) || (pedido.ficha && pedido.ficha !== 'nueva')
      ? 'Cambiar fuente'
      : 'Fuente nueva'
    : cita
      ? 'Cambiar cita'
      : 'Citar'
  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox toolStep citar" role="dialog" aria-modal="true" aria-label={titulo} ref={caja}>
        <div className="dialogTitle">
          {ficha && !directa ? (
            <button className="citarVolver" title="Volver" onClick={volver}>
              <ArrowLeft />
            </button>
          ) : (
            <Quote />
          )}
          {titulo}
          <button title="Cerrar" onClick={close}>
            <X />
          </button>
        </div>
        {ficha ? (
          <form
            className="toolBody"
            onSubmit={(e) => {
              e.preventDefault()
              guardarFicha()
            }}
          >
            {aviso && <p className="citarAviso">{aviso}</p>}
            <Ficha
              f={ficha}
              poner={(x) => {
                setError('')
                setFicha(x)
              }}
              norma={norma}
              cargando={cargando}
              traer={(q) => traer(q, true)}
            />
            {!faltaEn(ficha) && (
              <div className="citarVista" aria-live="polite">
                {!enLista(ficha) ? (
                  <small>Va solo en el texto, no en la lista de referencias</small>
                ) : (
                  <>
                    <small>
                      Así irá en tu lista de referencias{norma !== 'apa' && ', en ' + NORMAS[norma].nombre}
                    </small>
                    <p>
                      <Texto
                        x={referenciaEn(
                          norma,
                          limpiarFuente(ficha),
                          contextoDe([limpiarFuente(ficha)], union),
                        )}
                      />
                    </p>
                  </>
                )}
              </div>
            )}
            {!pedido.ficha && !de(ficha.id) && !faltaEn(ficha) && (
              <div className="citarPie">
                {!FICHAS[ficha.tipo].soloTexto && <Pagina valor={pagina} poner={setPagina} />}
                {(!escrita || escrita.en) &&
                  modos([...elegidas, { id: ficha.id, pagina }], limpiarFuente(ficha))}
              </div>
            )}
            {error && (
              <div role="alert" className="error2">
                {error}
              </div>
            )}
            <div className="buttons">
              <button type="button" className="toolCancel" onClick={volver}>
                {directa ? 'Cancelar' : 'Volver'}
              </button>
              <button className="primary">
                <Check />
                {pedido.ficha || de(ficha.id)
                  ? 'Guardar'
                  : escrita && !escrita.en
                    ? 'Agregar a la lista'
                    : 'Guardar y citar'}
              </button>
            </div>
          </form>
        ) : (
          <div className="toolBody">
            <div className="citarBuscar">
              <Search />
              <input
                className="field"
                type="text"
                aria-label="Buscar una fuente"
                placeholder="Título, autor, DOI, ISBN o enlace"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value)
                  setAviso('')
                  setError('')
                }}
                // Una referencia o un archivo pegado conserva sus renglones
                onPaste={(e) => {
                  const t = e.clipboardData.getData('text')
                  if (!/\n/.test(t.trim()) || claseDe(t) === 'titulo') return
                  e.preventDefault()
                  traer(t)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    caja.current?.querySelector<HTMLElement>('.citarLista button')?.focus()
                  }
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  if (clase !== 'titulo') traer(busca)
                  else if (texto && primera) tocar(...primera)
                  else if (texto.length > 3) traer(texto)
                }}
              />
              {cargando && <LoaderCircle className="citarGira" />}
            </div>
            <Lista>
              {clase !== 'titulo' && (
                <button className="citarTraer" disabled={cargando} onClick={() => traer(busca)}>
                  <Plus />
                  {TRAER[clase]}
                </button>
              )}
              {grupos.map(
                ([nombre, lista, que]) =>
                  lista.length > 0 && (
                    <div key={nombre} role="group" aria-label={nombre}>
                      <b>{nombre}</b>
                      {lista.map((f) => {
                        const I = ICONOS[f.tipo]
                        const puesta = elegidas.some((i) => i.id === f.id)
                        return (
                          <div className="citarFila" key={f.id}>
                            <button
                              aria-pressed={que === 'red' ? undefined : puesta}
                              onClick={() => tocar(f, que)}
                            >
                              {puesta ? <Check /> : <I />}
                              <span>
                                <strong>
                                  {que === 'red'
                                    ? `${quienes(f) || 'Sin autor'}, ${f.fecha.slice(0, 4) || 's. f.'}`
                                    : resumenDe(f)}
                                </strong>
                                <small>{f.titulo || FICHAS[f.tipo].nombre}</small>
                              </span>
                            </button>
                            {que !== 'red' && (
                              <button title="Cambiar sus datos" onClick={() => setFicha(f)}>
                                <Pencil />
                              </button>
                            )}
                            {que === 'mias' && (
                              <button
                                title="Quitar de mis fuentes"
                                onClick={() => {
                                  olvidarFuente(f.id)
                                  setMias(misFuentes())
                                  setElegidas((l) => l.filter((i) => i.id !== f.id))
                                }}
                              >
                                <X />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ),
              )}
              {texto.length > 3 && red?.de !== texto && (
                <button className="citarTraer" disabled={cargando} onClick={() => traer(texto)}>
                  <Globe />
                  <span>Buscar “{texto}” en internet</span>
                </button>
              )}
            </Lista>
            {aviso && (
              <p className="citarAviso" role="status">
                {aviso}
              </p>
            )}
            {error && (
              <div role="alert" className="error2">
                {error}
              </div>
            )}
            {!elegidas.length &&
              (hayAlgo || texto ? (
                <button
                  className="citarNueva"
                  onClick={() => setFicha(nueva('libro', texto ? { titulo: texto } : {}))}
                >
                  <Plus />
                  Fuente nueva
                </button>
              ) : (
                clase === 'titulo' && (
                  <div className="citarTipos" role="group" aria-label="Qué vas a citar">
                    {TIPOS.map((t) => {
                      const I = ICONOS[t]
                      return (
                        <button key={t} onClick={() => setFicha(nueva(t))}>
                          <I />
                          {FICHAS[t].nombre}
                        </button>
                      )
                    })}
                  </div>
                )
              ))}
            {elegidas.length > 0 && (
              <form
                className="citarPie"
                onSubmit={(e) => {
                  e.preventDefault()
                  poner(elegidas)
                }}
              >
                {elegidas.map((i) => {
                  const f = de(i.id)
                  return (
                    f && (
                      <div className="citarElegida" key={i.id}>
                        <strong title={f.titulo}>{resumenDe(f)}</strong>
                        {FICHAS[f.tipo].soloTexto ? (
                          <span />
                        ) : (
                          <Pagina valor={i.pagina ?? ''} poner={(pagina) => cambiarItem(i.id, { pagina })} />
                        )}
                        <button
                          type="button"
                          title="No citar esta"
                          onClick={() => setElegidas((l) => l.filter((x) => x.id !== i.id))}
                        >
                          <X />
                        </button>
                        {!FICHAS[f.tipo].soloTexto && (
                          <DeOtro i={i} poner={(original) => cambiarItem(i.id, { original })} />
                        )}
                      </div>
                    )
                  )
                })}
                {modos(elegidas)}
                <div className="buttons">
                  <button type="button" className="toolCancel" onClick={close}>
                    Cancelar
                  </button>
                  <button className="primary">
                    <Check />
                    {cita ? 'Guardar cambio' : 'Citar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** Las flechas recorren la lista; la de arriba en la primera vuelve al buscador. */
function Lista({ children }: { children: ReactNode }) {
  return (
    <div
      className="citarLista"
      onKeyDown={(e: Tecla<HTMLDivElement>) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const filas = [
          ...e.currentTarget.querySelectorAll<HTMLElement>('.citarFila > button:first-child, .citarTraer'),
        ]
        const i = filas.findIndex(
          (f) => f === document.activeElement || f.parentElement?.contains(document.activeElement),
        )
        const n = i + (e.key === 'ArrowDown' ? 1 : -1)
        if (n < 0) e.currentTarget.parentElement?.querySelector<HTMLElement>('.citarBuscar input')?.focus()
        else filas[Math.min(n, filas.length - 1)]?.focus()
      }}
    >
      {children}
    </div>
  )
}
const Pagina = ({ valor, poner }: { valor: string; poner: (v: string) => void }) => (
  <label className="citarPagina">
    Página
    <input
      className="field"
      value={valor}
      maxLength={30}
      placeholder="Opcional"
      title="15, 15-20, párr. 3, cap. 2 o 1:25"
      onChange={(e) => poner(e.target.value)}
    />
  </label>
)
/** Una idea de otra persona que se leyó en esta fuente. */
function DeOtro({ i, poner }: { i: Item; poner: (v: string) => void }) {
  const [abierto, setAbierto] = useState(!!i.original)
  return abierto ? (
    <label className="citarOtro">
      La idea es de
      <input
        className="field"
        autoFocus={!i.original}
        value={i.original ?? ''}
        placeholder="Ayala, 1983"
        onChange={(e) => poner(e.target.value)}
      />
    </label>
  ) : (
    <button type="button" className="citarEnlace" onClick={() => setAbierto(true)}>
      Aquí citan a otro autor
    </button>
  )
}

// ---------- Datos de una fuente ----------
function Ficha({
  f,
  norma,
  poner,
  cargando,
  traer,
}: {
  f: Fuente
  norma: Norma
  poner: (f: Fuente) => void
  cargando: boolean
  traer: (q: string) => void
}) {
  const d = FICHAS[f.tipo]
  const [y = '', m = '', dia = ''] = f.fecha.split('-')
  const conFecha = (a: string, b: string, c: string) =>
    poner({ ...f, fecha: a.trim() ? [a, b, b && c].filter(Boolean).join('-') : '' })
  const cortos = d.campos.filter(([, , , corto]) => corto)
  const largos = d.campos.filter(([, , , corto]) => !corto)
  const campo = ([k, nombre, ejemplo]: (typeof d.campos)[number]) => (
    <label key={k}>
      {nombre}
      <input
        className="field"
        value={f[k]}
        placeholder={ejemplo}
        inputMode={k === 'url' ? 'url' : undefined}
        onChange={(e) => poner({ ...f, [k]: e.target.value })}
      />
    </label>
  )
  const porTraer = !f.titulo && f.url && (claseDe(f.url) === 'doi' || /youtu\.?be/.test(f.url))
  return (
    <>
      <label>
        Tipo
        <select
          className="field"
          value={f.tipo}
          onChange={(e) => {
            const tipo = e.target.value as TipoFuente
            // Sin autor todavía, se ofrece el que suele tener: una persona en un libro, una institución en un informe
            const autores = f.autores.every(enBlanco) ? nueva(tipo).autores : f.autores
            poner({ ...cambiarTipo(f, tipo), autores })
          }}
        >
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {FICHAS[t].nombre}
            </option>
          ))}
        </select>
      </label>
      <Autores
        nombre={d.autor}
        lista={f.autores}
        poner={(autores) => poner({ ...f, autores })}
        soloPersonas={d.soloTexto}
      />
      {f.tipo === 'libro' && f.autores.some((a) => !enBlanco(a)) && (
        <label className="si">
          <input
            type="checkbox"
            checked={f.coordina}
            onChange={(e) => poner({ ...f, coordina: e.target.checked })}
          />
          {f.autores.length > 1 ? 'Son editores o coordinadores' : 'Es editor o coordinador'}
        </label>
      )}
      {d.titulo && (
        <label className="citarTitulo">
          {d.titulo}
          <input
            className="field"
            value={f.titulo}
            placeholder={d.ejemplo}
            onChange={(e) => poner({ ...f, titulo: e.target.value })}
          />
        </label>
      )}
      <div className="citarCortos">
        <label>
          Año
          <input
            className="field"
            value={y}
            inputMode="numeric"
            maxLength={12}
            placeholder={d.soloTexto ? '2026' : 'Sin fecha'}
            onChange={(e) => conFecha(e.target.value.replace(/-/g, ''), m, dia)}
          />
        </label>
        {d.dia && (
          <>
            <label>
              Mes
              <select
                className="field"
                value={m}
                disabled={!y}
                onChange={(e) => conFecha(y, e.target.value, dia)}
              >
                <option value="">Sin mes</option>
                {MESES.map((n, i) => (
                  <option key={n} value={String(i + 1).padStart(2, '0')}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Día
              <input
                className="field"
                value={dia}
                disabled={!m}
                inputMode="numeric"
                maxLength={2}
                onChange={(e) => conFecha(y, m, e.target.value.replace(/\D/g, ''))}
              />
            </label>
          </>
        )}
        {cortos.map(campo)}
        {f.tipo === 'tesis' && (
          <label>
            Grado
            <select
              className="field"
              value={f.grado}
              onChange={(e) => poner({ ...f, grado: e.target.value })}
            >
              {[...new Set([...GRADOS, f.grado || 'licenciatura'])].map((g) => (
                <option key={g} value={g}>
                  {g[0].toUpperCase() + g.slice(1)}
                </option>
              ))}
            </select>
          </label>
        )}
        {d.lugar && conNumeros(norma) && (
          <label>
            Ciudad
            <input
              className="field"
              value={f.lugar ?? ''}
              placeholder={d.lugar}
              onChange={(e) => poner({ ...f, lugar: e.target.value })}
            />
          </label>
        )}
        {(conNumeros(norma) ? !!f.url : f.tipo === 'web' && !y) && (
          <label>
            Día que la viste
            <input
              className="field"
              type="date"
              value={f.consulta}
              onChange={(e) => poner({ ...f, consulta: e.target.value })}
            />
          </label>
        )}
      </div>
      {d.editores && (
        <Autores
          nombre="Editor del libro"
          lista={f.editores}
          poner={(editores) => poner({ ...f, editores })}
          soloPersonas
        />
      )}
      {largos.map(campo)}
      {porTraer && (
        <button type="button" className="citarTraer" disabled={cargando} onClick={() => traer(f.url)}>
          {cargando ? <LoaderCircle className="citarGira" /> : <Plus />}
          Completar con este enlace
        </button>
      )}
    </>
  )
}

function Autores({
  nombre,
  lista,
  poner,
  soloPersonas,
}: {
  nombre: string
  lista: Autor[]
  poner: (l: Autor[]) => void
  soloPersonas?: boolean
}) {
  const caja = useRef<HTMLFieldSetElement>(null)
  const cambiar = (i: number, x: Partial<Autor>) =>
    poner(lista.map((a, k) => (k === i ? ({ ...a, ...x } as Autor) : a)))
  const sumar = (a: Autor) => {
    // Una fila en blanco se aprovecha
    poner(lista.length && enBlanco(lista.at(-1)!) ? [...lista.slice(0, -1), a] : [...lista, a])
    setTimeout(() =>
      [...(caja.current?.querySelectorAll<HTMLElement>('.citarAutor') ?? [])]
        .at(-1)
        ?.querySelector('input')
        ?.focus(),
    )
  }
  return (
    <fieldset className="citarAutores" ref={caja}>
      <legend>
        {lista.length > 1 && !/,| o /.test(nombre) ? nombre.replace(/^(Autor|Editor)/, '$1es') : nombre}
      </legend>
      {lista.map((a, i) => (
        <div className="citarAutor" key={i}>
          {esGrupo(a) ? (
            <>
              <input
                className="field"
                aria-label="Nombre de la institución"
                placeholder="Nombre de la institución"
                list="citarSiglas"
                value={a.grupo}
                onChange={(e) => {
                  const v = e.target.value
                  const s = SIGLAS.find(([, g]) => g === v)
                  cambiar(i, { grupo: v, ...(s && !a.sigla && { sigla: s[0] }) })
                }}
                onBlur={() => {
                  const s = SIGLAS.find(
                    ([x, g]) => plano(x) === plano(a.grupo) || plano(g) === plano(a.grupo),
                  )
                  if (s) cambiar(i, { grupo: s[1], sigla: a.sigla || s[0] })
                }}
              />
              <input
                className="field"
                aria-label="Sigla"
                placeholder="Sigla"
                value={a.sigla}
                onChange={(e) => cambiar(i, { sigla: e.target.value })}
              />
            </>
          ) : (
            <>
              <input
                className="field"
                aria-label="Apellidos"
                placeholder="Apellidos"
                value={a.apellidos}
                onChange={(e) => cambiar(i, { apellidos: e.target.value })}
                // “García, J., & Pérez, M.” pegado de otra parte llena todas las filas
                onPaste={(e) => {
                  const t = e.clipboardData.getData('text')
                  const l = /,/.test(t) ? leerAutores(t) : undefined
                  if (!l?.length || l.some(esGrupo)) return
                  e.preventDefault()
                  poner([...lista.slice(0, i), ...l, ...lista.slice(i + 1)])
                }}
                onBlur={() => {
                  if (/,\s*\S/.test(a.apellidos) && !a.nombres) cambiar(i, leerNombre(a.apellidos))
                }}
              />
              <input
                className="field"
                aria-label="Nombres"
                placeholder="Nombres"
                value={a.nombres}
                onChange={(e) => cambiar(i, { nombres: e.target.value })}
              />
            </>
          )}
          <button type="button" title="Quitar" onClick={() => poner(lista.filter((_, k) => k !== i))}>
            <X />
          </button>
        </div>
      ))}
      <div className="citarMas">
        <button type="button" onClick={() => sumar(persona())}>
          <Plus />
          {lista.length ? 'Otra persona' : 'Persona'}
        </button>
        {!soloPersonas && (
          <button type="button" onClick={() => sumar(grupo())}>
            <Plus />
            Institución
          </button>
        )}
      </div>
      {!soloPersonas && (
        <datalist id="citarSiglas">
          {SIGLAS.map(([s, g]) => (
            <option key={s} value={g} label={s} />
          ))}
        </datalist>
      )}
    </fieldset>
  )
}
