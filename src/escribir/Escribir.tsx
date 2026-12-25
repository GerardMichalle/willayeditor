// Escribir desde cero: una hoja de verdad donde se escribe directo, con el formato que pide cada trabajo.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Cloud,
  CloudAlert,
  CloudCheck,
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
import { TextSelection, type Command, type EditorState } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { guardarEscrito, leerEscrito } from '../borradores'
import { Marca } from '../Marca'
import { save, uid } from '../model'
import { contarExportacion, marcaPendiente, usarDocumento } from '../plan'
import { NOMBRE } from '../producto'
import { insertarFigura, leer, ponerAjustes, ponerMedida } from './acciones'
import { aHojas } from './aHojas'
import { aPdf } from './aPdf'
import { cargarLetras, letrasDeFormato, vestir } from './apariencia'
import { aWord } from './aWord'
import { Barra } from './Barra'
import { Contexto } from './Contexto'
import { crearEditor, ejecutar, plantilla } from './editor'
import { ajustesDe, esquema, letrasDe } from './esquema'
import { alBorde, FORMATOS, medidas, pieEnUno, type FormatoId, type Margenes } from './formatos'
import { cuentaDe, cuentaTotal } from './guia'
import { miniatura } from './mini'
import { ENTRE_HOJAS, hojaDe, planDe } from './paginas'
import { Derecha, Esquema } from './Paneles'
import { leerFoto } from './pegar'
import { ReglaHorizontal, ReglaVertical } from './Regla'
import './letras.css'
import './escribir.css'

const PT = 0.75
export type Pedido = { formato: FormatoId } | { id: string }
type Props = {
  pedido: Pedido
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
type Guardado = '' | 'guardando' | 'guardado' | 'fallo'
/** La nube de la cabecera. No sube nada a internet: al tocarla o pasar el mouse dice dónde queda. */
const NUBE: Record<Guardado, [icono: typeof Cloud, texto: string]> = {
  '': [Cloud, 'Se guarda solo mientras escribes'],
  guardando: [Cloud, 'Guardando…'],
  guardado: [CloudCheck, 'Guardado en este equipo'],
  fallo: [CloudAlert, 'No se pudo guardar. Descárgalo para no perderlo'],
}
const nombreArchivo = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || 'Documento'

export function Escribir({
  pedido,
  salir,
  abrirPdf,
  soporte,
  planes,
  atajos: verAtajos,
  avisar,
  fallo,
  ocupado,
}: Props) {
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
  const [guardado, setGuardado] = useState<Guardado>('id' in pedido ? 'guardado' : '')
  const [menu, setMenu] = useState('')
  const [trabajo, setTrabajo] = useState('')
  const [izquierda, setIzquierda] = useState(innerWidth > 1100)
  const [derecha, setDerecha] = useState(innerWidth > 980)
  const [cual, setCual] = useState<'guia' | 'hoja'>('guia')
  const [regla, setRegla] = useState(true)
  const [zoom, setZoom] = useState<number | 'ancho' | 'auto'>('auto')
  const [ancho, setAncho] = useState(800)
  const ficha = useRef({
    id: 'id' in pedido ? pedido.id : '',
    guardado: undefined as Node | undefined,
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
    const doc = view.state.doc
    const plan = planDe(view.state)
    f.id ||= uid()
    const id = f.id
    const [primera] = aHojas(view, plan, capa.current!, true)
    f.cola = f.cola.then(async () => {
      try {
        const mini = await miniatura(primera).catch(() => undefined)
        const { nombre, propio } = datos.current
        await guardarEscrito({
          id,
          nombre,
          paginas: plan.hojas,
          mini,
          escrito: { version: 1, propio, doc: doc.toJSON() },
        })
        f.guardado = doc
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
        const d = await leerEscrito(pedido.id)
        const x = d.escrito as { propio?: boolean; doc: object }
        doc = Node.fromJSON(esquema, x.doc)
        propio.current = !!x.propio
        setNombre(d.nombre)
        usarDocumento('escrito|' + pedido.id)
      } else {
        doc = plantilla(pedido.formato)
        ficha.current.id = uid()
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
      })
      vista.current = view
      view.dom.style.setProperty('--z', String(z.current))
      // En las pruebas se revisa el documento por dentro
      if (navigator.webdriver) (window as unknown as { escribir: EditorView }).escribir = view
      quitarCarga()
      setEstado(view.state)
      requestAnimationFrame(() => view.focus())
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
    const ocultar = () => document.visibilityState === 'hidden' && guardar()
    const cerrar = (e: BeforeUnloadEvent) => {
      if (!cambiado.current) return
      guardar()
      e.preventDefault()
    }
    document.addEventListener('visibilitychange', ocultar)
    window.addEventListener('beforeunload', cerrar)
    return () => {
      document.removeEventListener('visibilitychange', ocultar)
      window.removeEventListener('beforeunload', cerrar)
    }
  }, [])

  // ---------- Medidas de la vista ----------
  const view = estado && vista.current
  const doc = estado?.doc
  const inicial = 'formato' in pedido ? FORMATOS[pedido.formato].ajustes : FORMATOS.libre.ajustes
  const ajustes = doc ? ajustesDe(doc) : inicial
  const { w: W, h: H } = medidas(ajustes)
  const plan = estado ? planDe(estado) : { cortes: [], entradas: [], hojas: 1 }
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
  const titulo = useMemo(() => {
    let t = ''
    doc?.forEach((n) => {
      if (!t && /^(titulo|portadaTitulo)$/.test(n.attrs.estilo) && n.textContent !== 'Índice')
        t = n.textContent.trim()
    })
    return t.slice(0, 70)
  }, [doc])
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
    const nodo = v.state.doc.nodeAt(pos)
    const $p = v.state.doc.resolve(
      Math.min(pos + (nodo?.isTextblock ? 1 + nodo.content.size : 1), v.state.doc.content.size),
    )
    v.dispatch(v.state.tr.setSelection(TextSelection.near($p, -1)))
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
    const s = conector ? (inicia ? texto + coma : texto[0].toLowerCase() + texto.slice(1) + ' ') : texto + ' '
    v.dispatch(v.state.tr.insertText((antes && !/\s$/.test(antes) ? ' ' : '') + s).scrollIntoView())
    v.focus()
  }, [])
  const cambiarFormato = useCallback((f: FormatoId) => {
    const v = vista.current
    if (!v) return
    const { papel, horizontal, encabezado, pie } = ajustesDe(v.state.doc)
    ejecutar(v, ponerAjustes({ ...FORMATOS[f].ajustes, papel, horizontal, encabezado, pie }))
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
      if (como === 'editor') {
        const pdf = await aPdf(() => aHojas(v, plan, capa.current!), '')
        await guardar()
        abrirPdf(new File([pdf], archivo + '.pdf', { type: 'application/pdf' }))
        return
      }
      const marca = marcaPendiente()
      const blob =
        como === 'pdf'
          ? await aPdf(() => aHojas(v, plan, capa.current!), marca)
          : await aWord(v.state.doc, plan.entradas, marca)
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

  const atajos = useRef({ descargar, ocupado, menu })
  atajos.current = { descargar, ocupado, menu }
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
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [])

  // Al cerrar una ventana se sigue escribiendo donde estaba el cursor; en pantallas táctiles no se abre el teclado
  useEffect(() => {
    if (!ocupado && document.activeElement === document.body && matchMedia('(pointer: fine)').matches)
      vista.current?.focus()
  }, [ocupado])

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
  const [Nube, avisoNube] = NUBE[guardado]
  let aqui = -1
  plan.entradas.forEach((e, i) => e.pos <= cabeza && (aqui = i))
  let hayIndice = false
  doc?.forEach((n) => void (hayIndice ||= n.type === esquema.nodes.indice))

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
        <button
          className="escEstado"
          data-estado={guardado}
          title={avisoNube}
          aria-label={avisoNube}
          onClick={() => avisar(avisoNube, guardado === 'guardado')}
        >
          <Nube key={guardado} />
          {guardado === 'fallo' && <span role="alert">{avisoNube}</span>}
        </button>
        <div className="grow" />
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
          hayIndice={hayIndice}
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
          {!derecha && (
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
          {view && l && (
            <Contexto
              view={view}
              state={estado}
              l={l}
              superficie={superficie}
              vista={[factor, izquierda, derecha].join()}
              hacer={hacer}
            />
          )}
          {trabajo && (
            <div className="escTrabajo" role="status">
              <Marca ocupado />
              {trabajo}
            </div>
          )}
        </div>
        {derecha && doc && (
          <Derecha
            doc={doc}
            ajustes={ajustes}
            cual={cual}
            ponerCual={setCual}
            cerrar={() => setDerecha(false)}
            {...{ ir, hacer, poner, cambiarFormato }}
          />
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
    </div>
  )
}
