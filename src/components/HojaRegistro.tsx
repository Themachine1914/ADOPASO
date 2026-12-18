import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { partesFechaHoja, formatFechaRegistro } from '../lib/format'
import { codigoEnlazable, generaciones } from '../lib/genealogia'
import { imprimirDocumento, type DocumentoImpreso, type PapelImpresion } from '../lib/impresion'
import type { CaballoPublico } from '../types/publico'

/** Hoja física del libro, medida con la regla del escaneo: 20 cm de ancho y 22,2 cm de alto. */
const HOJA_ANCHO_MM = 200
const HOJA_ALTO_MM = 222
const ANCHO = `${HOJA_ANCHO_MM}mm`
const ALTO = `${HOJA_ALTO_MM}mm`
const ANCHO_PX = (HOJA_ANCHO_MM / 25.4) * 96

/** Proyecta una medida tomada sobre la hoja de 8½ × 9¼ a la hoja real. */
function mmX(pulgadas: number): string {
  return `${((pulgadas / 8.5) * HOJA_ANCHO_MM).toFixed(2)}mm`
}
function mmY(pulgadas: number): string {
  return `${((pulgadas / 9.25) * HOJA_ALTO_MM).toFixed(2)}mm`
}

function sexoHoja(sexo: string | null): string {
  if (!sexo) return ''
  switch (sexo.trim().toLowerCase()) {
    case 'h':
    case 'f':
    case 'yegua':
    case 'hembra':
      return 'HEMBRA'
    case 'm':
    case 's':
    case 'macho':
      return 'MACHO'
    case 'c':
    case 'capon':
    case 'capón':
      return 'CAPÓN'
    default:
      return sexo.trim().toLocaleUpperCase('es-DO')
  }
}

function codigoHoja(codigo: string | null): string {
  if (!codigo) return ''
  const limpio = codigo.trim()
  const partes = limpio.match(/^([A-Za-z]+)\s*-\s*(.+)$/)
  if (!partes) return limpio.toLocaleUpperCase('es-DO')
  return `${partes[1].toLocaleUpperCase('es-DO')} - ${partes[2]}`
}

function registroConAsociacion(codigo: string | null, asociacion: string | null): string {
  const visible = codigoHoja(codigo)
  if (!visible) return ''
  if (asociacion) return `${visible} ${asociacion}`
  if (/^G\b/i.test(visible) || /^\d/.test(visible)) return `${visible} ADOPASO`
  return visible
}

function lugarHoja(horse: CaballoPublico): string {
  const lugar = horse.lugarNacimiento?.trim() ?? ''
  const pais = horse.pais?.trim() ?? ''
  if (!pais) return lugar.toLocaleUpperCase('es-DO')
  if (lugar.toLocaleLowerCase('es-DO').includes(pais.toLocaleLowerCase('es-DO'))) {
    return lugar.toLocaleUpperCase('es-DO')
  }
  const texto = lugar ? `${lugar}, ${pais}` : pais
  return texto.toLocaleUpperCase('es-DO')
}

function mayus(valor: string | null | undefined): string {
  return valor?.trim() ? valor.trim().toLocaleUpperCase('es-DO') : ''
}

function VistaHoja({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(1)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const aplicar = () => {
      const ancho = el.clientWidth
      if (ancho < 8) return
      setEscala(Math.min(1, ancho / ANCHO_PX))
    }
    aplicar()
    const obs = new ResizeObserver(aplicar)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  return (
    <div ref={ref} className={`hoja-vista ${className}`} style={{ height: `calc(${ALTO} * ${escala})` }}>
      <article className="hoja-papel" style={{ width: ANCHO, height: ALTO, transform: `scale(${escala})` }}>
        {children}
      </article>
    </div>
  )
}

/** Parte un nombre con dos dueños: «A Y/O B», «A / B», «A \\ B» o «A Y B». */
function partirDosNombres(valor: string): [string, string] | null {
  const texto = valor.trim()
  const patrones: { patron: RegExp; union: string }[] = [
    { patron: /^(.*?)\s+(Y\s*\/\s*O)\s+(.+)$/i, union: 'Y/O' },
    { patron: /^(.*?)\s+(Y\s*\\\s*O)\s+(.+)$/i, union: 'Y/O' },
    { patron: /^(.*?)\s+\/\s+(.+)$/, union: '/' },
    { patron: /^(.*?)\\(.+)$/, union: '/' },
    { patron: /^(.*?)\s+Y\s+(.+)$/i, union: 'Y' },
  ]
  for (const { patron, union } of patrones) {
    const partes = texto.match(patron)
    if (!partes) continue
    const izquierda = partes[1]?.trim() ?? ''
    const derecha = (partes[3] ?? partes[2] ?? '').trim()
    const separador = union
    if (izquierda.length < 2 || derecha.length < 2) continue
    return [izquierda, `${separador} ${derecha}`]
  }
  return null
}

function anchoAhora(el: HTMLElement, texto: string, fontSize: string): number {
  const estilo = getComputedStyle(el)
  const sonda = document.createElement('span')
  sonda.textContent = texto
  sonda.style.position = 'absolute'
  sonda.style.visibility = 'hidden'
  sonda.style.whiteSpace = 'nowrap'
  sonda.style.fontSize = fontSize
  sonda.style.fontWeight = estilo.fontWeight
  sonda.style.fontFamily = estilo.fontFamily
  sonda.style.textTransform = 'uppercase'
  document.body.appendChild(sonda)
  const ancho = sonda.scrollWidth
  sonda.remove()
  return ancho
}

function cabeEnLinea(el: HTMLElement, texto: string, fontSize: string): boolean {
  return anchoAhora(el, texto, fontSize) <= el.clientWidth + 0.5
}

const TAMANOS_AJUSTE = ['9pt', '8pt', '7.5pt', '7pt'] as const

function DatoRenglon({
  valor,
  href,
  estilo,
  ajustar,
}: {
  valor: string
  href?: string | null
  estilo: CSSProperties
  ajustar?: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [lineas, setLineas] = useState<string[]>([valor])
  const [tamano, setTamano] = useState<string>('9pt')
  const [envolver, setEnvolver] = useState(false)

  useLayoutEffect(() => {
    if (!ajustar) {
      setLineas([valor])
      setTamano('9pt')
      setEnvolver(false)
      return
    }
    const el = ref.current
    if (!el) return

    const elegir = () => {
      if (cabeEnLinea(el, valor, '9pt')) {
        setLineas([valor])
        setTamano('9pt')
        setEnvolver(false)
        return
      }
      const partes = partirDosNombres(valor)
      if (partes) {
        for (const fontSize of TAMANOS_AJUSTE) {
          if (partes.every((parte) => cabeEnLinea(el, parte, fontSize))) {
            setLineas(partes)
            setTamano(fontSize)
            setEnvolver(false)
            return
          }
        }
        setLineas(partes)
        setTamano('7pt')
        setEnvolver(false)
        return
      }
      setLineas([valor])
      setTamano('9pt')
      setEnvolver(true)
    }

    elegir()
    const obs = new ResizeObserver(elegir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [ajustar, valor])

  useLayoutEffect(() => {
    if (!envolver) return
    const el = ref.current
    if (!el) return
    const altoLinea = Number.parseFloat(getComputedStyle(el).lineHeight) || 12
    if (el.scrollHeight > altoLinea * 2 + 4) {
      for (const fontSize of TAMANOS_AJUSTE) {
        el.style.fontSize = fontSize
        const alto = Number.parseFloat(getComputedStyle(el).lineHeight) || 12
        if (el.scrollHeight <= alto * 2 + 4) {
          setTamano(fontSize)
          return
        }
      }
      setTamano('7pt')
    }
  }, [envolver, valor, tamano])

  const dosLineas = lineas.length > 1
  const className = dosLineas || envolver ? 'dato dato-dos-lineas' : ajustar ? 'dato dato-ajustable' : 'dato'
  const style: CSSProperties = ajustar ? { ...estilo, fontSize: tamano } : estilo
  const contenido = dosLineas
    ? lineas.map((linea) => (
        <span key={linea} className="dato-linea">
          {linea}
        </span>
      ))
    : valor

  return (
    <span ref={ref} className={className} style={style}>
      {href ? <Link to={href}>{contenido}</Link> : contenido}
    </span>
  )
}

function Renglon({
  y,
  x,
  etiqueta,
  valor,
  anchoEtiqueta,
  anchoLinea,
  href,
  centrar,
  ajustar,
}: {
  y: string
  x: string
  etiqueta: string
  valor: string
  anchoEtiqueta: string
  anchoLinea: string
  href?: string | null
  centrar?: boolean
  ajustar?: boolean
}) {
  const linea: CSSProperties = {
    top: y,
    left: `calc(${x} + ${anchoEtiqueta})`,
    width: anchoLinea,
    textAlign: centrar ? 'center' : 'left',
  }
  const dato = valor ? <DatoRenglon valor={valor} href={href} estilo={linea} ajustar={ajustar} /> : null
  return (
    <>
      <span className="solo-formato etiqueta" style={{ top: y, left: x, width: anchoEtiqueta }}>
        {etiqueta}
      </span>
      <span className="solo-formato linea" style={linea} />
      {dato}
    </>
  )
}

function Casilla({
  y,
  x,
  ancho,
  valor,
  centrar,
}: {
  y: string
  x: string
  ancho: string
  valor: string
  centrar?: boolean
}) {
  const estilo: CSSProperties = { top: y, left: x, width: ancho, textAlign: centrar ? 'center' : 'left' }
  return (
    <>
      <span className="solo-formato linea" style={estilo} />
      {valor ? (
        <span className="dato" style={estilo}>
          {valor}
        </span>
      ) : null}
    </>
  )
}

function Certificado({ horse }: { horse: CaballoPublico }) {
  const fecha = horse.fechaRegistro ? partesFechaHoja(horse.fechaRegistro) : null
  const padreHref = codigoEnlazable(horse.padreCodigo, horse.codigo)
  const madreHref = codigoEnlazable(horse.madreCodigo, horse.codigo)
  const padreLink = padreHref ? `/caballo/${encodeURIComponent(padreHref)}` : null
  const madreLink = madreHref ? `/caballo/${encodeURIComponent(madreHref)}` : null

  return (
    <>
      <div className="solo-formato marca-agua" aria-hidden="true">
        {Array.from({ length: 8 }, (_, fila) => (
          <div key={fila} className="marca-fila">
            <span>ADOPASO</span>
            <span>ADOPASO</span>
            <span>ADOPASO</span>
          </div>
        ))}
      </div>
      <div className="solo-formato marco" />
      <div className="solo-formato marco-interno" />

      <p className="solo-formato membrete">Asociación Dominicana de Caballos de Paso, Inc.</p>
      <div className="solo-formato marca-palabra" aria-hidden="true">
        <img src="/logo-adopaso.png" alt="" />
      </div>
      <div className="solo-formato logo-caballo">
        <img src="/logo-adopaso.png" alt="" />
      </div>
      <h2 className="solo-formato titulo-hoja">
        Certificado de entrada
        <br />
        en el libro de registro genealogico
      </h2>

      <Renglon
        y={mmY(2.72)}
        x={mmX(2.35)}
        etiqueta="No. Registro"
        anchoEtiqueta={mmX(1.05)}
        anchoLinea={mmX(2.15)}
        valor={codigoHoja(horse.codigo)}
        centrar
      />

      <span className="solo-formato etiqueta" style={{ top: mmY(3.08), left: mmX(1.15), width: mmX(1.85) }}>
        Santo Domingo, D. N.
      </span>
      <Casilla
        y={mmY(3.08)}
        x={mmX(3.15)}
        ancho={mmX(2.9)}
        valor={fecha ? `${fecha.dia} ${fecha.mes} ${fecha.siglo}${fecha.anio}` : ''}
        centrar
      />

      <Renglon
        y={mmY(3.52)}
        x={mmX(0.52)}
        etiqueta="Certificamos que el equino:"
        anchoEtiqueta={mmX(1.95)}
        anchoLinea={mmX(4.55)}
        valor={mayus(horse.nombre)}
        centrar
      />
      <span className="solo-formato nombre-pie">Nombre</span>

      <Renglon
        y={mmY(3.9)}
        x={mmX(0.52)}
        etiqueta="Modalidad de paso:"
        anchoEtiqueta={mmX(1.45)}
        anchoLinea={mmX(3.15)}
        valor={mayus(horse.modalidad)}
      />
      <Renglon
        y={mmY(3.9)}
        x={mmX(5.35)}
        etiqueta="Sexo:"
        anchoEtiqueta={mmX(0.48)}
        anchoLinea={mmX(1.85)}
        valor={sexoHoja(horse.sexo)}
      />

      <Renglon
        y={mmY(4.28)}
        x={mmX(0.52)}
        etiqueta="Color:"
        anchoEtiqueta={mmX(0.55)}
        anchoLinea={mmX(3.55)}
        valor={mayus(horse.color)}
      />
      <Renglon
        y={mmY(4.28)}
        x={mmX(4.85)}
        etiqueta="Microchip No.:"
        anchoEtiqueta={mmX(1.15)}
        anchoLinea={mmX(1.7)}
        valor={horse.microchip?.trim() ?? ''}
      />

      <Renglon
        y={mmY(4.66)}
        x={mmX(0.52)}
        etiqueta="Señas particulares:"
        anchoEtiqueta={mmX(1.5)}
        anchoLinea={mmX(5.7)}
        valor={mayus(horse.senas)}
      />
      <Renglon
        y={mmY(5.04)}
        x={mmX(0.52)}
        etiqueta="DNA:"
        anchoEtiqueta={mmX(0.48)}
        anchoLinea={mmX(6.7)}
        valor={horse.adn?.trim().toLocaleUpperCase('es-DO') ?? ''}
      />

      <Renglon
        y={mmY(5.42)}
        x={mmX(0.52)}
        etiqueta="Fecha de nacimiento:"
        anchoEtiqueta={mmX(1.6)}
        anchoLinea={mmX(1.7)}
        valor={horse.fechaNacimiento ? formatFechaRegistro(horse.fechaNacimiento) : ''}
      />
      <Renglon
        y={mmY(5.42)}
        x={mmX(4.05)}
        etiqueta="Lugar de nacimiento:"
        anchoEtiqueta={mmX(1.6)}
        anchoLinea={mmX(2.05)}
        valor={lugarHoja(horse)}
      />

      <Renglon
        y={mmY(5.8)}
        x={mmX(0.52)}
        etiqueta="Padre:"
        anchoEtiqueta={mmX(0.55)}
        anchoLinea={mmX(3.15)}
        valor={mayus(horse.padre)}
        href={padreLink}
      />
      <Renglon
        y={mmY(5.8)}
        x={mmX(4.4)}
        etiqueta="Registro No.:"
        anchoEtiqueta={mmX(1.05)}
        anchoLinea={mmX(2.25)}
        valor={registroConAsociacion(horse.padreCodigo, null)}
        href={padreLink}
      />

      <Renglon
        y={mmY(6.18)}
        x={mmX(0.52)}
        etiqueta="Madre:"
        anchoEtiqueta={mmX(0.62)}
        anchoLinea={mmX(3.08)}
        valor={mayus(horse.madre)}
        href={madreLink}
      />
      <Renglon
        y={mmY(6.18)}
        x={mmX(4.4)}
        etiqueta="Registro No.:"
        anchoEtiqueta={mmX(1.05)}
        anchoLinea={mmX(2.25)}
        valor={registroConAsociacion(horse.madreCodigo, null)}
        href={madreLink}
      />

      <Renglon
        y={mmY(6.56)}
        x={mmX(0.52)}
        etiqueta="Criador:"
        anchoEtiqueta={mmX(0.7)}
        anchoLinea={mmX(3)}
        valor={mayus(horse.criador)}
        ajustar
      />
      <Renglon
        y={mmY(6.56)}
        x={mmX(4.4)}
        etiqueta="Propietario:"
        anchoEtiqueta={mmX(0.95)}
        anchoLinea={mmX(2.35)}
        valor={mayus(horse.expositor)}
        ajustar
      />

      <div className="solo-formato firma" style={{ left: mmX(0.45) }}>
        <span className="linea" />
        <span>Secretario</span>
      </div>
      <div className="solo-formato firma firma-centro">
        <span className="linea" />
        <span>Director de Registros</span>
      </div>
      <div className="solo-formato firma" style={{ left: mmX(5.55) }}>
        <span className="linea" />
        <span>Presidente</span>
      </div>
    </>
  )
}

function NombreArbol({
  nombre,
  href,
  top,
  left,
  width,
}: {
  nombre: string | null
  href?: string | null
  top: string
  left: string
  width: string
}) {
  const texto = mayus(nombre)
  const estilo: CSSProperties = {
    top,
    left,
    width,
    textAlign: 'center',
    fontSize: texto.length > 24 ? '6.5pt' : '8pt',
  }
  return (
    <>
      <span className="solo-formato linea" style={estilo} />
      {texto ? (
        href ? (
          <Link to={href} className="dato" style={estilo}>
            {texto}
          </Link>
        ) : (
          <span className="dato" style={estilo}>
            {texto}
          </span>
        )
      ) : null}
    </>
  )
}

function GenealogiaHoja({ horse }: { horse: CaballoPublico }) {
  const columnas = generaciones(horse)
  const [ejemplar] = columnas[0]
  const [padre, madre] = columnas[1]
  const [pabuelo, pabuela, mabuelo, mabuela] = columnas[2]
  const [papbiso, pambisa, pmabiso, pmabisa, mpabiso, mpabisa, mmabiso, mmabisa] = columnas[3]
  const hrefDe = (codigo: string | null) => {
    const visible = codigoEnlazable(codigo, horse.codigo)
    return visible ? `/caballo/${encodeURIComponent(visible)}` : null
  }

  const arriba = 1.15
  const paso = 4.9 / 8
  const y = (indice: number) => mmY(arriba + (indice + 0.5) * paso)
  const entre = (a: number, b: number) => mmY(arriba + ((a + b) / 2 + 0.5) * paso)

  const gran = [
    papbiso,
    pambisa,
    pmabiso,
    pmabisa,
    mpabiso,
    mpabisa,
    mmabiso,
    mmabisa,
  ]

  return (
    <>
      <h2 className="solo-formato titulo-genealogia">Genealogia</h2>
      <NombreArbol nombre={ejemplar.nombre} top={entre(1.5, 5.5)} left={mmX(0.4)} width={mmX(1.9)} />
      <NombreArbol nombre={padre.nombre} href={hrefDe(padre.codigo)} top={entre(0, 3)} left={mmX(2.4)} width={mmX(1.9)} />
      <NombreArbol nombre={madre.nombre} href={hrefDe(madre.codigo)} top={entre(4, 7)} left={mmX(2.4)} width={mmX(1.9)} />
      <NombreArbol nombre={pabuelo.nombre} href={hrefDe(pabuelo.codigo)} top={entre(0, 1)} left={mmX(4.45)} width={mmX(1.7)} />
      <NombreArbol nombre={pabuela.nombre} href={hrefDe(pabuela.codigo)} top={entre(2, 3)} left={mmX(4.45)} width={mmX(1.7)} />
      <NombreArbol nombre={mabuelo.nombre} href={hrefDe(mabuelo.codigo)} top={entre(4, 5)} left={mmX(4.45)} width={mmX(1.7)} />
      <NombreArbol nombre={mabuela.nombre} href={hrefDe(mabuela.codigo)} top={entre(6, 7)} left={mmX(4.45)} width={mmX(1.7)} />
      {gran.map((nodo, indice) => (
        <NombreArbol
          key={nodo.id}
          nombre={nodo.nombre}
          href={hrefDe(nodo.codigo)}
          top={y(indice)}
          left={mmX(6.3)}
          width={mmX(1.8)}
        />
      ))}

      <h3 className="solo-formato titulo-traspasos">Traspasos</h3>
      <p className="solo-formato texto-traspasos">
        Para mantener la validez del registro, todo traspaso debe ser aprobado y hecho en presencia del secretario de
        ADOPASO, quien emitira un nuevo certificado.
      </p>
      <span className="solo-formato linea" style={{ top: mmY(7.72), left: mmX(0.45), width: mmX(3.1) }} />
      <span className="solo-formato pie-linea" style={{ top: mmY(7.76), left: mmX(0.45), width: mmX(3.1) }}>
        Dueño
      </span>
      <span className="solo-formato linea" style={{ top: mmY(7.72), left: mmX(4.9), width: mmX(3.1) }} />
      <span className="solo-formato pie-linea" style={{ top: mmY(7.76), left: mmX(4.9), width: mmX(3.1) }}>
        Comprador
      </span>
      <span className="solo-formato linea" style={{ top: mmY(8.28), left: mmX(2.7), width: mmX(3.1) }} />
      <span className="solo-formato pie-linea" style={{ top: mmY(8.32), left: mmX(2.7), width: mmX(3.1) }}>
        Secretario
      </span>
      <span className="solo-formato etiqueta" style={{ top: mmY(8.82), left: mmX(0.45), width: mmX(1.25) }}>
        Fecha de la Venta:
      </span>
      <span className="solo-formato linea" style={{ top: mmY(8.82), left: mmX(1.75), width: mmX(2.6) }} />
    </>
  )
}

export function HojasRegistro({ horse, papel }: { horse: CaballoPublico; papel: PapelImpresion }) {
  return (
    <div className="hojas-registro" data-papel={papel}>
      <VistaHoja className="doc-certificado hoja-certificado">
        <Certificado horse={horse} />
      </VistaHoja>
      <VistaHoja className="doc-genealogia hoja-genealogia">
        <GenealogiaHoja horse={horse} />
      </VistaHoja>
    </div>
  )
}

export function BarraHoja({
  papel,
  onPapel,
  origen,
  botonClass,
  extra,
}: {
  papel: PapelImpresion
  onPapel: (papel: PapelImpresion) => void
  origen?: 'admin'
  botonClass: string
  extra?: ReactNode
}) {
  function imprimir(documento: DocumentoImpreso) {
    imprimirDocumento(documento, origen, papel)
  }
  const activo = 'border border-gold bg-gold text-bg'
  const quieto = botonClass
  return (
    <section className="no-imprimir rounded-[12px] border border-border bg-bg/40 p-4">
      <h3 className="typo-name">Preferencias de impresión</h3>
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="typo-label">Papel</span>
          <button
            type="button"
            aria-pressed={papel === 'blanco'}
            className={`typo-btn rounded-[10px] px-3 py-2 ${papel === 'blanco' ? activo : quieto}`}
            onClick={() => onPapel('blanco')}
          >
            En blanco
          </button>
          <button
            type="button"
            aria-pressed={papel === 'timbrado'}
            className={`typo-btn rounded-[10px] px-3 py-2 ${papel === 'timbrado' ? activo : quieto}`}
            onClick={() => onPapel('timbrado')}
          >
            Timbrado
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botonClass} onClick={() => imprimir('certificado')}>
            Imprimir certificado
          </button>
          <button type="button" className={botonClass} onClick={() => imprimir('genealogia')}>
            Imprimir genealogía
          </button>
          <button type="button" className={botonClass} onClick={() => imprimir('ambos')}>
            Imprimir ambos
          </button>
        </div>
        {extra}
        <p className="typo-caption max-w-xl">
          {papel === 'timbrado'
            ? 'El papel timbrado ya trae el fondo, el logo, las líneas y los títulos. Solo se imprimen los datos. Ambos es el frente y el reverso de la misma hoja de 20 × 22,2 cm.'
            : 'En blanco imprime el formato completo, con el logo nuevo. El certificado va por delante y la genealogía por detrás, en hoja de 20 × 22,2 cm. En la ventana de impresión: márgenes en ninguno, escala 100 % y doble cara por el borde largo.'}
        </p>
      </div>
    </section>
  )
}
