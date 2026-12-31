# Willay Editor

Editor de PDF para navegador, Windows y Android, hecho a partir de [Pliego](https://github.com/jceronch1/editor-pdf) de jceronch1.

**Licencias:** el código de Pliego es MIT (ver [LICENSE](LICENSE)). La versión web y la de Android incluyen [MuPDF](https://mupdf.com), que es AGPL-3.0, así que la aplicación compilada se distribuye bajo AGPL-3.0 y este repositorio es su código fuente. Las letras incluidas son de uso libre con licencia SIL OFL 1.1 (ver [assets/fuentes/extra/OFL.txt](assets/fuentes/extra/OFL.txt)).

# Editor de PDF · para Windows y Android

## Novedades de la versión 1.1.0

- **Diseño nuevo**, con modo claro y oscuro, barra de herramientas en islas, menú **Herramientas** desplegable y transiciones suaves.
- **Comprimir a un tamaño máximo**: elige 1, 2, 5, 8 o 25 MB y el editor baja la calidad de las imágenes hasta que el PDF quepa.
- **Firma y sellos**: dibuja tu firma una vez, guárdala y colócala en cualquier página, junto con sellos como RECIBIDO o APROBADO con fecha.
- **Censura real**: borra de verdad el texto y las imágenes bajo recuadros, o datos como DNI, correos, celulares, RUC y tarjetas.
- **Combinar con lista**: rellena un formulario con cada fila de un CSV o Excel y genera un PDF por fila (en un ZIP) o un solo PDF.
- **Asistente de IA** con un robot animado y la paleta naranja.

<img src="capturas/editor-claro.png" width="440" alt="El editor en modo claro"> <img src="capturas/editor-oscuro.png" width="440" alt="El editor en modo oscuro">

## Android 1.1.0

Esta versión todavía no tiene un APK publicado: se genera con `android\build.ps1` (la [guía](android/README.md) explica los pasos). Funciona sin internet y permite editar texto e imágenes, usar OCR en español e inglés y aplicar las herramientas PDF. Con la flecha del botón rojo puedes exportar a Word, Excel, TXT, PNG o JPG, usando el documento completo, la página actual o un rango.

<img src="android/Editor-Android.png" width="255" alt="El editor en Android, modo claro"> <img src="android/Editor-Oscuro.png" width="255" alt="El editor en Android, modo oscuro">

La guía también explica cómo conectar Ollama, configurar los proveedores de IA en la nube y compilar el APK. El código está en [android](android) y [src/mobile](src/mobile).

## Windows 1.1.0

Edita texto e imágenes, organiza páginas, rellena formularios y exporta a PDF, Word, Excel, PNG, JPG o texto. El editor abre en el navegador y procesa el PDF en tu equipo. Incluye dos documentos de ejemplo y OCR en español e inglés.

## Cómo abrir el editor en Windows

Instala **Python 3.12**, **Node.js 22.12 o posterior** y **Git**. Abre PowerShell y ejecuta:

```powershell
git clone https://github.com/jceronch1/editor-pdf.git
Set-Location editor-pdf
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
.\.venv\Scripts\python.exe app.py --server --port 5193
```

Abre el [ejemplo Taller de arquitectura](http://127.0.0.1:5193/?ejemplo=estructura) en el navegador. Mantén PowerShell abierto mientras editas. Pulsa **Ctrl+C** en PowerShell para cerrar el servidor.

## Edita y guarda tu primer PDF

1. Pulsa **Abrir PDF** o arrastra el archivo a la ventana.
2. Haz clic en el texto que quieres cambiar. Usa **Propiedades** para ajustar la fuente, el tamaño o el color. Pulsa **Añadir texto** para insertar un cuadro nuevo.
3. Pulsa **Vista previa** para revisar la página y **Exportar PDF** para guardar una copia con los cambios. Si vas a seguir editando después, guarda un **proyecto editable** desde el menú de exportación.

### Mover, redimensionar o eliminar imágenes

Haz clic en una imagen incrustada y arrástrala para moverla. Usa las esquinas para cambiar su tamaño o abre **Posición y tamaño** para introducir medidas. Pulsa **Supr** o **Eliminar imagen** para quitarla. Si la imagen queda detrás del texto, pulsa **Esc** y elígela en **Propiedades**. En un escaneo de página completa, puedes editar la imagen de toda la página.

### Exportar a Word, Excel, PNG, JPG o TXT

Abre la flecha junto a **Exportar PDF** y elige el formato. **Todo el documento** está seleccionado de forma predeterminada. También puedes elegir **Página actual** o **Páginas específicas** y escribir un intervalo como `1-3, 5`.

| Formato | Resultado |
| --- | --- |
| Word | Texto y tablas editables, o una imagen por página para conservar el diseño. |
| Excel | Una hoja por página, con tablas detectadas, texto y una imagen de referencia. |
| PNG o JPG | Una imagen por página. Si seleccionas varias, se agrupan en un ZIP. |
| TXT | Texto UTF-8 organizado por páginas. |

El editor intenta reconocer el texto de los escaneos durante la exportación en los formatos editables. Puedes revisar el resultado y elegir el modo de fondo en la herramienta **OCR**.

![Exportación a Word con el selector de páginas](capturas/Exportar.png)

### Usar herramientas en el mismo documento

Desde el menú **Herramientas** puedes unir archivos, extraer o girar páginas, numerarlas, insertar una marca de agua, proteger, censurar datos, comprimir (con un tamaño máximo si lo necesitas), comparar versiones y combinar un formulario con una lista. Por ejemplo, para numerar las primeras tres páginas, pulsa **Numerar páginas**, escribe `1-3` en **Páginas** y pulsa **Aplicar al PDF**. Sigue trabajando en la misma pestaña y exporta al terminar. **Ctrl+Z** deshace la última operación.

### Editar un escaneo o una foto

1. Abre el PDF escaneado. Para trabajar con un JPG o PNG, crea primero una página e insértalo con **Imagen**.
2. Pulsa **OCR**, elige la página y el idioma, y selecciona **Reconocer texto**.
3. Corrige el texto detectado y comprueba el resultado en **Vista previa**. Para rótulos sobre una foto, prueba el fondo **Fotografía o textura**.

### Probar tablas y formularios

En el ejemplo **Taller de arquitectura**, ve a la página 2 y abre **Estructura → Tablas**. Completa la celda vacía de «Vistas interiores» con `400.000` y pulsa **Aplicar cambios**. En la página 3, **Estructura → Formularios** permite cambiar el responsable y la modalidad de la reunión. Los controles compatibles siguen siendo interactivos en el PDF exportado.

### Usar el asistente de IA

Abre **Asistente IA → Configurar IA**. Con Ollama abierto, selecciona uno de los modelos instalados **En este equipo**. También puedes elegir OpenAI, Claude, Gemini, DeepSeek u OpenRouter e introducir tu propia clave. El editor muestra el texto seleccionado y pide confirmación antes de enviarlo a un proveedor en la nube.

## Pantallazos

Estas capturas son de la versión anterior; las funciones son las mismas.

| Tablas editables | Formularios interactivos |
| --- | --- |
| ![Edición de un importe en una tabla](capturas/Tabla.png) | ![Formulario con campos y opciones](capturas/Formulario.png) |

| OCR sobre una imagen insertada | Herramientas aplicadas al PDF |
| --- | --- |
| ![Texto reconocido y corregido](capturas/OCR-imagen.png) | ![Opciones para añadir una marca de agua](capturas/Aplicar.png) |

## Compilar el ejecutable

Después de preparar el proyecto, ejecuta estos comandos en PowerShell. El archivo generado queda en `dist/Editor 1.1.0.exe`.

```powershell
.\.venv\Scripts\python.exe -m pip install pyinstaller==6.22.3
.\.venv\Scripts\python.exe build.py
```

El [manual completo](docs/MANUAL.md) cubre atajos, columnas, pruebas y configuración. También puedes consultar la [investigación técnica](INVESTIGACION.md) y los [créditos de las imágenes](assets/fotos/CREDITOS.md).

## Licencias

Los cambios y añadidos de Willay Editor sobre Pliego se ofrecen bajo [AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html): quien los use en otro programa o servicio debe conservar los avisos y publicar también su código completo con la misma licencia. El nombre Willay, su logotipo y el personaje Max identifican a Willay y no se incluyen en esa licencia: una versión modificada debe usar otro nombre y otra imagen.

Este editor parte de Pliego, de jceronch1, y el repositorio conserva su [licencia MIT](LICENSE). PyMuPDF, el motor PDF, se ofrece bajo AGPL o licencia comercial. Si distribuyes un ejecutable que lo incorpora, revisa las condiciones aplicables. Los datos de OCR conservan su [licencia Apache 2.0](assets/ocr/LICENSE). [Licencia de PyMuPDF](https://pymupdf.readthedocs.io/en/latest/about.html)
