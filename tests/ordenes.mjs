// Pedidos que Max cumple sin IA: qué entiende, dónde actúa y cuándo pregunta en lugar de adivinar.
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/ordenes.ts'],
  // El motor de PDF se carga aparte y aquí no hace falta
  external: ['./mobile/*'],
  bundle: true,
  write: false,
  format: 'esm',
  banner: { js: 'globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) };' },
})
const { entender, ideas, llano } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const hoja = (textos, n) => ({
  uid: 'p' + n,
  w: 595,
  h: 842,
  hidden: [],
  blocks: textos.map((text, i) => ({
    id: `${n}.${i}`,
    kind: 'text',
    text,
    x: 40,
    y: 40 + i * 30,
    w: 500,
    h: 20,
    size: i ? 12 : 20,
  })),
})
const contrato = [
  hoja(
    [
      'Contrato de alquiler',
      'Conste que JUAN PÉREZ entrega el local en La Molina',
      '3. El alquiler es de S/ 1,200.00 al mes',
      '4. El plazo vence el 30 de junio de 2027',
      '5. La garantía es de S/ 1,800.00 y se firma el 15/03/2026',
    ],
    1,
  ),
  hoja(
    ['Anexo', 'Juan Pérez, DNI 45678912, celular 987 654 321', 'El local tiene 15 ventanas y 5 puertas'],
    2,
  ),
]
const hace = (pedido, doc = contrato) => {
  const r = entender(pedido, doc)
  if (r.error) return 'ERROR ' + r.error
  return r.acciones
    .map((a) => {
      const b = doc[a.pagina].blocks.find((o) => o.id === a.id)
      return `${a.hace} ${b.text.slice(a.at, a.at + a.largo)}${a.por === undefined ? '' : ' → ' + a.por}`
    })
    .join(' | ')
}
assert.equal(llano('ÁÉÍÓÚÑ Ü').length, 8)
const mal = []
for (const [pedido, sale] of Object.entries({
  // El de la vista previa: el plazo es la fecha que va con esa palabra
  'Cambia el plazo al 31 de julio y resáltalo':
    'cambia 30 de junio de 2027 → 31 de julio de 2027 | resalta 30 de junio de 2027 → 31 de julio de 2027',
  'cambia la garantia a S/ 2,000': 'cambia S/ 1,800.00 → S/ 2,000',
  'cambia el alquiler por S/ 1,500': 'cambia S/ 1,200.00 → S/ 1,500',
  'Hola Max, por favor cambia 30 de junio por 31 de julio': 'cambia 30 de junio → 31 de julio',
  'cambiar “30 de junio” por “31 de julio”': 'cambia 30 de junio → 31 de julio',
  'cambiar «30 de junio» por «31 de julio»': 'cambia 30 de junio → 31 de julio',
  // Mayúsculas y tildes: no hace falta escribirlas igual
  'reemplaza juan perez por ana díaz en todo el documento':
    'cambia JUAN PÉREZ → ANA DÍAZ | cambia Juan Pérez → Ana díaz',
  'cambia Juan Pérez por Ana Díaz': 'cambia JUAN PÉREZ → ANA DÍAZ | cambia Juan Pérez → Ana Díaz',
  'cambia la palabra local por tienda': 'cambia local → tienda | cambia local → tienda',
  'pon tienda en vez de local en la página 2': 'cambia local → tienda',
  'donde dice puertas pon ventanas': 'cambia puertas → ventanas',
  'cambia La Molina por Surco': 'cambia La Molina → Surco',
  // Números enteros: el 5 no está dentro de 15 ni de 45678912
  'cambia 5 puertas por 6 puertas': 'cambia 5 puertas → 6 puertas',
  'resalta las fechas': 'resalta 30 de junio de 2027 | resalta 15/03/2026',
  'Resalta los montos': 'resalta S/ 1,200.00 | resalta S/ 1,800.00',
  'subraya el título': 'subraya Contrato de alquiler',
  'resalta el DNI': 'resalta 45678912',
  'marca el celular': 'resalta 987 654 321',
  'borra Anexo': 'borra Anexo',
  'resalta garantía y borra Anexo': 'resalta garantía | borra Anexo',
  'resalta garantía, subraya plazo': 'resalta garantía | subraya plazo',
  'busca local': 'busca local',
  '¿dónde dice ventanas?': 'busca ventanas',
  'puedes tachar la palabra local en esta página': 'tacha local',
  // Pregunta o avisa en vez de adivinar
  'cambia la fecha a 1 de enero':
    'ERROR Hay 2 fechas. Dime cuál, por ejemplo “cambia 30 de junio de 2027 por 1 de enero”',
  'borra el monto': 'ERROR Hay 2 opciones. Dime cuál, por ejemplo “borra S/ 1,200.00”',
  'cambia inquilino por arrendatario': 'ERROR No encuentro “inquilino” en tu documento',
  'resalta unicornio': 'ERROR No encuentro “unicornio” en tu documento',
  'borra local en la página 9': 'ERROR Tu documento tiene 2 páginas',
  resalta: 'ERROR Dime qué texto quieres que resalte',
}))
  if (hace(pedido) !== sale) mal.push(`${pedido}\n    sale: ${hace(pedido)}\n    debe: ${sale}`)
for (const raro of [
  'hazme un resumen',
  'hola',
  '¿cuánto pago?',
  'cambia',
  'traduce al inglés',
  '. , ;',
  'cambia por',
])
  if (!/^ERROR No entendí bien/.test(hace(raro))) mal.push(raro + ' → ' + hace(raro))
assert.deepEqual(mal, [], mal.join('\n'))

assert.match(entender('resalta x', [hoja([], 1)]).error, /OCR/)
assert.deepEqual(ideas(contrato), ['Resalta las fechas', 'Resalta los montos', 'Subraya el título'])
for (const idea of ideas(contrato)) assert.ok(entender(idea, contrato).acciones, idea)

// Un documento largo se entiende al momento
const largo = Array.from({ length: 200 }, (_, n) =>
  hoja(Array(60).fill('El plazo vence el 30 de junio y cuesta S/ 10'), n),
)
const antes = performance.now()
assert.equal(entender('resalta los montos', largo).acciones.length, 12000)
const ms = performance.now() - antes
assert.ok(ms < 1500, ms + ' ms')
console.log(`✓ Max entiende los pedidos sencillos (200 páginas en ${ms.toFixed(0)} ms)`)
