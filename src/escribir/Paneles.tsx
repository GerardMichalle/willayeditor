// A la izquierda, el esquema para moverse por el documento; a la derecha, la guía del formato y los ajustes de la hoja.
import { memo, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, CircleAlert, PanelLeftClose, PanelRightClose } from 'lucide-react'
import type { Node } from 'prosemirror-model'
import { OpcionesLetra } from '../OpcionesLetra'
import { ponerAjustes } from './acciones'
import {
  CM,
  FORMATOS,
  GRUPOS,
  LETRAS,
  numerosDe,
  PAPELES,
  type Ajustes,
  type FormatoId,
  type Margenes,
  type Numero,
  type PapelId,
} from './formatos'
import type { Fuente } from './fuentes'
import { Fuentes } from './PanelFuentes'
import { ayudasDe, revisar, type Escrita, type Revision } from './guia'
import type { Entrada } from './paginas'
import type { Command } from 'prosemirror-state'
import { numero } from './Barra'

type Hacer = (c: Command) => void

export const Esquema = memo(function Esquema({
  entradas,
  aqui,
  ir,
  cerrar,
}: {
  entradas: Entrada[]
  aqui: number
  ir: (pos: number) => void
  cerrar: () => void
}) {
  return (
    <aside className="pages escEsquema" aria-label="Esquema del documento">
      <div className="sideTitle">
        Esquema
        <button title="Ocultar esquema" onClick={cerrar}>
          <PanelLeftClose />
        </button>
      </div>
      <div className="propScroll">
        {entradas.length ? (
          <ol>
            {entradas.map((e, i) => (
              <li key={i} data-nivel={e.nivel}>
                <button aria-current={i === aqui || undefined} title={e.texto} onClick={() => ir(e.pos)}>
                  <span>{e.texto}</span>
                  <small>{e.hoja + 1}</small>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="vacio">Tus títulos aparecerán aquí para que saltes de una parte a otra</p>
        )}
      </div>
    </aside>
  )
})

/** Avance de la guía, como un anillo que se va cerrando. */
const Anillo = ({ hecho, total }: { hecho: number; total: number }) => (
  <svg className="anillo" viewBox="0 0 36 36" role="img" aria-label={`${hecho} de ${total} listos`}>
    <circle cx="18" cy="18" r="15" />
    <circle
      className="va"
      cx="18"
      cy="18"
      r="15"
      pathLength="100"
      strokeDasharray={`${total ? (hecho / total) * 100 : 0} 100`}
    />
    <text x="18" y="18.5">
      {hecho}/{total}
    </text>
  </svg>
)

function Guia({
  doc,
  formato,
  ir,
  hacer,
  poner,
  citar,
  ficha,
}: {
  doc: Node
  formato: FormatoId
  ir: (pos: number) => void
  hacer: Hacer
  poner: (texto: string) => void
  citar: (e?: Escrita) => void
  ficha: (f: Fuente) => void
}) {
  const [r, setR] = useState<Revision>(() => revisar(doc))
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) {
      primera.current = false
      return
    }
    // Se revisa cuando la persona hace una pausa, no en cada tecla
    const t = setTimeout(() => setR(revisar(doc)), 350)
    return () => clearTimeout(t)
  }, [doc])
  const { puntos, cuenta, partes } = r
  const orden = { falta: 1, mira: 0, bien: 2 }
  const lista = [...puntos].sort((a, b) => orden[a.estado] - orden[b.estado])
  const total = partes.reduce((s, p) => s + p.palabras, 0)
  const minutos = Math.max(1, Math.round(cuenta.palabras / 200))
  return (
    <>
      {puntos.length > 0 && (
        <section className="escRevision">
          <div className="titulo">
            <Anillo hecho={puntos.filter((p) => p.estado === 'bien').length} total={puntos.length} />
            <div>
              <h3>{FORMATOS[formato].nombre}</h3>
              <p>
                {puntos.every((p) => p.estado === 'bien') ? 'Todo en orden' : 'Se revisa mientras escribes'}
              </p>
            </div>
          </div>
          <ul>
            {lista.map((p) => (
              <li key={p.id} className={p.estado}>
                <button disabled={p.pos == null} onClick={() => p.pos != null && ir(p.pos)}>
                  <i>{p.estado === 'bien' ? <Check /> : p.estado === 'mira' ? <CircleAlert /> : <span />}</i>
                  <span>
                    <b>{p.texto}</b>
                    {p.detalle && <small>{p.detalle}</small>}
                  </span>
                </button>
                {p.arreglo && (
                  <button
                    className="arreglar"
                    onClick={() => {
                      const a = p.arreglo!
                      if ('accion' in a) hacer(a.accion)
                      else if ('ficha' in a) ficha(a.ficha)
                      else citar(a.citar)
                    }}
                  >
                    {p.arreglo.texto}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(formato === 'ensayo' || formato === 'argumentativo') && total > 30 && (
        <section className="escReparto">
          <h3>Reparto del texto</h3>
          <div className="barra">
            {partes
              .filter((p) => p.palabras)
              .map((p, i) => (
                <button
                  key={i}
                  style={{ flexGrow: p.palabras }}
                  title={`${p.nombre}: ${p.palabras} palabras`}
                  aria-label={`${p.nombre}: ${p.palabras} palabras`}
                  onClick={() => ir(p.pos)}
                />
              ))}
          </div>
          <ul>
            {partes
              .filter((p) => p.palabras)
              .map((p, i) => (
                <li key={i}>
                  <span>{p.nombre}</span>
                  <small>{Math.round((p.palabras / total) * 100)}%</small>
                </li>
              ))}
          </ul>
        </section>
      )}
      <section className="escCuenta">
        <h3>Tu texto</h3>
        <dl>
          <dt>Palabras</dt>
          <dd>{numero(cuenta.palabras)}</dd>
          <dt>Caracteres</dt>
          <dd>{numero(cuenta.caracteres)}</dd>
          <dt>Sin espacios</dt>
          <dd>{numero(cuenta.sinEspacios)}</dd>
          <dt>Tiempo de lectura</dt>
          <dd>{cuenta.palabras ? minutos + ' min' : '0 min'}</dd>
        </dl>
      </section>
      {ayudasDe(formato).map((ayuda) => (
        <details className="escAyuda" key={ayuda.titulo}>
          <summary>
            {ayuda.titulo}
            <ChevronDown />
          </summary>
          {ayuda.grupos.map(([nombre, palabras]) => (
            <div key={nombre}>
              <small>{nombre}</small>
              <p>
                {palabras.map((w) => (
                  <button
                    key={w}
                    title="Insertar donde está el cursor"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => poner(w)}
                  >
                    {w}
                  </button>
                ))}
              </p>
            </div>
          ))}
        </details>
      ))}
    </>
  )
}

const MARGENES: [string, Margenes][] = [
  ['Normal', [72, 72, 72, 72]],
  ['Estrecho', [36, 36, 36, 36]],
  ['Tesis', [72, 72, 72, 3 * CM]],
  ['Para empastar', [72, 72, 72, 4 * CM]],
]
const EJEMPLO_NUMEROS = { decimal: '1, 1.1, 1.1.1', ieee: 'I, A, 1', tesis: 'Capítulo I, 1.1, 1.1.1' }
const NUMEROS: [Numero, string][] = [
  ['no', 'Sin número'],
  ['arriba-derecha', 'Arriba a la derecha'],
  ['abajo-centro', 'Abajo al centro'],
  ['abajo-derecha', 'Abajo a la derecha'],
]

function Texto({
  etiqueta,
  valor,
  poner,
  ayuda,
}: {
  etiqueta: string
  valor: string
  poner: (v: string) => void
  ayuda: string
}) {
  const [v, setV] = useState(valor)
  useEffect(() => setV(valor), [valor])
  const listo = () => v !== valor && poner(v)
  return (
    <label>
      {etiqueta}
      <input
        value={v}
        placeholder={ayuda}
        maxLength={80}
        onChange={(e) => setV(e.target.value)}
        onBlur={listo}
        onKeyDown={(e) => e.key === 'Enter' && listo()}
      />
    </label>
  )
}

function Hoja({
  a,
  hacer,
  cambiarFormato,
}: {
  a: Ajustes
  hacer: Hacer
  cambiarFormato: (f: FormatoId) => void
}) {
  const poner = (x: Partial<Ajustes>) => hacer(ponerAjustes(x))
  const margen = MARGENES.find(([, m]) => m.every((n, i) => Math.abs(n - a.margenes[i]) < 0.6))?.[0]
  return (
    <div className="escAjustes">
      <section>
        <label>
          Formato
          <select value={a.formato} onChange={(e) => cambiarFormato(e.target.value as FormatoId)}>
            {GRUPOS.map(([nombre, formatos]) => (
              <optgroup key={nombre} label={nombre}>
                {formatos.map((f) => (
                  <option key={f} value={f}>
                    {FORMATOS[f].nombre}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <p>Al cambiarlo, tu texto se queda y solo cambia su apariencia</p>
      </section>
      <section>
        <div className="dos">
          <label>
            Letra
            <select value={a.letra} onChange={(e) => poner({ letra: e.target.value })}>
              <OpcionesLetra letras={LETRAS} />
            </select>
          </label>
          <label>
            Tamaño
            <select value={a.tam} onChange={(e) => poner({ tam: Number(e.target.value) })}>
              {[9, 10, 10.5, 11, 11.5, 12, 13, 14, 16].map((t) => (
                <option key={t} value={t}>
                  {numero(t)} pt
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Interlineado
          <select value={a.inter} onChange={(e) => poner({ inter: Number(e.target.value) })}>
            {[...new Set([1, 1.15, 1.4, 1.5, 2, 2.5, a.inter])]
              .sort((x, y) => x - y)
              .map((t) => (
                <option key={t} value={t}>
                  {t === 1 ? 'Sencillo' : t === 1.5 ? 'Espacio y medio' : t === 2 ? 'Doble' : numero(t)}
                </option>
              ))}
          </select>
        </label>
      </section>
      <section>
        <div className="dos">
          <label>
            Papel
            <select value={a.papel} onChange={(e) => poner({ papel: e.target.value as PapelId })}>
              {Object.entries(PAPELES).map(([id, p]) => (
                <option key={id} value={id} title={p.medida}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <label>
            Posición
            <select
              value={a.horizontal ? 'h' : 'v'}
              onChange={(e) => poner({ horizontal: e.target.value === 'h' })}
            >
              <option value="v">Vertical</option>
              <option value="h">Horizontal</option>
            </select>
          </label>
        </div>
        <label>
          Márgenes
          <select
            value={margen ?? 'otro'}
            onChange={(e) => {
              const m = MARGENES.find(([n]) => n === e.target.value)
              if (m) poner({ margenes: m[1] })
            }}
          >
            {MARGENES.map(([n, m]) => (
              <option key={n} value={n}>
                {n} ({numero(m[0] / CM)} cm{m[3] !== m[0] ? `, izquierdo ${numero(m[3] / CM)}` : ''})
              </option>
            ))}
            {!margen && <option value="otro">A tu medida, con la regla</option>}
          </select>
        </label>
      </section>
      <section>
        <label>
          Número de página
          <select value={a.numero} onChange={(e) => poner({ numero: e.target.value as Numero })}>
            {NUMEROS.map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Texto
          etiqueta="Encabezado"
          valor={a.encabezado}
          poner={(v) => poner({ encabezado: v.trim() })}
          ayuda="Texto arriba de cada hoja"
        />
        <Texto
          etiqueta="Pie de página"
          valor={a.pie}
          poner={(v) => poner({ pie: v.trim() })}
          ayuda="Texto abajo de cada hoja"
        />
        <label className="si">
          <input type="checkbox" checked={a.primera} onChange={(e) => poner({ primera: e.target.checked })} />
          Mostrarlos también en la primera hoja
        </label>
        <label className="si">
          <input type="checkbox" checked={a.numerar} onChange={(e) => poner({ numerar: e.target.checked })} />
          Numerar los títulos ({EJEMPLO_NUMEROS[numerosDe(a.formato)]})
        </label>
      </section>
    </div>
  )
}

export type Pestana = 'guia' | 'fuentes' | 'hoja'
export const Derecha = memo(function Derecha({
  doc,
  ajustes,
  cual,
  ponerCual,
  cerrar,
  ...resto
}: {
  doc: Node
  ajustes: Ajustes
  cual: Pestana
  ponerCual: (c: Pestana) => void
  cerrar: () => void
  ir: (pos: number) => void
  hacer: Hacer
  poner: (texto: string) => void
  cambiarFormato: (f: FormatoId) => void
  citar: (e?: Escrita) => void
  citarEsta: (id: string) => void
  ficha: (f: Fuente | 'nueva') => void
}) {
  return (
    <aside className="escDerecha" aria-label="Guía y ajustes">
      <div className="sideTitle">
        <div role="tablist" className="pestanas">
          {(
            [
              ['guia', 'Guía'],
              ['fuentes', 'Fuentes'],
              ['hoja', 'Hoja'],
            ] as const
          ).map(([id, n]) => (
            <button key={id} role="tab" aria-selected={cual === id} onClick={() => ponerCual(id)}>
              {n}
            </button>
          ))}
        </div>
        <button title="Ocultar panel" onClick={cerrar}>
          <PanelRightClose />
        </button>
      </div>
      <div className="propScroll" role="tabpanel">
        {cual === 'guia' ? (
          <Guia
            key={ajustes.formato}
            doc={doc}
            formato={ajustes.formato}
            ir={resto.ir}
            hacer={resto.hacer}
            poner={resto.poner}
            citar={resto.citar}
            ficha={resto.ficha}
          />
        ) : cual === 'fuentes' ? (
          <Fuentes
            doc={doc}
            ir={resto.ir}
            hacer={resto.hacer}
            citar={() => resto.citar()}
            citarEsta={resto.citarEsta}
            ficha={resto.ficha}
          />
        ) : (
          <Hoja a={ajustes} hacer={resto.hacer} cambiarFormato={resto.cambiarFormato} />
        )}
      </div>
    </aside>
  )
})
