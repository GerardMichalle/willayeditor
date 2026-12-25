// Imágenes añadidas: capas, giro, recorte, volteo, transparencia, guías, deshacer, borrador y que la pantalla sea
// igual al PDF. PLIEGO_URL elige el motor: el de Windows (servidor) o el de la versión web.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { abrir, arrastrar, browser, caja, cerca, diferencia, errores } from './hoja.mjs'

/** PNG de cuatro colores: rojo, verde / azul, amarillo. Con `giro`, un JPG acostado como los de celular. */
const dibujo = (page, { w = 400, h = 300, giro = 0 } = {}) =>
  page.evaluate(
    async ([w, h, giro]) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')
      ;[
        ['#e63c3c', 0, 0],
        ['#46aa50', 1, 0],
        ['#466ee6', 0, 1],
        ['#f5c83c', 1, 1],
      ].forEach(([color, i, j]) => {
        x.fillStyle = color
        x.fillRect((i * w) / 2, (j * h) / 2, w / 2, h / 2)
      })
      const blob = await new Promise((r) => c.toBlob(r, giro ? 'image/jpeg' : 'image/png', 0.95))
      let bytes = [...new Uint8Array(await blob.arrayBuffer())]
      if (giro) {
        const exif = [
          0x45,
          0x78,
          0x69,
          0x66,
          0,
          0,
          0x4d,
          0x4d,
          0,
          42,
          0,
          0,
          0,
          8,
          0,
          1,
          1,
          0x12,
          0,
          3,
          0,
          0,
          0,
          1,
          0,
          giro,
          0,
          0,
          0,
          0,
          0,
          0,
        ]
        bytes = [0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, ...bytes.slice(2)]
      }
      return bytes
    },
    [w, h, giro],
  )
async function insertar(page, opciones = {}) {
  const antes = await page.locator('.object.image:not(.embedded)').count()
  await page.locator('input[accept="image/png,image/jpeg"]').setInputFiles({
    name: opciones.giro ? 'foto.jpg' : 'dibujo.png',
    mimeType: opciones.giro ? 'image/jpeg' : 'image/png',
    buffer: Buffer.from(await dibujo(page, opciones)),
  })
  await page.waitForFunction(
    (n) => document.querySelectorAll('.object.image:not(.embedded)').length === n + 1,
    antes,
  )
}

try {
  // 1) Sobre un documento con texto y foto, cada retoque se ve igual en la pantalla y en el PDF
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    await insertar(page)
    const elegir = () =>
      page
        .locator('.object.image:not(.embedded)')
        .last()
        .click({ position: { x: 12, y: 12 } })
    await diferencia(page, '1-delante')
    await elegir()
    await page.keyboard.press('d')
    assert.equal(await page.locator('.object.image.detras').count(), 1)
    await diferencia(page, '2-detras')
    // Elegida, se arrastra también desde el texto que la cruza; un toque en ese texto lo edita
    await elegir()
    const antes = await caja(page)
    const en = await page.evaluate(() => {
      const m = document.querySelector('.marco').getBoundingClientRect()
      for (const o of document.querySelectorAll('.object.text')) {
        const t = o.getBoundingClientRect(),
          x = Math.max(t.left, m.left),
          y = Math.max(t.top, m.top)
        if (Math.min(t.right, m.right) - x > 40 && Math.min(t.bottom, m.bottom) - y > 8)
          return { x: x + 20, y: y + 5 }
      }
    })
    assert.ok(en, 'la imagen de prueba debe tocar algún texto')
    await page.mouse.move(en.x, en.y)
    await page.mouse.down()
    await page.keyboard.down('Control')
    await page.mouse.move(en.x + 20, en.y + 30, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.up('Control')
    assert.ok((await caja(page)).y > antes.y + 15)
    await page.keyboard.press('Control+z')
    await page.mouse.click(en.x, en.y)
    await page.locator('.object textarea').waitFor()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')

    await elegir()
    await page.getByLabel('Transparencia de la imagen').fill('40')
    await arrastrar(page, '.girar', 70, 26)
    const { giro } = await caja(page)
    assert.ok(giro > 5 && giro < 85, String(giro))
    await diferencia(page, '3-girada-transparente-detras')
    await page.locator('.object.image:not(.embedded)').last().click()
    await page.keyboard.press('d')
    await page.keyboard.press('Shift+H')
    cerca((await caja(page)).giro, -giro)
    await page.keyboard.press('c')
    await arrastrar(page, '.corte.e', -30, 0)
    await arrastrar(page, '.corte.n', 0, 22)
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.entera').count(), 0)
    await diferencia(page, '4-girada-volteada-recortada')

    // Un texto añadido y la imagen: manda el orden, y se puede cambiar
    const sitio = await page.evaluate(() => {
      const h = document.querySelector('.paper').getBoundingClientRect(),
        f = document.querySelector('.object.image:not(.embedded)').getBoundingClientRect()
      return { x: f.left + f.width / 2 - h.left - 40, y: f.top + f.height / 2 - h.top }
    })
    await page.keyboard.press('t')
    await page.locator('.paper').click({ position: sitio })
    await page.keyboard.press('Control+a')
    await page.keyboard.type('Encima de todo')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await insertar(page, { w: 300, h: 300 })
    await diferencia(page, '5-imagen-sobre-texto')
    await elegir()
    await page.getByTitle('Bajar una capa (Ctrl+↓)').click()
    await diferencia(page, '6-imagen-bajo-texto')

    // Un proyecto guardado antes de las capas se abre como se veía: con el texto añadido encima
    const [archivo] = await Promise.all([
      page.waitForEvent('download'),
      page.keyboard.press('Control+Shift+s'),
    ])
    const datos = readFileSync(await archivo.path()),
      largo = Number(datos.subarray(9, 19).toString()),
      ficha = JSON.parse(datos.subarray(19, 19 + largo).toString())
    assert.equal(ficha.capas, true)
    const orden = (hoja) => hoja.blocks.filter((o) => !o.native && !o.embedded).map((o) => o.kind)
    assert.deepEqual(orden(ficha.pages[0]), ['image', 'image', 'text'])
    delete ficha.capas
    const hoja = ficha.pages[0]
    hoja.blocks = [
      ...hoja.blocks.filter((o) => o.kind === 'text'),
      ...hoja.blocks.filter((o) => o.kind !== 'text'),
    ]
    const meta = Buffer.from(JSON.stringify(ficha))
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: 'antiguo.pliego',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([
          datos.subarray(0, 9),
          Buffer.from(String(meta.length).padStart(10, '0')),
          meta,
          datos.subarray(19 + largo),
        ]),
      })
    await page.locator('.object.image:not(.embedded)').nth(1).waitFor()
    await page.waitForTimeout(700)
    const vista = await page
      .locator('.paper .object:not(.embedded)')
      .evaluateAll((l) => l.map((o) => (o.classList.contains('image') ? 'imagen' : o.ariaLabel)).slice(-3))
    assert.deepEqual(vista, ['imagen', 'imagen', 'Encima de todo'])
    await page.context().close()
  }

  // 2) Medidas, teclado, guías y deshacer en una hoja en blanco
  {
    const page = await abrir({ viewport: { width: 1366, height: 1000 } })
    await insertar(page)
    const uno = await caja(page)
    cerca(uno.w / uno.h, 4 / 3, 0.01)
    // Sin otra cosa que la toque no se ofrece ordenar
    assert.equal(await page.locator('.orden').count(), 0)
    assert.equal(await page.locator('.barraImagen').count(), 0)

    // Al soltarla casi centrada, se centra sola y muestra la guía; con Ctrl no
    await page.keyboard.press('Shift+ArrowRight')
    const r = await page.locator('.object.image').boundingBox()
    const escala = r.width / uno.w
    await page.mouse.move(r.x + 40, r.y + 40)
    await page.mouse.down()
    await page.mouse.move(r.x + 40 - 8 * escala, r.y + 80, { steps: 6 })
    assert.equal(await page.locator('.guiaLinea.v').count(), 1)
    await page.mouse.up()
    assert.equal(await page.locator('.guiaLinea').count(), 0)
    cerca((await caja(page)).x, uno.x, 0.05)
    await arrastrar(page, '.object.image', 3 * escala, 60, ['Control'])
    cerca((await caja(page)).x, uno.x + 3, 0.6)
    await page.keyboard.press('Control+z')

    // Giros rectos, con el centro en su sitio
    const dos = await caja(page)
    const centro = async () => {
      const m = await page.locator('.object.image').boundingBox()
      return [m.x + m.width / 2, m.y + m.height / 2]
    }
    const c0 = await centro()
    await page.keyboard.press('g')
    assert.equal((await caja(page)).giro, 90)
    ;(await centro()).forEach((v, k) => cerca(v, c0[k], 1))
    // Girada, la esquina sigue al puntero y conserva la proporción
    await arrastrar(page, '.marco .handle.se', -30, -30)
    const tres = await caja(page)
    assert.ok(tres.w < dos.w && tres.giro === 90)
    cerca(tres.w / tres.h, 4 / 3, 0.02)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Shift+G')
    assert.equal((await caja(page)).giro, 0)
    cerca((await caja(page)).x, dos.x, 0.1)

    // Recorte con doble clic: el resto de la imagen no se mueve; se puede volver a ver completa
    await page.locator('.object.image').dblclick()
    await arrastrar(page, '.corte.nw', 40, 30)
    const corte = await caja(page)
    cerca(corte.x, dos.x + 40 / escala, 1)
    cerca(corte.x + corte.w, dos.x + dos.w, 0.1)
    await page.getByRole('button', { name: 'Ver completa' }).click()
    cerca((await caja(page)).w, dos.w, 0.1)
    await arrastrar(page, '.corte.se', -60, -50)
    await page.getByRole('button', { name: 'Listo' }).click()
    const recortada = await caja(page)
    await page.keyboard.press('Control+z')
    cerca((await caja(page)).w, dos.w, 0.1)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await caja(page), recortada)

    // Copiar conserva los retoques; el borrador también
    await page.keyboard.press('g')
    // Tras mover la transparencia con el ratón, el teclado sigue siendo de la imagen
    const t = await page.getByLabel('Transparencia de la imagen').boundingBox()
    await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2)
    const claro = await page.getByLabel('Transparencia de la imagen').inputValue()
    assert.ok(claro > 30 && claro < 60, claro)
    await page.keyboard.press('Control+d')
    assert.equal(await page.locator('.object.image').count(), 2)
    assert.equal((await caja(page)).giro, 90)
    const copia = await caja(page)
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.abrirBorrador').first().click()
    await page.locator('.object.image').nth(1).waitFor()
    await page.waitForTimeout(500)
    await page.locator('.object.image').nth(1).click()
    assert.deepEqual(await caja(page), copia)
    assert.equal(await page.getByLabel('Transparencia de la imagen').inputValue(), claro)
    await page.getByRole('button', { name: 'Volver a la imagen original' }).click()
    assert.equal((await caja(page)).giro, 0)
    cerca((await caja(page)).w / (await caja(page)).h, 4 / 3, 0.02)
    assert.equal(await page.getByRole('button', { name: 'Volver a la imagen original' }).count(), 0)
    await page.context().close()
  }

  // 3) Fotos de celular: derechas también en el PDF, y las enormes se reducen
  {
    const page = await abrir({ viewport: { width: 1366, height: 1300 } })
    await page.keyboard.press('Control+-')
    await insertar(page, { giro: 6 })
    const foto = await caja(page)
    cerca(foto.w / foto.h, 3 / 4, 0.01)
    await diferencia(page, '7-foto-celular')
    await insertar(page, { w: 5000, h: 3000 })
    const lado = await page
      .locator('.object.image img')
      .last()
      .evaluate((i) => i.naturalWidth)
    assert.equal(lado, 2400)
    await page.context().close()
  }

  // 4) Celular: la barra solo existe con una imagen elegida, cabe en la pantalla y funciona con el dedo
  {
    const page = await abrir({ viewport: { width: 360, height: 760 }, hasTouch: true, isMobile: true })
    const barra = page.locator('.barraImagen')
    assert.equal(await barra.count(), 0)
    await insertar(page)
    await barra.waitFor()
    await page.waitForTimeout(300)
    const r = await barra.boundingBox()
    assert.ok(r.x >= 0 && r.x + r.width <= 360, JSON.stringify(r))
    for (const boton of await barra.locator('button').all()) {
      const b = await boton.boundingBox()
      assert.ok(b.width >= 44 && b.height >= 44 && b.x >= r.x && b.x + b.width <= r.x + r.width + 1)
    }
    await barra.getByText('Detrás').tap()
    assert.equal(await page.locator('.detras').count(), 1)
    await barra.getByText('Girar').tap()
    assert.equal((await caja(page)).giro, 90)
    await barra.getByText('Más').tap()
    await barra.getByText('Transparencia').tap()
    await page.getByLabel('Transparencia de la imagen').fill('50')
    await page.getByTitle('Volver a las opciones').tap()
    await page.getByTitle('Volver a las opciones').tap()
    await barra.getByText('Recortar').tap()
    await arrastrar(page, '.corte.se', -20, -20)
    await barra.getByRole('button', { name: 'Listo' }).tap()
    await page.locator('.surface').click({ position: { x: 4, y: 4 } })
    await barra.waitFor({ state: 'detached' })
    await page.context().close()
  }
  assert.deepEqual(errores, [])
  console.log('fotos ok')
} finally {
  await browser.close()
}
