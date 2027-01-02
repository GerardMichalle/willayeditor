// “Ver como libro”: cómo se arma según el documento, pasar las hojas con el ratón, la rueda, el teclado y el dedo, acercar,
// separar las dobles páginas, volver a la página que se leía y no gastar nada en reposo.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { aperturas, armar } from '../src/libroModelo.ts'
import { abrir, browser, errores } from './hoja.mjs'

// 1. El armado, con documentos de toda clase
const texto = (x, w, text = 'una línea cualquiera de texto', y = 100) => ({
  kind: 'text',
  text,
  x,
  y,
  w,
  h: 12,
})
const una = (w, h) => ({ w, h, blocks: [texto(w * 0.1, w * 0.8), texto(w * 0.1, w * 0.8)] })
const dos = (w, h) => ({ w, h, blocks: [texto(w * 0.06, w * 0.38), texto(w * 0.56, w * 0.38)] })
const nada = (w, h) => ({ w, h, blocks: [] })
const veces = (n, f) => Array.from({ length: n }, f)
/** Cada apertura como texto: “2i|2d” son las dos mitades de la página 2 y “b” es papel en blanco. */
function arma(hojas, { separar, celular = false } = {}) {
  const libro = armar(
    hojas.map((p, src) => ({ ...p, src })),
    [],
    separar,
  )
  const cara = (c) =>
    c === 'blanco' ? 'b' : c ? c.hoja + 1 + (c.zona[2] > 0.9 ? '' : c.zona[0] < 0.4 ? 'i' : 'd') : '-'
  return aperturas(libro, celular).map((a) => cara(a.izq) + '|' + cara(a.der))
}
const empieza = (real, esperado) => assert.deepEqual(real.slice(0, esperado.length), esperado)
const A4 = [595, 842],
  A4h = [842, 595]
empieza(arma(veces(8, () => una(...A4))), ['-|1', '2|3', '4|5', '6|7', '8|-'])
assert.deepEqual(arma([una(...A4)]), ['-|1'])
// Portada, hoja en blanco y luego dos páginas por hoja: la mitad izquierda siempre cae a la izquierda
empieza(arma([una(400, 600), nada(400, 600), ...veces(9, () => dos(800, 600))]), [
  '-|1',
  'b|2',
  '3i|3d',
  '4i|4d',
])
empieza(arma([una(400, 600), ...veces(9, () => dos(800, 600))]), ['-|1', '2i|2d', '3i|3d'])
empieza(arma(veces(9, () => dos(...A4h))), ['1i|1d', '2i|2d'])
empieza(arma([una(400, 600), ...veces(4, () => dos(800, 600))], { celular: true }), [
  '-|1',
  '-|2i',
  '-|2d',
  '-|3i',
])
// Las tablas apaisadas de un informe y las diapositivas no se parten, aunque tengan columnas
empieza(arma([...veces(3, () => una(...A4)), una(...A4h), dos(...A4h), una(...A4)]), [
  '-|1',
  '2|3',
  '4|5',
  '6|-',
])
empieza(arma(veces(6, () => dos(960, 540))), ['-|1', '-|2', '-|3'])
empieza(arma(veces(6, () => una(720, 540))), ['-|1', '-|2'])
// Una marca de agua que cruza el centro no cambia nada
empieza(
  arma(
    veces(6, () => {
      const p = dos(...A4h)
      p.blocks[0].text = p.blocks[1].text = 'línea '.repeat(80)
      return { ...p, blocks: [...p.blocks, texto(200, 440, 'MUESTRA')] }
    }),
  ),
  ['1i|1d'],
)
// El botón manda sobre lo que se dedujo
empieza(
  arma(
    veces(4, () => nada(...A4h)),
    { separar: true },
  ),
  ['1i|1d', '2i|2d'],
)
empieza(arma([una(400, 600), ...veces(3, () => dos(800, 600))], { separar: false }), ['-|1', '-|2', '-|3'])

// 2. En pantalla. Mitades de colores para saber qué se ve: rojo a la izquierda y azul a la derecha
const carpeta = await mkdtemp(join(tmpdir(), 'willay-libro-'))
execFileSync('.venv/Scripts/python.exe', [
  '-c',
  `
import sys, pymupdf
d = pymupdf.open()
p = d.new_page(width=420, height=595); p.draw_rect((0, 0, 420, 595), fill=(.1, .6, .2), color=None); p.insert_text((60, 80), "Portada", fontsize=20)
d.new_page(width=420, height=595)
for n in range(10):
    p = d.new_page(width=840, height=595)
    p.draw_rect((60, 200, 360, 400), fill=(.9, .1, .1), color=None); p.draw_rect((480, 200, 780, 400), fill=(.1, .1, .9), color=None)
    p.insert_text((60, 80), f"Izquierda {n + 3}", fontsize=16); p.insert_text((480, 80), f"Derecha {n + 3}", fontsize=16)
d.save(sys.argv[1] + "/doble.pdf")
# Lo mismo escaneado: solo imágenes, con renglones y la sombra del lomo
d = pymupdf.open()
t = pymupdf.open(); p = t.new_page(width=840, height=595)
for x in (60, 480):
    for y in range(80, 540, 16): p.insert_text((x, y), "palabras de un libro viejo que alguien puso en el escaner", fontsize=11)
p.draw_rect((412, 0, 428, 595), fill=(.5, .5, .5), color=None)
imagen = p.get_pixmap(dpi=110).tobytes("jpeg")
for n in range(6): d.new_page(width=840, height=595).insert_image((0, 0, 840, 595), stream=imagen)
d.save(sys.argv[1] + "/escaneo.pdf")
`,
  carpeta,
])
async function conPdf(opciones, nombre = 'doble') {
  const page = await abrir(opciones)
  await page.getByRole('button', { name: 'Inicio' }).first().click()
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(join(carpeta, nombre + '.pdf'))
  await page.waitForFunction(
    (n) => document.querySelector('[aria-label="Número de página"]')?.parentElement.textContent.includes(n),
    'de ' + (nombre === 'doble' ? 12 : 6),
  )
  await page.locator('.paper .raster img').waitFor()
  await page.waitForTimeout(700)
  return page
}
const lee = (page) => page.locator('.libro .abajo b').innerText()
/** Espera a que el libro quede quieto en una página. */
async function en(page, numero, motivo) {
  await page
    .waitForFunction((n) => document.querySelector('.libro .abajo b')?.innerText === n, numero, {
      timeout: 4000,
    })
    .catch(async () => assert.equal(await lee(page), numero, motivo))
  await page.waitForTimeout(900)
  assert.equal(await lee(page), numero, motivo)
}
const abierto = async (page) => {
  await page.waitForFunction(() => /\d/.test(document.querySelector('.libro .abajo b')?.innerText ?? ''))
  await page.waitForTimeout(700)
}
/** Color en un punto de la pantalla, de 0 a 1. */
async function color(page, fx, fy) {
  const foto = (await page.screenshot()).toString('base64')
  return mesa.evaluate(
    async ([foto, fx, fy]) => {
      const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + foto)).blob()),
        c = new OffscreenCanvas(1, 1).getContext('2d')
      c.drawImage(i, -Math.round(i.width * fx), -Math.round(i.height * fy))
      return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3)
    },
    [foto, fx, fy],
  )
}
/** Cuántos puntos oscuros hay en una zona de la pantalla (x0, y0, x1, y1, de 0 a 1). */
async function tinta(page, [x0, y0, x1, y1]) {
  const { width: w, height: h } = page.viewportSize()
  const foto = await page.screenshot({
    clip: { x: w * x0, y: h * y0, width: w * (x1 - x0), height: h * (y1 - y0) },
  })
  return mesa.evaluate(async (foto) => {
    const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + foto)).blob()),
      c = new OffscreenCanvas(i.width, i.height).getContext('2d')
    c.drawImage(i, 0, 0)
    const { data } = c.getImageData(0, 0, i.width, i.height)
    let n = 0
    for (let k = 0; k < data.length; k += 4) if (data[k] < 120) n++
    return n
  }, foto.toString('base64'))
}
const mesa = await browser.newPage()
const rojo = ([r, g, b]) => r > 120 && g < 90 && b < 90,
  azul = ([r, g, b]) => b > 120 && r < 90 && g < 90,
  verde = ([r, g, b]) => g > 90 && r < 90 && b < 110
async function arrastra(page, de, a, soltar = true) {
  await page.mouse.move(...de)
  await page.mouse.down()
  for (let n = 1; n <= 16; n++) {
    await page.mouse.move(de[0] + ((a[0] - de[0]) * n) / 16, de[1] + ((a[1] - de[1]) * n) / 16)
    await page.waitForTimeout(12)
  }
  await page.waitForTimeout(160)
  if (soltar) await page.mouse.up()
}

try {
  const page = await conPdf({ viewport: { width: 1366, height: 768 } })
  await page.locator('.verLibro').click()
  await abierto(page)
  await en(page, '1', 'abre en la portada')
  assert.ok(verde(await color(page, 0.62, 0.5)), 'la portada va sola, a la derecha')

  // Con los botones, el teclado y la rueda
  await page.mouse.move(683, 300)
  await page.locator('.libro .despues').click()
  await en(page, '2', 'flecha de la pantalla')
  await page.keyboard.press('ArrowRight')
  await en(page, '3', 'flecha del teclado')
  assert.ok(rojo(await color(page, 0.38, 0.5)), 'mitad izquierda a la izquierda')
  assert.ok(azul(await color(page, 0.62, 0.5)), 'mitad derecha a la derecha')
  await page.mouse.move(683, 300)
  await page.mouse.wheel(0, 120)
  await en(page, '4', 'rueda')
  await page.mouse.wheel(0, -120)
  await en(page, '3', 'rueda atrás')

  // Arrastrando la hoja: pasa, se arrepiente y vuelve
  await arrastra(page, [1000, 560], [520, 430])
  await en(page, '4', 'arrastrar pasa la hoja')
  await arrastra(page, [1000, 560], [930, 555])
  await en(page, '4', 'soltar cerca la deja como estaba')
  await arrastra(page, [330, 400], [900, 380])
  await en(page, '3', 'arrastrar hacia la derecha vuelve')

  // La barra de abajo, el final y el principio
  const barra = await page.locator('.libro input[type=range]').boundingBox()
  await page.mouse.click(barra.x + barra.width / 2, barra.y + barra.height / 2)
  await page.waitForTimeout(400)
  await page.waitForTimeout(900)
  assert.ok(+(await lee(page)) >= 6 && +(await lee(page)) <= 8, 'la barra lleva a la mitad')
  await page.keyboard.press('End')
  await en(page, '12', 'Fin')
  assert.ok(await page.locator('.libro .despues').isDisabled(), 'al final no hay siguiente')
  await page.keyboard.press('ArrowRight')
  await en(page, '12', 'después del final no hay nada')
  await page.keyboard.press('Home')
  await en(page, '1', 'Inicio')
  // Varias seguidas, sin esperar a que termine cada hoja
  for (let n = 0; n < 4; n++) await page.keyboard.press('ArrowRight')
  await en(page, '5', 'cuatro hojas seguidas')

  // Acercar: con doble clic, el botón y Esc, que primero aleja
  const medida = page.locator('.libro .medida')
  await page.mouse.dblclick(520, 384)
  await page.waitForTimeout(900)
  assert.ok(parseInt(await medida.innerText()) > 150, 'el doble clic acerca')
  await arrastra(page, [700, 400], [560, 300])
  await page.waitForTimeout(600)
  assert.equal(await lee(page), '5', 'de cerca, arrastrar mueve la hoja y no la pasa')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  assert.equal(await medida.innerText(), '100%')
  await page.mouse.move(683, 300)
  await page.getByTitle('Acercar (+)').click()
  await page.waitForTimeout(700)
  assert.equal(await medida.innerText(), '150%')
  await medida.click()
  await page.waitForTimeout(700)
  assert.equal(await medida.innerText(), '100%')

  // Juntar y separar las hojas deja en la misma página
  await page.getByTitle('Ver las hojas enteras').click()
  await en(page, '5', 'juntar las hojas')
  assert.ok(rojo(await color(page, 0.36, 0.5)) && azul(await color(page, 0.64, 0.5)), 'la hoja entera')
  await page.getByTitle('Separar cada hoja en dos páginas').click()
  await en(page, '5', 'separarlas otra vez')

  // En reposo no se dibuja nada
  const cuadros = await page.evaluate(async () => {
    const pide = window.requestAnimationFrame
    let n = 0
    window.requestAnimationFrame = (f) => (n++, pide.call(window, f))
    await new Promise((r) => setTimeout(r, 1200))
    window.requestAnimationFrame = pide
    return n
  })
  assert.equal(cuadros, 0, 'en reposo pidió ' + cuadros + ' cuadros')

  // Cambiar el tamaño de la ventana no pierde la página
  await page.setViewportSize({ width: 620, height: 800 })
  await en(page, '5', 'ventana angosta')
  await page.setViewportSize({ width: 1366, height: 768 })
  await en(page, '5', 'ventana ancha otra vez')

  // Al cerrar, el editor queda en la página que se leía
  await page.keyboard.press('Escape')
  await page.locator('.libro').waitFor({ state: 'detached' })
  await page.waitForTimeout(500)
  assert.equal(await page.getByLabel('Número de página').inputValue(), '5')
  assert.equal(await page.locator('.paper .object.text').first().getAttribute('aria-label'), 'Izquierda 5')

  // La tecla B abre y cierra donde se está. Lo que se cambia en el editor se ve en el libro, y al deshacer vuelve
  const libroEn = async (numero, motivo) => {
    await page.keyboard.press('b')
    await abierto(page)
    await en(page, numero, motivo)
    const tiene = await tinta(page, [0.25, 0.14, 0.45, 0.24])
    await page.keyboard.press('b')
    await page.locator('.libro').waitFor({ state: 'detached' })
    return tiene
  }
  assert.ok((await libroEn('5', 'abre donde se está')) > 40, 'se ve el texto de la página')
  await page.locator('.paper .object.text').first().click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Delete')
  await page.getByLabel('Izquierda 5').waitFor({ state: 'detached' })
  await page.waitForTimeout(400)
  assert.ok((await libroEn('5', 'después de borrar')) < 5, 'el texto borrado ya no está en el libro')
  await page.keyboard.press('Control+z')
  await page.getByLabel('Izquierda 5').first().waitFor()
  await page.waitForTimeout(400)
  assert.ok((await libroEn('5', 'después de deshacer')) > 40, 'al deshacer vuelve')
  await page.getByTitle('Página 5', { exact: true }).hover()
  await page.getByTitle('Opciones página 5', { exact: true }).click()
  await page.locator('.pageMore .menu').getByRole('button', { name: 'Duplicar', exact: true }).click()
  await page.waitForTimeout(400)
  await page.keyboard.press('b')
  await abierto(page)
  assert.match(await page.locator('.libro .abajo').innerText(), /de 13/, 'la página duplicada también está')
  await page.keyboard.press('b')
  await page.locator('.libro').waitFor({ state: 'detached' })
  await page.context().close()

  // Un escaneo de dos páginas por hoja se reconoce mirando la imagen
  const scan = await conPdf({ viewport: { width: 1366, height: 768 } }, 'escaneo')
  await scan.keyboard.press('b')
  await abierto(scan)
  assert.equal(await scan.getByTitle('Ver las hojas enteras').count(), 1, 'el escaneo queda en dos páginas')
  await scan.context().close()

  // Con el celular: una página a la vez, el dedo pasa la hoja, un toque esconde los controles y dos dedos acercan
  const cel = await conPdf({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  await cel.keyboard.press('b')
  await abierto(cel)
  const cdp = await cel.context().newCDPSession(cel)
  const toque = (type, ...puntos) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map(([x, y], id) => ({ x, y, id })) })
  const desliza = async (de, a) => {
    await toque('touchStart', [de, 420])
    for (let n = 1; n <= 10; n++) {
      await toque('touchMove', [de + ((a - de) * n) / 10, 420 - n])
      await cel.waitForTimeout(16)
    }
    await toque('touchEnd')
  }
  await desliza(330, 110)
  await en(cel, '2', 'deslizar pasa la hoja')
  await desliza(330, 110)
  await en(cel, '3', 'otra')
  assert.ok(rojo(await color(cel, 0.5, 0.5)), 'primero la mitad izquierda')
  await desliza(330, 110)
  await en(cel, '3', 'la otra mitad')
  assert.ok(azul(await color(cel, 0.5, 0.5)), 'y luego la derecha')
  await desliza(60, 290)
  await en(cel, '3', 'vuelve')
  assert.ok(rojo(await color(cel, 0.5, 0.5)))
  await cel.touchscreen.tap(195, 390)
  await cel.waitForTimeout(500)
  assert.ok(await cel.locator('.libro.sereno').count(), 'un toque al medio esconde los controles')
  await toque('touchStart', [170, 400], [220, 400])
  for (let n = 1; n <= 8; n++) {
    await toque('touchMove', [170 - n * 8, 400], [220 + n * 8, 400])
    await cel.waitForTimeout(16)
  }
  await toque('touchEnd')
  await cel.waitForTimeout(700)
  assert.ok(parseInt(await cel.locator('.libro .medida').textContent()) > 150, 'dos dedos acercan')
  await cel.context().close()

  // Sin tarjeta gráfica también se pasa la hoja
  const pobre = await chromium.launch({
    channel: process.env.PLIEGO_CHANNEL || 'msedge',
    headless: true,
    args: ['--disable-gpu', '--disable-3d-apis'],
  })
  try {
    const simple = await pobre.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
    simple.on('pageerror', (e) => errores.push(e.message))
    await simple.goto((process.env.PLIEGO_URL || 'http://127.0.0.1:5193/') + '?inicio')
    await simple.locator('input[type=file]').first().setInputFiles(join(carpeta, 'doble.pdf'))
    await simple.locator('.paper .raster img').waitFor()
    await simple.waitForTimeout(900)
    if (await simple.locator('[role=dialog]').count()) await simple.keyboard.press('Escape')
    await simple.keyboard.press('b')
    await abierto(simple)
    await simple.keyboard.press('ArrowRight')
    await simple.keyboard.press('ArrowRight')
    await en(simple, '3', 'sin tarjeta gráfica')
    assert.ok(rojo(await color(simple, 0.38, 0.5)) && azul(await color(simple, 0.62, 0.5)))
  } finally {
    await pobre.close()
  }

  assert.deepEqual(errores, [])
  console.log('Libro: armado, ratón, rueda, teclado, dedo, acercar, separar, reposo y sin tarjeta gráfica')
} finally {
  await browser.close()
  await rm(carpeta, { recursive: true, force: true })
}
