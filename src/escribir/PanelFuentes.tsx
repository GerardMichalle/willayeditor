// Las fuentes del trabajo en el panel: cuántas veces se cita cada una, y a un toque de citarla otra vez.
import { useRef } from 'react'
import { Pencil, Plus, Quote, Trash2 } from 'lucide-react'
import type { Node } from 'prosemirror-model'
import type { Command } from 'prosemirror-state'
import { comparar, resumenDe, type Item, type Union } from './apa'
import { fuentesDe, guardarFuentes, ponerUnion, quitarFuente, resumir, unionDe } from './citas'
import { FICHAS, type Fuente } from './fuentes'

export function Fuentes({
  doc,
  ir,
  hacer,
  citar,
  citarEsta,
  ficha,
}: {
  doc: Node
  ir: (pos: number) => void
  hacer: (c: Command) => void
  citar: () => void
  citarEsta: (id: string) => void
  ficha: (f: Fuente | 'nueva') => void
}) {
  /** A cuál de sus citas se fue la última vez: cada toque lleva a la siguiente. */
  const turno = useRef(new Map<string, number>())
  const donde = new Map<string, number[]>()
  for (const c of resumir(doc).citas)
    for (const { id } of c.node.attrs.items as Item[]) donde.set(id, [...(donde.get(id) ?? []), c.pos])
  const lista = fuentesDe(doc)
    .map((f) => ({ f, nombre: resumenDe(f), citas: donde.get(f.id) ?? [] }))
    .sort((a, b) => comparar(a.nombre, b.nombre))
  if (!lista.length)
    return (
      <section className="escFuentes vacias">
        <p>Cita un libro, una página o una noticia y su referencia se escribe sola en la lista</p>
        <button className="primary" onClick={citar}>
          <Quote />
          Citar una fuente
        </button>
      </section>
    )
  return (
    <>
      <section className="escFuentes">
        <ul>
          {lista.map(({ f, nombre, citas }) => (
            <li key={f.id}>
              <button
                disabled={!citas.length}
                title={citas.length ? 'Ir a donde la citas' : undefined}
                onClick={() => {
                  const n = turno.current.get(f.id) ?? 0
                  turno.current.set(f.id, n + 1)
                  ir(citas[n % citas.length])
                }}
              >
                <b>{nombre}</b>
                <span>{f.titulo || FICHAS[f.tipo].nombre}</span>
              </button>
              <div>
                <small>
                  {!citas.length ? 'Sin citar' : citas.length === 1 ? '1 cita' : `${citas.length} citas`}
                </small>
                <button title="Citar donde está el cursor" onClick={() => citarEsta(f.id)}>
                  <Quote />
                </button>
                <button title="Cambiar sus datos" onClick={() => ficha(f)}>
                  <Pencil />
                </button>
                <button
                  title={citas.length ? 'Quitarla con sus citas' : 'Quitarla'}
                  onClick={() => hacer(quitarFuente(f.id))}
                >
                  <Trash2 />
                </button>
              </div>
              {!citas.length && !FICHAS[f.tipo].soloTexto && (
                <label className="si">
                  <input
                    type="checkbox"
                    checked={f.siempre}
                    onChange={(e) => hacer(guardarFuentes([{ ...f, siempre: e.target.checked }]))}
                  />
                  Mostrarla en la lista igual
                </label>
              )}
            </li>
          ))}
        </ul>
        <button className="agregar" onClick={() => ficha('nueva')}>
          <Plus />
          Agregar una fuente
        </button>
      </section>
      <section className="escAjustes">
        <label>
          Entre dos autores
          <select value={unionDe(doc)} onChange={(e) => hacer(ponerUnion(e.target.value as Union))}>
            <option value="&">(García &amp; Pérez, 2020)</option>
            <option value="y">(García y Pérez, 2020)</option>
          </select>
        </label>
        <p>Usa la que pida tu docente. Dentro de la oración siempre va “y”</p>
      </section>
    </>
  )
}
