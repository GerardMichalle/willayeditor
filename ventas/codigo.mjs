// Crea el enlace que activa el plan Plus de un cliente y lo anota en tu lista de ventas.
// Se usa en la PC de quien vende: doble clic en «Crear enlace Plus.cmd».
// La clave que firma y la lista de ventas viven en la carpeta personal, NUNCA en este repositorio, que es público.
import { createPublicKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'

const EDITOR = 'https://editor.willayedu.com/'
const CARPETA = process.env.WILLAY_VENTAS || join(homedir(), 'WillayVentas')
const CLAVE = join(CARPETA, 'clave-secreta.pem')
const LISTA = join(CARPETA, 'ventas.csv')

// Solo letras y números: WhatsApp convierte en cursiva o negrita los guiones bajos y asteriscos
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export function base32(bytes) {
  let bits = '',
    texto = ''
  for (const b of bytes) bits += b.toString(2).padStart(8, '0')
  for (let n = 0; n < bits.length; n += 5) texto += LETRAS[parseInt(bits.slice(n, n + 5).padEnd(5, '0'), 2)]
  return texto
}
export const publica = (privada) => {
  const { x, y } = createPublicKey(privada).export({ format: 'jwk' })
  return Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]).toString(
    'base64',
  )
}
/** Código firmado: plan, último día (AAAA-MM-DD), nombre del cliente y número de venta. */
export function crearCodigo(privada, { hasta, nombre, venta }) {
  const datos = Buffer.from(JSON.stringify(['plus', hasta, nombre, venta]))
  const firma = sign('sha256', datos, { key: privada, dsaEncoding: 'ieee-p1363' })
  return 'WILLAY-' + base32(datos) + '-' + base32(firma)
}
const dia = (f) =>
  f.getFullYear() +
  '-' +
  String(f.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(f.getDate()).padStart(2, '0')
/** Mismo día, tantos meses después; del 31 de enero pasa al último día de febrero. */
export function sumarMeses(desde, meses) {
  const [a, m, d] = desde.split('-').map(Number)
  const ultimo = new Date(a, m - 1 + meses + 1, 0).getDate()
  return dia(new Date(a, m - 1 + meses, Math.min(d, ultimo)))
}
const celda = (v) => {
  // Una celda que empieza con = + - @ se ejecutaría como fórmula al abrir la lista en Excel
  const texto = String(v).replace(/^[=+\-@]/, "'$&")
  return /[",\n;]/.test(texto) ? '"' + texto.replaceAll('"', '""') + '"' : texto
}

async function principal() {
  mkdirSync(CARPETA, { recursive: true })
  const soloPublica = process.argv.includes('--publica')
  if (!existsSync(CLAVE)) {
    // Una clave nueva no sirve para vender: el editor publicado solo reconoce la original
    if (!soloPublica)
      throw Error(
        'No encuentro tu clave secreta. Copia clave-secreta.pem desde tu USB a la carpeta ' + CARPETA,
      )
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    writeFileSync(CLAVE, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' })
    console.log('Se creó tu clave secreta en ' + CLAVE)
    console.log('Guarda una copia en un USB y no se la pases a nadie: con ella se crean los planes\n')
  }
  const privada = readFileSync(CLAVE, 'utf8')
  if (soloPublica) return console.log(publica(privada))
  const fuente = readFileSync(new URL('../src/licencia.ts', import.meta.url), 'utf8')
  if (!fuente.includes(publica(privada)))
    throw Error('Esta clave no es la que reconoce el editor. Recupera tu copia de clave-secreta.pem')

  const consola = createInterface({ input: process.stdin, output: process.stdout })
  const pedir = async (texto, bien, falla) => {
    for (;;) {
      const r = (await consola.question(texto)).trim()
      if (bien(r)) return r
      console.log('  ' + falla)
    }
  }
  console.log('PLAN PLUS · crear enlace para un cliente\n')
  const nombre = await pedir(
    'Nombre del cliente: ',
    (r) => r && r.length <= 40,
    'Escribe un nombre de hasta 40 letras',
  )
  const plan = await pedir('Plan: 1 = mensual, 2 = anual: ', (r) => /^[12]$/.test(r), 'Escribe 1 o 2')
  const hoy = dia(new Date())
  const vence = await pedir(
    'Si está renovando, ¿hasta qué día tiene pagado? (AAAA-MM-DD, o Enter si es nuevo): ',
    (r) => !r || (/^\d{4}-\d\d-\d\d$/.test(r) && dia(new Date(r + 'T12:00')) === r),
    'Escríbelo así: ' + hoy,
  )
  const monto = await pedir(
    '¿Cuánto te pagó? S/ ',
    (r) => /^\d+([.,]\d{1,2})?$/.test(r),
    'Escribe solo el número, por ejemplo 9.90',
  )
  const operacion = (await consola.question('Número de operación de Yape o Plin (opcional): ')).trim()
  // Un mismo pago no debe activar dos planes
  if (operacion && existsSync(LISTA) && readFileSync(LISTA, 'utf8').includes(',' + celda(operacion) + ',')) {
    const seguir = await consola.question(
      'Ese número ya está en tu lista de ventas. ¿Crear el enlace igual? (s/n): ',
    )
    if (seguir.trim().toLowerCase() !== 's') {
      consola.close()
      return console.log('\nNo se creó ningún enlace')
    }
  }
  consola.close()

  // Quien renueva antes de tiempo no pierde los días que le quedaban
  const hasta = sumarMeses(vence > hoy ? vence : hoy, plan === '1' ? 1 : 12)
  const venta = base32(randomBytes(5))
  const enlace = EDITOR + '#plus=' + crearCodigo(privada, { hasta, nombre, venta })
  if (!existsSync(LISTA)) writeFileSync(LISTA, '\ufeffFecha,Venta,Cliente,Plan,Monto S/,Operación,Vence\r\n')
  appendFileSync(
    LISTA,
    [hoy, venta, nombre, plan === '1' ? 'Mensual' : 'Anual', monto.replace(',', '.'), operacion, hasta]
      .map(celda)
      .join(',') + '\r\n',
  )
  const mensaje =
    `Hola ${nombre}, gracias por tu compra. Tu plan Plus de Willay Editor está listo hasta el ` +
    `${hasta.split('-').reverse().join('/')}. Abre este enlace en el equipo donde usas el editor:\n\n${enlace}`
  console.log('\n' + mensaje + '\n')
  if (process.platform === 'win32' && !process.env.WILLAY_VENTAS) {
    const copia = spawnSync('clip', { input: Buffer.from('\ufeff' + mensaje, 'utf16le') })
    if (!copia.status) console.log('El mensaje ya está copiado: pégalo en tu respuesta con Ctrl+V')
  }
  console.log('Venta anotada en ' + LISTA)
}
if (process.argv[1]?.endsWith('codigo.mjs'))
  principal().catch((e) => {
    console.error('\n' + e.message)
    process.exitCode = 1
  })
