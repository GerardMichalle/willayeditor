// Teclado del editor: qué letra abre cada herramienta y la lista que se muestra en «Ayuda y atajos».
import type { Mode } from './model'
import { CODIGO_URL } from './producto'

/** Herramientas que se abren con una sola letra, cuando no se está escribiendo. */
export const LETRAS: Record<
  string,
  Mode | 'image' | 'sign' | 'ocr' | 'structure' | 'tools' | 'qr' | 'libro' | undefined
> = {
  h: 'hand',
  v: 'edit',
  t: 'text',
  i: 'image',
  f: 'sign',
  r: 'mark',
  l: 'draw',
  n: 'note',
  o: 'ocr',
  e: 'structure',
  m: 'tools',
  p: 'preview',
  q: 'qr',
  b: 'libro',
}

const GRUPOS: [string, [string, string[]][]][] = [
  [
    'Herramientas',
    [
      ['Mano', ['H']],
      ['Mano mientras la mantienes', ['Espacio']],
      ['Editar texto', ['V']],
      ['Añadir texto', ['T']],
      ['Imagen', ['I']],
      ['Firma', ['F']],
      ['Resaltar', ['R']],
      ['Dibujar', ['L']],
      ['Cambiar de figura al dibujar', ['1–7']],
      ['Nota', ['N']],
      ['OCR', ['O']],
      ['Estructura', ['E']],
      ['Menú Herramientas', ['M']],
      ['Código QR', ['Q']],
      ['Vista previa', ['P']],
      ['Ver como libro', ['B']],
    ],
  ],
  [
    'Documento',
    [
      ['Abrir', ['Ctrl+O']],
      ['Exportar', ['Ctrl+S']],
      ['Guardar proyecto', ['Ctrl+Mayús+S']],
      ['Buscar y reemplazar', ['Ctrl+F']],
      ['Resultado siguiente', ['F3']],
    ],
  ],
  [
    'Moverse',
    [
      ['Página anterior o siguiente', ['RePág', 'AvPág']],
      ['Primera o última página', ['Inicio', 'Fin']],
      ['Acercar o alejar', ['Ctrl +', 'Ctrl −']],
      ['Zoom automático', ['Ctrl+0']],
    ],
  ],
  [
    'Edición',
    [
      ['Deshacer', ['Ctrl+Z']],
      ['Rehacer', ['Ctrl+Y']],
      ['Copiar', ['Ctrl+C']],
      ['Cortar', ['Ctrl+X']],
      ['Pegar texto, imagen u objeto', ['Ctrl+V']],
      ['Duplicar', ['Ctrl+D']],
      ['Eliminar', ['Supr']],
    ],
  ],
  [
    'Con un objeto elegido',
    [
      ['Elegir el siguiente', ['Tab']],
      ['Escribir en él', ['Enter']],
      ['Terminar o soltar', ['Esc']],
      ['Mover poco a poco', ['Flechas']],
      ['Mover más rápido', ['Mayús+Flechas']],
      ['Negrita, cursiva, subrayado', ['Ctrl+B', 'I', 'U']],
      ['Subir o bajar una capa', ['Ctrl+↑', 'Ctrl+↓']],
      ['Poner o igualar en todas las páginas', ['A']],
      ['Arrastrar sin alinear', ['Ctrl']],
    ],
  ],
  [
    'Elegir varios',
    [
      ['Sumar o quitar uno', ['Mayús+Clic']],
      ['Rodear con un recuadro', ['Arrastrar']],
      ['Todo lo que añadiste', ['Ctrl+A']],
    ],
  ],
  [
    'Con una imagen elegida',
    [
      ['Detrás o delante del texto', ['D']],
      ['Recortar', ['C']],
      ['Girar a un lado u otro', ['G', 'Mayús+G']],
      ['Voltear', ['Mayús+H', 'Mayús+V']],
      ['Quitar o devolver el fondo', ['B']],
      ['Cambiar por otra', ['S']],
      ['Deformar desde una esquina', ['Mayús']],
    ],
  ],
]

/** Al escribir un documento desde cero. */
const ESCRIBIR: typeof GRUPOS = [
  [
    'Letra',
    [
      ['Negrita, cursiva, subrayado', ['Ctrl+B', 'I', 'U']],
      ['Tachado', ['Ctrl+Mayús+X']],
      ['Achicar o agrandar', ['Ctrl+Mayús+,', '.']],
      ['Superíndice o subíndice', ['Ctrl+.', 'Ctrl+,']],
      ['Mayúsculas y minúsculas', ['Mayús+F3']],
      ['Quitar el formato', ['Ctrl+Espacio']],
    ],
  ],
  [
    'Párrafo',
    [
      ['Título 1, 2 o 3', ['Ctrl+Alt+1', '2', '3']],
      ['Párrafo normal', ['Ctrl+Alt+0']],
      ['Izquierda, centro, derecha', ['Ctrl+Mayús+L', 'E', 'R']],
      ['Justificar', ['Ctrl+Mayús+J']],
      ['Lista con números o viñetas', ['Ctrl+Mayús+7', '8']],
      ['Más o menos sangría', ['Tab', 'Mayús+Tab']],
    ],
  ],
  [
    'Mientras escribes',
    [
      ['Empezar una lista', ['-', 'Espacio']],
      ['Empezar una lista numerada', ['1.', 'Espacio']],
      ['Empezar un título', ['#', 'Espacio']],
      ['Bajar de renglón en el mismo párrafo', ['Mayús+Enter']],
      ['Pasar a otra hoja', ['Ctrl+Enter']],
      ['Citar una fuente', ['Ctrl+Alt+C']],
    ],
  ],
  [
    'Documento',
    [
      ['Descargar PDF', ['Ctrl+S']],
      ['Descargar Word', ['Ctrl+Mayús+S']],
      ['Deshacer', ['Ctrl+Z']],
      ['Rehacer', ['Ctrl+Y']],
    ],
  ],
]

export const ListaAtajos = ({ escribir }: { escribir?: boolean }) => (
  <div className="shortcuts">
    {(escribir ? ESCRIBIR : GRUPOS).map(([titulo, atajos]) => (
      <section key={titulo} aria-label={titulo}>
        <span className="label-mono">{titulo}</span>
        {atajos.map(([nombre, teclas]) => (
          <div key={nombre}>
            {nombre}
            <span>
              {teclas.map((t) => (
                <kbd key={t}>{t}</kbd>
              ))}
            </span>
          </div>
        ))}
      </section>
    ))}
  </div>
)

/** Cierre de la ayuda. La licencia pide ofrecer el código a quien usa la web: este es el enlace que lo cumple, no quitarlo. */
export const PieAyuda = ({ cerrar }: { cerrar: () => void }) => (
  <div className="buttons pieAyuda">
    <a href={CODIGO_URL} target="_blank" rel="noopener noreferrer">
      Código fuente (AGPL)
    </a>
    <button className="primary" onClick={cerrar}>
      Entendido
    </button>
  </div>
)
