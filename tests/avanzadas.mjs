// Imágenes avanzadas: quitar el fondo, repetir en todas las páginas, cambiar una imagen por otra y códigos QR.
// PLIEGO_URL elige el motor: el de Windows (servidor) o el de la versión web.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { abrir, arrastrar, browser, caja, cerca, diferencia, errores } from './hoja.mjs'

const ENTRADA = 'input[accept="image/png,image/jpeg"]'
const anadidas = '.object.image:not(.embedded)'
/** Dibuja una imagen de prueba. `papel`: una firma azul en papel con sombra; `logo`: un disco rojo; `foto`: sin fondo. */
const dibujo = (page, tipo, w = 600, h = 400) =>
  page.evaluate(
    async ([tipo, w, h]) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')
      if (tipo === 'papel') {
        const g = x.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, '#f2ece2')
        g.addColorStop(1, '#a8a297')
        x.fillStyle = g
        x.fillRect(0, 0, w, h)
        x.strokeStyle = '#1d2f8f'
        x.lineWidth = 16
        x.beginPath()
        x.ellipse(w / 2, h / 2, w * 0.3, h * 0.3, 0, 0, 7)
        x.stroke()
      } else if (tipo === 'logo') {
        x.fillStyle = '#ffffff'
        x.fillRect(0, 0, w, h)
        x.fillStyle = '#d61c1c'
        x.fillRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8)
      } else
        for (let i = 0; i < 12; i++) {
          x.fillStyle = `hsl(${i * 47} 70% ${20 + ((i * 29) % 50)}%)`
          x.fillRect((i % 4) * (w / 4), Math.floor(i / 4) * (h / 3), w / 4 + 1, h / 3 + 1)
        }
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92))
      return [...new Uint8Array(await blob.arrayBuffer())]
    },
    [tipo, w, h],
  )
const archivo = async (...datos) => ({
  name: 'imagen.jpg',
  mimeType: 'image/jpeg',
  buffer: Buffer.from(await dibujo(...datos)),
})
async function insertar(page, ...datos) {
  const antes = await page.locator(anadidas).count()
  await page.locator(ENTRADA).setInputFiles(await archivo(page, ...datos))
  await page.waitForFunction(([s, n]) => document.querySelectorAll(s).length === n + 1, [anadidas, antes])
}
/** Opacidad de tres puntos de la última imagen añadida: esquina, centro y trazo. */
const opacidad = (page) =>
  page
    .locator(anadidas + ' img')
    .last()
    .evaluate(async (img) => {
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const x = c.getContext('2d')
      x.drawImage(img, 0, 0)
      const en = (u, v) => x.getImageData(c.width * u, c.height * v, 1, 1).data
      return {
        esquina: en(0.02, 0.02)[3],
        sombra: en(0.97, 0.97)[3],
        centro: en(0.5, 0.5)[3],
        trazo: [...en(0.5, 0.2)],
      }
    })
const aviso = (page, texto) => page.locator('.toast', { hasText: texto }).waitFor()
/** Descarga el proyecto y devuelve su tamaño y sus páginas tal como se guardan. */
async function proyecto(page) {
  const [bajada] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+Shift+s')])
  const ruta = await bajada.path(),
    datos = readFileSync(ruta),
    largo = Number(datos.subarray(9, 19).toString())
  return { datos, largo, hojas: JSON.parse(datos.subarray(19, 19 + largo).toString()).pages }
}
async function exportar(page) {
  const [bajada] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
  return readFileSync(await bajada.path())
}

try {
  // 1) Quitar el fondo de una firma con sombra, devolverlo y no estropear una foto
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    await insertar(page, 'papel')
    const antes = await caja(page)
    await page.getByRole('button', { name: 'Quitar el fondo blanco' }).click()
    await aviso(page, 'Fondo quitado')
    const sin = await opacidad(page)
    assert.deepEqual([sin.esquina, sin.sombra, sin.centro], [0, 0, 0])
    assert.ok(sin.trazo[3] > 240 && sin.trazo[2] > sin.trazo[0] + 60, String(sin.trazo))
    assert.deepEqual(await caja(page), antes)
    await diferencia(page, 'a1-sin-fondo')
    await page
      .locator(anadidas)
      .last()
      .click({ position: { x: 8, y: 8 } })
    await page.keyboard.press('b')
    assert.equal((await opacidad(page)).esquina, 255)
    assert.deepEqual(await caja(page), antes)

    // Recortada: se quita solo lo que se ve; al devolverlo vuelve el recorte y la imagen entera sigue ahí
    await page.keyboard.press('c')
    await arrastrar(page, '.corte.e', -60, 0)
    await page.keyboard.press('Enter')
    const corte = await caja(page)
    await page.keyboard.press('b')
    await page.getByRole('button', { name: 'Devolver el fondo' }).waitFor()
    assert.equal((await opacidad(page)).esquina, 0)
    assert.deepEqual(await caja(page), corte)
    await diferencia(page, 'a2-recortada-sin-fondo')
    await page
      .locator(anadidas)
      .last()
      .click({ position: { x: 8, y: 8 } })
    await page.keyboard.press('b')
    assert.deepEqual(await caja(page), corte)
    await page.getByRole('button', { name: 'Volver a la imagen original' }).click()
    cerca((await caja(page)).w, antes.w, 0.2)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    assert.equal((await opacidad(page)).esquina, 0)
    await page.keyboard.press('Control+z')
    assert.equal((await opacidad(page)).esquina, 255)

    await insertar(page, 'foto')
    await page.keyboard.press('b')
    await aviso(page, 'no tiene un fondo claro')
    assert.equal((await opacidad(page)).esquina, 255)
    await page.context().close()
  }

  // 2) Un logo en todas las páginas: una sola copia de sus datos, igualar, dejar solo una y deshacer de un paso
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    const limpio = (await exportar(page)).length
    await insertar(page, 'foto', 2000, 1400)
    const una = await exportar(page)
    await page.locator(anadidas).click()
    await page.getByRole('button', { name: 'Poner en todas las páginas' }).click()
    await aviso(page, 'Puesto en las 3 páginas')
    await page.getByText('Está en todas las páginas').waitFor()
    // Tres veces la misma imagen pesa como una sola, en el PDF y en el proyecto
    const tres = await exportar(page)
    assert.ok(
      tres.length - limpio < (una.length - limpio) * 1.2 + 4000,
      `${limpio} ${una.length} ${tres.length}`,
    )
    const guardado = await proyecto(page)
    const datos = guardado.hojas.map((h) => h.blocks.find((b) => b.kind === 'image' && !b.embedded).data)
    assert.ok(datos[0].startsWith('data:image/jpeg') && datos[1] === '#0' && datos[2] === '#0')

    // Al cambiarla en una página se puede igualar en las demás
    const nueva = await caja(page)
    assert.equal(await page.getByRole('button', { name: 'Igualar en todas' }).count(), 0)
    await page.keyboard.press('Shift+ArrowDown')
    await page.getByRole('button', { name: 'Igualar en todas' }).click()
    await aviso(page, 'Igual en todas las páginas')
    await page.getByTitle('Página 3', { exact: true }).click()
    await page.locator(anadidas).click()
    cerca((await caja(page)).y, nueva.y + 10, 0.1)
    await diferencia(page, 'b1-pagina-3')

    // Quitada de una página, se ofrece volver a ponerla; «Dejar solo aquí» limpia el resto
    await page.locator(anadidas).click()
    await page.keyboard.press('Delete')
    await page.getByTitle('Página 1', { exact: true }).click()
    await page.locator(anadidas).click()
    await page.getByText('Está en 2 de 3 páginas').waitFor()
    await page.keyboard.press('a')
    await page.getByText('Está en todas las páginas').waitFor()
    await page.getByRole('button', { name: 'Dejar solo aquí' }).click()
    await page.getByTitle('Página 2', { exact: true }).click()
    await page.waitForTimeout(200)
    assert.equal(await page.locator(anadidas).count(), 0)
    await page.keyboard.press('Control+z')
    await page.getByTitle('Página 2', { exact: true }).click()
    assert.equal(await page.locator(anadidas).count(), 1)

    // Las herramientas del documento también reciben las tres
    await page.keyboard.press('m')
    await page.getByRole('button', { name: 'Numerar páginas' }).click()
    await page.getByRole('button', { name: 'Aplicar al PDF' }).click()
    await page.locator('.object.image.embedded').nth(1).waitFor()
    await page.getByTitle('Página 3', { exact: true }).click()
    await page.locator('.object.image.embedded').nth(1).waitFor()
    await page.keyboard.press('Control+z')
    await page.locator(anadidas).waitFor()

    // Un texto como pie de página, y el borrador conserva todo
    await page.getByTitle('Página 1', { exact: true }).click()
    await page.keyboard.press('t')
    await page.locator('.paper').click({ position: { x: 60, y: 12 } })
    await page.keyboard.press('Control+a')
    await page.keyboard.type('Colegio de prueba')
    await page.keyboard.press('Escape')
    await page.locator('.object', { hasText: 'Colegio de prueba' }).click()
    await page.keyboard.press('Escape')
    await page.locator('.object', { hasText: 'Colegio de prueba' }).click()
    if (await page.locator('.object textarea').count()) await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Inicio' }).click()
    await page.locator('.abrirBorrador').first().waitFor()
    // El borrador también la guarda una sola vez
    const copias = await page.evaluate(
      () =>
        new Promise((listo, mal) => {
          const base = indexedDB.open('willay-borradores')
          base.onerror = mal
          base.onsuccess = () => {
            const todo = base.result.transaction('fichas').objectStore('fichas').getAll()
            todo.onsuccess = () => {
              const datos = todo.result.at(-1).pages.map((h) => h.blocks.find((b) => b.data)?.data ?? '')
              base.result.close()
              listo(datos.map((d) => (d.startsWith('data:') ? 'entera' : d)))
            }
          }
        }),
    )
    assert.deepEqual(copias, ['entera', '#0', '#0'])
    await page.locator('.abrirBorrador').first().click()
    await page.locator(anadidas).waitFor()
    await page.getByTitle('Página 2', { exact: true }).click()
    await page.locator(anadidas).click()
    await page.getByText('Está en todas las páginas').waitFor()
    await page.waitForFunction((s) => document.querySelector(s + ' img')?.naturalWidth > 100, anadidas)
    await page.context().close()
  }
  {
    // Un encabezado de texto en todas, con hojas de distinto tamaño: misma distancia al borde
    const page = await abrir({ viewport: { width: 1400, height: 1000 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('t')
    await page.locator('.paper').click({ position: { x: 60, y: 14 } })
    await page.keyboard.press('Control+a')
    await page.keyboard.type('Colegio')
    await page.keyboard.press('Control+Enter')
    await page.locator('.surface').click({ position: { x: 5, y: 5 } })
    await page.locator('.paper').getByText('Colegio', { exact: true }).first().click()
    await page.getByRole('button', { name: 'Poner en todas las páginas' }).click()
    await aviso(page, 'Puesto en las 3 páginas')
    for (const n of [2, 3]) {
      await page.getByTitle('Página ' + n, { exact: true }).click()
      await page.locator('.paper').getByText('Colegio', { exact: true }).first().waitFor()
    }
    await page.context().close()
  }

  // 3) Cambiar una imagen por otra: mismo lugar, sin deformarla; también una que ya traía el PDF
  {
    const page = await abrir({ viewport: { width: 1500, height: 1300 } }, '?ejemplo')
    await page.locator('.paper .object').first().waitFor()
    await page.keyboard.press('Control+-')
    const cambiar = async (...datos) => {
      const [elector] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('s')])
      await elector.setFiles(await archivo(page, ...datos))
      await page.waitForTimeout(500)
    }
    await insertar(page, 'foto', 800, 400)
    await page.keyboard.press('g')
    const antes = await caja(page)
    const centro = async () => {
      const r = await page.locator('.marco').boundingBox()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const c0 = await centro()
    await cambiar('logo', 500, 500)
    const uno = await caja(page)
    assert.equal(await page.locator(anadidas).count(), 1)
    cerca(uno.w, uno.h, 0.05)
    cerca(uno.h, antes.h, 0.05)
    assert.equal(uno.giro, 90)
    ;(await centro()).forEach((v, k) => cerca(v, c0[k], 1))
    // Otra vez, con la forma de la primera: recupera todo su espacio
    await cambiar('logo', 800, 400)
    cerca((await caja(page)).w, antes.w, 0.1)
    cerca((await caja(page)).x, antes.x, 0.1)
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    cerca((await caja(page)).w, antes.w, 0.1)
    await page.keyboard.press('Delete')

    // Lo que se hace mientras una foto pesada se prepara no se pierde cuando llega
    await page.evaluate(() => {
      const abrir = HTMLImageElement.prototype.decode
      HTMLImageElement.prototype.decode = async function () {
        HTMLImageElement.prototype.decode = abrir
        await new Promise((r) => setTimeout(r, 900))
        return abrir.call(this)
      }
    })
    await page.keyboard.press('n')
    await page.locator(ENTRADA).setInputFiles(await archivo(page, 'foto'))
    await page.locator('.paper').click({ position: { x: 40, y: 40 } })
    await page.locator('.object.note').waitFor()
    assert.equal(await page.locator(anadidas).count(), 0)
    await page.locator(anadidas).waitFor()
    assert.equal(await page.locator('.object.note').count(), 1)
    await page.keyboard.press('Control+z')
    await page.locator(anadidas).waitFor({ state: 'detached' })
    assert.equal(await page.locator('.object.note').count(), 1)
    await page.keyboard.press('Control+z')
    await page.locator('.object.note').waitFor({ state: 'detached' })

    // Añadir una foto después de abrir y cancelar «Cambiar» no debe reemplazar nada
    const delPdf = await page.locator('.object.image.embedded').count()
    await page.locator('.object.image.embedded').last().click()
    const sitio = await page.locator('.object.image.embedded').last().boundingBox()
    await page.getByRole('button', { name: 'Cambiar por otra imagen' }).waitFor()
    await cambiar('logo', 900, 500)
    assert.equal(await page.locator('.object.image.embedded').count(), delPdf - 1)
    const puesta = await page.locator(anadidas).boundingBox()
    cerca(puesta.x + puesta.width / 2, sitio.x + sitio.width / 2, 1.5)
    cerca(puesta.y + puesta.height / 2, sitio.y + sitio.height / 2, 1.5)
    assert.ok(puesta.width <= sitio.width + 1 && puesta.height <= sitio.height + 1)
    await diferencia(page, 'c1-cambiada-del-pdf')
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.object.image.embedded').count(), delPdf)
    await page.context().close()
  }

  // 4) Código QR: se crea, se coloca, recuerda lo que dice y se puede cambiar
  {
    const page = await abrir({ viewport: { width: 1366, height: 1300 } })
    await page.keyboard.press('Control+-')
    await page.keyboard.press('q')
    const ventana = page.getByRole('dialog', { name: 'Código QR' })
    await ventana.waitFor()
    assert.ok(await ventana.getByRole('button', { name: 'Poner en la hoja' }).isDisabled())
    await page.keyboard.type('willayedu.com')
    await ventana.getByText('Al escanearlo se abre willayedu.com').waitFor()
    await ventana.getByAltText('Vista previa del código QR').waitFor()
    await page.keyboard.press('Enter')
    await ventana.waitFor({ state: 'detached' })
    const uno = await caja(page)
    cerca(uno.w, uno.h, 0.01)
    assert.ok(uno.w >= 85, 'al menos 3 cm')
    const datos = () => page.locator(anadidas + ' img').getAttribute('src')
    const primero = await datos()
    await diferencia(page, 'd1-qr')
    // Un QR no ofrece quitar el fondo; doble clic o S cambian lo que dice, sin moverlo
    await page.locator(anadidas).click()
    assert.equal(await page.getByRole('button', { name: 'Quitar el fondo blanco' }).count(), 0)
    await page.keyboard.press('b')
    assert.equal(await datos(), primero)
    await page.locator(anadidas).dblclick()
    await ventana.waitFor()
    assert.equal(await ventana.getByLabel('Enlace o texto').inputValue(), 'willayedu.com')
    await ventana.getByLabel('Enlace o texto').fill('Reunión de padres, viernes 6 pm')
    await ventana.getByText('Al escanearlo se lee este texto').waitFor()
    await ventana.getByRole('button', { name: 'Guardar cambio' }).click()
    await ventana.waitFor({ state: 'detached' })
    assert.notEqual(await datos(), primero)
    assert.deepEqual(await caja(page), uno)
    await page.keyboard.press('Control+z')
    assert.equal(await datos(), primero)
    await page.keyboard.press('s')
    await ventana.waitFor()
    await page.keyboard.press('Escape')
    await ventana.waitFor({ state: 'detached' })
    // Con una sola página no se ofrece repetirlo
    assert.equal(await page.getByRole('button', { name: 'Poner en todas las páginas' }).count(), 0)
    await page.context().close()
  }

  // 5) Celular: las opciones caben, en dos filas y con botones cómodos para el dedo
  {
    const page = await abrir(
      { viewport: { width: 360, height: 760 }, hasTouch: true, isMobile: true },
      '?ejemplo',
    )
    await insertar(page, 'papel')
    const barra = page.locator('.barraImagen')
    await barra.getByText('Más').tap()
    await page.waitForTimeout(300)
    const r = await barra.boundingBox()
    assert.ok(r.x >= 0 && r.x + r.width <= 360, JSON.stringify(r))
    assert.ok(await barra.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    for (const boton of await barra.locator('button').all()) {
      const b = await boton.boundingBox()
      assert.ok(b.width >= 44 && b.height >= 44 && b.x >= r.x && b.x + b.width <= r.x + r.width + 1)
    }
    await barra.getByText('Quitar fondo').tap()
    await aviso(page, 'Fondo quitado')
    assert.equal((await opacidad(page)).esquina, 0)
    await barra.getByText('En todas').tap()
    await barra.getByText('Solo aquí').waitFor()
    await barra.getByTitle('Volver a las opciones').tap()
    assert.equal(await barra.getByText('Igualar').count(), 0)
    await barra.getByText('Girar').tap()
    await barra.getByText('Igualar').tap()
    await barra.getByText('Igualar').waitFor({ state: 'detached' })
    await page.context().close()
  }
  assert.deepEqual(errores, [])
  console.log('avanzadas ok')
} finally {
  await browser.close()
}
