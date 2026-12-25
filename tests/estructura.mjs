import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const url = process.env.PLIEGO_URL || 'http://127.0.0.1:5190/'
const out = 'tmp/qa-estructura'
await mkdir(out, { recursive: true })
const py = (code) =>
  execFileSync(
    '.venv/Scripts/python.exe',
    [
      '-X',
      'utf8',
      '-c',
      "import sys;sys.path.insert(0,'tests');import test_forms,test_tables,forms_pdf,pymupdf as f;from pathlib import Path;base=Path('tmp/qa-estructura')\n" +
        code,
    ],
    { encoding: 'utf8' },
  )
py(
  "for name,src in [('tabla',test_tables),('formulario',test_forms)]: (base/(name+'.pdf')).write_bytes(src.sample())\n" +
    'doc=f.open()\n' +
    'for n in range(2):\n' +
    ' p=doc.new_page(width=595,height=660)\n' +
    " p.insert_text((44,56),'PROYECTOS     /     EDICIÓN DE PRUEBA         0'+str(n+1),fontname='hebo',fontsize=11,color=(.12,.35,.8))\n" +
    " p.insert_text((44,108),'Arquitectura para el territorio',fontsize=32,fontname='hebo',color=(.13,.19,.28))\n" +
    ' p.draw_line((44,132),(551,132),color=(.63,.78,.85))\n' +
    ' for i,x in enumerate([44,310]):\n' +
    '  for j,y in enumerate([173,293]):\n' +
    "   title=['Río','Bosque','Ciudad','Montaña'][2*i+j]\n" +
    "   text=title+' '+str(n+1)+'. La intervención recupera los senderos y las conexiones entre la plaza y el área natural. Se utilizan materiales locales para reducir los desplazamientos.'\n" +
    '   assert p.insert_textbox((x,y,x+233,y+112),text,fontsize=12,lineheight=1.32,color=(.11,.17,.28))>=0\n' +
    "doc.save(base/'columnas.pdf');doc.close()",
)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 948 } })
page.setDefaultTimeout(8000)
const t = (title) => page.getByTitle(title, { exact: true })
const btn = (name) => page.getByRole('button', { name, exact: true })
const f = (name) => tool.getByLabel(name, { exact: true })
const tool = page.locator('.structure')
const open = async (name) => {
  await page.locator('input[type=file]').first().setInputFiles(join(out, name))
  await page.locator('.busy').waitFor({ state: 'hidden' })
  await page.waitForTimeout(460)
}
const enter = async () => {
  await t('Estructura, tablas y formularios (E)').click()
  await tool.waitFor()
}
const apply = async () => {
  await btn('Aplicar cambios').click()
  await tool.waitFor({ state: 'hidden' })
}
const shot = async (name) => {
  await page.waitForTimeout(650)
  await page.screenshot({ path: join(out, name + '.png') })
}
const download = async (path, button = t('Exportar PDF (Ctrl+S)')) => {
  const promise = page.waitForEvent('download')
  await button.click()
  await (await promise).saveAs(join(out, path))
}
const drag = async (x, y, w, h) => {
  const r = await tool.locator('.structSheet').boundingBox()
  await page.mouse.move(r.x + x * r.width, r.y + y * r.height)
  await page.mouse.down()
  await page.mouse.move(r.x + (x + w) * r.width, r.y + (y + h) * r.height, { steps: 8 })
  await page.mouse.up()
}
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
})
try {
  await page.goto(url)
  await page.locator('.object[aria-label="Casa del Valle"]').waitFor()
  await open('tabla.pdf')
  await enter()
  await btn('Tablas').click()
  const price = f('Fila 2, columna 3'),
    empty = f('Fila 3, columna 3')
  assert.equal(await price.inputValue(), '800')
  assert.equal(await empty.inputValue(), '')
  await price.fill('1.250')
  await empty.fill('375')
  await shot('tabla')
  await download('datos.csv', btn('Descargar CSV'))
  assert.match(await readFile(join(out, 'datos.csv'), 'utf8'), /"Planos";"3";"375"/)
  await apply()
  await t('Deshacer (Ctrl+Z)').click()
  await page.locator('.object[aria-label="800"]').waitFor()
  await t('Rehacer (Ctrl+Y)').click()
  await download('tabla-editada.pdf')
  py(
    "with f.open(base/'tabla-editada.pdf') as d:\n p=d[0]; a=p.get_text(); assert '375' in a and '1.250' in a and '800' not in a and 'Valores de ejemplo' in a,a\n assert len(p.get_drawings())>=9",
  )
  console.log('✓ Tabla editable, celda vacía, CSV, deshacer y reapertura del PDF con bordes.')
  await open('formulario.pdf')
  await enter()
  await f('Nombre completo').fill('María Jiménez')
  await f('Correo electrónico').fill('ejemplo@example.com')
  await f('Ciudad').selectOption('Mocoa')
  await f('Área de interés').selectOption('Diseño')
  await f('Virtual').check()
  await f('Recibir información').check()
  assert.ok(await f('Código').isDisabled())
  await tool.locator('.structBody').evaluate((el) => el.scrollTo(0, 0))
  await shot('formulario')
  await apply()
  await t('Otras opciones de guardado').click()
  await download('registro.pliego', btn('Guardar proyecto editable'))
  await open('registro.pliego')
  await enter()
  assert.equal(await f('Nombre completo').inputValue(), 'María Jiménez')
  await t('Cerrar estructura').click()
  await download('relleno.pdf')
  py(
    "with f.open(base/'relleno.pdf') as d:\n fs=test_forms.by_name(d[0]); vals={k:v['value'] for k,v in fs.items()}; assert vals['nombre']=='María Jiménez' and vals['ciudad']=='Mocoa' and vals['area']=='Diseño' and vals['modalidad']=='Virtual' and vals['acepta']=='Yes' and vals['codigo']=='EV-2026',vals",
  )
  console.log('✓ Formulario con ocho campos preservado en proyecto y PDF.')
  await open('tabla.pdf')
  await enter()
  await btn('Formularios').click()
  await btn('Espacio para escribir').click()
  await drag(0.22, 0.425, 0.2, 0.045)
  // Se escribe sin volver a pulsar: el cursor ya está en el texto del campo
  await page.keyboard.type('Contacto:')
  assert.equal(await f('Texto junto al campo').inputValue(), 'Contacto:')
  await f('Contacto').fill('Ana')
  await btn('Casilla para marcar').click()
  await drag(0.53, 0.431, 0, 0)
  await page.keyboard.type('Acepto')
  await f('Acepto').check()
  await apply()
  await download('nuevo-formulario.pdf')
  py(
    "with f.open(base/'nuevo-formulario.pdf') as d:\n fs=forms_pdf.extract(d[0]);assert len(fs)==2 and fs[0]['value']=='Ana' and fs[1]['value']=='Yes',fs\n t=d[0].get_text();assert 'Contacto:' in t and 'Acepto' in t,t",
  )
  console.log('✓ Creación de dos controles interactivos en un PDF plano.')

  // Crear una tabla: sale con bordes, se reconoce al volver y se mueve completa
  await open('columnas.pdf')
  await enter()
  await btn('Tablas').click()
  await f('Filas').fill('3')
  await f('Columnas').fill('2')
  await btn('Poner en la hoja').click()
  await drag(0.1, 0.66, 0.5, 0.14)
  await page.keyboard.type('Concepto')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Diseño')
  await f('Fila 1, columna 2').fill('Total')
  await f('Fila 3, columna 2').fill('250')
  await shot('tabla-nueva')
  await apply()
  await download('tabla-nueva.pdf')
  py(
    "with f.open(base/'tabla-nueva.pdf') as d:\n p=d[0];a=p.get_text();assert all(v in a for v in ['Concepto','Total','Diseño','250']),a\n" +
      " ls=[i for g in p.get_drawings() for i in g['items'] if i[0]=='l'];assert len(ls)>=7,len(ls)\n t=p.find_tables().tables;assert t and t[-1].row_count==3 and t[-1].col_count==2,t",
  )
  await enter()
  await btn('Tablas').click()
  assert.equal(await f('Fila 3, columna 2').inputValue(), '250')
  await f('Bordes de la tabla').selectOption('ninguna')
  await tool.getByLabel('Resaltar la primera fila').uncheck()
  await apply()
  await download('sin-bordes.pdf')
  py(
    "with f.open(base/'sin-bordes.pdf') as d:\n p=d[0];assert '250' in p.get_text() and len(p.get_drawings())==1,len(p.get_drawings())",
  )
  await t('Deshacer (Ctrl+Z)').click()
  const celda = page.locator('.object[aria-label="250"]')
  const antes = await celda.boundingBox()
  const marco = await page.locator('.object[aria-label^="Tabla"]').boundingBox()
  await page.mouse.move(marco.x + marco.width * 0.75, marco.y + marco.height / 2)
  await page.mouse.down()
  await page.mouse.move(marco.x + marco.width * 0.75 + 40, marco.y + marco.height / 2 + 30, { steps: 6 })
  await page.mouse.up()
  const luego = await celda.boundingBox()
  assert.ok(Math.abs(luego.x - antes.x - 40) < 8 && Math.abs(luego.y - antes.y - 30) < 8, 'La tabla va completa')
  // Con las flechas, al duplicar y al borrar también va completa
  const vacia = async () => {
    const r = await page.locator('.object[aria-label="Tabla"]').first().boundingBox()
    await page.mouse.click(r.x + r.width * 0.75, r.y + r.height / 2)
  }
  await page.keyboard.press('Escape')
  await vacia()
  await page.keyboard.press('Shift+ArrowUp')
  await page.waitForTimeout(150)
  assert.ok((await celda.boundingBox()).y < luego.y - 8, 'Las flechas mueven también el texto')
  await page.keyboard.press('Control+d')
  assert.equal(await celda.count(), 2)
  await t('Deshacer (Ctrl+Z)').click()
  assert.equal(await celda.count(), 1)
  await vacia()
  await page.keyboard.press('Delete')
  assert.equal(await celda.count(), 0)
  assert.equal(await page.locator('.object[aria-label="Tabla"]').count(), 0)
  await t('Deshacer (Ctrl+Z)').click()
  assert.equal(await celda.count(), 1)
  console.log('✓ Tabla nueva con bordes en el PDF, editable al volver y movida, copiada y borrada en una pieza.')

  // Subir un párrafo cambia la hoja de verdad
  await open('columnas.pdf')
  await enter()
  const partes = await tool.locator('.pickRow').allTextContents()
  assert.match(partes[1], /Arquitectura/)
  await t('Subir en la hoja, parte 2').click()
  await shot('mover')
  await apply()
  await download('movido.pdf')
  py(
    "with f.open(base/'movido.pdf') as d:\n p=d[0];y=lambda s:p.search_for(s)[0].y0;assert y('Arquitectura')<y('PROYECTOS')<y('Bosque 1'),p.get_text()",
  )
  await t('Deshacer (Ctrl+Z)').click()
  console.log('✓ Subir y bajar párrafos cambia la hoja y el PDF.')

  await enter()
  await btn('Orden de lectura').click()
  const labels = async () => await tool.locator('.pickRow span').allTextContents()
  const before = await labels()
  console.log(
    'Orden',
    before.map((v) => v.slice(0, 13)),
  )
  assert.deepEqual(
    before.slice(2).map((v) => v.split(' ')[0]),
    ['Río', 'Bosque', 'Ciudad', 'Montaña'],
  )
  await btn('Por filas').click()
  assert.deepEqual(
    (await labels()).slice(2).map((v) => v.split(' ')[0]),
    ['Río', 'Ciudad', 'Bosque', 'Montaña'],
  )
  await btn('Guardar orden').click()
  await enter()
  await btn('Orden de lectura').click()
  assert.match((await labels())[3], /^Ciudad/)
  await t('Seleccionar cuadro 3').click()
  await t('Hoja siguiente').click()
  await t('Seleccionar cuadro 4').click()
  await shot('columnas')
  await btn('Editar en conjunto (2)').click()
  const linked = f('Texto enlazado')
  const txt = await linked.inputValue()
  await linked.fill('Demasiado '.repeat(150))
  assert.ok(await btn('Aplicar cambios').isDisabled())
  await linked.fill(txt.replace('Río 1', 'Mar 1').replace('Bosque 2', 'Cauce 2'))
  await f('Tamaño relativo').fill('95')
  await shot('flujo')
  await apply()
  await download('columnas-editadas.pdf')
  py(
    "with f.open(base/'columnas-editadas.pdf') as d:\n a,b=d[0].get_text(),d[1].get_text();assert 'Mar 1' in a and 'Cauce' in (a+b) and 'Ciudad 1' in a and 'Río 1' not in a and 'Bosque 2' not in b,(a,b)",
  )
  console.log('✓ Orden por columnas y filas, texto entre páginas y control de desbordamiento.')
  await page.setViewportSize({ width: 390, height: 844 })
  await enter()
  await shot('movil')
  assert.ok(await tool.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('fallo')
  console.log('Avisos', await page.locator('[role=alert],.dialog').allTextContents(), errors)
  throw e
} finally {
  await browser.close()
}
