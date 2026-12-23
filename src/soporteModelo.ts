// Ayuda automática del soporte: respuestas fijas por palabras clave. No usa IA ni red y no guarda nada.

export type Tema = { id: string; titulo: string; claves: RegExp; respuesta: string }

export const temas: Tema[] = [
  {
    id: 'abrir',
    titulo: 'Abrir un PDF',
    claves: /\b(abr\w*|cargar|importar|contrasena)\b/,
    respuesta:
      'Pulsa «Abrir PDF» (Ctrl+O) o arrastra el archivo a la ventana. Si tiene contraseña, el editor te la pedirá.',
  },
  {
    id: 'texto',
    titulo: 'Editar texto',
    claves: /\b(texto|letra|fuente|escribir|corregir|palabra)\b/,
    respuesta:
      'Haz clic sobre el texto para escribir y pulsa Esc para salir del cuadro. Para escribir algo nuevo usa «Añadir texto» (tecla T). Ctrl+Z deshace.',
  },
  {
    id: 'escaneo',
    titulo: 'Escaneos y OCR',
    claves: /\b(ocr|escane\w*|foto|reconocer)\b/,
    respuesta:
      'Abre el escaneo, pulsa «OCR», elige la página y el idioma y luego «Reconocer texto». Revisa el resultado en «Vista previa».',
  },
  {
    id: 'firma',
    titulo: 'Firma y sellos',
    claves: /\b(firm\w*|sello\w*)\b/,
    respuesta:
      'Abre «Firma y sellos», dibuja tu firma o elige un sello y colócalo. Después arrástralo hasta su lugar.',
  },
  {
    id: 'unir',
    titulo: 'Unir o separar páginas',
    claves: /\b(unir|juntar|combinar|separar|extraer|girar|numerar|pagina\w*)\b/,
    respuesta:
      'En «Herramientas» tienes Unir PDF, Extraer páginas, Girar y Numerar. «Combinar con lista» rellena un formulario con cada fila de un CSV o Excel.',
  },
  {
    id: 'comprimir',
    titulo: 'Reducir el peso',
    claves: /\b(comprim\w*|pesa\w*|peso|reducir|megas?|mb)\b/,
    respuesta:
      'En «Herramientas → Comprimir PDF» elige un tamaño máximo (1, 2, 5, 8 o 25 MB). Se baja la calidad de las imágenes; el texto no cambia.',
  },
  {
    id: 'censurar',
    titulo: 'Ocultar datos',
    claves: /\b(censur\w*|ocultar|borrar datos|tachar|dni|privacidad)\b/,
    respuesta:
      'Usa «Herramientas → Censurar datos»: borra de verdad lo que queda bajo los recuadros, o datos como DNI y correos. Revisa el resultado antes de compartirlo.',
  },
  {
    id: 'exportar',
    titulo: 'Guardar y exportar',
    claves: /\b(export\w*|guardar|descargar|word|excel|imagen|jpg|png)\b/,
    respuesta:
      '«Exportar PDF» (Ctrl+S) guarda una copia. Con la flecha de al lado exportas a Word, Excel, PNG, JPG o TXT.',
  },
]

const normal = (texto: string) =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** El tema que mejor coincide con lo escrito, o nada si hay que pasar a una persona. */
export function buscarTema(texto: string): Tema | undefined {
  const limpio = normal(texto)
  let mejor: Tema | undefined,
    puntos = 0
  for (const tema of temas) {
    const n = limpio.match(new RegExp(tema.claves.source, 'g'))?.length ?? 0
    if (n > puntos) [mejor, puntos] = [tema, n]
  }
  return mejor
}

export const pidePersona = (texto: string) =>
  /\b(persona|humano|asesor|tecnico|remoto|anydesk|soporte|no funciona|error|falla)\b/.test(normal(texto))

export type Solicitud = {
  nombre: string
  institucion: string
  contacto: string
  problema: string
  anydesk: string
}

export function mensajeSolicitud(s: Solicitud, version: string): string {
  const lineas = ['Solicitud de soporte remoto', '', 'Nombre: ' + s.nombre.trim()]
  if (s.institucion.trim()) lineas.push('Institución: ' + s.institucion.trim())
  lineas.push('Contacto: ' + s.contacto.trim())
  if (s.anydesk.trim()) lineas.push('Código de AnyDesk: ' + s.anydesk.trim())
  lineas.push('Versión del editor: ' + version, '', 'Problema:', s.problema.trim())
  return lineas.join('\n')
}
