// Servidor de IA para probar en tu PC: npm start
import { fileURLToPath } from 'node:url'
import Anthropic from '@anthropic-ai/sdk'
import { contadorEnArchivo, crearServidor } from './nucleo.mjs'

const clave = process.env.ANTHROPIC_API_KEY?.trim()
const numero = (nombre, valor) => Number(process.env[nombre]) || valor
crearServidor({
  cliente: clave ? new Anthropic({ apiKey: clave }) : null,
  contador: await contadorEnArchivo(fileURLToPath(new URL('./uso.json', import.meta.url))),
  limites: {
    equipo: numero('LIMITE_EQUIPO', 5),
    red: numero('LIMITE_RED', 100),
    total: numero('LIMITE_TOTAL', 1000),
  },
  origenes: ['http://127.0.0.1:5300', 'http://localhost:5300'],
}).listen(5500, '127.0.0.1', () =>
  console.log('IA en http://127.0.0.1:5500/ia', clave ? '(clave cargada)' : '(SIN CLAVE: completa servidor-ia/.env)'),
)
