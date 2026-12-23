import assert from 'node:assert/strict'
import test from 'node:test'
import { contadorEnArchivo, responder } from './nucleo.mjs'

const limites = { equipo: 2, red: 100, total: 100 }
const pedido = { equipo: 'equipo-de-prueba', task: 'ask', context: '[p. 1] Hola', instruction: '¿Qué dice?' }
const cliente = (salida) => ({ messages: { create: async () => salida } })
const bien = cliente({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Saluda [p. 1]' }] })

test('responde y descuenta hasta el límite', async () => {
  const opciones = { cliente: bien, contador: await contadorEnArchivo(), ip: '1.1.1.1', limites }
  assert.equal((await responder(pedido, opciones)).restantes, 1)
  assert.equal((await responder(pedido, opciones)).restantes, 0)
  await assert.rejects(responder(pedido, opciones), { estado: 429 })
})

test('una respuesta fallida no se descuenta', async () => {
  const contador = await contadorEnArchivo()
  const opciones = { cliente: cliente({ stop_reason: 'refusal', content: [] }), contador, ip: '1.1.1.1', limites }
  await assert.rejects(responder(pedido, opciones), { estado: 422 })
  assert.equal((await responder(pedido, { ...opciones, cliente: bien })).restantes, 1)
})

test('rechaza lo que no es una tarea del editor', async () => {
  const opciones = { cliente: bien, contador: await contadorEnArchivo(), ip: '1.1.1.1', limites }
  await assert.rejects(responder({ ...pedido, task: 'chat' }, opciones), { estado: 400 })
  await assert.rejects(responder({ ...pedido, context: 'x'.repeat(80001) }, opciones), { estado: 413 })
  await assert.rejects(responder(pedido, { ...opciones, cliente: null }), { estado: 503 })
})
