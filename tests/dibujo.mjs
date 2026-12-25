// Dibujar y elegir varios: lápiz, figuras, marcas, extremos, relleno, capas, grupo, deshacer, borrador, celular y
// que la pantalla sea igual al PDF. PLIEGO_URL elige el motor: el de Windows (servidor) o el de la versión web.
import assert from 'node:assert/strict'
import { abrir, arrastrar, browser, caja, cerca, diferencia, errores } from './hoja.mjs'

const figuras = (page) => page.locator('.object.shape').count()
/** Punto de la pantalla a partir de puntos de la hoja. */
async function lugar(page, x, y) {
  return page.locator('.paper').evaluate(
    (e, [x, y]) => {
      const r = e.getBoundingClientRect(),
        escala = r.width / e.offsetWidth
      return [r.left + x * escala, r.top + y * escala]
    },
    [x, y],
  )
}
async function trazar(page, puntos, teclas = []) {
  const [inicio, ...resto] = puntos
  await page.mouse.move(...(await lugar(page, ...inicio)))
  await page.mouse.down()
  for (const t of teclas) await page.keyboard.down(t)
  for (const p of resto)
    await page.mouse.move(...(await lugar(page, ...p)), { steps: resto.length > 3 ? 1 : 5 })
  await page.mouse.up()
  for (const t of teclas) await page.keyboard.up(t)
}
async function dibujar(page, tecla, a, z, teclas) {
  await page.keyboard.press('l')
  await page.keyboard.press(tecla)
  await trazar(page, [a, z], teclas)
}
const garabato = (x, y, n = 50) =>
  Array.from({ length: n }, (_, i) => [x + i * 2.5, y + Math.sin(i / 4) * 22])
const sitios = (page) =>
  page
    .locator('.elegido')
    .evaluateAll((l) => l.map((o) => [parseFloat(o.style.left), parseFloat(o.style.top)]))

try {
  // 1) Sobre un documento con texto y foto, todo se ve igual en la pantalla y en el PDF
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    await page.keyboard.press('l')
    await trazar(page, garabato(60, 60))
    // El lápiz sigue listo para otro trazo, y un toque deja un punto
    await trazar(page, garabato(300, 60, 30))
    await page.mouse.click(...(await lugar(page, 420, 60)))
    assert.equal(await figuras(page), 3)
    await page.keyboard.press('Control+z')
    assert.equal(await figuras(page), 2)
    await dibujar(page, '2', [80, 330], [260, 250])
    await dibujar(page, '3', [320, 120], [520, 122])
    // Casi recta queda recta
    assert.equal((await caja(page)).giro, 0)
    await dibujar(page, '4', [300, 520], [430, 600])
    await page.getByTitle('Muy grueso').click()
    await dibujar(page, '5', [60, 480], [250, 640])
    await page.getByRole('button', { name: 'Suave' }).click()
    // El grosor elegido se recuerda para la siguiente figura
    assert.equal(await page.getByTitle('Muy grueso').getAttribute('aria-pressed'), 'true')
    await diferencia(page, 'd1-figuras')

    // Un cuadro lleno detrás deja leer el texto; delante avisa que no borra
    await dibujar(page, '4', [50, 555], [540, 625])
    await page.getByRole('button', { name: 'Lleno' }).click()
    await page.getByLabel('Usar #f58a21').click()
    await page.getByText('pero no borra lo que hay debajo').waitFor()
    await diferencia(page, 'd2-tapa')
    await page.mouse.click(...(await lugar(page, 500, 600)))
    await page.getByRole('button', { name: 'Detrás', exact: true }).click()
    assert.equal(await page.locator('.object.shape.detras').count(), 1)
    await diferencia(page, 'd3-detras')
    await page.context().close()
  }

  // 2) Encerrar un texto no impide editarlo, y la figura elegida se mueve desde dentro
  {
    const page = await abrir({ viewport: { width: 1500, height: 1000 } }, '?ejemplo')
    const titulo = page.locator('.object.text').filter({ hasText: 'Casa del Valle' }).first()
    await titulo.waitFor()
    const t = await titulo.evaluate((o) => [o.offsetLeft, o.offsetTop, o.offsetWidth, o.offsetHeight])
    await dibujar(page, '4', [t[0] - 12, t[1] - 10], [t[0] + t[2] + 12, t[1] + t[3] + 10])
    const uno = await caja(page)
    await trazar(page, [
      [t[0] + 60, t[1] + 20],
      [t[0] + 60, t[1] + 60],
    ])
    assert.ok((await caja(page)).y > uno.y + 30, 'se arrastra desde el texto que encierra')
    await page.keyboard.press('Control+z')
    await page.mouse.click(...(await lugar(page, t[0] + 60, t[1] + 20)))
    await page.locator('.object textarea').waitFor()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.marco').count(), 0)
    // Sin elegir, el centro del cuadro es del texto y el borde es del cuadro
    await page.mouse.click(...(await lugar(page, uno.x + uno.w / 2, uno.y + 1)))
    assert.equal(await page.locator('.marco').count(), 1)
    await page.context().close()
  }

  // 3) Medidas, extremos y marcas en una hoja en blanco
  {
    const page = await abrir({ viewport: { width: 1366, height: 1300 } })
    // Zoom fijo, para comparar la hoja con y sin paneles
    await page.keyboard.press('Control+-')
    await dibujar(page, '4', [100, 100], [200, 150], ['Shift'])
    const cuadro = await caja(page)
    cerca(cuadro.w, cuadro.h, 0.1)
    cerca(cuadro.x, 100)
    await dibujar(page, '2', [100, 250], [300, 340], ['Shift'])
    assert.ok([0, 45].includes((await caja(page)).giro))
    await page.keyboard.press('Delete')
    await dibujar(page, '2', [100, 250], [300, 340])
    const puntas = () =>
      page.locator('.marco').evaluate((e) => {
        const s = e.style,
          giro = ((parseFloat(/rotate\((.+)deg/.exec(s.transform)?.[1] || 0) || 0) * Math.PI) / 180,
          [x, y, w, h] = [s.left, s.top, s.width, s.height].map(parseFloat)
        return [0, w].map((largo) => [
          x + largo * Math.cos(giro) - (h / 2) * Math.sin(giro),
          y + largo * Math.sin(giro) + (h / 2) * Math.cos(giro),
        ])
      })
    const igual = (a, b, margen = 0.7) => a.flat().forEach((v, n) => cerca(v, b.flat()[n], margen))
    igual(await puntas(), [
      [100, 250],
      [300, 340],
    ])
    // Cambiar el grosor no mueve los extremos; arrastrar uno deja quieto el otro
    await page.getByTitle('Grueso', { exact: true }).click()
    igual(await puntas(), [
      [100, 250],
      [300, 340],
    ])
    const mango = await page.locator('.marco .handle.e').boundingBox()
    await page.mouse.move(mango.x + mango.width / 2, mango.y + mango.height / 2)
    await page.mouse.down()
    await page.mouse.move(...(await lugar(page, 360, 210)), { steps: 5 })
    await page.mouse.up()
    igual(await puntas(), [
      [100, 250],
      [360, 210],
    ])

    // Las marcas se ponen una tras otra y repiten el tamaño de la última
    await page.keyboard.press('l')
    await page.keyboard.press('6')
    await page.mouse.click(...(await lugar(page, 120, 420)))
    await page.mouse.click(...(await lugar(page, 160, 420)))
    assert.equal(await figuras(page), 4)
    await page.keyboard.press('Escape')
    await page.mouse.click(...(await lugar(page, 160, 421)))
    cerca((await caja(page)).w, 16, 0.1)
    await arrastrar(page, '.marco .handle.se', 20, 20)
    const grande = await caja(page)
    cerca(grande.w, grande.h, 0.1)
    assert.ok(grande.w > 24)
    await page.keyboard.press('l')
    await page.keyboard.press('7')
    await page.mouse.click(...(await lugar(page, 220, 420)))
    await page.keyboard.press('Escape')
    await page.mouse.click(...(await lugar(page, 220, 420)))
    cerca((await caja(page)).w, grande.w, 0.1)
    await diferencia(page, 'd4-hoja-en-blanco')

    // El borrador lo conserva todo
    const antes = await page
      .locator('.object.shape')
      .evaluateAll((l) => l.map((o) => o.style.cssText + o.innerHTML))
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.abrirBorrador').first().click()
    await page.locator('.object.shape').nth(4).waitFor()
    await page.waitForTimeout(400)
    assert.deepEqual(
      await page.locator('.object.shape').evaluateAll((l) => l.map((o) => o.style.cssText + o.innerHTML)),
      antes,
    )
    await page.context().close()
  }

  // 4) Varios a la vez, también con textos que ya traía el PDF
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    const elegidos = () => page.locator('.elegido').count()
    await page.keyboard.press('Control+a')
    await page.getByText('Aún no has añadido nada').waitFor()
    await dibujar(page, '4', [60, 620], [120, 660])
    await dibujar(page, '5', [200, 640], [240, 700])
    await dibujar(page, '2', [300, 610], [420, 690])
    await page.keyboard.press('Escape')
    // El recuadro solo toma lo añadido, no los renglones del PDF que hay debajo
    await trazar(page, [
      [30, 600],
      [440, 720],
    ])
    assert.equal(await elegidos(), 3)
    await page.getByText('3 objetos elegidos').waitFor()

    const inicio = await sitios(page)
    await page.keyboard.press('Control')
    const [x, y] = await lugar(page, 90, 640)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.keyboard.down('Control')
    await page.mouse.move(...(await lugar(page, 110, 665)), { steps: 6 })
    await page.mouse.up()
    await page.keyboard.up('Control')
    ;(await sitios(page)).forEach(([a, b], n) => {
      cerca(a, inicio[n][0] + 20)
      cerca(b, inicio[n][1] + 25)
    })
    // Un solo Ctrl+Z deshace el movimiento de todos, y siguen elegidos
    await page.keyboard.press('Control+z')
    assert.deepEqual(await sitios(page), inicio)
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowDown')
    ;(await sitios(page)).forEach(([a, b], n) => {
      cerca(a, inicio[n][0] + 10, 0.05)
      cerca(b, inicio[n][1] + 1, 0.05)
    })
    await page.getByRole('button', { name: 'Alinear arriba' }).click()
    const altos = await page
      .locator('.elegido')
      .evaluateAll((l) => l.map((o) => Math.round(o.getBoundingClientRect().top)))
    assert.ok(Math.max(...altos) - Math.min(...altos) <= 1, String(altos))
    await page.getByTitle('Mismo espacio de lado a lado').click()
    const cajas = await page.locator('.elegido').evaluateAll((l) =>
      l
        .map((o) => o.getBoundingClientRect())
        .map((r) => [r.left, r.right])
        .sort((a, z) => a[0] - z[0]),
    )
    cerca(cajas[1][0] - cajas[0][1], cajas[2][0] - cajas[1][1], 1.2)

    // Duplicar, copiar, pegar y borrar en grupo
    await page.keyboard.press('Control+d')
    assert.equal(await figuras(page), 6)
    assert.equal(await elegidos(), 3)
    await page.keyboard.press('Control+c')
    await page.keyboard.press('Control+v')
    assert.equal(await figuras(page), 9)
    await page.keyboard.press('Delete')
    assert.equal(await figuras(page), 6)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    assert.equal(await figuras(page), 3)
    await page.keyboard.press('Escape')
    assert.equal(await elegidos(), 0)

    // Mayús y clic suma y quita; con un renglón del PDF en el grupo, el texto se mueve de verdad
    const textos = page.locator('.object.text')
    await textos
      .filter({ hasText: 'Casa del Valle' })
      .first()
      .click({ modifiers: ['Shift'] })
    await textos
      .filter({ hasText: 'Arquitectura residencial' })
      .first()
      .click({ modifiers: ['Shift'] })
    assert.equal(await elegidos(), 2)
    await textos
      .filter({ hasText: 'El proyecto' })
      .first()
      .click({ modifiers: ['Shift'] })
    await textos
      .filter({ hasText: 'El proyecto' })
      .first()
      .click({ modifiers: ['Shift'] })
    assert.equal(await elegidos(), 2)
    const texto = await sitios(page)
    const r = await textos.filter({ hasText: 'Casa del Valle' }).first().boundingBox()
    await page.mouse.move(r.x + 30, r.y + 20)
    await page.mouse.down()
    await page.mouse.move(r.x + 90, r.y - 8, { steps: 8 })
    await page.waitForTimeout(700)
    await page.mouse.up()
    const [primero, segundo] = await sitios(page)
    cerca(primero[0] - texto[0][0], segundo[0] - texto[1][0], 0.1)
    assert.ok(primero[0] > texto[0][0] + 30)
    await diferencia(page, 'd5-textos-en-grupo')
    await page.context().close()
  }

  // 5) Celular: se dibuja con el dedo, y manteniéndolo se eligen varios
  {
    const page = await abrir({ viewport: { width: 360, height: 760 }, hasTouch: true, isMobile: true })
    const cdp = await page.context().newCDPSession(page)
    const dedo = async (puntos, espera = 0) => {
      const en = await Promise.all(puntos.map((o) => lugar(page, ...o)))
      const manda = (type, [x, y] = []) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] })
      await manda('touchStart', en[0])
      if (espera) await page.waitForTimeout(espera)
      for (const o of en.slice(1)) await manda('touchMove', o)
      await manda('touchEnd')
      await page.waitForTimeout(80)
    }
    await page.getByTitle('Dibujar flechas, figuras y marcas (L)').tap()
    const barra = page.locator('.barraImagen')
    await barra.waitFor()
    await page.waitForTimeout(300)
    const r = await barra.boundingBox()
    assert.ok(r.x >= 0 && r.x + r.width <= 360, JSON.stringify(r))
    for (const boton of await barra.locator('button').all()) {
      const b = await boton.boundingBox()
      assert.ok(b.width >= 40 && b.height >= 44 && b.x + b.width <= r.x + r.width + 1, JSON.stringify(b))
    }
    await dedo(garabato(100, 200, 30))
    assert.equal(await figuras(page), 1)
    await barra.getByText('Color').tap()
    await barra.getByTitle('Azul').tap()
    const ancho = await barra.boundingBox()
    assert.ok(ancho.x >= 0 && ancho.x + ancho.width <= 360, JSON.stringify(ancho))
    assert.ok(await barra.evaluate((e) => e.scrollWidth <= e.clientWidth), 'los ajustes no caben en la barra')
    await page.getByTitle('Volver a las opciones').tap()
    await barra.getByText('Cuadro').tap()
    await dedo([
      [100, 300],
      [180, 340],
      [260, 380],
    ])
    assert.equal(await page.locator('.object.shape path').nth(2).getAttribute('stroke'), '#2964f5')
    await barra.getByText('Relleno').tap()
    await barra.getByText('Duplicar').tap()
    assert.equal(await figuras(page), 3)
    // Mantener el dedo sobre otro lo suma; después basta un toque
    await dedo([[100, 340]], 650)
    await page.getByText('2 elegidos').waitFor()
    await dedo([garabato(100, 200, 30)[14]])
    await page.getByText('3 elegidos').waitFor()
    const antes = await sitios(page)
    await dedo([
      [200, 340],
      [210, 360],
      [215, 380],
    ])
    assert.ok((await sitios(page))[0][1] > antes[0][1] + 25)
    await barra.getByText('Alinear').tap()
    await barra.getByTitle('Alinear a la izquierda').tap()
    await page.getByTitle('Volver a las opciones').tap()
    await barra.getByText('Borrar').tap()
    assert.equal(await figuras(page), 0)
    await page.context().close()
  }
  assert.deepEqual(errores, [])
  console.log('dibujo ok')
} finally {
  await browser.close()
}
