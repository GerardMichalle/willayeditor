// Resultado de «Comparar versiones»: primero los montos y fechas que cambiaron, después todo el texto.
import { useMemo, useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { analizar, type Cambio, type Dato, type Diff, type Informe, type Tipo, type Trozo } from './comparaModelo'
import type { Sheet } from './model'

const TIPOS: [Tipo, string, string][] = [
  ['monto', 'monto', 'montos'],
  ['fecha', 'fecha', 'fechas'],
  ['porcentaje', 'porcentaje', 'porcentajes'],
  ['numero', 'número', 'números'],
]
const llano = (l: Trozo[]) => l.map((t) => t.texto).join('')
const resumen = ({ cuenta }: Informe) =>
  TIPOS.filter(([t]) => cuenta[t]).map(([t, uno, varios]) => cuenta[t] + ' ' + (cuenta[t] === 1 ? uno : varios))
const lugar = (c: Cambio) => 'p. ' + c.pagina + (c.clausula ? ' · ' + c.clausula : '')

/** Informe en texto, para guardarlo o pasarlo al asistente. */
export function informeTexto(diff: Diff, paginas: Sheet[]) {
  const informe = analizar(diff, paginas)
  const datos = informe.cambios.flatMap((c) =>
    c.datos.map(
      (d) =>
        '[' + lugar(c) + '] ' + (d.antes || '(no estaba)') + ' → ' + (d.despues || '(ya no está)') +
        (d.diferencia ? ' (' + d.diferencia + ')' : ''),
    ),
  )
  const texto = diff.pages.map((p) => {
    const suyos = informe.cambios.filter((c) => c.pagina === p.number)
    return suyos.length
      ? '[p. ' + p.number + ']\n' +
          suyos
            .flatMap((c) => [c.antes && '− ' + llano(c.antes), c.despues && '+ ' + llano(c.despues)])
            .filter(Boolean)
            .join('\n')
      : ''
  })
  return [datos.length ? 'Montos, fechas y números que cambiaron\n' + datos.join('\n') : '', ...texto]
    .filter(Boolean)
    .join('\n\n')
}

function Renglon({ trozos, signo }: { trozos: Trozo[]; signo: '−' | '+' }) {
  // Las palabras seguidas que cambiaron se marcan juntas, con su espacio
  const tramos: { texto: string; cambio: boolean }[] = []
  trozos.forEach((t, n) => {
    const cambio = !!t.cambio || (!t.texto.trim() && !!trozos[n - 1]?.cambio && !!trozos[n + 1]?.cambio)
    const previo = tramos.at(-1)
    if (previo && previo.cambio === cambio) previo.texto += t.texto
    else tramos.push({ texto: t.texto, cambio })
  })
  return (
    <div className={signo === '−' ? 'removed' : 'added'}>
      {signo}{' '}
      {tramos.map((t, n) => (t.cambio ? <mark key={n}>{t.texto}</mark> : t.texto))}
    </div>
  )
}
function DatoCambiado({ c, d, ir }: { c: Cambio; d: Dato; ir?: () => void }) {
  const contexto = llano(c.despues ?? c.antes!).trim()
  return (
    <li>
      <div className="datoLugar">
        <button disabled={!ir} onClick={ir}>
          Página {c.pagina}
          <ArrowRight />
        </button>
        {c.clausula && <span>{c.clausula}</span>}
      </div>
      <div className="datoCambio">
        {d.antes ? <del>{d.antes}</del> : <em>No estaba</em>}
        <ArrowRight />
        {d.despues ? <ins>{d.despues}</ins> : <em>Ya no está</em>}
        {d.diferencia && <b>{d.diferencia}</b>}
      </div>
      {contexto !== (d.despues || d.antes) && <p>{contexto}</p>}
    </li>
  )
}

type Props = { diff: Diff; paginas: Sheet[]; antes: string; despues: string; ir: (pagina: number) => void }
export function Comparacion({ diff, paginas, antes, despues, ir }: Props) {
  const informe = useMemo(() => analizar(diff, paginas), [diff, paginas])
  const { cambios, movidos } = informe
  const datos = cambios.reduce((n, c) => n + c.datos.length, 0)
  const [vista, setVista] = useState<'datos' | 'todo'>(datos ? 'datos' : 'todo')
  const irA = (n: number) => (n <= paginas.length ? () => ir(n - 1) : undefined)
  // Las páginas donde solo se corrieron renglones no se listan
  const conCambios = diff.pages.filter(
    (p) => informe.paginas.includes(p.number) || cambios.some((c) => c.pagina === p.number),
  )
  const total = diff.truncated ? diff.total : conCambios.length
  return (
    <>
      <p>
        <strong>
          {total} {total === 1 ? 'página con cambios' : 'páginas con cambios'}
        </strong>
        {datos > 0 && ' · ' + resumen(informe).join(', ')}
      </p>
      <div className="legend">
        <span>− {antes}</span>
        <span>+ {despues}</span>
      </div>
      {diff.truncated && <p>El informe es parcial por la extensión de las diferencias</p>}
      {!total && (
        <div className="toolSuccess">
          <Check />
          El texto es el mismo en los dos PDF
        </div>
      )}
      {datos > 0 && (
        <div className="segments">
          <button aria-pressed={vista === 'datos'} onClick={() => setVista('datos')}>
            Montos y fechas ({datos})
          </button>
          <button aria-pressed={vista === 'todo'} onClick={() => setVista('todo')}>
            Todo el texto ({cambios.length})
          </button>
        </div>
      )}
      {vista === 'datos'
        ? TIPOS.filter(([t]) => informe.cuenta[t]).map(([tipo, , varios]) => (
            <section key={tipo} className="datosGrupo" aria-label={varios}>
              <h3>{varios[0].toUpperCase() + varios.slice(1)}</h3>
              <ul>
                {cambios.flatMap((c, n) =>
                  c.datos
                    .filter((d) => d.tipo === tipo)
                    .map((d, m) => <DatoCambiado key={n + '-' + m} c={c} d={d} ir={irA(c.pagina)} />),
                )}
              </ul>
            </section>
          ))
        : conCambios.map((p) => (
            <div key={p.number} className="diffBlock">
              <button disabled={!irA(p.number)} onClick={irA(p.number)}>
                Página {p.number}
                <ArrowRight />
              </button>
              {cambios
                .filter((c) => c.pagina === p.number)
                .map((c, n) => (
                  <section key={n} className="par">
                    {c.clausula && <small>{c.clausula}</small>}
                    {c.antes && <Renglon trozos={c.antes} signo="−" />}
                    {c.despues && <Renglon trozos={c.despues} signo="+" />}
                  </section>
                ))}
              {informe.paginas.includes(p.number) && <p>La página está presente en un solo archivo</p>}
            </div>
          ))}
      <p>
        {movidos > 0 &&
          (movidos === 1
            ? '1 renglón solo cambió de lugar y no se cuenta. '
            : movidos + ' renglones solo cambiaron de lugar y no se cuentan. ')}
        Las imágenes, el formato y los escaneos sin texto quedan fuera de esta comparación
      </p>
    </>
  )
}
