import { useEffect, useMemo, useState } from 'react'
import { Check, FileSpreadsheet, FileText, FolderOpen, LoaderCircle, ShieldCheck, X } from 'lucide-react'
import { IconoLista } from './IconosHerramientas'
import { contarExportacion, marcaPendiente } from './plan'
import { api, save, spec, type Doc, type Sheet } from './model'
import { camposDe, emparejar, leerLista, type Lista } from './loteModelo'

type Props = { doc: Doc; pages: Sheet[]; current: number; close: () => void }

const TIPO = {
  text: 'texto',
  checkbox: 'casilla',
  combo: 'desplegable',
  list: 'lista',
  radio: 'opción',
} as const
const kb = (bytes: number) =>
  bytes > 1048576 ? (bytes / 1048576).toFixed(2) + ' MB' : Math.ceil(bytes / 1024) + ' KB'

export function Lote({ doc, pages, current, close }: Props) {
  const campos = useMemo(() => camposDe(pages), [pages])
  const [lista, setLista] = useState<Lista>()
  const [archivo, setArchivo] = useState('')
  const [mapa, setMapa] = useState<Record<string, number>>({})
  const [modo, setModo] = useState<'zip' | 'single'>('zip')
  const [aplanar, setAplanar] = useState(true)
  const [nombres, setNombres] = useState(-1)
  const [ocupado, setOcupado] = useState(false),
    [error, setError] = useState(''),
    [hecho, setHecho] = useState('')

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ocupado) close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [ocupado, close])

  async function elegir(file?: File) {
    if (!file) return
    setError('')
    setHecho('')
    try {
      const leida = await leerLista(file)
      setLista(leida)
      setArchivo(file.name)
      setMapa(emparejar(campos, leida.columnas))
      setNombres(-1)
    } catch (e) {
      setLista(undefined)
      setArchivo('')
      setError((e as Error).message)
    }
  }

  const asignados = campos.filter((c) => (mapa[c.name] ?? -1) >= 0)
  const base = doc.name.replace(/\.pdf$/i, '')
  const ejemplo =
    lista && modo === 'zip' && nombres >= 0 && lista.filas[0][nombres]
      ? lista.filas[0][nombres] + '.pdf'
      : '001.pdf'

  async function generar() {
    if (ocupado || !lista) return
    setError('')
    setHecho('')
    if (!asignados.length) return setError('Asigna al menos una columna a un campo del formulario')
    setOcupado(true)
    try {
      const filas = lista.filas.map((fila) =>
        Object.fromEntries(asignados.map((c) => [c.name, fila[mapa[c.name]]])),
      )
      const data = new FormData()
      data.set('key', doc.key)
      data.set('pages', new Blob([JSON.stringify(pages.map((p) => spec(p)))]))
      const marca = marcaPendiente()
      data.set(
        'options',
        JSON.stringify({
          rows: filas,
          marca,
          mode: modo,
          flatten: modo === 'single' ? true : aplanar,
          names: modo === 'zip' && nombres >= 0 ? lista.filas.map((f) => f[nombres]) : undefined,
        }),
      )
      data.set('action', 'batch')
      data.set('current', String(current))
      const res = await api('tools', data)
      const blob = await res.blob()
      if (!(await save(blob, base + (modo === 'zip' ? ' - lote.zip' : ' - lote.pdf')))) return
      contarExportacion(marca)
      setHecho(
        (modo === 'zip'
          ? filas.length + (filas.length === 1 ? ' PDF' : ' PDF en un ZIP')
          : filas.length + ' páginas en un PDF') +
          ' · ' +
          kb(blob.size),
      )
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div
      className="shade toolboxShade"
      onMouseDown={(e) => {
        if (!ocupado && e.target === e.currentTarget) close()
      }}
    >
      <div className="toolbox loteBox" role="dialog" aria-modal="true" aria-label="Combinar con lista">
        <div className="dialogTitle">
          <IconoLista />
          Combinar con lista
          <button title="Cerrar" disabled={ocupado} onClick={close}>
            <X />
          </button>
        </div>
        <div className="toolBody">
          <p>Rellena este formulario con cada fila de una lista (CSV o Excel) y genera un PDF por fila</p>
          <div className="docStrip">
            <FileText />
            <strong>{doc.name}</strong>
            <span>
              {campos.length} {campos.length === 1 ? 'campo' : 'campos'}
            </span>
          </div>
          {!campos.length ? (
            <p className="toolNote">
              <ShieldCheck />
              Este PDF no tiene campos de formulario. Créalos en Estructura › Formularios, o abre una
              plantilla que ya los tenga, y vuelve aquí
            </p>
          ) : (
            <>
              <label className="pickPdf">
                <FolderOpen />
                {archivo || 'Elegir lista (CSV o Excel)'}
                <input
                  aria-label="Lista de datos"
                  type="file"
                  accept=".csv,.tsv,.txt,.xlsx,text/csv"
                  onChange={(e) => {
                    elegir(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
              {lista && (
                <div className="cambia">
                  <span className="firmaTitulo">
                    Qué columna va en cada campo ·{' '}
                    <span className="loteCuenta">
                      {lista.filas.length} {lista.filas.length === 1 ? 'fila' : 'filas'}
                    </span>
                  </span>
                  <div className="loteMapa">
                    {campos.map((c) => {
                      const col = mapa[c.name] ?? -1
                      return (
                        <div key={c.name} className={'loteFila' + (col < 0 ? ' sinColumna' : '')}>
                          <div>
                            <b>{c.label || c.name}</b>
                            <small>
                              {TIPO[c.kind as keyof typeof TIPO] ?? c.kind}
                              {col >= 0 && lista.filas[0][col] ? ' · ej.: ' + lista.filas[0][col] : ''}
                            </small>
                          </div>
                          <select
                            className="field"
                            aria-label={'Columna para ' + (c.label || c.name)}
                            value={col}
                            onChange={(e) => setMapa({ ...mapa, [c.name]: +e.target.value })}
                          >
                            <option value={-1}>No usar</option>
                            {lista.columnas.map((nombre, n) => (
                              <option key={n} value={n}>
                                {nombre}
                              </option>
                            ))}
                          </select>
                        </div>
                      )
                    })}
                  </div>
                  <span className="firmaTitulo">Resultado</span>
                  <div className="segments">
                    <button aria-pressed={modo === 'zip'} onClick={() => setModo('zip')}>
                      Un PDF por fila (ZIP)
                    </button>
                    <button aria-pressed={modo === 'single'} onClick={() => setModo('single')}>
                      Un solo PDF
                    </button>
                  </div>
                  {modo === 'zip' ? (
                    <>
                      <label className="loteNombres">
                        Nombre de cada archivo
                        <select
                          className="field"
                          value={nombres}
                          onChange={(e) => setNombres(+e.target.value)}
                        >
                          <option value={-1}>Número (001, 002…)</option>
                          {lista.columnas.map((nombre, n) => (
                            <option key={n} value={n}>
                              {nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="firmaOpcion">
                        <input
                          type="checkbox"
                          checked={aplanar}
                          onChange={(e) => setAplanar(e.target.checked)}
                        />
                        Dejar el texto fijo (los campos ya no se podrán editar)
                      </label>
                    </>
                  ) : (
                    <small className="loteAyuda">
                      Cada fila ocupa las mismas páginas de la plantilla, una detrás de otra. El texto queda
                      fijo
                    </small>
                  )}
                  <p className="loteResumen">
                    {asignados.length} de {campos.length} campos con datos · ejemplo:{' '}
                    {modo === 'zip' ? ejemplo : base + ' - lote.pdf'}
                  </p>
                </div>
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
            <button className="toolCancel" disabled={ocupado} onClick={close}>
              {hecho ? 'Listo' : 'Cancelar'}
            </button>
            {lista && (
              <button className="primary" disabled={ocupado || !asignados.length} onClick={generar}>
                {ocupado ? <LoaderCircle className="spin" /> : <FileSpreadsheet />}
                {ocupado ? 'Generando…' : 'Generar lote'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
