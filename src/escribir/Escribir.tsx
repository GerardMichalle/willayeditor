// Escribir desde cero: una hoja de verdad donde se escribe directo, con el formato que pide cada trabajo.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Crown,
  Download,
  FileDown,
  FileType,
  Headset,
  House,
  Keyboard,
  PanelLeftOpen,
  PanelRightOpen,
  PenLine,
  Ruler,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Node } from 'prosemirror-model'
import { NodeSelection, TextSelection, type Command, type EditorState } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { guardarEscrito, leerEscrito } from '../borradores'
import { anotarLugar, anotarUltimo, seEscribeEn, type Vuelta } from '../sesion'
import { Marca } from '../Marca'
import { MaxCara } from '../Max'
import { Nube, type EstadoNube } from '../Nube'
import { save, uid } from '../model'
import { contarExportacion, marcaPendiente, usarDocumento } from '../plan'
import { IA_PRONTO, NOMBRE } from '../producto'
import { indiceQueFalta, insertarFigura, leer, ponerAjustes, ponerMedida } from './acciones'
import { aHojas } from './aHojas'
import { extrasDe } from './enlaces'
import { aPdf } from './aPdf'
import { cargarLetras, letrasDeFormato, vestir } from './apariencia'
import { aWord } from './aWord'
import type { Item, Modo } from './apa'
import { Barra } from './Barra'
import type { PedidoCita } from './Citar'
import { cambiarCita, citaElegida, fuentesDe, guardarFuentes, ponerCita, resumir } from './citas'
import { Contexto } from './Contexto'
import { crearEditor, ejecutar, plantilla } from './editor'
import { ajustesDe, esquema, letrasDe } from './esquema'
import { alBorde, FORMATOS, medidas, pieEnUno, type FormatoId, type Margenes } from './formatos'
import type { Fuente } from './fuentes'
import { cuentaDe, cuentaTotal, type Escrita } from './guia'
import { miniatura } from './mini'
import { ENTRE_HOJAS, hojaDe, planDe, SIN_PLAN } from './paginas'
import { Derecha, Esquema, type Pestana } from './Paneles'
import { leerFoto } from './pegar'
import { ReglaHorizontal, ReglaVertical } from './Regla'
import './letras.css'
import './escribir.css'

const Citar = lazy(() => import('./Citar').then((m) => ({ default: m.Citar })))
const MaxAlEscribir = lazy(() => import('./MaxAlEscribir').then((m) => ({ default: m.MaxAlEscribir })))
const PT = 0.75
export type Pedido = { formato: FormatoId } | { id: string }
type Props = {
  pedido: Pedido
  /** Dónde se estaba escribiendo antes de recargar la página, y lo que faltaba guardar */
  vuelta?: Vuelta
  salir: () => void
  /** Sigue en el editor de PDF: firmar, sellar, unir… */
  abrirPdf: (f: File) => void
  soporte: () => void
  planes: () => void
  atajos: () => void
  avisar: (texto: string, hecho?: boolean) => void
  fallo: (e: unknown) => void
  /** Hay una ventana encima: los atajos esperan. */
  ocupado: boolean
}
/** Hasta 90 letras, sin partir la última palabra. */
const corto = (s: string) => (s.length > 90 ? s.slice(0, 91).replace(/\s+\S*$/, '') : s).slice(0, 90)
const nombreArchivo = (s: string) =>
  corto(
    s
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  ) || 'Documento'
/** El título del trabajo, si ya lo tiene. */
const tituloDe = (doc: Node) => {
  let t = ''
  doc.forEach((n) => {
    if (!t && /^(titulo|portadaTitulo)$/.test(n.attrs.estilo) && !n.textContent.startsWith('Índice'))
      t = n.textContent.trim()
  })
  return corto(t)
}

export function Escribir({
  pedido,
  vuelta,
  salir,
  abrirPdf,
  soporte,
  planes,
  atajos: verAtajos,
  avisar,
  fallo,
  ocupado,
}: Props) {
  const lugar = vuelta?.lugar
  const montar = useRef<HTMLDivElement>(null)
  const capa = useRef<HTMLDivElement>(null)
  const superficie = useRef<HTMLDivElement>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const vista = useRef<EditorView>(null)
  /** Copia del estado que se está mostrando. La pantalla se dibuja con esta y no con la del editor, que cambia por debajo. */
  const [estado, setEstado] = useState<EditorState>()
  const cuadro = useRef(0)
  const [nombre, setNombre] = useState('Documento sin título')
  /** Mientras no se le ponga nombre, toma el del título. */
  const propio = useRef(false)
  const [guardado, setGuardado] = useState<EstadoNube>('id' in pedido ? 'guardado' : '')
  const [menu, setMenu] = useState('')
  const [trabajo, setTrabajo] = useState('')
  const [izquierda, setIzquierda] = useState(innerWidth > 1100)
  const [derecha, setDerecha] = useState(innerWidth > 980)
  const [cual, setCual] = useState<Pestana>('guia')
  const [pedidoCita, setPedidoCita] = useState<PedidoCita>()
  /** El panel de Max. Al cerrarlo queda guardado, con lo que se conversó. */
  const [max, setMax] = useState(false)
  const [maxTrabaja, setMaxTrabaja] = useState(false)
  const [regla, setRegla] = useState(true)
  const [zoom, setZoom] = useState<number | 'ancho' | 'auto'>(
    typeof lugar?.zoom === 'number' || lugar?.zoom === 'ancho' ? lugar.zoom : 'auto',
  )
  const [ancho, setAncho] = useState(800)
  const ficha = useRef({
    id: 'id' in pedido ? pedido.id : '',
    guardado: undefined as Node | undefined,
    enviado: undefined as Node | undefined,
    reloj: 0,
    desde: 0,
    cola: Promise.resolve(),
    fallo: false,
  })
  const cambiado = useRef(false)

  const actualizar = useCallback(() => {
    cuadro.current ||= requestAnimationFrame(() => {
      cuadro.current = 0
      setEstado(vista.current?.state)
    })
  }, [])

  // ---------- Guardado ----------
  const datos = useRef({ nombre, propio: false })
  datos.current = { nombre, propio: propio.current }
  const guardar = useCallback(() => {
    const f = ficha.current
    clearTimeout(f.reloj)
    f.desde = 0
    const view = vista.current
    if (!view || !cambiado.current || (f.guardado === view.state.doc && datos.current.nombre === ''))
      return f.cola
    cambiado.current = false
    const doc = (f.enviado = view.state.doc)
    const plan = planDe(view.state)
    f.id ||= uid()
    const id = f.id
    const [primera] = aHojas(view, plan, capa.current!, true)
    f.cola = f.cola.then(async () => {
      try {
        const mini = await miniatura(primera).catch(() => undefined)
        const { nombre, propio } = datos.current
        // Al salir, la pantalla ya no alcanza a tomar el último título: se lee del documento
        const titulo = propio ? '' : tituloDe(doc)
        await guardarEscrito({
          id,
          nombre: titulo ? nombreArchivo(titulo) : nombre,
          paginas: plan.hojas,
          mini,
          escrito: { version: 1, propio, doc: doc.toJSON() },
        })
        f.guardado = doc
        if (f.enviado === doc) anotarUltimo()
        f.fallo = false
        setGuardado('guardado')
      } catch {
        f.fallo = cambiado.current = true
        setGuardado('fallo')
      }
    })
    return f.cola
  }, [])
  // Al salir por otro camino (se abrió un PDF encima, por ejemplo) no se pierde lo último
  useLayoutEffect(() => () => void guardar(), [])
  const porGuardar = useCallback(() => {
    cambiado.current = true
    setGuardado('guardando')
    // Se guarda en cuanto se deja de escribir; si no se para, cada ocho segundos
    const f = ficha.current
    f.desde ||= Date.now()
    clearTimeout(f.reloj)
    f.reloj = window.setTimeout(guardar, Math.max(0, Math.min(1200, f.desde + 8000 - Date.now())))
  }, [])

  // ---------- Montaje ----------
  useEffect(() => {
    let vigente = true
    const quitarCarga = () => vigente && setTrabajo('')
    setTrabajo('Preparando la hoja…')
    async function empezar() {
      let doc: Node
      if ('id' in pedido) {
        const falta = vuelta?.escrito
        const d = falta ? { nombre: falta.nombre, escrito: falta } : await leerEscrito(pedido.id)
        const x = d.escrito as { propio?: boolean; doc: object }
        doc = Node.fromJSON(esquema, x.doc)
        propio.current = !!x.propio
        setNombre(d.nombre)
        usarDocumento('escrito|' + pedido.id)
      } else {
        doc = plantilla(pedido.formato)
        ficha.current.id = uid()
        seEscribeEn(ficha.current.id)
        usarDocumento('escrito|' + ficha.current.id)
      }
      const ajustes = ajustesDe(doc)
      vestir(ajustes)
      await cargarLetras(new Set([...letrasDeFormato(ajustes), ...letrasDe(doc)]))
      if (!vigente) return
      const view = crearEditor({
        doc,
        montar: montar.current!,
        alCambiar(v, texto) {
          if (texto) {
            vestir(ajustesDe(v.state.doc))
            porGuardar()
          }
          actualizar()
        },
        alRepartir: actualizar,
        avisar,
        citar: () => abrirCitar(),
      })
      vista.current = view
      view.dom.style.setProperty('--z', String(z.current))
      // En las pruebas se revisa el documento por dentro
      if (navigator.webdriver) (window as unknown as { escribir: EditorView }).escribir = view
      quitarCarga()
      setEstado(view.state)
      if (vuelta?.escrito) porGuardar()
      if (lugar?.cursor) {
        const [a, b] = lugar.cursor.map((x) =>
          view.state.doc.resolve(Math.min(x, view.state.doc.content.size)),
        )
        view.dispatch(view.state.tr.setSelection(TextSelection.between(a, b)))
      }
      requestAnimationFrame(() => {
        view.focus()
        // Las hojas toman su medida definitiva un instante después
        if (lugar) requestAnimationFrame(() => superficie.current?.scrollTo(lugar.x, lugar.y))
      })
    }
    empezar().catch((e) => {
      if (!vigente) return
      fallo(e)
      salir()
    })
    return () => {
      vigente = false
      cancelAnimationFrame(cuadro.current)
      clearTimeout(ficha.current.reloj)
      vista.current?.destroy()
      vista.current = null
    }
  }, [])
  useEffect(() => {
    // Para volver aquí si se recarga la página
    const anotar = () => {
      const s = superficie.current,
        v = vista.current
      if (s && v)
        anotarLugar({
          x: s.scrollLeft,
          y: s.scrollTop,
          zoom: zoomActual.current,
          cursor: [v.state.selection.anchor, v.state.selection.head],
        })
    }
    const alSalir = () => {
      anotar()
      const v = vista.current
      if (!v) return
      // Lo que se escribió hace un instante y todavía va camino a los borradores
      const { id, enviado, guardado } = ficha.current
      const falta = cambiado.current || enviado !== guardado
      anotarUltimo(falta ? { escrito: { id, ...datos.current, doc: v.state.doc.toJSON() } } : undefined)
    }
    const ocultar = () => {
      if (document.visibilityState !== 'hidden') return
      anotar()
      guardar()
    }
    const cerrar = (e: BeforeUnloadEvent) => {
      if (!cambiado.current) return
      guardar()
      e.preventDefault()
    }
    document.addEventListener('visibilitychange', ocultar)
    window.addEventListener('beforeunload', cerrar)
    window.addEventListener('pagehide', alSalir)
    return () => {
      document.removeEventListener('visibilitychange', ocultar)
      window.removeEventListener('beforeunload', cerrar)
      window.removeEventListener('pagehide', alSalir)
    }
  }, [])

  // ---------- Medidas de la vista ----------
  const view = estado && vista.current
  const doc = estado?.doc
  const inicial = 'formato' in pedido ? FORMATOS[pedido.formato].ajustes : FORMATOS.libre.ajustes
  const ajustes = doc ? ajustesDe(doc) : inicial
  const { w: W, h: H } = medidas(ajustes)
  const plan = estado ? planDe(estado) : SIN_PLAN
  const movil = ancho < 620
  const aire = movil ? 16 : 96
  const alAncho = Math.max(0.3, ((ancho - aire) * PT) / W)
  const [, md, , mi] = ajustes.margenes
  // En el celular se acerca hasta que el texto ocupa la pantalla: los márgenes quedan a los lados
  const alTexto = Math.min(1, ((ancho - 24) * PT) / (W - mi - md))
  const cerca = movil && zoom === 'auto'
  const factor =
    typeof zoom === 'number' ? zoom : cerca ? alTexto : zoom === 'ancho' ? alAncho : Math.min(1, alAncho)
  const z = useRef(factor)
  z.current = factor
  const zoomActual = useRef(zoom)
  zoomActual.current = zoom
  // Junto con el cambio de tamaño, antes de que se vuelva a medir
  useLayoutEffect(() => {
    vista.current?.dom.style.setProperty('--z', String(factor))
  }, [factor, view])
  useEffect(() => {
    const zona = superficie.current!
    const mirar = new ResizeObserver(() => setAncho(zona.clientWidth))
    mirar.observe(zona)
    return () => mirar.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (cerca && view) superficie.current!.scrollLeft = (mi * factor) / PT - 4
  }, [cerca, factor, view])
  const total = plan.hojas * H + (plan.hojas - 1) * ENTRE_HOJAS

  // El nombre sigue al título del trabajo hasta que se elija otro
  const titulo = useMemo(() => (doc ? tituloDe(doc) : ''), [doc])
  useEffect(() => {
    if (titulo && !propio.current) setNombre(nombreArchivo(titulo))
  }, [titulo])
  useEffect(() => {
    document.title = nombre + ' · ' + NOMBRE
    return () => void (document.title = NOMBRE)
  }, [nombre])

  const l = useMemo(() => (estado ? leer(estado) : undefined), [estado])
  const hacer = useCallback((c: Command) => {
    if (vista.current) ejecutar(vista.current, c)
  }, [])
  const ir = useCallback((pos: number) => {
    const v = vista.current
    if (!v) return
    const nodo = pos < v.state.doc.content.size ? v.state.doc.nodeAt(pos) : null
    const $p = v.state.doc.resolve(
      Math.min(pos + (nodo?.isTextblock ? 1 + nodo.content.size : 1), v.state.doc.content.size),
    )
    v.dispatch(
      v.state.tr.setSelection(
        nodo?.type === esquema.nodes.cita
          ? NodeSelection.create(v.state.doc, pos)
          : TextSelection.near($p, -1),
      ),
    )
    v.focus()
    const el = v.nodeDOM(nodo?.isBlock ? pos : $p.before(1))
    if (el instanceof HTMLElement)
      el.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    if (innerWidth <= 860) {
      setIzquierda(false)
      setDerecha(false)
    }
  }, [])
  const poner = useCallback((texto: string) => {
    const v = vista.current
    if (!v) return
    const { $from } = v.state.selection
    const antes = $from.parent.textBetween(Math.max(0, $from.parentOffset - 2), $from.parentOffset)
    // Al empezar una oración va con mayúscula y coma; en medio, en minúscula
    const inicia = !antes.trim() || /[.!?:]\s*$/.test(antes)
    const conector = /^\p{Lu}/u.test(texto)
    const coma = /^(También|Debido a)$/.test(texto) ? ' ' : ', '
    // Un verbo no lleva coma; solo va con mayúscula si abre el párrafo o la oración
    const verbo = !antes.trim() || /[.!?]\s*$/.test(antes) ? texto[0].toUpperCase() + texto.slice(1) : texto
    const s = conector ? (inicia ? texto + coma : texto[0].toLowerCase() + texto.slice(1) + ' ') : verbo + ' '
    v.dispatch(v.state.tr.insertText((antes && !/\s$/.test(antes) ? ' ' : '') + s).scrollIntoView())
    v.focus()
  }, [])
  // ---------- Citas ----------
  /** ¿Se puede citar donde está el cursor? En la propia lista de referencias, no. */
  const hayLugar = (v: EditorView) => {
    const { parent } = v.state.selection.$to
    if (parent.inlineContent && parent.attrs.estilo !== 'referencia') return true
    avisar('Pon el cursor donde va la cita')
    return false
  }
  const abrirCitar = useCallback((escrita?: Escrita) => {
    const v = vista.current
    if (!v) return
    const cita = escrita ? undefined : citaElegida(v.state)
    if (escrita || cita || hayLugar(v)) setPedidoCita({ escrita, cita, donde: v.state.selection.to })
  }, [])
  const abrirFicha = useCallback((ficha: Fuente | 'nueva') => setPedidoCita({ ficha }), [])
  const citarEsta = useCallback((id: string) => {
    const v = vista.current
    if (!v || !hayLugar(v)) return
    ejecutar(v, ponerCita([{ id }], 'parentesis'))
    // Queda elegida, por si hace falta la página
    const { pos } = v.state.selection.$from
    const antes = v.state.doc.resolve(pos).nodeBefore
    if (antes?.type === esquema.nodes.cita)
      v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, pos - 1)))
  }, [])
  function citar(items: Item[], modo: Modo, nuevas: Fuente[]) {
    const v = vista.current
    const { cita, escrita } = pedidoCita ?? {}
    setPedidoCita(undefined)
    if (!v) return
    const primera = !resumir(v.state.doc).refs.length
    if (cita) ejecutar(v, cambiarCita(cita.pos, { items, modo }, nuevas))
    else if (escrita && !escrita.en) {
      // Está junto a otras en su paréntesis: se deja como la escribió y solo se completa la lista
      const todas = [...nuevas, ...fuentesDe(v.state.doc).filter((f) => !nuevas.some((n) => n.id === f.id))]
      const suyas = todas.filter((f) => items.some((i) => i.id === f.id))
      ejecutar(v, guardarFuentes(suyas.map((f) => ({ ...f, siempre: true }))))
    } else ejecutar(v, ponerCita(items, modo, nuevas, escrita?.en))
    if (primera && resumir(v.state.doc).refs.length) avisar('Su referencia ya está en la lista', true)
  }
  const cambiarFormato = useCallback((f: FormatoId) => {
    const v = vista.current
    if (!v) return
    const { papel, horizontal, encabezado, pie, citas } = ajustesDe(v.state.doc)
    const suyos = FORMATOS[f].ajustes
    ejecutar(
      v,
      ponerAjustes({
        ...suyos,
        papel,
        horizontal,
        encabezado,
        pie,
        // APA, IEEE y Vancouver traen su manera de citar; los demás respetan la que ya se usaba
        citas: /^(apa7|ieee|vancouver)$/.test(f) ? suyos.citas : citas,
      }),
    )
    cargarLetras(letrasDeFormato(FORMATOS[f].ajustes))
    avisar('Formato aplicado', true)
  }, [])
  const ponerMargen = (i: number, v: number) => {
    const m = [...ajustes.margenes] as Margenes
    m[i] = Math.round(v * 100) / 100
    hacer(ponerAjustes({ margenes: m }))
  }

  async function foto(f: File) {
    try {
      const x = await leerFoto(f)
      hacer(insertarFigura({ ...x, alt: f.name.replace(/\.\w+$/, '') }))
    } catch (e) {
      avisar((e as Error).message)
    }
  }

  // ---------- Descargas ----------
  /** Espera a que las hojas estén al día antes de copiarlas. */
  const alDia = () =>
    new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
  async function descargar(como: 'pdf' | 'docx' | 'editor') {
    const v = vista.current
    if (!v || trabajo) return
    setMenu('')
    setTrabajo(como === 'docx' ? 'Preparando Word…' : 'Preparando PDF…')
    try {
      await document.fonts?.ready
      await alDia()
      const plan = planDe(v.state)
      const archivo = nombreArchivo(nombre)
      const pdfCon = (marca: string) =>
        aPdf(() => aHojas(v, plan, capa.current!), extrasDe(v, plan, tituloDe(v.state.doc) || archivo), marca)
      if (como === 'editor') {
        const pdf = await pdfCon('')
        await guardar()
        abrirPdf(new File([pdf], archivo + '.pdf', { type: 'application/pdf' }))
        return
      }
      const marca = marcaPendiente()
      const blob = como === 'pdf' ? await pdfCon(marca) : await aWord(v.state.doc, plan, marca)
      const completo = `${archivo}.${como}`
      if (!(await save(blob, completo))) return
      contarExportacion(marca)
      avisar('Descargado' + (marca ? ' con marca de agua' : ''), true)
    } catch (e) {
      fallo(e)
    } finally {
      setTrabajo('')
    }
  }
  const avisado = useRef(false)
  async function irse() {
    await guardar()
    // Si no se pudo guardar, el primer toque avisa y el segundo sale
    if (ficha.current.fallo && !avisado.current) {
      avisado.current = true
      return avisar('No se pudo guardar. Toca Inicio otra vez para salir')
    }
    salir()
  }

  // ---------- Max AI ----------
  const verMax = useCallback((si: boolean) => {
    setMax(si)
    setMenu('')
    if (innerWidth <= 860) {
      setIzquierda(false)
      setDerecha(false)
    }
    if (!si && matchMedia('(pointer: fine)').matches) vista.current?.focus()
  }, [])
  const cerrarMax = useCallback(() => verMax(false), [])
  /** En el celular el panel se aparta para que se vea la hoja. */
  const alTrabajar = useCallback((si: boolean) => {
    setMaxTrabaja(si)
    if (si && innerWidth <= 860) setMax(false)
  }, [])
  // Con el panel cerrado no le llega lo que se escribe: así no cuesta nada
  const docDeMax = useRef<Node>(undefined)
  if (max) docDeMax.current = doc

  const espera = ocupado || !!pedidoCita || maxTrabaja
  const atajos = useRef({ descargar, ocupado: espera, menu, max })
  atajos.current = { descargar, ocupado: espera, menu, max }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // Al autocompletar un campo, el navegador manda un aviso de tecla que no trae sus datos
      if (atajos.current.ocupado || e.getModifierState?.('AltGraph')) return
      const ctrl = e.ctrlKey || e.metaKey
      if (!ctrl) return
      const k = e.key.toLowerCase()
      if (k === 's' && !e.altKey) {
        e.preventDefault()
        e.stopPropagation()
        atajos.current.descargar(e.shiftKey ? 'docx' : 'pdf')
      } else if (k === 'p' && !e.altKey) {
        e.preventDefault()
        e.stopPropagation()
        atajos.current.descargar('pdf')
      } else if (k === 'a' && e.shiftKey && !e.altKey && IA_PRONTO) {
        e.preventDefault()
        e.stopPropagation()
        verMax(!atajos.current.max)
      } else if (e.altKey && !e.shiftKey && e.code === 'KeyC') {
        e.preventDefault()
        e.stopPropagation()
        abrirCitar()
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [])

  // Al cerrar una ventana se sigue escribiendo donde estaba el cursor; en pantallas táctiles no se abre el teclado
  useEffect(() => {
    if (!espera && document.activeElement === document.body && matchMedia('(pointer: fine)').matches)
      vista.current?.focus()
  }, [espera])

  const cabeza = estado?.selection.from ?? 0
  const actual = hojaDe(plan, cabeza)
  const cuenta = useMemo(() => (doc ? cuentaTotal(doc) : undefined), [doc])
  const elegido = useMemo(
    () =>
      estado && !estado.selection.empty
        ? cuentaDe(estado.doc, estado.selection.from, estado.selection.to)
        : undefined,
    [estado],
  )
  let aqui = -1
  plan.entradas.forEach((e, i) => e.pos <= cabeza && (aqui = i))
  const indice = useMemo(() => (doc ? indiceQueFalta(doc) : undefined), [doc])

  return (
    <div
      className="escribir"
      onDrop={(e) => {
        // Una imagen soltada fuera de la hoja también entra; un PDF no reemplaza lo que se está escribiendo
        e.stopPropagation()
        if (e.defaultPrevented) return
        e.preventDefault()
        const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'))
        if (f) foto(f)
      }}
      onDragOver={(e) => {
        e.stopPropagation()
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
    >
      <input
        hidden
        ref={entrada}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) foto(f)
          e.target.value = ''
        }}
      />
      <header>
        <div className="brand" title={NOMBRE}>
          <Marca ocupado={!!trabajo} />
          <span>{NOMBRE}</span>
        </div>
        <button className="alInicio" onClick={irse} title="Volver al inicio" aria-label="Inicio">
          <House />
          <span>Inicio</span>
        </button>
        <i className="separator" />
        <input
          className="escNombre"
          aria-label="Nombre del documento"
          title="Cambiar el nombre"
          value={nombre}
          maxLength={90}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            propio.current = true
            setNombre(e.target.value)
            porGuardar()
          }}
          onBlur={() => {
            if (!nombre.trim()) {
              propio.current = false
              setNombre(titulo ? nombreArchivo(titulo) : 'Documento sin título')
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') view?.focus()
          }}
        />
        <Nube estado={guardado} avisar={avisar} reintentar={guardar} />
        <div className="grow" />
        {IA_PRONTO && (
          <button className="aiLaunch" aria-pressed={max} title="Max AI" onClick={() => verMax(!max)}>
            <MaxCara />
            <span>Max AI</span>
          </button>
        )}
        <button
          className="outline"
          title="Firmarlo, sellarlo o unirlo con otros PDF"
          disabled={!!trabajo}
          onClick={() => descargar('editor')}
        >
          <PenLine />
          <span>Firmar o editar como PDF</span>
        </button>
        <div className="popover export">
          <button
            className="primary"
            title="Descargar PDF (Ctrl+S)"
            disabled={!!trabajo}
            onClick={() => descargar('pdf')}
          >
            <Download />
            <span>Descargar PDF</span>
          </button>
          <button
            className="primary"
            title="Otras descargas"
            aria-expanded={menu === 'bajar'}
            onClick={() => setMenu(menu ? '' : 'bajar')}
          >
            <ChevronDown />
          </button>
          {menu === 'bajar' && (
            <>
              <div className="escFuera" onPointerDown={() => setMenu('')} />
              <div className="menu end">
                <button onClick={() => descargar('pdf')}>
                  <FileDown />
                  Descargar PDF
                  <kbd aria-hidden="true">Ctrl+S</kbd>
                </button>
                <button onClick={() => descargar('docx')}>
                  <FileType />
                  Descargar Word (.docx)
                  <kbd aria-hidden="true">Ctrl+Mayús+S</kbd>
                </button>
                <hr />
                <button
                  onClick={() => {
                    setMenu('')
                    verAtajos()
                  }}
                >
                  <Keyboard />
                  Atajos de teclado
                  <kbd aria-hidden="true">F1</kbd>
                </button>
                <button
                  onClick={() => {
                    setMenu('')
                    soporte()
                  }}
                >
                  <Headset />
                  Soporte
                </button>
                <button
                  onClick={() => {
                    setMenu('')
                    planes()
                  }}
                >
                  <Crown />
                  Planes
                </button>
              </div>
            </>
          )}
        </div>
      </header>
      {l ? (
        <Barra
          l={l}
          formato={ajustes.formato}
          hacer={hacer}
          foto={() => entrada.current?.click()}
          citar={() => abrirCitar()}
          indice={indice}
          zoom={factor}
          ponerZoom={setZoom}
        />
      ) : (
        <nav className="escBarra" />
      )}
      <main>
        {izquierda && (
          <Esquema entradas={plan.entradas} aqui={aqui} ir={ir} cerrar={() => setIzquierda(false)} />
        )}
        <div className="escZona">
          {!izquierda && (
            <button className="escAbrir izq" title="Mostrar esquema" onClick={() => setIzquierda(true)}>
              <PanelLeftOpen />
            </button>
          )}
          {!derecha && !max && (
            <button className="escAbrir der" title="Mostrar guía y ajustes" onClick={() => setDerecha(true)}>
              <PanelRightOpen />
            </button>
          )}
          <div className="escSuperficie surface" ref={superficie}>
            <div className="escHojas" style={{ width: (W * factor) / PT, height: (total * factor) / PT }}>
              {regla && !movil && l && (
                <>
                  <div className="escReglaFija">
                    <ReglaHorizontal
                      ancho={W}
                      z={factor}
                      margenes={ajustes.margenes}
                      izq={l.izq}
                      der={l.der}
                      primera={l.primera}
                      sinSangria={l.enTabla || !!l.figura}
                      ponerMargen={ponerMargen}
                      ponerSangria={(x) =>
                        hacer(
                          ponerMedida(
                            Object.fromEntries(
                              Object.entries(x).map(([k, v]) => [k, Math.round(v * 100) / 100]),
                            ),
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="escReglaLado" style={{ top: (actual * (H + ENTRE_HOJAS) * factor) / PT }}>
                    <ReglaVertical
                      alto={H}
                      z={factor}
                      margenes={ajustes.margenes}
                      ponerMargen={ponerMargen}
                    />
                  </div>
                </>
              )}
              <div
                className="escEscala"
                style={{ transform: `scale(${factor})`, width: W + 'pt', height: total + 'pt' }}
              >
                <div ref={capa} className="escCapa" aria-hidden="true">
                  {Array.from({ length: plan.hojas }, (_, i) => {
                    const lleva = i > 0 || ajustes.primera
                    return (
                      <div
                        key={i}
                        className="escHoja"
                        style={{ top: i * (H + ENTRE_HOJAS) + 'pt', height: H + 'pt', width: W + 'pt' }}
                      >
                        <div
                          className="fijo arriba"
                          style={{ left: mi + 'pt', right: md + 'pt', top: alBorde(ajustes, 0) + 'pt' }}
                        >
                          <span data-fijo="">{lleva ? ajustes.encabezado : ''}</span>
                          <span data-fijo="">
                            {lleva && ajustes.numero === 'arriba-derecha' ? i + 1 : ''}
                          </span>
                        </div>
                        <div
                          className={'fijo abajo' + (pieEnUno(ajustes) ? '' : ' dos')}
                          style={{ left: mi + 'pt', right: md + 'pt', bottom: alBorde(ajustes, 2) + 'pt' }}
                        >
                          <span data-fijo="">{lleva ? ajustes.pie : ''}</span>
                          <span data-fijo="">{lleva && ajustes.numero === 'abajo-derecha' ? i + 1 : ''}</span>
                          <b data-fijo="">{lleva && ajustes.numero === 'abajo-centro' ? i + 1 : ''}</b>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div ref={montar} style={{ minHeight: total + 'pt' }} />
              </div>
            </div>
          </div>
          {view && l && !maxTrabaja && (
            <Contexto
              view={view}
              state={estado}
              l={l}
              superficie={superficie}
              vista={[factor, izquierda, derecha, max].join()}
              hacer={hacer}
              citar={() => abrirCitar()}
            />
          )}
          {trabajo && (
            <div className="escTrabajo" role="status">
              <Marca ocupado />
              {trabajo}
            </div>
          )}
        </div>
        {derecha && !max && doc && (
          <Derecha
            doc={doc}
            ajustes={ajustes}
            cual={cual}
            ponerCual={setCual}
            cerrar={() => setDerecha(false)}
            {...{ ir, hacer, poner, cambiarFormato, citarEsta }}
            citar={abrirCitar}
            ficha={abrirFicha}
          />
        )}
        {view && docDeMax.current && (
          <Suspense fallback={<aside className="assistant" />}>
            <MaxAlEscribir
              view={view}
              doc={docDeMax.current}
              superficie={superficie.current!}
              visible={max}
              cerrar={cerrarMax}
              alTrabajar={alTrabajar}
              avisar={avisar}
            />
          </Suspense>
        )}
      </main>
      <footer className="escPie">
        <span>
          Página {actual + 1} de {plan.hojas}
        </span>
        <span>
          {elegido?.palabras
            ? `${elegido.palabras.toLocaleString('es-PE')} de ${cuenta?.palabras.toLocaleString('es-PE')} palabras`
            : `${(cuenta?.palabras ?? 0).toLocaleString('es-PE')} ${cuenta?.palabras === 1 ? 'palabra' : 'palabras'}`}
        </span>
        <div className="grow" />
        {movil ? (
          <button onClick={() => setZoom(cerca ? 'ancho' : 'auto')}>
            {cerca ? <ZoomOut /> : <ZoomIn />}
            {cerca ? 'Ver toda la hoja' : 'Acercar'}
          </button>
        ) : (
          <button
            aria-pressed={regla}
            title={regla ? 'Ocultar la regla' : 'Mostrar la regla'}
            onClick={() => setRegla(!regla)}
          >
            <Ruler />
            Regla
          </button>
        )}
      </footer>
      {pedidoCita && doc && (
        <Suspense fallback={<div className="shade" />}>
          <Citar
            doc={doc}
            pedido={pedidoCita}
            citar={citar}
            guardar={(f) => hacer(guardarFuentes(f))}
            close={() => setPedidoCita(undefined)}
          />
        </Suspense>
      )}
    </div>
  )
}
