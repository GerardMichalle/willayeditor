// Letras incluidas en el editor de PDF: se descargan al usarlas, se ven igual en el PDF y se reconocen al reabrirlo.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as mupdf from 'mupdf'
import { abrir, browser, diferencia, errores } from './hoja.mjs'

const letrasDe = (bytes) => {
  const doc = mupdf.Document.openDocument(bytes, 'application/pdf')
  const nombres = new Set()
  for (let i = 0; i < doc.countPages(); i++)
    doc
      .loadPage(i)
      .toStructuredText('preserve-whitespace')
      .walk({ onChar: (c, _, letra) => c.trim() && nombres.add(letra.getName().split('+').pop()) })
  return [...nombres].join(' ')
}
try {
  const page = await abrir({ viewport: { width: 1440, height: 1400 }, acceptDownloads: true }, '?ejemplo')
  const traidas = []
  page.on('request', (r) => {
    const m = r.url().match(/\/([A-Z]\w+-(?:Regular|Bold|Italic|BoldItalic))[^/]*\.ttf/)
    if (m) traidas.push(m[1])
  })
  const objeto = (texto) => page.locator('.paper .object[aria-label=' + JSON.stringify(texto) + ']')
  const fuente = page.getByLabel('Fuente', { exact: true })
  const conLetra = (letra) =>
    page.waitForFunction(
      (letra) =>
        [...document.querySelectorAll('.paper .object, .paper .object *')].some((e) =>
          e.style.fontFamily.includes(letra),
        ),
      letra,
    )

  await objeto('Casa del Valle').click()
  const lista = await fuente.locator('optgroup').evaluateAll((g) => g.map((x) => x.label))
  assert.deepEqual(lista.slice(0, 4), ['Modernas', 'Elegantes', 'A mano', 'Para títulos'])
  // Abrir la lista no descarga nada
  assert.deepEqual(traidas, [])

  const cambiar = async (letra) => {
    await fuente.selectOption(letra)
    await conLetra(letra)
    // Sin nada elegido, para que el marco no cuente al comparar
    await page.locator('.paper').click({ position: { x: 12, y: 330 } })
  }
  await cambiar('Pacifico')
  assert.ok(traidas.includes('Pacifico-Regular'))
  assert.ok(!traidas.some((t) => !t.startsWith('Pacifico')), 'Solo se descarga la elegida')
  // Cada letra se apoya en pantalla justo donde la escribe el motor
  await diferencia(page, 'letra-pacifico')
  for (const letra of ['Great Vibes', 'Anton', 'Prata', 'Calibri', 'Courier New']) {
    await objeto('Casa del Valle').click()
    await cambiar(letra)
    await diferencia(page, 'letra-' + letra)
  }

  // Elegir varias seguidas deja puesta la última, sin importar cuál llegue antes
  await objeto('Casa del Valle').click()
  await fuente.selectOption('Montserrat')
  await fuente.selectOption('Cinzel')
  await page.waitForTimeout(900)
  await conLetra('Cinzel')
  assert.equal(await fuente.inputValue(), 'Cinzel')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  await page.keyboard.press('Control+y')
  await page.waitForTimeout(300)
  await conLetra('Cinzel')

  // Un signo que la letra no trae se escribe con otra parecida, sin error
  await objeto('Casa del Valle').dblclick()
  await page.locator('.paper textarea').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('Casa Ω del Lago')
  await page.keyboard.press('Escape')
  await objeto('Casa Ω del Lago').waitFor()

  const [archivo] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByTitle('Exportar PDF (Ctrl+S)', { exact: true }).click()
      const seguir = page.getByRole('button', { name: 'Exportar de todos modos' })
      await page.waitForTimeout(400)
      if (await seguir.isVisible()) await seguir.click()
    })(),
  ])
  const ruta = await archivo.path()
  const bytes = await readFile(ruta)
  assert.match(letrasDe(bytes), /Cinzel/)
  const original = (await readFile('assets/demo.pdf')).length
  assert.ok(bytes.length < original + 60000, 'Solo viaja la parte usada de cada letra: ' + bytes.length)

  // Al reabrirlo se reconoce la letra, también en negrita
  const [elegir] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTitle('Abrir PDF o proyecto (Ctrl+O)', { exact: true }).click(),
  ])
  await elegir.setFiles({ name: 'reabierto.pdf', mimeType: 'application/pdf', buffer: bytes })
  await page.locator('.filename').filter({ hasText: 'reabierto' }).waitFor()
  const texto = page.locator('.paper .object.text').filter({ hasText: 'del Lago' }).first()
  await texto.click()
  assert.equal(await fuente.inputValue(), 'Cinzel')
  assert.deepEqual(errores, [])
  console.log('letras: OK')
} finally {
  await browser.close()
}
