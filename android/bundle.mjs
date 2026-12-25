import { build } from 'vite'
import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

// `node android/bundle.mjs web` genera la versión para navegador; sin argumento, la de Android.
const web = process.argv[2] === 'web'
const outDir = resolve(web ? 'build/web' : 'android/.build/www')
await build({
  mode: web ? 'web' : 'android',
  build: { target: 'es2022', outDir, emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
})
const files = {
  'demo.pdf': 'assets/demo.pdf',
  'estructura.pdf': 'assets/estructura.pdf',
  'ocr/eng.traineddata': 'assets/ocr/eng.traineddata',
  'ocr/spa.traineddata': 'assets/ocr/spa.traineddata',
  'ocr/LICENSE': 'assets/ocr/LICENSE',
  'licenses/mupdf.txt': 'node_modules/mupdf/LICENSE',
  'licenses/tesseract-js.txt': 'node_modules/tesseract.js/LICENSE.md',
  'licenses/tesseract-core.txt': 'node_modules/tesseract.js-core/LICENSE',
  'licenses/fflate.txt': 'node_modules/fflate/LICENSE',
  'licenses/react.txt': 'node_modules/react/LICENSE',
  'licenses/react-dom.txt': 'node_modules/react-dom/LICENSE',
  'licenses/scheduler.txt': 'node_modules/scheduler/LICENSE',
  'licenses/lucide.txt': 'node_modules/lucide-react/LICENSE',
  'licenses/inter.txt': 'node_modules/@fontsource-variable/inter/LICENSE',
  'licenses/prosemirror.txt': 'node_modules/prosemirror-model/LICENSE',
  'licenses/prosemirror-tables.txt': 'node_modules/prosemirror-tables/LICENSE',
  'licenses/orderedmap.txt': 'node_modules/orderedmap/LICENSE',
  'licenses/rope-sequence.txt': 'node_modules/rope-sequence/LICENSE',
  'licenses/w3c-keyname.txt': 'node_modules/w3c-keyname/LICENSE',
  'licenses/tinos.txt': 'node_modules/@fontsource/tinos/LICENSE',
  'licenses/arimo.txt': 'node_modules/@fontsource/arimo/LICENSE',
  'licenses/cousine.txt': 'node_modules/@fontsource/cousine/LICENSE',
  'licenses/carlito.txt': 'assets/fuentes/OFL.txt',
  'licenses/letras-extra.txt': 'assets/fuentes/extra/OFL.txt',
  'licenses/wasm-feature-detect.txt': 'node_modules/wasm-feature-detect/LICENSE',
  'ocr/worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'ocr/tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'ocr/tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
}
await mkdir(resolve(outDir, 'ocr'), { recursive: true })
await mkdir(resolve(outDir, 'licenses'), { recursive: true })
for (const [dest, src] of Object.entries(files)) await copyFile(src, resolve(outDir, dest))
