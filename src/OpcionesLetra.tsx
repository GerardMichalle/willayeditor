import { EXTRAS, extra, GRUPOS } from './letras'

const HABITUALES = [
  'Arial',
  'Times New Roman',
  'Georgia',
  'Segoe UI',
  'Calibri',
  'Verdana',
  'Trebuchet MS',
  'Courier New',
  'Consolas',
  'Century Gothic',
  'Arial Narrow',
]
/** Letras de una lista desplegable: primero las de siempre, luego las incluidas y al final las del equipo. */
export function OpcionesLetra({ letras }: { letras: readonly string[] }) {
  const mias = letras.filter((l) => !extra(l))
  const deSiempre = mias.filter((l) => HABITUALES.includes(l))
  const delEquipo = mias.filter((l) => !HABITUALES.includes(l))
  const opcion = (l: string) => (
    <option key={l} style={extra(l) ? undefined : { fontFamily: l }}>
      {l}
    </option>
  )
  return (
    <>
      {deSiempre.map(opcion)}
      {GRUPOS.map((g) => (
        <optgroup key={g} label={g}>
          {EXTRAS.filter((e) => e.grupo === g).map((e) => opcion(e.nombre))}
        </optgroup>
      ))}
      {delEquipo.length > 0 && <optgroup label="De tu equipo">{delEquipo.map(opcion)}</optgroup>}
    </>
  )
}
