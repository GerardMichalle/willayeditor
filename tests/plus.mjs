// Plan Plus: el programa de ventas crea un enlace firmado y el editor lo comprueba, lo activa, lo recuerda y lo vence.
// Se usa una clave de prueba: la prueba cambia la clave pública del editor al servirlo, porque la real no sale de la PC.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { encode } from 'uqr'
import { crearCodigo, publica, sumarMeses } from '../ventas/codigo.mjs'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const fotos = process.env.PLIEGO_FOTOS
assert.equal(sumarMeses('2026-12-24', 1), '2027-01-24')
assert.equal(sumarMeses('2027-01-31', 1), '2027-02-28')
assert.equal(sumarMeses('2028-02-29', 12), '2029-02-28')

const real = /const PUBLICA =\s*'([^']+)'/.exec(readFileSync('src/licencia.ts', 'utf8'))[1]
const YAPE_QR = /YAPE_QR =\s*'([^']+)'/.exec(readFileSync('src/producto.ts', 'utf8'))[1]
const nueva = () => generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey
const clave = nueva()
const dia = (n) =>
  new Date(Date.now() + n * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const codigo = (dias, nombre = 'Ana Núñez', con = clave, venta = 'PRUEBA22') =>
  crearCodigo(con, { hasta: dia(dias), nombre, venta })

/** Una constancia inventada, con el “S/” pequeño como lo pone Yape. */
async function captura(context, monto, numero) {
  const p = await context.newPage()
  await p.setViewportSize({ width: 390, height: 640 })
  await p.setContent(`<body style="margin:0;padding:24px;font:15px Arial;background:#fff"><h2>¡Yapeaste!</h2>
    <p style="font-size:46px;font-weight:700;margin:12px 0"><span style="font-size:24px;vertical-align:top">S/</span> ${monto}</p>
    <p>31 dic. 2026 | 03:45 p. m.</p><p style="display:flex;justify-content:space-between">Destino <b>Yape</b></p>
    ${numero && `<p style="display:flex;justify-content:space-between">Nro. de operación <b>${numero}</b></p>`}</body>`)
  const imagen = await p.screenshot()
  await p.close()
  return imagen
}
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
try {
  for (const viewport of [
    { width: 1366, height: 800 },
    { width: 390, height: 800 },
  ]) {
    const cel = viewport.width < 500
    const context = await browser.newContext({ viewport, acceptDownloads: true })
    await context.route(/assets\/.*\.js$/, async (ruta) => {
      const r = await ruta.fetch()
      const js = await r.text()
      // La clave va en uno de los trozos; si no se cambiara, el código de prueba no se aceptaría
      await ruta.fulfill({ response: r, body: js.replace(real, publica(clave)) })
    })
    const page = await context.newPage()
    page.setDefaultTimeout(20000)
    const errores = []
    page.on('pageerror', (e) => errores.push(e.message))
    const foto = (n) =>
      fotos && page.screenshot({ path: `${fotos}/plus-${cel ? 'cel' : 'pc'}-${n}.png`, fullPage: true })
    const planes = page.getByRole('dialog', { name: 'Planes' })
    const pegar = async (texto) => {
      const campo = planes.getByLabel(/Pega el enlace/)
      if (!(await campo.count())) await planes.getByRole('button', { name: /¿Ya pagaste\?/ }).click()
      await campo.fill(texto)
      await planes.getByRole('button', { name: 'Activar' }).click()
    }
    const dice = (texto) => planes.getByRole('alert').filter({ hasText: texto }).waitFor()

    // Comprar: se paga con el QR y el aviso llega escrito al correo del equipo
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Planes' }).click()
    assert.equal(await planes.getByText('Muy pronto').count(), 2)
    await planes.getByText('S/ 9.90').waitFor()
    await page.waitForTimeout(400)
    await foto('venta')
    await planes.getByRole('button', { name: 'Anual' }).click()
    await planes.getByText('Ahorras S/ 28.90').waitFor()
    await planes.getByRole('button', { name: 'Elegir Plus' }).click()
    const compra = page.getByRole('dialog', { name: 'Comprar el plan Plus' })
    const enviar = compra.getByRole('link', { name: /Enviar con/ })
    await compra.getByText('S/ 89.90').waitFor()
    // El dibujo del QR dice, cuadrito por cuadrito, lo mismo que el código de Yape
    const trazo = await compra
      .getByRole('img', { name: /QR para pagar/ })
      .locator('path')
      .getAttribute('d')
    const { data, size } = encode(YAPE_QR, { ecc: 'M', border: 0 })
    const dibujado = Array.from({ length: size }, () => Array(size).fill(false))
    for (const [, x, y, fin] of trazo.matchAll(/M(\d+) (\d+)H(\d+)/g)) dibujado[y].fill(true, +x, +fin)
    assert.deepEqual(dibujado, data)
    await page.waitForTimeout(400)
    await foto('compra')
    const imagen = page.waitForEvent('download')
    await compra.getByRole('button', { name: 'Guardar QR' }).click()
    assert.equal((await imagen).suggestedFilename(), 'QR Willay Plus anual.png')
    await compra.getByRole('button', { name: 'Guardado' }).waitFor()
    await compra.getByRole('button', { name: 'Ver todos los planes' }).click()
    await planes.getByRole('button', { name: 'Mensual' }).click()
    await planes.getByRole('button', { name: 'Elegir Plus' }).click()
    await compra.getByRole('button', { name: 'Ya pagué' }).click()
    await enviar.click()
    assert.equal(await compra.locator('.falta').count(), 2)
    // Edge abre su propio panel de descargas al guardar el QR: ese no cuenta
    assert.equal(context.pages().filter((p) => p.url().startsWith('http')).length, 1)
    await foto('compra-falta')
    await compra.getByLabel('Tu nombre').fill('Ana Núñez')
    await compra.getByLabel('Número de operación').fill('012 345 67')
    // Volver a mirar el QR no borra lo escrito
    await compra.getByRole('button', { name: 'Volver al QR' }).click()
    await compra.getByRole('button', { name: 'Ya pagué' }).click()
    await context.route(/mail\.google\.com/, (r) => r.fulfill({ body: 'correo de prueba' }))
    const pedido = decodeURIComponent(await enviar.getAttribute('href'))
    assert.match(
      pedido,
      /ya pagué el plan Plus mensual\nMonto: S\/ 9\.90\nNúmero de operación: 012 345 67\nNombre: Ana Núñez/,
    )
    const ventana = context.waitForEvent('page')
    await enviar.click()
    await (await ventana).close()
    await compra.getByText('Falta un paso').waitFor()
    await foto('compra-enviada')
    await compra.getByRole('button', { name: 'Volver al QR' }).click()
    await compra.getByRole('button', { name: 'Ver todos los planes' }).click()
    await planes.getByRole('button', { name: 'Elegir Plus' }).waitFor()
    await page.keyboard.press('Escape')

    // Con la captura, el número se llena solo; si el monto no es el del plan, lo dice
    await page.getByRole('button', { name: 'Planes', exact: true }).click()
    await planes.getByRole('button', { name: 'Elegir Plus' }).click()
    await compra.getByRole('button', { name: 'Ya pagué' }).click()
    const subir = async (monto, numero) => {
      const buffer = await captura(context, monto, numero)
      await compra
        .locator('input[type=file]')
        .setInputFiles({ name: 'pago.png', mimeType: 'image/png', buffer })
    }
    await subir('9.90', '05817342')
    await compra.getByText('Número leído').waitFor()
    assert.equal(await compra.getByLabel('Número de operación').inputValue(), '05817342')
    assert.match(decodeURIComponent(await enviar.getAttribute('href')), /Número de operación: 05817342\n/)
    await foto('compra-captura')
    await subir('5.00', '12093847')
    await compra.getByText('La captura dice S/ 5.00 y tu plan cuesta S/ 9.90').waitFor()
    await subir('9.90', '')
    await compra.getByText('No encontramos el número').waitFor()
    await page.keyboard.press('Escape')

    // Códigos que no valen: incompleto, inventado con otra clave, con el nombre o la fecha cambiados y vencido
    await page.getByRole('button', { name: 'Planes', exact: true }).click()
    await pegar('hola')
    await dice('incompleto')
    await pegar(codigo(30).slice(0, -3))
    await dice('incompleto')
    await pegar(codigo(30, 'Ana', nueva()))
    await dice('no es válido')
    const [, datos] = codigo(900).split('-'),
      [, , firma] = codigo(30).split('-')
    await pegar('WILLAY-' + datos + '-' + firma)
    await dice('no es válido')
    await pegar(codigo(-1))
    await dice('venció')
    await pegar(codigo(30, 'Ana', clave, 'DEVUELTA'))
    await dice('se devolvió el pago')
    await planes.getByText('Te quedan 5 documentos').waitFor()

    // El mensaje de WhatsApp completo, partido en líneas, también sirve
    const bueno = codigo(3)
    await pegar(
      'Hola Ana, abre este enlace:\n' +
        'https://editor.willayedu.com/#plus=' +
        bueno.slice(0, 60) +
        '\n' +
        bueno.slice(60),
    )
    await dice('¡Listo, Ana Núñez!')
    await planes.getByText('Quedan 4 días').waitFor()
    await foto('activo')
    await page.keyboard.press('Escape')

    // Renovar con el enlace: se activa solo al abrirlo y el código no queda en la dirección
    await page.goto('about:blank')
    await page.goto(base + '?inicio#plus=' + codigo(40))
    await dice('¡Listo, Ana Núñez!')
    assert.ok(!page.url().includes('WILLAY'))
    // Al renovar, el pedido lleva la fecha hasta la que ya pagó
    await planes.getByRole('button', { name: 'Renovar' }).click()
    await compra.getByRole('button', { name: 'Ya pagué' }).click()
    assert.match(
      decodeURIComponent(await enviar.getAttribute('href')),
      new RegExp('renovación[^]*vence: ' + dia(40)),
    )
    await compra.getByRole('button', { name: 'Volver al QR' }).click()
    await compra.getByRole('button', { name: 'Ver todos los planes' }).click()
    // Un enlace viejo no acorta lo pagado
    await pegar(bueno)
    await page.waitForTimeout(300)
    assert.match(
      await planes.getByRole('status').innerText(),
      new RegExp(String(new Date(dia(40) + 'T12:00').getDate())),
    )
    await page.keyboard.press('Escape')

    // Con Plus se exporta sin sello y sin gastar los documentos gratis, aunque ya se hubieran acabado
    await page.evaluate(() => {
      const f = new Date()
      const mes = f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0')
      localStorage.setItem('willay-plan', JSON.stringify({ mes, docs: [...'abcde'] }))
    })
    const exportar = async () => {
      // Al recargar se volvería al documento anterior
      await page.goto('about:blank')
      await page.goto(base + '?inicio')
      await page.getByRole('button', { name: 'Documento en blanco' }).click()
      await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
      await page.locator('.paper').waitFor()
      await page.waitForTimeout(700)
      if (await page.locator('[role=dialog]').count()) await page.keyboard.press('Escape')
      const insignia = await page.locator('.cupo').innerText()
      const baja = page.waitForEvent('download')
      await page.keyboard.press('Control+s')
      await page.locator('.toast', { hasText: 'Descargado' }).waitFor()
      await baja
      return [insignia.trim(), await page.locator('.toast').innerText()]
    }
    let [insignia, aviso] = await exportar()
    assert.equal(insignia, 'PLUS')
    assert.doesNotMatch(aviso, /marca de agua/)
    // Pasada la fecha vuelve solo al plan gratis
    await page.clock.setFixedTime(new Date(Date.now() + 41 * 864e5))
    await page.evaluate(() => {
      const f = new Date()
      const mes = f.getFullYear() + '-' + String(f.getMonth() + 1).padStart(2, '0')
      localStorage.setItem('willay-plan', JSON.stringify({ mes, docs: [...'abcde'] }))
    })
    ;[insignia, aviso] = await exportar()
    assert.match(insignia, /^PRO/)
    assert.match(aviso, /marca de agua/)
    await page.locator('.cupo').click()
    await planes.getByText('Tu plan Plus venció').waitFor()
    for (const width of cel ? [360, 390] : [1366, 1024, 960, 800, 700, 600, 480]) {
      await page.setViewportSize({ width, height: 800 })
      const sobra = await planes.evaluate((d) => d.scrollWidth - d.clientWidth)
      assert.ok(sobra <= 1, 'a ' + width + ' px desborda ' + sobra)
    }
    assert.deepEqual(errores, [])
    await context.close()
    console.log('✓ Plan Plus en ' + (cel ? 'celular' : 'computadora'))
  }
} finally {
  await browser.close()
}
