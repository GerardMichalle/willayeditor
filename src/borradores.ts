// Borradores: copia automática del trabajo en este equipo (IndexedDB), sin cuenta ni internet.
// El PDF y los cambios se guardan por separado: el PDF solo se vuelve a copiar cuando cambia.
import { useCallback, useEffect, useRef } from 'react'
import { api, empaquetar, originalDe, spec, uid, type Doc, type Sheet } from './model'
import type { EstadoNube } from './Nube'
import { compartir, reunir } from './recursos'

export type Borrador = {
  id: string
  nombre: string
  actualizado: number
  paginas: number
  /** Identidad del documento de partida, para no contarlo dos veces en el plan gratis */
  origen: string
  /** Vista previa de la primera página */
  mini?: Blob
  /** Escrito desde cero: se sigue escribiendo, no se abre como PDF */
  escrito?: boolean
}
/** `capas`: guardado cuando la pantalla ya mostraba los objetos en el mismo orden que el PDF */
type Ficha = Omit<Borrador, 'escrito'> & { clave: string; pages: Sheet[]; capas?: boolean; escrito?: object }

const BASE = 'willay-borradores'
let base: Promise<IDBDatabase> | undefined

function abrirBase() {
  base ??= new Promise<IDBDatabase>((ok, mal) => {
    const pedido = indexedDB.open(BASE, 1)
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore('fichas', { keyPath: 'id' })
      pedido.result.createObjectStore('archivos')
    }
    pedido.onsuccess = () => ok(pedido.result)
    pedido.onerror = () => mal(pedido.error)
  }).catch((e) => {
    base = undefined
    throw e
  })
  return base
}

function pedir<T>(pedido: IDBRequest<T>) {
  return new Promise<T>((ok, mal) => {
    pedido.onsuccess = () => ok(pedido.result)
    pedido.onerror = () => mal(pedido.error)
  })
}

async function escribir(cambios: (fichas: IDBObjectStore, archivos: IDBObjectStore) => void) {
  const t = (await abrirBase()).transaction(['fichas', 'archivos'], 'readwrite')
  cambios(t.objectStore('fichas'), t.objectStore('archivos'))
  await new Promise<void>((ok, mal) => {
    t.oncomplete = () => ok()
    t.onerror = t.onabort = () => mal(t.error)
  })
}

async function leerFicha(id: string) {
  const ficha = await pedir<Ficha | undefined>(
    (await abrirBase()).transaction('fichas').objectStore('fichas').get(id),
  )
  if (ficha) reunir(ficha.pages)
  return ficha
}

// Un borrador puede terminar de guardarse con la pantalla de inicio ya abierta: se le avisa para que lo muestre
const oyentes = new Set<() => void>()
export const alGuardarse = (f: () => void) => {
  oyentes.add(f)
  return () => void oyentes.delete(f)
}
const guardado = () => oyentes.forEach((f) => f())

export async function listarBorradores(): Promise<Borrador[]> {
  const fichas = await pedir<Ficha[]>(
    (await abrirBase()).transaction('fichas').objectStore('fichas').getAll(),
  )
  return fichas
    .map(({ id, nombre, actualizado, paginas, origen, mini, escrito }) => ({
      escrito: !!escrito,
      id,
      nombre,
      actualizado,
      paginas,
      origen,
      mini,
    }))
    .sort((a, b) => b.actualizado - a.actualizado)
}

/** Devuelve el borrador como archivo de proyecto, listo para abrirse con el editor. */
export async function leerBorrador(id: string) {
  const ficha = await leerFicha(id)
  const pdf = await pedir<Blob | undefined>(
    (await abrirBase()).transaction('archivos').objectStore('archivos').get(id),
  )
  if (!ficha || !pdf) throw Error('No se encontró el borrador')
  const archivo = new File(
    [empaquetar(ficha.nombre, ficha.pages, pdf, !!ficha.capas)],
    ficha.nombre + '.pliego',
  )
  return { archivo, origen: ficha.origen }
}

/** Guarda un documento escrito desde cero. Va en la misma lista que los demás borradores. */
export async function guardarEscrito(d: { id: string; nombre: string; paginas: number; mini?: Blob; escrito: object }) {
  const previa = await leerFicha(d.id)
  const ficha: Ficha = {
    ...d,
    mini: d.mini ?? previa?.mini,
    origen: 'escrito|' + d.id,
    actualizado: Date.now(),
    clave: '',
    pages: [],
  }
  await escribir((fichas) => void fichas.put(ficha))
  guardado()
  if (!previa) navigator.storage?.persist?.().catch(() => {})
}
export async function leerEscrito(id: string) {
  const ficha = await leerFicha(id)
  if (!ficha?.escrito) throw Error('No se encontró el borrador')
  return { nombre: ficha.nombre, escrito: ficha.escrito }
}

/** Dibuja la vista previa de un borrador que todavía no la tiene. */
export async function completarVista(id: string) {
  const ficha = await leerFicha(id)
  const pdf = await pedir<Blob | undefined>(
    (await abrirBase()).transaction('archivos').objectStore('archivos').get(id),
  )
  if (!ficha || !pdf) return
  const datos = new FormData()
  datos.set('file', pdf, ficha.nombre)
  const { key } = await (await api('open', datos)).json()
  try {
    const mini = await miniatura(id, key, ficha.pages[0])
    // Se vuelve a leer: entretanto pudo eliminarse o guardarse de nuevo
    const ahora = await leerFicha(id)
    if (mini && ahora && !ahora.mini)
      await escribir((fichas) => void fichas.put({ ...ahora, pages: compartir(ahora.pages), mini }))
    return mini
  } finally {
    await api('close', { key }).catch(() => {})
  }
}

// La vista previa solo se vuelve a dibujar cuando cambia la primera página
const dibujadas = new Map<string, string>()
async function miniatura(id: string, clave: string, p: Sheet, previa?: Blob) {
  const page = spec(p)
  const huella = clave + JSON.stringify(page)
  if (previa && dibujadas.get(id) === huella) return previa
  try {
    const scale = Math.min(280 / p.w, 360 / p.h)
    const mini = await (await api('render', { key: clave, page, preview: true, scale })).blob()
    dibujadas.set(id, huella)
    return mini
  } catch {
    // Sin vista previa el borrador se guarda igual
    return previa
  }
}

export const eliminarBorrador = (id: string) =>
  escribir((fichas, archivos) => {
    fichas.delete(id)
    archivos.delete(id)
  })

// Copia pasajera del archivo que está abierto, para volver a él al recargar la página (ver sesion.ts)
const COPIA = 'sesion:'
export const guardarCopia = (id: string, datos: Blob) =>
  escribir((_, archivos) => void archivos.put(datos, COPIA + id))
export const borrarCopia = (id: string) => escribir((_, archivos) => void archivos.delete(COPIA + id))
export const leerCopia = async (id: string) =>
  pedir<Blob | undefined>(
    (await abrirBase())
      .transaction('archivos')
      .objectStore('archivos')
      .get(COPIA + id),
  )
/** Borra las copias de pestañas que ya no están abiertas. */
export async function limpiarCopias(enUso: string[]) {
  const claves = await pedir(
    (await abrirBase())
      .transaction('archivos')
      .objectStore('archivos')
      .getAllKeys(IDBKeyRange.bound(COPIA, COPIA + '\uffff')),
  )
  for (const c of claves) if (!enUso.includes(String(c).slice(COPIA.length))) await borrarCopia(String(c).slice(COPIA.length))
}

async function guardar(id: string, doc: Doc, pages: Sheet[], origen: string) {
  const previa = await leerFicha(id)
  const pdf = previa?.clave === doc.key ? undefined : await originalDe(doc.key)
  const mini = await miniatura(id, doc.key, pages[0], previa?.mini)
  const ficha: Ficha = {
    id,
    mini,
    origen,
    clave: doc.key,
    nombre: doc.name,
    actualizado: Date.now(),
    paginas: pages.length,
    // Un logo en cien páginas ocupa como uno solo
    pages: compartir(pages),
    capas: true,
  }
  await escribir((fichas, archivos) => {
    fichas.put(ficha)
    if (pdf) archivos.put(pdf, id)
  })
  guardado()
  // Pide al navegador que no borre estos datos si le falta espacio
  if (!previa) navigator.storage?.persist?.().catch(() => {})
}

type Estado = { doc?: Doc; pages: Sheet[]; dirty: boolean }

/** Guarda solo, como mucho cada dos segundos, mientras haya cambios. */
export function useAutoguardado(
  doc: Doc | undefined,
  pages: Sheet[],
  dirty: boolean,
  fallo: () => void,
  /** En qué borrador quedan los cambios; con `clave`, ya se guardaron junto con ese PDF. */
  alGuardar: (id: string, clave?: string) => void,
) {
  const actual = useRef<Estado>({ pages: [], dirty: false })
  const hecho = useRef<{ doc?: Doc; pages?: Sheet[] }>({})
  const ficha = useRef({ id: '', origen: '' })
  const reloj = useRef(0)
  const cola = useRef(Promise.resolve(true))
  const avisado = useRef(false)
  const nube = useRef({ estado: '' as EstadoNube, oyentes: new Set<() => void>() })
  const decir = (estado: EstadoNube) => {
    if (nube.current.estado === estado) return
    nube.current.estado = estado
    nube.current.oyentes.forEach((f) => f())
  }
  const seguir = useCallback((f: () => void) => {
    const { oyentes } = nube.current
    oyentes.add(f)
    return () => void oyentes.delete(f)
  }, [])
  const leer = useCallback(() => nube.current.estado, [])

  // Un documento protegido no se copia: el borrador quedaría sin contraseña
  const pendiente = () => {
    const { doc, pages, dirty } = actual.current
    return (
      !!doc &&
      !doc.protected &&
      (doc !== hecho.current.doc || pages !== hecho.current.pages) &&
      (dirty || !!ficha.current.id)
    )
  }

  /** Guarda lo pendiente ya. Responde false si no se pudo. */
  const guardarYa = () => {
    clearTimeout(reloj.current)
    reloj.current = 0
    const suya = ficha.current
    /** Dice cómo quedó, si mientras tanto no se abrió otro documento ni hubo más cambios. */
    const asentar = (ok: boolean) => {
      if (suya !== ficha.current) return
      if (!ok) decir('fallo')
      else if (!pendiente()) decir(suya.id ? 'guardado' : '')
    }
    if (!pendiente()) {
      cola.current.then(asentar)
      return cola.current
    }
    decir('guardando')
    const { doc, pages } = actual.current
    const previo = hecho.current
    const id = (suya.id ||= uid())
    const origen = suya.origen
    hecho.current = { doc, pages }
    alGuardar(id)
    cola.current = cola.current
      .then(() => guardar(id, doc!, pages, origen))
      .then(
        () => {
          if (suya === ficha.current) alGuardar(id, doc!.key)
          return !(avisado.current = false)
        },
        () => {
          hecho.current = previo
          if (!avisado.current) fallo()
          avisado.current = true
          return false
        },
      )
    cola.current.then(asentar)
    return cola.current
  }

  /** Se llama al abrir o cerrar un documento: desde aquí se cuentan los cambios. */
  const empezar = (doc?: Doc, id = '', origen = '') => {
    clearTimeout(reloj.current)
    reloj.current = 0
    ficha.current = { id, origen }
    hecho.current = { doc, pages: doc?.pages }
    cola.current = Promise.resolve(true)
    decir(id ? 'guardado' : '')
  }

  const ultimo = useRef(guardarYa)
  ultimo.current = guardarYa
  useEffect(() => {
    actual.current = { doc, pages, dirty }
    if (!pendiente()) return
    decir('guardando')
    reloj.current ||= window.setTimeout(() => ultimo.current(), 2000)
  }, [doc, pages, dirty])
  useEffect(() => {
    const ocultar = () => {
      if (document.visibilityState === 'hidden') ultimo.current()
    }
    document.addEventListener('visibilitychange', ocultar)
    return () => document.removeEventListener('visibilitychange', ocultar)
  }, [])

  return { guardarYa, empezar, pendiente, seguir, leer }
}
