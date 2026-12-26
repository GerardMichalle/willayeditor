// Convierte las reglas del formato en estilos de pantalla. Al cambiar de formato, todo el texto cambia con él.
import { AIRE, familia, vistaDe, type AtributosParrafo } from './esquema'
import { FORMATOS, NATURAL, medidas, rotulosDe, type Ajustes, type EstiloId } from './formatos'

const TODOS: EstiloId[] = [
  'normal',
  'titulo',
  'subtitulo',
  'firma',
  't1',
  't2',
  't3',
  'cita',
  'destacado',
  'resumen',
  'referencia',
  'leyenda',
  'nota',
  'portadaTitulo',
  'portada',
  'dato',
  'pregunta',
]
const SOLO = {
  alinear: null,
  izq: null,
  der: null,
  primera: null,
  antes: null,
  despues: null,
  inter: null,
  lista: null,
  nivel: 0,
}

let hoja: CSSStyleSheet | undefined
let puesta = ''
export function vestir(ajustes: Ajustes) {
  // Cambiar la apariencia obliga a recalcular todo el documento: solo cuando de verdad cambió
  const clave = JSON.stringify(ajustes)
  if (clave === puesta) return
  puesta = clave
  // El ancho y los márgenes van aquí, y no en la pantalla, para que el reparto en hojas ya mida con ellos
  const reglas = [
    `.escTexto{width:${medidas(ajustes).w}pt;padding:${ajustes.margenes.map((m) => m + 'pt').join(' ')};--inter:${ajustes.inter};--natural:${NATURAL[ajustes.letra] ?? 1.15};font-family:${familia(ajustes.letra)};font-size:${ajustes.tam}pt}`,
    `.escCapa{font-family:${familia(ajustes.letra)};font-size:${ajustes.tam}pt}`,
  ]
  for (const id of TODOS) {
    const a = { ...SOLO, estilo: id } as AtributosParrafo
    const v = vistaDe(a, ajustes)
    const s = `.escTexto [data-e='${id}']`
    reglas.push(
      `${s}{--inter:${v.inter};--natural:${NATURAL[v.letra] ?? 1.15};font-family:${familia(v.letra)};font-size:${v.tam}pt;` +
        `font-weight:${v.negrita ? 700 : 400};font-style:${v.cursiva ? 'italic' : 'normal'};text-align:${v.alinear};` +
        `margin:${v.antes}pt 0 ${v.despues}pt;padding:0 ${v.der}pt 0 ${v.izq}pt;text-indent:${v.primera}pt;` +
        (v.primera < 0 ? `tab-size:${-v.primera}pt;` : '') +
        (v.color ? `color:${v.color}` : '') +
        '}',
    )
    const t = vistaDe(a, ajustes, true)
    reglas.push(
      `.escTexto td [data-e='${id}'],.escTexto th [data-e='${id}']{--inter:${t.inter};margin:0;padding:0;text-indent:0;text-align:${t.alinear}}`,
    )
  }
  for (const [clase, tipo] of [
    ['.escFigura', 'figura'],
    ['table', 'table'],
    ['.escIndice', 'indice'],
  ])
    reglas.push(`.escTexto>${clase}{margin-top:${AIRE[tipo][0]}pt;margin-bottom:${AIRE[tipo][1]}pt}`)
  // APA escribe el número en su propio renglón; IEEE, solo el de las tablas
  const rotulos = rotulosDe(ajustes.formato)
  const aparte = rotulos === 'apa' ? '' : `[data-de='tabla']`
  if (rotulos !== 'abajo')
    reglas.push(
      `.escTexto [data-clase='leyenda']${aparte}::before{display:block;margin:0;content:attr(data-marca)}`,
      `.escTexto [data-guia][data-clase='leyenda']${aparte}{display:flow-root}`,
      `.escTexto [data-guia][data-clase='leyenda']${aparte}::after{position:absolute}`,
    )
  if (rotulos === 'ieee') reglas.push(`.escTexto [data-clase='leyenda']::before{font-weight:400}`)
  hoja ??= new CSSStyleSheet()
  hoja.replaceSync(reglas.join('\n'))
  if (!document.adoptedStyleSheets.includes(hoja))
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, hoja]
}

/** Carga las letras del documento antes de medir nada. */
export const cargarLetras = (letras: Iterable<string>) =>
  Promise.all(
    [...letras].flatMap((l) =>
      ['', 'bold ', 'italic ', 'italic bold '].map((p) =>
        document.fonts.load(`${p}16px ${familia(l).split(',')[0]}`).catch(() => {}),
      ),
    ),
  )
/** Las que puede pedir un formato, aunque el texto todavía no las use. */
export const letrasDeFormato = (ajustes: Ajustes) => [
  ajustes.letra,
  ...Object.values(FORMATOS[ajustes.formato].estilos).flatMap((e) => e?.letra ?? []),
]
