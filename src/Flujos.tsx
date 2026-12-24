// Flujos en 1 clic: varios pasos seguidos sobre uno o muchos PDF, que se guardan para repetirlos.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { zipSync } from 'fflate'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  Check,
  CirclePlay,
  FilePlus2,
  FileText,
  LoaderCircle,
  Save,
  TriangleAlert,
  X,
} from 'lucide-react'
import { IconoFlujo } from './IconosHerramientas'
import { contarExportacion, documentoActual, marcasPara } from './plan'
import { api, prepareDoc, save, spec, type Doc, type Sheet } from './model'
import {
  guardarFlujos,
  iguales,
  leerDatos,
  leerFlujos,
  LISTOS,
  MAX_ARCHIVOS,
  paraMotor,
  PARTES,
  proponerNombre,
  sinExtension,
  sinRepetir,
  VACIO,
  type Flujo,
  type Parte,
  type Pasos,
} from './flujoModelo'

type Props = { doc: Doc; pages: Sheet[]; close: () => void }
// Sin `file` es el documento abierto, con los cambios que tenga
type Entrada = { id: string; nombre: string; file?: File }
type Salida = {
  id: string
  nombre: string
  origen: string
  blob?: Blob
  antes: number
  marca: string
  hallado: boolean
  error?: string
}
const kb = (bytes: number) =>
  bytes > 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : Math.ceil(bytes / 1024) + ' KB'

function Paso({
  titulo,
  detalle,
  on,
  cambiar,
  children,
}: {
  titulo: string
  detalle: string
  on: boolean
  cambiar: (on: boolean) => void
  children?: ReactNode
}) {
  return (
    <div className={'flujoPaso' + (on ? ' activo' : '')}>
      <label>
        <input type="checkbox" checked={on} onChange={(e) => cambiar(e.target.checked)} />
        <span>
          <b>{titulo}</b>
          <small>{detalle}</small>
        </span>
      </label>
      {on && children && <div className="flujoOpciones">{children}</div>}
    </div>
  )
}

export function Flujos({ doc, pages, close }: Props) {
  const [archivos, setArchivos] = useState<Entrada[]>([{ id: 'abierto', nombre: doc.name }])
  const [pasos, setPasos] = useState<Pasos>(VACIO)
  const [mios, setMios] = useState(leerFlujos)
  const [clave, setClave] = useState('')
  const [guardando, setGuardando] = useState<string>()
  const [avance, setAvance] = useState<{ n: number; total: number }>()
  const [salidas, setSalidas] = useState<Salida[]>()
  const [hecho, setHecho] = useState(''),
    [error, setError] = useState('')
  const parar = useRef(false)
  const ocupado = !!avance

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ocupado) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [ocupado, close])
  useEffect(() => () => void (parar.current = true), [])

  const poner = (delta: Partial<Pasos>) => {
    setError('')
    setPasos({ ...pasos, ...delta })
  }
  function sumar(files: FileList | null) {
    if (!files?.length) return
    setError('')
    const nuevos = [...files].map((file) => ({
      id: [file.name, file.size, file.lastModified].join('|'),
      nombre: file.name,
      file,
    }))
    const lista = [...archivos, ...nuevos.filter((n) => !archivos.some((a) => a.id === n.id))]
    if (lista.length > MAX_ARCHIVOS) setError('Puedes procesar hasta ' + MAX_ARCHIVOS + ' PDF por vez')
    setArchivos(lista.slice(0, MAX_ARCHIVOS))
  }
  function mover(n: number, delta: number) {
    const lista = [...archivos]
    lista.splice(n + delta, 0, ...lista.splice(n, 1))
    setArchivos(lista)
  }
  function guardar() {
    const nombre = guardando?.trim()
    if (!nombre) return
    // Con el mismo nombre se actualiza el que ya existía
    const igual = mios.find((f) => f.nombre.toLowerCase() === nombre.toLowerCase())
    const flujo: Flujo = { id: igual?.id ?? crypto.randomUUID(), nombre, pasos }
    const lista = igual ? mios.map((f) => (f === igual ? flujo : f)) : [...mios, flujo]
    if (!guardarFlujos(lista)) return setError('Este navegador no permite guardar flujos')
    setMios(lista)
    setGuardando(undefined)
  }
  function olvidar(id: string) {
    const lista = mios.filter((f) => f.id !== id)
    guardarFlujos(lista)
    setMios(lista)
  }

  // Abre cada archivo, le aplica los pasos y lo cierra: solo queda en memoria el resultado
  async function procesar(entrada: Entrada, marca: string, extras: File[]): Promise<Salida> {
    const salida: Salida = {
      id: entrada.id,
      nombre: sinExtension(entrada.nombre),
      origen: entrada.nombre,
      antes: 0,
      marca,
      hallado: true,
    }
    let abierto: Doc | undefined
    try {
      if (entrada.file) {
        const data = new FormData()
        data.set('file', entrada.file)
        abierto = prepareDoc(await (await api('open', data)).json())
      }
      const hojas = abierto?.pages ?? pages
      if (pasos.renombrar.on) {
        const propuesta = proponerNombre(pasos.renombrar.partes, leerDatos(hojas), entrada.nombre)
        salida.nombre = propuesta.nombre
        salida.hallado = propuesta.hallado
      } else if (extras.length) salida.nombre += ' - Unido'
      const data = new FormData()
      data.set('key', (abierto ?? doc).key)
      data.set('pages', new Blob([JSON.stringify(hojas.map((p) => spec(p)))]))
      data.set('options', JSON.stringify({ steps: paraMotor(pasos, clave), marca }))
      data.set('action', 'flow')
      data.set('current', '0')
      extras.forEach((f) => data.append('extra', f, f.name))
      const res = await api('tools', data)
      salida.antes = Number(res.headers.get('X-Original-Size')) + extras.reduce((n, f) => n + f.size, 0)
      salida.blob = await res.blob()
    } catch (e) {
      const motivo = (e as Error).message
      salida.error = /contraseña/i.test(motivo) && entrada.file ? 'Tiene contraseña. Ábrelo aparte' : motivo
    } finally {
      if (abierto) api('close', { keys: [abierto.key] }).catch(() => {})
    }
    return salida
  }
  async function ejecutar() {
    if (ocupado) return
    setError('')
    setHecho('')
    if (!archivos.length) return setError('Añade al menos un PDF')
    if (pasos.unir && archivos.length < 2) return setError('Para unir, añade otro PDF a la lista')
    if (!pasos.unir && !paraMotor(pasos, clave).length && !pasos.renombrar.on)
      return setError('Elige al menos un paso')
    if (pasos.marca.on && !pasos.marca.texto.trim()) return setError('Escribe la marca de agua')
    if (pasos.proteger && !clave.trim()) return setError('Escribe la contraseña para proteger')
    // Al unir, el primero de la lista recibe a los demás. El documento abierto se exporta con sus cambios.
    let tanda = archivos,
      extras: File[] = []
    parar.current = false
    setAvance({ n: 0, total: pasos.unir ? 1 : archivos.length })
    const listas: Salida[] = []
    try {
      if (pasos.unir) {
        tanda = archivos.slice(0, 1)
        for (const a of archivos.slice(1)) extras.push(a.file ?? (await exportarAbierto()))
      }
      const marcas = marcasPara(tanda.map((a) => (a.file ? a.id : documentoActual())))
      for (const [n, entrada] of tanda.entries()) {
        if (parar.current) break
        setAvance({ n: n + 1, total: tanda.length })
        listas.push(await procesar(entrada, marcas[n], extras))
      }
      if (!listas.length) return
      const buenas = listas.filter((s) => s.blob)
      if (!buenas.length && listas.length === 1) return setError(listas[0].error!)
      setSalidas(listas)
      // Con nombres propuestos se revisa antes; si no, se descarga de una vez
      if (!pasos.renombrar.on && buenas.length && !parar.current) await descargar(listas)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setAvance(undefined)
    }
  }
  async function exportarAbierto() {
    const res = await api('export', { key: doc.key, pages: pages.map((p) => spec(p)) })
    return new File([await res.blob()], doc.name, { type: 'application/pdf' })
  }
  async function descargar(lista: Salida[]) {
    const buenas = lista.filter((s) => s.blob)
    const nombres = sinRepetir(buenas.map((s) => s.nombre))
    try {
      if (buenas.length === 1) {
        if (!(await save(buenas[0].blob!, nombres[0]))) return
      } else {
        const partes: Record<string, [Uint8Array, { level: 0 }]> = {}
        for (const [n, s] of buenas.entries())
          partes[nombres[n]] = [new Uint8Array(await s.blob!.arrayBuffer()), { level: 0 }]
        const zip = new Blob([zipSync(partes) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
        if (!(await save(zip, 'Willay Editor - ' + buenas.length + ' PDF.zip'))) return
      }
      buenas.forEach((s) => contarExportacion(s.marca, s.id === 'abierto' ? documentoActual() : s.id))
      setHecho(buenas.length === 1 ? 'PDF descargado' : buenas.length + ' PDF descargados en un ZIP')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const buenas = salidas?.filter((s) => s.blob) ?? []
  const selladas = buenas.filter((s) => s.marca).length
  const todos = [...LISTOS, ...mios]
  const elegido = todos.find((f) => iguales(f.pasos, pasos))
  const hayPasos = pasos.unir || pasos.renombrar.on || paraMotor(pasos, clave).length > 0

  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (!ocupado && e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox flujoBox" role="dialog" aria-modal="true" aria-label="Flujos en 1 clic">
        <div className="dialogTitle">
          <IconoFlujo />
          Flujos en 1 clic
          <button title="Cerrar" disabled={ocupado} onClick={close}>
            <X />
          </button>
        </div>
        <div className="toolBody">
          {salidas ? (
            <div className="cambia">
              <p>
                {pasos.renombrar.on
                  ? 'Revisa los nombres antes de descargar. Puedes corregir cualquiera'
                  : 'Este es el resultado de tu flujo'}
              </p>
              <ul className="flujoSalidas">
                {salidas.map((s, n) => (
                  <li key={s.id} className={s.error ? 'fallo' : ''}>
                    {s.error ? <TriangleAlert /> : <FileText />}
                    <div>
                      {s.error ? (
                        <b>{s.origen}</b>
                      ) : (
                        <input
                          className="field"
                          aria-label={'Nombre para ' + s.origen}
                          value={s.nombre}
                          maxLength={120}
                          onChange={(e) =>
                            setSalidas(
                              salidas.map((o, m) => (m === n ? { ...o, nombre: e.target.value } : o)),
                            )
                          }
                        />
                      )}
                      <small>
                        {s.error ??
                          (s.hallado ? '' : 'No se encontraron datos, queda el nombre original · ') +
                            (pasos.renombrar.on && s.hallado ? s.origen + ' · ' : '') +
                            (kb(s.blob!.size) !== kb(s.antes) && s.blob!.size < s.antes
                              ? kb(s.antes) + ' → ' + kb(s.blob!.size)
                              : kb(s.blob!.size)) +
                            (s.marca ? ' · con sello del plan gratis' : '')}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
              {selladas > 0 && (
                <p className="toolNote">
                  <FileText />
                  {selladas === 1 ? '1 PDF lleva' : selladas + ' PDF llevan'} el sello porque ya usaste tus
                  documentos sin marca de este mes
                </p>
              )}
            </div>
          ) : (
            <>
              <p>Elige los pasos una vez, guárdalos y repítelos con todos los PDF que quieras</p>
              <div className="flujoLista" role="group" aria-label="Flujos guardados">
                {todos.map((f) => (
                  <span key={f.id} className={elegido === f ? 'elegido' : ''}>
                    <button
                      aria-pressed={elegido === f}
                      disabled={ocupado}
                      onClick={() => {
                        setError('')
                        setPasos(f.pasos)
                      }}
                    >
                      {f.nombre}
                    </button>
                    {mios.includes(f) && (
                      <button
                        className="olvidar"
                        title={'Borrar el flujo ' + f.nombre}
                        disabled={ocupado}
                        onClick={() => olvidar(f.id)}
                      >
                        <X />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <span className="firmaTitulo">
                Archivos · <span className="loteCuenta">{archivos.length}</span>
              </span>
              <ul className="flujoArchivos">
                {archivos.map((a, n) => (
                  <li key={a.id}>
                    <FileText />
                    <b>{a.nombre}</b>
                    {!a.file && <small>abierto</small>}
                    {pasos.unir && archivos.length > 1 && (
                      <>
                        <button
                          title={'Subir ' + a.nombre}
                          disabled={ocupado || !n}
                          onClick={() => mover(n, -1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          title={'Bajar ' + a.nombre}
                          disabled={ocupado || n === archivos.length - 1}
                          onClick={() => mover(n, 1)}
                        >
                          <ArrowDown />
                        </button>
                      </>
                    )}
                    <button
                      title={'Quitar ' + a.nombre}
                      disabled={ocupado}
                      onClick={() => setArchivos(archivos.filter((o) => o !== a))}
                    >
                      <X />
                    </button>
                  </li>
                ))}
              </ul>
              <label className="pickPdf">
                <FilePlus2 />
                Añadir más PDF
                <input
                  aria-label="Añadir PDF al flujo"
                  type="file"
                  accept=".pdf"
                  multiple
                  disabled={ocupado}
                  onChange={(e) => {
                    sumar(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>

              <span className="firmaTitulo">Pasos</span>
              <fieldset className="flujoPasos" disabled={ocupado}>
                <Paso
                  titulo="Unir todo en un PDF"
                  detalle="En el orden de la lista"
                  on={pasos.unir}
                  cambiar={(unir) => poner({ unir })}
                />
                <Paso
                  titulo="Marca de agua"
                  detalle="Texto diagonal en todas las páginas"
                  on={pasos.marca.on}
                  cambiar={(on) => poner({ marca: { ...pasos.marca, on } })}
                >
                  <input
                    className="field"
                    aria-label="Texto de la marca de agua"
                    value={pasos.marca.texto}
                    maxLength={100}
                    onChange={(e) => poner({ marca: { on: true, texto: e.target.value } })}
                  />
                </Paso>
                <Paso
                  titulo="Numerar páginas"
                  detalle="Desde el 1, al pie"
                  on={pasos.numerar.on}
                  cambiar={(on) => poner({ numerar: { ...pasos.numerar, on } })}
                >
                  <select
                    className="field"
                    aria-label="Posición del número"
                    value={pasos.numerar.posicion}
                    onChange={(e) =>
                      poner({
                        numerar: { on: true, posicion: e.target.value as Pasos['numerar']['posicion'] },
                      })
                    }
                  >
                    <option value="left">Izquierda</option>
                    <option value="center">Centro</option>
                    <option value="right">Derecha</option>
                  </select>
                </Paso>
                <Paso
                  titulo="Comprimir"
                  detalle="Reduce el peso de cada PDF"
                  on={pasos.comprimir.on}
                  cambiar={(on) => poner({ comprimir: { ...pasos.comprimir, on } })}
                >
                  <select
                    className="field"
                    aria-label="Tamaño máximo"
                    value={pasos.comprimir.limite}
                    onChange={(e) => poner({ comprimir: { on: true, limite: +e.target.value } })}
                  >
                    <option value={0}>Solo optimizar</option>
                    {[1, 2, 5, 8, 25].map((n) => (
                      <option key={n} value={n}>
                        Hasta {n} MB
                      </option>
                    ))}
                  </select>
                </Paso>
                <Paso
                  titulo="Proteger con contraseña"
                  detalle="La contraseña no se guarda en el flujo"
                  on={pasos.proteger}
                  cambiar={(proteger) => poner({ proteger })}
                >
                  <input
                    className="field"
                    type="password"
                    autoComplete="new-password"
                    aria-label="Contraseña del flujo"
                    placeholder="Contraseña"
                    value={clave}
                    maxLength={40}
                    onChange={(e) => setClave(e.target.value)}
                  />
                </Paso>
                <Paso
                  titulo="Poner nombre según el contenido"
                  detalle="Lee el PDF y te propone el nombre. Lo revisas antes de descargar"
                  on={pasos.renombrar.on}
                  cambiar={(on) => poner({ renombrar: { ...pasos.renombrar, on } })}
                >
                  <div className="flujoPartes" role="group" aria-label="Datos del nombre">
                    {PARTES.map(([id, nombre]) => {
                      const puesta = pasos.renombrar.partes.includes(id)
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={puesta}
                          onClick={() => {
                            const partes: Parte[] = PARTES.map(([p]) => p).filter((p) =>
                              p === id ? !puesta : pasos.renombrar.partes.includes(p),
                            )
                            if (partes.length) poner({ renombrar: { on: true, partes } })
                          }}
                        >
                          {nombre}
                        </button>
                      )
                    })}
                  </div>
                </Paso>
              </fieldset>
              {hayPasos && !elegido && guardando === undefined && (
                <button className="inlineAction" disabled={ocupado} onClick={() => setGuardando('')}>
                  <Save />
                  Guardar estos pasos como flujo
                </button>
              )}
              {guardando !== undefined && (
                <form
                  className="flujoGuardar"
                  onSubmit={(e) => {
                    e.preventDefault()
                    guardar()
                  }}
                >
                  <input
                    className="field"
                    aria-label="Nombre del flujo"
                    placeholder="Ej. Informes mensuales"
                    autoFocus
                    value={guardando}
                    maxLength={40}
                    onChange={(e) => setGuardando(e.target.value)}
                  />
                  <button className="outline" type="submit" disabled={!guardando.trim()}>
                    Guardar
                  </button>
                  <button type="button" onClick={() => setGuardando(undefined)}>
                    Cancelar
                  </button>
                </form>
              )}
            </>
          )}
          {hecho && (
            <div className="toolSuccess">
              <Check />
              {hecho}
            </div>
          )}
          {error && (
            <div role="alert" className="error2">
              {error}
            </div>
          )}
          <div className="buttons">
            {salidas ? (
              <button
                className="toolCancel"
                onClick={() => {
                  setSalidas(undefined)
                  setHecho('')
                  setError('')
                }}
              >
                <ArrowLeft />
                Volver
              </button>
            ) : (
              <button className="toolCancel" onClick={() => (ocupado ? (parar.current = true) : close())}>
                {ocupado ? 'Detener' : 'Cancelar'}
              </button>
            )}
            {salidas ? (
              <>
                {buenas.length > 0 && (
                  <button className={hecho ? 'outline' : 'primary'} onClick={() => descargar(salidas)}>
                    <ArrowDownToLine />
                    {hecho ? 'Descargar otra vez' : buenas.length === 1 ? 'Descargar PDF' : 'Descargar ZIP'}
                  </button>
                )}
                {hecho && (
                  <button className="primary" onClick={close}>
                    <Check />
                    Listo
                  </button>
                )}
              </>
            ) : (
              <button className="primary" disabled={ocupado || !hayPasos} onClick={ejecutar}>
                {ocupado ? <LoaderCircle className="spin" /> : <CirclePlay />}
                {avance
                  ? avance.total > 1
                    ? 'Procesando ' + Math.max(1, avance.n) + ' de ' + avance.total
                    : 'Procesando…'
                  : 'Ejecutar flujo'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
