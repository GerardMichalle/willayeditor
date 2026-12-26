// Escribir desde cero: teclear, listas, títulos, hojas, tablas, imágenes, regla, formatos, guardado, PDF y Word.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as mupdf from 'mupdf'

const base = process.env.PLIEGO_URL || 'http://127.0.0.1:5186/'
const browser = await chromium.launch({ channel: process.env.PLIEGO_CHANNEL || 'msedge', headless: true })
/** Los archivos que lleva dentro uno de Word. */
const archivosDe = (zip) => {
  const salida = new Map()
  for (let p = zip.readUInt32LE(zip.length - 6); zip.readUInt32LE(p) === 0x02014b50; ) {
    const [metodo, largo, nombre, extra, nota, inicio] = [
      zip.readUInt16LE(p + 10),
      zip.readUInt32LE(p + 20),
      zip.readUInt16LE(p + 28),
      zip.readUInt16LE(p + 30),
      zip.readUInt16LE(p + 32),
      zip.readUInt32LE(p + 42),
    ]
    const datos = inicio + 30 + zip.readUInt16LE(inicio + 26) + zip.readUInt16LE(inicio + 28)
    const crudo = zip.subarray(datos, datos + largo)
    salida.set(zip.toString('utf8', p + 46, p + 46 + nombre), metodo ? inflateRawSync(crudo) : crudo)
    p += 46 + nombre + extra + nota
  }
  return salida
}
/** Todo el texto XML de un archivo de Word. */
const xmlDe = (zip) =>
  [...archivosDe(zip)]
    .filter(([n]) => n.endsWith('.xml'))
    .map(([, x]) => x)
    .join('')
const paso = (t) => process.env.VER && console.log('·', t)
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 860 }, acceptDownloads: true })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  const tecla = (t) => page.keyboard.press(t)
  const escribir = (t) => page.keyboard.type(t)
  const abrir = async (formato) => {
    await page.goto(base + '?inicio')
    await page.getByRole('button', { name: 'Documento en blanco' }).click()
    await page
      .getByRole('dialog', { name: 'Documento en blanco' })
      .getByRole('button', { name: formato })
      .click()
    await page.locator('.escTexto').waitFor()
    await page.waitForFunction(() => window.escribir?.hasFocus())
  }
  /** Los párrafos del documento: estilo y texto, con la viñeta o el número que se ve. */
  const bloques = () =>
    page.evaluate(() => {
      const v = window.escribir
      const salida = []
      v.state.doc.forEach((n, pos) => {
        const marca = v.nodeDOM(pos)?.getAttribute?.('data-marca')
        salida.push(
          n.type.name === 'parrafo'
            ? `${n.attrs.estilo}|${marca ? marca + ' ' : ''}${n.textContent}`
            : n.type.name,
        )
      })
      return salida
    })
  const attrs = (i) => page.evaluate((i) => window.escribir.state.doc.child(i).attrs, i)
  const marcasDe = (texto) =>
    page.evaluate((t) => {
      let m = null
      window.escribir.state.doc.descendants(
        (n) => void (n.isText && n.text.includes(t) && (m = n.marks.map((x) => x.type.name).sort())),
      )
      return m
    }, texto)
  const hojas = () => page.locator('.escHoja').count()
  const barra = page.getByRole('navigation', { name: 'Herramientas de escritura' })
  const quieto = () =>
    page.evaluate(
      () =>
        new Promise((ok) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))),
        ),
    )

  /** La barra y los paneles se pintan en el cuadro siguiente: se espera un poco antes de reclamar. */
  const pronto = async (leer, valor) => {
    let ahora
    for (let i = 0; i < 40; i++) {
      ahora = await leer()
      if (ahora === valor) return
      await page.waitForTimeout(50)
    }
    assert.equal(ahora, valor)
  }

  // ---------- Elegir ----------
  paso('elegir')
  await page.goto(base + '?inicio')
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  const elegir = page.getByRole('dialog', { name: 'Documento en blanco' })
  await elegir.waitFor()
  assert.equal(await elegir.locator('.elegirFormatos button').count(), 12)
  assert.equal(
    await page.evaluate(() => document.activeElement.textContent.startsWith('Hoja en blanco')),
    true,
  )
  await tecla('ArrowRight')
  assert.equal(await page.evaluate(() => document.activeElement.textContent.startsWith('Informe')), true)
  await tecla('Escape')
  await elegir.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page.waitForFunction(() => document.activeElement?.closest('.elegirFormatos'))
  await tecla('Enter')
  await page.waitForFunction(() => window.escribir?.hasFocus())

  // ---------- Teclear ----------
  paso('teclear')
  await escribir('Mi primer trabajo')
  await tecla('Control+Alt+1')
  await tecla('Enter')
  await escribir('Escribo ')
  await tecla('Control+b')
  await escribir('en negrita')
  await tecla('Control+b')
  await escribir(' y "entre comillas"... listo')
  assert.deepEqual(await bloques(), [
    't1|Mi primer trabajo',
    'normal|Escribo en negrita y “entre comillas”… listo',
  ])
  assert.deepEqual(await marcasDe('en negrita'), ['negrita'])
  assert.equal((await page.title()).startsWith('Documento sin título'), true)

  // Listas al escribir, por niveles, y se sale con Enter en una vacía
  await tecla('Enter')
  await escribir('- uno')
  await tecla('Enter')
  await escribir('dos')
  await tecla('Enter')
  await tecla('Tab')
  await escribir('dentro')
  await tecla('Enter')
  await tecla('Enter')
  await tecla('Enter')
  await escribir('1. primero')
  await tecla('Enter')
  await escribir('segundo')
  await tecla('Enter')
  await tecla('Backspace')
  await escribir('fin')
  assert.deepEqual((await bloques()).slice(2), [
    'normal|• uno',
    'normal|• dos',
    'normal|◦ dentro',
    'normal|1. primero',
    'normal|2. segundo',
    'normal|fin',
  ])

  // Deshacer y rehacer, sin arrastrar los saltos de hoja
  await tecla('Control+z')
  assert.notEqual((await bloques()).at(-1), 'normal|fin')
  await tecla('Control+y')
  assert.equal((await bloques()).at(-1), 'normal|fin')

  // Atajos por la tecla: alineación, tamaño, listas y estilos
  await tecla('Control+Shift+KeyE')
  assert.equal((await attrs(7)).alinear, 'center')
  await tecla('Control+Shift+KeyL')
  assert.equal((await attrs(7)).alinear, null)
  await tecla('Control+Shift+Digit7')
  assert.equal((await attrs(7)).lista, 'numero')
  await tecla('Control+Shift+Digit7')
  assert.equal((await attrs(7)).lista, null)
  await tecla('Shift+Home')
  await tecla('Control+Shift+Period')
  assert.deepEqual(await marcasDe('fin'), ['tamano'])
  await pronto(() => barra.getByLabel('Tamaño de letra').inputValue(), '12')
  await tecla('Control+Backslash')
  assert.deepEqual(await marcasDe('fin'), [])
  await tecla('Shift+F3')
  assert.equal((await bloques()).at(-1), 'normal|FIN')

  // La barra dice lo que hay donde está el cursor
  await page.evaluate(() => {
    const v = window.escribir
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.create(v.state.doc, 3)))
  })
  await pronto(() => barra.getByTitle('Estilo del párrafo').innerText(), 'Título 1')
  await pronto(() => barra.getByLabel('Negrita').getAttribute('aria-pressed'), 'true')
  // En un título, Ctrl+B quita la negrita de verdad
  await tecla('Home')
  await tecla('Control+Shift+ArrowRight')
  await tecla('Control+b')
  assert.deepEqual(await marcasDe('Mi'), ['recta'])
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.querySelector('.escTexto h2 span')).fontWeight),
    '400',
  )

  // El esquema lleva a cada título
  await page.getByLabel('Esquema del documento').getByText('Mi primer trabajo').click()
  assert.equal(
    await page.evaluate(() => window.escribir.state.selection.$from.parent.textContent),
    'Mi primer trabajo',
  )

  // ---------- Hojas ----------
  paso('hojas')
  await tecla('Control+End')
  assert.equal(await hojas(), 1)
  await tecla('Control+Enter')
  await pronto(hojas, 2)
  await escribir('En la segunda')
  await pronto(() => page.locator('.escPie span').first().innerText(), 'Página 2 de 2')
  await tecla('Home')
  await tecla('Backspace')
  await pronto(hojas, 1)
  // Un texto largo pasa solo a las hojas que hagan falta y vuelve al borrarlo
  await tecla('Control+End')
  await tecla('Enter')
  await page.evaluate(() => {
    const v = window.escribir
    const S = v.state.schema
    const p = Array.from({ length: 14 }, (_, i) =>
      S.nodes.parrafo.create(
        null,
        S.text(
          `Párrafo ${i + 1}. ` + 'La ciudad despertó con la noticia y nadie supo qué decir. '.repeat(12),
        ),
      ),
    )
    v.dispatch(v.state.tr.insert(v.state.doc.content.size, p))
  })
  await quieto()
  assert.ok((await hojas()) >= 3)
  /** Todo lo escrito está dentro de los márgenes de alguna hoja. */
  const fuera = () =>
    page.evaluate(() => {
      const v = window.escribir
      const z = Number(v.dom.style.getPropertyValue('--z'))
      const h = document.querySelector('.escHoja')
      const alto = parseFloat(h.style.height)
      const [mt, , mb] = v.state.doc.attrs.margenes
      const arriba = v.dom.getBoundingClientRect().top
      const rango = document.createRange()
      const paseo = document.createTreeWalker(v.dom, NodeFilter.SHOW_TEXT)
      const mal = []
      for (let t = paseo.nextNode(); t; t = paseo.nextNode()) {
        if (!t.nodeValue.trim() || t.parentElement.closest('.escCorte')) continue
        rango.selectNodeContents(t)
        for (const c of rango.getClientRects()) {
          const y = (((c.top + c.bottom) / 2 - arriba) / z) * 0.75
          const enHoja = y % (alto + 18)
          if (c.width > 1 && (enHoja < mt || enHoja > alto - mb))
            mal.push(t.nodeValue.slice(0, 20) + ' ' + enHoja.toFixed(1))
        }
      }
      return mal
    })
  assert.deepEqual(await fuera(), [])
  // Las flechas cruzan de una hoja a otra renglón por renglón
  const cruce = await page.evaluate(() => {
    const v = window.escribir
    const corte = v.dom.querySelector('.escCorte')
    const pos = v.posAtDOM(corte, 0)
    v.dispatch(v.state.tr.setSelection(v.state.selection.constructor.create(v.state.doc, pos + 3)))
    v.focus()
    return pos
  })
  const cabeza = () => page.evaluate(() => window.escribir.state.selection.head)
  await tecla('ArrowUp')
  await quieto()
  assert.ok((await cabeza()) < cruce, 'Flecha arriba pasa a la hoja anterior')
  await tecla('ArrowDown')
  await quieto()
  assert.ok((await cabeza()) >= cruce, 'Flecha abajo vuelve a la hoja siguiente')
  // Borrar todo y deshacer: con una pausa, es un paso aparte de lo anterior
  await page.waitForTimeout(800)
  await tecla('Control+a')
  await tecla('Backspace')
  await pronto(hojas, 1)
  assert.deepEqual(await bloques(), ['normal|'])
  await tecla('Control+z')
  await quieto()
  assert.ok((await hojas()) >= 3)
  assert.deepEqual(await fuera(), [])

  // ---------- Regla ----------
  paso('regla')
  await tecla('Control+Home')
  await tecla('ArrowDown')
  const regla = page.getByRole('group', { name: 'Regla', exact: true })
  const mover = async (nombre, cm) => {
    const c = await regla.getByLabel(nombre).boundingBox()
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2)
    await page.mouse.down()
    await page.mouse.move(c.x + c.width / 2 + (cm * 96) / 2.54, c.y + c.height / 2, { steps: 4 })
    await page.mouse.up()
  }
  await mover('Sangría de la primera línea', 1)
  assert.ok(Math.abs((await attrs(1)).primera - 28.35) < 0.1)
  await regla.getByLabel('Sangría izquierda').focus()
  await tecla('ArrowRight')
  assert.ok(Math.abs((await attrs(1)).izq - 7.09) < 0.1)
  await mover('Margen izquierdo', 1.5)
  assert.ok(Math.abs((await page.evaluate(() => window.escribir.state.doc.attrs.margenes[3])) - 113.4) < 1.5)
  await quieto()
  assert.deepEqual(await fuera(), [])
  // En una lista, la primera línea también se mueve en la pantalla
  await page.evaluate(() => window.escribir.focus())
  await tecla('Control+Shift+Digit8')
  await quieto()
  await mover('Sangría de la primera línea', 1)
  const primera = (await attrs(1)).primera
  assert.ok(primera > 0)
  const seVe = await page.evaluate(
    () => parseFloat(getComputedStyle(window.escribir.dom.children[1]).textIndent) * 0.75,
  )
  assert.ok(Math.abs(seVe - primera) < 0.1, `La primera línea se ve a ${seVe} y debe estar a ${primera}`)
  await page.getByRole('button', { name: 'Regla' }).click()
  assert.equal(await regla.count(), 0)
  await page.getByRole('button', { name: 'Regla' }).click()

  // ---------- Tablas ----------
  paso('tablas')
  await abrir('Informe')
  assert.ok((await bloques()).includes('t1|1. Resumen'))
  await page.keyboard.type('Informe de asistencia')
  // El nombre del archivo sigue al título
  await pronto(() => page.getByLabel('Nombre del documento').inputValue(), 'Informe de asistencia')
  await tecla('Control+End')
  await tecla('Enter')
  await tecla('Enter')
  await barra.getByTitle('Insertar tabla').click()
  await page.getByLabel('2 filas y 3 columnas').click()
  assert.equal((await bloques()).filter((b) => b === 'table').length, 1)
  for (const t of ['Mes', 'Faltas', 'Total', 'Enero', '3', '30']) {
    await escribir(t)
    if (t !== '30') await tecla('Tab')
  }
  await tecla('Tab')
  await escribir('Febrero')
  assert.equal(await page.locator('.escTexto table tr').count(), 3)
  const enTabla = page.getByRole('toolbar', { name: 'Tabla' })
  await enTabla.getByTitle('Agregar una columna a la derecha').click()
  assert.equal(await page.locator('.escTexto table tr').first().locator('th').count(), 4)
  await enTabla.getByTitle('Quitar la columna').click()
  assert.equal(await page.locator('.escTexto table tr').first().locator('th').count(), 3)
  await enTabla.getByLabel('Líneas de la tabla').selectOption('apa')
  assert.equal(await page.locator('.escTexto table').getAttribute('data-lineas'), 'apa')
  // Arrastrar el borde de una columna
  const celda = await page.locator('.escTexto th').first().boundingBox()
  await page.mouse.move(celda.x + celda.width, celda.y + 8)
  await page.mouse.down()
  await page.mouse.move(celda.x + celda.width + 60, celda.y + 8, { steps: 4 })
  await page.mouse.up()
  assert.ok((await page.locator('.escTexto th').first().boundingBox()).width > celda.width + 50)

  // ---------- Imagen e índice ----------
  paso('imagen')
  await tecla('Control+End')
  const png = Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 300
      c.height = 200
      const x = c.getContext('2d')
      x.fillStyle = '#c33'
      x.fillRect(0, 0, 300, 200)
      return c.toDataURL('image/png').split(',')[1]
    }),
    'base64',
  )
  await page
    .locator('.escribir input[type=file]')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png })
  await page.locator('.escFigura img').waitFor()
  await escribir('La puerta del colegio')
  assert.ok((await bloques()).includes('leyenda|Figura 1 La puerta del colegio'))
  await page.locator('.escFigura img').click()
  const tirador = await page.locator('.escFigura .tirador.bd').boundingBox()
  await page.mouse.move(tirador.x + 6, tirador.y + 6)
  await page.mouse.down()
  await page.mouse.move(tirador.x - 44, tirador.y + 6, { steps: 4 })
  await page.mouse.up()
  const [w, h] = await page.evaluate(() => {
    let a
    window.escribir.state.doc.forEach((n) => n.type.name === 'figura' && (a = n.attrs))
    return [a.w, a.h]
  })
  assert.ok(w < 225 && Math.abs(w / h - 1.5) < 0.01, `La imagen cambia de tamaño sin deformarse: ${w} × ${h}`)
  await page.getByRole('toolbar', { name: 'Imagen' }).getByTitle('A la izquierda').click()
  assert.equal(await page.locator('.escFigura').getAttribute('data-alinear'), 'left')
  paso('índice')
  await tecla('Control+Home')
  await tecla('Home')
  await barra.getByTitle('Insertar índice').click()
  await quieto()
  await quieto()
  assert.deepEqual(
    await page.locator('.escIndice .entrada').evaluateAll((l) => l.map((e) => e.textContent)),
    ['1. Resumen', '2. Antecedentes', '3. Hallazgos', '4. Conclusiones', '5. Recomendaciones'].map(
      (t) => t + '3',
    ),
  )

  // ---------- Mover imágenes ----------
  // Llevar la imagen: la leyenda va con ella, entra entre párrafos y en lo vacío se queda donde se suelta
  paso('mover la imagen')
  await abrir('Hoja en blanco')
  await page.evaluate(
    (src) => {
      const v = window.escribir
      const { parrafo, figura } = v.state.schema.nodes
      const p = (t, x) => parrafo.create(x, t ? v.state.schema.text(t) : null)
      v.dispatch(
        v.state.tr.replaceWith(0, v.state.doc.content.size, [
          p('Uno'),
          figura.create({ src, w: 150, h: 100, alt: 'foto' }),
          p('', { estilo: 'leyenda', de: 'figura', alinear: 'center', guia: 'Título de la figura' }),
          p('Dos ' + 'palabra '.repeat(40)),
          p('Tres ' + 'palabra '.repeat(40)),
        ]),
      )
    },
    'data:image/png;base64,' + png.toString('base64'),
  )
  await quieto()
  const foto = page.locator('.escTexto:not(.escCopia) .escFigura img')
  const orden = () =>
    page.evaluate(() =>
      window.escribir.state.doc.content.content
        .map((n) =>
          n.type.name === 'figura' ? 'F' : n.textContent.slice(0, 4).trim() || (n.attrs.de ? 'L' : '·'),
        )
        .join(' '),
    )
  // La pista empieza donde termina el número, no encima
  const pista = await page.locator('.escTexto [data-guia]').evaluate((el) => {
    const css = getComputedStyle(el, '::after')
    return [getComputedStyle(el).display, css.position]
  })
  assert.deepEqual(pista, ['flex', 'static'], 'La pista de la leyenda va detrás de su número')
  const llevar = async (dx, dy, tecla) => {
    const r = await foto.boundingBox()
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 })
    await page.mouse.move(x + dx, y + dy, { steps: 3 })
    if (tecla) await page.keyboard.press(tecla)
    await page.mouse.up()
    await quieto()
    const n = await foto.boundingBox()
    return [Math.round(n.x - r.x), Math.round(n.y - r.y)]
  }
  assert.equal(await orden(), 'Uno F L Dos Tres')
  assert.deepEqual(await llevar(60, 200, 'Escape'), [0, 0], 'Escape deja la imagen en su sitio')
  const [dx, dy] = await llevar(120, 400)
  assert.equal(await orden(), 'Uno Dos Tres F L ·', 'La leyenda acompaña a la imagen y queda dónde seguir')
  assert.ok(Math.abs(dx - 120) < 3 && Math.abs(dy - 400) < 3, `Queda donde se soltó: ${dx}, ${dy}`)
  assert.equal(await page.locator('.escCopia, .escLugar, .escEje').count(), 0)
  await llevar(-116, -450)
  assert.equal(await orden(), 'Uno F L Dos Tres ·')
  assert.equal(await page.locator('.escFigura').getAttribute('data-alinear'), 'center', 'Se imanta al centro')
  await page.getByRole('toolbar', { name: 'Imagen' }).getByTitle('Bajar un párrafo').click()
  assert.equal(await orden(), 'Uno Dos F L Tres ·')
  for (let i = 0; i < 3; i++) await tecla('Control+z')
  assert.equal(await orden(), 'Uno F L Dos Tres', 'Cada movimiento se deshace de una vez')
  assert.equal(await page.locator('[data-clase=leyenda]').getAttribute('data-marca'), 'Figura 1')

  // Cambiar el párrafo entero no le quita su viñeta ni el salto de hoja que lo empuja
  await abrir('Hoja en blanco')
  await escribir('- uno')
  await tecla('Enter')
  await escribir('dos')
  await tecla('Control+Shift+E')
  await quieto()
  assert.deepEqual(await bloques(), ['normal|• uno', 'normal|• dos'])
  await page.evaluate(() => {
    const v = window.escribir
    const { parrafo } = v.state.schema.nodes
    const ps = Array.from({ length: 60 }, (_, i) => parrafo.create(null, v.state.schema.text('Línea ' + i)))
    v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, ps))
  })
  await quieto()
  const abre = () => page.locator('.escTexto > .escNueva')
  const alto = () =>
    abre()
      .first()
      .evaluate((e) => e.getBoundingClientRect().top - e.parentElement.getBoundingClientRect().top)
  const altura = await alto()
  await abre().first().click()
  await tecla('Control+Shift+E')
  await quieto()
  assert.equal(await abre().count(), 1)
  assert.ok(Math.abs((await alto()) - altura) < 1, 'Sigue abriendo su hoja')

  // ---------- Pegar ----------
  paso('pegar')
  await abrir('Hoja en blanco')
  await page.evaluate(() => {
    const d = new DataTransfer()
    d.setData(
      'text/html',
      `<html><body><h1 style="color:blue">Título pegado</h1><p style="font-family:Comic Sans MS;color:red">Uno <b>dos</b> <a href="#">tres</a></p><p>&nbsp;</p>
       <ul><li>a</li><li>b<ol><li>c</li></ol></li></ul><p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>  </span></span>de Word</p>
       <table><tr><th>x</th><td>y</td></tr></table></body></html>`,
    )
    d.setData('text/plain', 'x')
    window.escribir.dom.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }),
    )
  })
  await quieto()
  const pegado = await bloques()
  assert.deepEqual(pegado.slice(0, 7), [
    't1|Título pegado',
    'normal|Uno dos tres',
    'normal|• a',
    'normal|• b',
    'normal|1. c',
    'normal|• de Word',
    'table',
  ])
  assert.deepEqual(await marcasDe('dos'), ['negrita'])
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.querySelector('.escTexto p')).color),
    'rgb(0, 0, 0)',
  )

  // ---------- Descargar ----------
  paso('descargar')
  await abrir('APA 7')
  await escribir('La voz del barrio')
  await tecla('Control+End')
  await page.evaluate(() => {
    const v = window.escribir
    const { nodes: N, text } = { nodes: v.state.schema.nodes, text: (t) => v.state.schema.text(t) }
    const p = (attrs, t) => N.parrafo.create(attrs, text(t))
    v.dispatch(
      v.state.tr.insert(v.state.doc.content.size, [
        p({ estilo: 't1', salto: true }, 'Resultados'),
        p(
          { estilo: 'normal', alinear: 'justify' },
          'La radio une al barrio 😀 y ✓ se nota cada mañana cuando todos la escuchan en la bodega. '
            .repeat(3)
            .trim(),
        ),
        p({ estilo: 'normal', lista: 'numero' }, 'Primer punto'),
        p({ estilo: 'normal', lista: 'numero' }, 'Segundo punto'),
      ]),
    )
  })
  await page.getByRole('tab', { name: 'Hoja' }).click()
  await page.getByLabel('Encabezado').fill('Radio y barrio')
  await tecla('Enter')
  await page.getByLabel('Pie de página').fill('Lima 2026')
  await tecla('Enter')
  await quieto()
  const bajar = async (hacer) => {
    const [d] = await Promise.all([page.waitForEvent('download'), hacer()])
    return { nombre: d.suggestedFilename(), datos: readFileSync(await d.path()) }
  }
  const pdf = await bajar(() => tecla('Control+s'))
  assert.equal(pdf.nombre, 'La voz del barrio.pdf')
  const leido = mupdf.Document.openDocument(pdf.datos, 'application/pdf')
  const cuantas = await hojas()
  assert.equal(leido.countPages(), cuantas)
  const textos = Array.from({ length: cuantas }, (_, i) =>
    leido.loadPage(i).toStructuredText().asText().replace(/\s+/g, ' '),
  )
  assert.match(textos[0], /La voz del barrio/)
  assert.doesNotMatch(
    textos.join(' '),
    /Tu nombre y apellidos|Escribe la introducción/,
    'Las pistas no se imprimen',
  )
  textos.forEach((t, i) =>
    assert.match(
      t,
      new RegExp(`Radio y barrio.*\\b${i + 1}\\b.*Lima 2026|Radio y barrio ${i + 1}`),
      `Encabezado y número en la hoja ${i + 1}`,
    ),
  )
  assert.match(textos.at(-1), /Resultados.*La radio une al barrio.*1\. Primer punto.*2\. Segundo punto/)
  const docx = await bajar(() => tecla('Control+Shift+s'))
  assert.equal(docx.nombre, 'La voz del barrio.docx')
  const xml = xmlDe(docx.datos)
  for (const t of [
    'Radio y barrio',
    'Lima 2026',
    'Resultados',
    '😀',
    'w:val="Heading1"',
    'w:val="PortadaTitulo"',
    ' PAGE ',
  ])
    assert.ok(xml.includes(t), 'Word lleva ' + t)

  // ---------- Cambiar de formato ----------
  paso('formato')
  const antesDe = await bloques()
  await page.getByRole('combobox', { name: /^Formato/ }).selectOption('ensayo')
  await quieto()
  const ajustes = () => page.evaluate(() => window.escribir.state.doc.attrs)
  assert.equal((await ajustes()).inter, 1.5)
  assert.equal((await ajustes()).encabezado, 'Radio y barrio')
  assert.deepEqual(await bloques(), antesDe)
  assert.deepEqual(await fuera(), [])
  await barra.getByTitle(/Deshacer/).click()
  assert.equal((await ajustes()).formato, 'apa7')
  // Al girar la hoja, una imagen que ya no entra se achica
  await page.evaluate(() => {
    const v = window.escribir
    const src =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    v.dispatch(
      v.state.tr.insert(
        v.state.doc.content.size,
        v.state.schema.nodes.figura.create({ src, w: 300, h: 600 }),
      ),
    )
  })
  await page.getByLabel('Posición').selectOption('h')
  await quieto()
  const alta = await page.evaluate(
    () => window.escribir.state.doc.content.content.findLast((n) => n.type.name === 'figura').attrs,
  )
  assert.ok(alta.h < 460 && Math.abs(alta.h / alta.w - 2) < 0.01)
  assert.deepEqual(await fuera(), [])

  // ---------- Guardar y seguir después ----------
  paso('borradores')
  await abrir('Nota periodística')
  await escribir('El colegio abre sus puertas')
  await page.getByRole('button', { name: 'Guardado en este equipo' }).waitFor()
  await escribir(' hoy')
  // Al volver al inicio se guarda lo último, sin esperar
  await page.getByRole('button', { name: 'Inicio' }).click()
  const seguir = page.getByTitle('Seguir escribiendo El colegio abre sus puertas hoy')
  await seguir.waitFor()
  await seguir.locator('img').waitFor()
  await page.reload()
  await seguir.click()
  await page.waitForFunction(() => window.escribir?.hasFocus())
  assert.ok((await bloques())[0].endsWith('El colegio abre sus puertas hoy'))
  assert.equal((await ajustes()).formato, 'periodistico')
  assert.equal(await page.getByLabel('Nombre del documento').inputValue(), 'El colegio abre sus puertas hoy')
  // El nombre que se elige ya no cambia con el título
  await page.getByLabel('Nombre del documento').fill('Nota del lunes')
  await tecla('Enter')
  await tecla('Control+Home')
  await escribir('Hoy ')
  await quieto()
  assert.equal(await page.getByLabel('Nombre del documento').inputValue(), 'Nota del lunes')

  // ---------- Pasar al editor de PDF ----------
  paso('editor')
  await page.getByRole('button', { name: 'Firmar o editar como PDF' }).click()
  await page.locator('.paper').first().waitFor()
  await page.getByText('El colegio abre sus puertas').first().waitFor()
  assert.equal(await page.locator('.escTexto').count(), 0)
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByTitle('Seguir escribiendo Nota del lunes').waitFor()
  // Y el lienzo de siempre sigue a un clic
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page.getByRole('button', { name: 'Abrir lienzo libre' }).click()
  await page.locator('.paper').first().waitFor()
  assert.equal(await page.locator('.escTexto').count(), 0)

  // Con un PDF abierto también se empieza a escribir; lo que tenía queda en los borradores
  await page.getByTitle('Archivo y proyecto').click()
  await page.getByRole('button', { name: 'Documento en blanco' }).click()
  await page
    .getByRole('dialog', { name: 'Documento en blanco' })
    .getByRole('button', { name: 'Ensayo' })
    .click()
  await page.waitForFunction(() => window.escribir?.hasFocus())
  assert.equal(await page.locator('.paper').count(), 0)
  assert.ok((await bloques()).includes('t1|Introducción'))
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByRole('button', { name: 'Documento en blanco' }).waitFor()

  // ---------- Letras incluidas ----------
  paso('letras')
  assert.ok(!xml.includes('w:embedRegular'), 'Word solo lleva letras cuando hacen falta')
  const traidas = []
  page.on('request', (r) => /\.ttf/.test(r.url()) && traidas.push(r.url().split('/').pop().split('-')[0]))
  await abrir('Hoja en blanco')
  await escribir('Feliz día del maestro')
  await tecla('Control+a')
  await page.getByTitle('Tipo de letra').click()
  await page.locator('.letras .muestra').nth(19).waitFor()
  assert.equal(await page.locator('.letras .menu button').count(), 24)
  assert.deepEqual(traidas, [], 'Ver la lista no descarga ninguna letra')
  // Las flechas entran al menú por la letra puesta y una letra del teclado salta a la que empieza con ella
  const enfocada = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
  await tecla('ArrowDown')
  assert.equal(await enfocada(), 'Arial')
  await tecla('g')
  assert.equal(await enfocada(), 'Great Vibes')
  await tecla('Enter')
  await page.waitForFunction(() => window.escribir.hasFocus())
  await tecla('End')
  await escribir(' ♡')
  await tecla('Enter')
  await escribir('Firma: ')
  await tecla('Control+u')
  await escribir('                    ')
  await tecla('Control+u')
  await tecla('Enter')
  await escribir('Con letra pequeña ')
  await page.evaluate(() => {
    const { state, dispatch } = window.escribir
    const m = state.schema.marks
    const poner = (t, ...marcas) => state.schema.text(t, marcas)
    dispatch(
      state.tr.insert(state.selection.from, [
        poner('Pacifico en negrita ', m.letra.create({ familia: 'Pacifico' }), m.negrita.create()),
        poner('subrayado', m.letra.create({ familia: 'Pacifico' }), m.subrayado.create()),
      ]),
    )
  })
  await page.waitForFunction(() => document.fonts.check('bold 16px "Pacifico"'))
  await quieto()
  assert.deepEqual([...new Set(traidas)].sort(), ['GreatVibes', 'Pacifico'])
  const conLetras = await bajar(() => tecla('Control+s'))
  const nombresPdf = new Set()
  const paginaLetras = mupdf.Document.openDocument(conLetras.datos, 'application/pdf').loadPage(0)
  const lugares = {}
  paginaLetras.toStructuredText('preserve-whitespace').walk({
    onChar(c, origen, letra) {
      nombresPdf.add(letra.getName().split('+').pop().replaceAll(' ', ''))
      lugares[c] ??= origen
    },
  })
  const vistas = [...nombresPdf].join(' ')
  for (const n of [/GreatVibes/, /Pacifico-?Bold/, /Pacifico(?!-?Bold)/]) assert.match(vistas, n)
  assert.match(
    paginaLetras.toStructuredText().asText(),
    /Feliz día del maestro[^]*Pacifico en negrita subrayado/,
  )
  const conLetrasWord = await bajar(() => tecla('Control+Shift+s'))
  const partes = archivosDe(conLetrasWord.datos)
  const tabla = String(partes.get('word/fontTable.xml'))
  assert.deepEqual([...tabla.matchAll(/w:name="([^"]+)"/g)].map((m) => m[1]).sort(), [
    'Great Vibes',
    'Pacifico',
  ])
  const llaves = [...tabla.matchAll(/w:embed\w+ r:id="rId(\d+)" w:fontKey="\{([^}]+)\}"/g)]
  assert.equal(llaves.length, 8)
  for (const [, n, llave] of llaves) {
    const datos = partes.get(`word/fonts/font${n}.odttf`)
    const bytes = Buffer.from(llave.replaceAll('-', ''), 'hex').reverse()
    const inicio = datos.subarray(0, 4).map((b, i) => b ^ bytes[i])
    assert.deepEqual([...inicio], [0, 1, 0, 0], 'Word puede abrir la letra ' + n)
  }

  // ---------- Ayuda y salidas ----------
  paso('ayuda')
  await abrir('Informe')
  await escribir('Informe rápido')
  await tecla('F1')
  const ayuda = page.getByRole('dialog').filter({ hasText: 'Ayuda y atajos' })
  await ayuda.getByText('Descargar Word').waitFor()
  assert.equal(await ayuda.getByText('Menú Herramientas').count(), 0, 'Solo los atajos de escribir')
  await tecla('Escape')
  await ayuda.waitFor({ state: 'detached' })
  // Al cerrar la ventana se sigue escribiendo sin volver a hacer clic
  await page.waitForFunction(() => window.escribir.hasFocus())
  await escribir(' de hoy')
  assert.ok((await bloques())[0].endsWith('Informe rápido de hoy'))
  await tecla('Shift+Home')
  await tecla('Control+i')
  assert.deepEqual(await marcasDe('de hoy'), ['cursiva'])
  await tecla('Control+Space')
  assert.deepEqual(await marcasDe('de hoy'), [])
  // Si se abre un PDF encima, lo escrito queda en los borradores con su nombre, aunque el equipo tarde en guardar
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype
    HTMLCanvasElement.prototype.toBlob = function (f, ...x) {
      toBlob.call(this, (b) => setTimeout(() => f(b), 1500), ...x)
    }
  })
  await tecla('End')
  await escribir(' lunes')
  await page
    .locator('input[type=file][accept*=pdf]')
    .first()
    .setInputFiles({ name: 'otro.pdf', mimeType: 'application/pdf', buffer: pdf.datos })
  await page.locator('.paper').first().waitFor()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByTitle('Seguir escribiendo Informe rápido de hoy lunes').waitFor()

  // Enter lleva de una parte por completar a la siguiente, sin dejar renglones de más
  await abrir('Informe')
  const total = (await bloques()).length
  for (const t of ['Faltas de abril', 'Dirección', 'Ana Quispe', 'Asistencia', '30 de abril']) {
    await escribir(t)
    await tecla('Enter')
  }
  assert.deepEqual((await bloques()).slice(0, 6), [
    'titulo|Faltas de abril',
    'dato|Para:\tDirección',
    'dato|De:\tAna Quispe',
    'dato|Asunto:\tAsistencia',
    'dato|Fecha:\t30 de abril',
    'dato|',
  ])
  assert.equal((await bloques()).length, total + 1)

  // Si el equipo no deja guardar, la nube lo dice y “Inicio” no se lleva lo escrito sin avisar
  await page.locator('.nube[data-estado=guardado]').waitFor()
  await page.evaluate(() => {
    window.poner = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      throw Error('Sin espacio')
    }
  })
  await escribir('Más datos')
  await page.locator('.nube[data-estado=fallo]').waitFor()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByText('toca Inicio otra vez').waitFor()
  assert.equal(await page.locator('.escTexto').count(), 1)
  await page.evaluate(() => (IDBObjectStore.prototype.put = window.poner))
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByTitle('Seguir escribiendo Faltas de abril').first().waitFor()

  // ---------- Celular ----------
  paso('celular')
  const movil = await browser.newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,
  })
  const m = await movil.newPage()
  m.setDefaultTimeout(15000)
  m.on('pageerror', (e) => errores.push(e.message))
  await m.goto(base + '?inicio')
  await m.getByRole('button', { name: 'Documento en blanco' }).tap()
  await m.getByRole('dialog', { name: 'Documento en blanco' }).getByRole('button', { name: 'Ensayo' }).tap()
  await m.waitForFunction(() => window.escribir?.hasFocus())
  await m.keyboard.type('Desde el celular')
  assert.equal(await m.evaluate(() => window.escribir.state.doc.firstChild.textContent), 'Desde el celular')
  assert.equal(await m.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
  // Se acerca hasta que el texto ocupa la pantalla, y con un toque se ve la hoja entera
  const textoMovil = await m.locator('.escTexto [data-e]').first().boundingBox()
  assert.ok(
    textoMovil.x >= 0 && textoMovil.x < 20 && textoMovil.width > 340,
    `El texto llena la pantalla: ${textoMovil.x} ${textoMovil.width}`,
  )
  // Los menús de la barra se ven completos, no recortados por ella
  await m.getByTitle('Estilo del párrafo').tap()
  const menu = m.getByRole('menu', { name: 'Estilo del párrafo' })
  await menu.getByText('Cita textual').tap()
  assert.equal(await m.evaluate(() => window.escribir.state.selection.$from.parent.attrs.estilo), 'cita')
  // El menú de descargas se abre encima de la barra: ninguna opción queda tapada
  await m.getByTitle('Otras descargas').tap()
  await m.locator('header .menu').waitFor()
  await m.waitForTimeout(300)
  const tapadas = await m.locator('header .menu button').evaluateAll((l) =>
    l
      .filter((x) => {
        const r = x.getBoundingClientRect()
        return ![0.2, 0.5, 0.8].every((k) =>
          x.contains(document.elementFromPoint(r.x + 30, r.y + r.height * k)),
        )
      })
      .map((x) => x.innerText),
  )
  assert.deepEqual(tapadas, [])
  await m.locator('.escFuera').tap({ position: { x: 20, y: 500 } })
  await m.locator('header .menu').waitFor({ state: 'detached' })
  await m.getByRole('button', { name: 'Ver toda la hoja' }).tap()
  await m.getByRole('button', { name: 'Acercar' }).waitFor()
  const hojaMovil = await m.locator('.escHoja').first().boundingBox()
  assert.ok(hojaMovil.x >= 0 && hojaMovil.x + hojaMovil.width <= 391, 'La hoja entra entera en la pantalla')
  if (process.env.CAPTURAS) await m.screenshot({ path: `${process.env.CAPTURAS}/escribir-390.png` })

  assert.deepEqual(errores, [])
  console.log('escribir: OK')
} finally {
  await browser.close()
}
