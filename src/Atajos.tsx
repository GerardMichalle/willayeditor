// Teclado del editor: qué letra abre cada herramienta y la lista que se muestra en «Ayuda y atajos».
import type { Mode } from './model'

/** Herramientas que se abren con una sola letra, cuando no se está escribiendo. */
export const LETRAS: Record<string, Mode | 'image' | 'sign' | 'ocr' | 'structure' | 'tools' | undefined> = {
  h: 'hand',
  v: 'edit',
  t: 'text',
  i: 'image',
  f: 'sign',
  r: 'mark',
  n: 'note',
  o: 'ocr',
  e: 'structure',
  m: 'tools',
  p: 'preview',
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
      ['Nota', ['N']],
      ['OCR', ['O']],
      ['Estructura', ['E']],
      ['Menú Herramientas', ['M']],
      ['Vista previa', ['P']],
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
    ],
  ],
]

export const ListaAtajos = () => (
  <div className="shortcuts">
    {GRUPOS.map(([titulo, atajos]) => (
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
