import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { etiquetaModalidad, mesesCumplidos, modalidadDeClase } from '../lib/campeonato'
import {
  etiquetaLugarGran,
  hojaDeComputo,
  hojaGranCampeonato,
  juezMasCertero,
  lugaresGranCampeonato,
  LUGARES_PUESTO,
  PREMIO_GRAN,
  textoNotaComputo,
} from '../lib/computo'
import {
  EXCUSAS,
  estadoPista,
  etiquetaAcceso,
  etiquetaJuez,
  etiquetaExcusa,
  etiquetaFase,
  faltantesParaFase,
  avisoSinVoto,
  FASES,
  sinEjemplaresEnCompetencia,
  juezFinalizo,
  limpiarCodigo,
  MAXIMO_FORMATO_A,
  mayoriaJueces,
  pistaAbrirGran,
  pistaAsignarNumeros,
  pistaNumeroEjemplar,
  pistaAsistencia,
  pistaArchivosPrepista,
  pistaBorrarArchivoPrepista,
  pistaBuscarMontadores,
  pistaCambiarMontador,
  pistaCerrarPrepista,
  pistaExcusarPrepista,
  etiquetaAsistencia,
  MAXIMO_ARCHIVO_EXCUSA,
  type ArchivoExcusa,
  pistaElegirClase,
  pistaPrepistaActiva,
  pistaEscoger,
  pistaExcusaVoto,
  pistaFase,
  pistaFinalizarVotacion,
  pistaFormatoA,
  pistaLlevaFormatoA,
  pistaReabrirVotacion,
  pistaVotar,
  esClaseEquitacion,
  type ClasePista,
  type EjemplarPista,
  type EstadoPista,
  type EstiloJueces,
  type Excusa,
  type Fase,
  siguienteAccion,
} from '../lib/competencia'
import { PasosFlujo } from '../components/PasosFlujo'
import { PrimerLugarDesierto } from '../components/PrimerLugarDesierto'
import { NombreEnPista, nombreParticipante } from '../components/NombreEnPista'
import { formatFechaEmision, formatNombre } from '../lib/format'

const GUARDADO = 'adopaso-pista-codigo'
/** Cada cuánto se refresca la pantalla para ver lo que marcan los demás puestos. */
const REFRESCO_MS = 4000
const GRUPO_GUARDADO = 'adopaso-pista-grupo'

/** Acceso de jueces, pre-pista y mesa técnica con el código de la competencia. */
export function Pista() {
  const { codigo: enRuta } = useParams()
  const navigate = useNavigate()
  const codigo = enRuta ? limpiarCodigo(enRuta) : null

  useEffect(() => {
    if (codigo) return
    const guardado = window.localStorage.getItem(GUARDADO)
    if (guardado) navigate(`/pista/${guardado}`, { replace: true })
  }, [codigo, navigate])

  if (!codigo) return <Entrar onEntrar={(nuevo) => navigate(`/pista/${nuevo}`)} />
  return (
    <Sala
      codigo={codigo}
      onSalir={() => {
        window.localStorage.removeItem(GUARDADO)
        navigate('/pista', { replace: true })
      }}
    />
  )
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg px-4 py-6 text-ink print:hidden">
      <div className="mx-auto max-w-5xl">{children}</div>
    </div>
  )
}

function Entrar({ onEntrar }: { onEntrar: (codigo: string) => void }) {
  const [texto, setTexto] = useState('')
  function enviar(event: FormEvent) {
    event.preventDefault()
    const limpio = limpiarCodigo(texto)
    if (limpio) onEntrar(limpio)
  }
  return (
    <Marco>
      <form onSubmit={enviar} className="mx-auto mt-16 max-w-sm text-center">
        <img src="/logo-adopaso.png" alt="ADOPASO" className="mx-auto mb-6 h-16 w-auto rounded-[12px]" />
        <p className="typo-eyebrow">Pista</p>
        <h1 className="typo-section mt-2">Código de acceso</h1>
        <p className="typo-meta mt-2">Lo entrega la administración de la competencia.</p>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Código de acceso"
          className="mt-6 w-full rounded-[10px] border border-border bg-surface px-3 py-3 text-center font-mono text-xl tracking-[0.25em] text-ink"
        />
        <button type="submit" className="typo-btn mt-4 w-full rounded-[10px] bg-gold px-4 py-3 text-bg">
          Entrar
        </button>
      </form>
    </Marco>
  )
}

function Sala({ codigo, onSalir }: { codigo: string; onSalir: () => void }) {
  const [estado, setEstado] = useState<EstadoPista | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [actaId, setActaId] = useState<string | null>(null)
  // Grupo con el que trabaja esta pantalla cuando hay dos o más en pista.
  const [vista, setVista] = useState<string | null>(() => window.localStorage.getItem(`${GRUPO_GUARDADO}-${codigo}`))
  const elegirVista = useCallback(
    (id: string) => {
      setVista(id)
      window.localStorage.setItem(`${GRUPO_GUARDADO}-${codigo}`, id)
    },
    [codigo],
  )

  const recargar = useCallback(async () => {
    try {
      const datos = await estadoPista(codigo)
      setEstado(datos)
      setError(null)
      window.localStorage.setItem(GUARDADO, codigo)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la competencia.')
    }
  }, [codigo])

  useEffect(() => {
    void recargar()
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void recargar()
    }, REFRESCO_MS)
    return () => window.clearInterval(intervalo)
  }, [recargar])

  // Imprime el acta elegida en cuanto está en la página.
  useEffect(() => {
    if (!actaId) return
    const espera = window.setTimeout(() => window.print(), 100)
    const listo = () => setActaId(null)
    window.addEventListener('afterprint', listo)
    return () => {
      window.clearTimeout(espera)
      window.removeEventListener('afterprint', listo)
    }
  }, [actaId])

  const hacer = useCallback(
    async (accion: () => Promise<void>) => {
      setAviso(null)
      try {
        await accion()
      } catch (err) {
        setAviso(err instanceof Error ? err.message : 'No se pudo guardar.')
      }
      await recargar()
    },
    [recargar],
  )

  if (!estado) {
    return (
      <Marco>
        {error ? (
          <div className="mt-16 text-center">
            <p className="typo-meta text-flag-red">{error}</p>
            <button type="button" className="typo-btn mt-4 rounded-[10px] border border-border px-4 py-2" onClick={onSalir}>
              Usar otro código
            </button>
          </div>
        ) : (
          <p className="typo-meta mt-16 text-center">Cargando…</p>
        )}
      </Marco>
    )
  }

  const visibles = estado.clases.filter((clase) => clase.fase !== 'inscripcion')
  const grupos = estado.clasesEnPista
    .map((id) => visibles.find((item) => item.id === id))
    .filter((item): item is ClasePista => item != null && item.fase !== 'cerrada')
  const activa =
    grupos.find((item) => item.id === vista) ??
    grupos.find((item) => item.id === estado.claseActiva) ??
    grupos[0] ??
    visibles.find((item) => item.id === estado.claseActiva) ??
    null
  const enCurso = activa && activa.fase !== 'cerrada' ? activa : null
  const acta = actaId ? visibles.find((item) => item.id === actaId) ?? null : null

  return (
    <>
      <Marco>
        <header className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="typo-eyebrow">
              {etiquetaAcceso(estado.rol, estado.juezPuesto, estiloDe(estado))}
              {estado.nombre ? ` · ${formatNombre(estado.nombre)}` : ''}
            </p>
            <h1 className="typo-section mt-1 uppercase">{estado.competencia.nombre}</h1>
            <p className="typo-meta mt-1">
              {formatFechaEmision(estado.competencia.fecha)}
              {estado.competencia.lugar ? (
                <>
                  {' · '}
                  <span className="uppercase">{estado.competencia.lugar}</span>
                </>
              ) : null}
            </p>
          </div>
          <button type="button" className="typo-meta shrink-0 underline" onClick={onSalir}>
            Salir
          </button>
        </header>

        {estado.competencia.simulacion ? (
          <p className="typo-caption mt-3 rounded-[10px] border border-gold/60 px-3 py-2 text-center text-gold">
            SIMULACIÓN · Competencia de práctica, no es oficial
          </p>
        ) : null}
        {error ? <p className="typo-meta mt-3 text-flag-red">Sin conexión: {error}</p> : null}

        {estado.rol === 'mesa' ? (
          <div className="mt-6">
            <InterruptorPrepista estado={estado} codigo={codigo} hacer={hacer} />
          </div>
        ) : null}

        {estado.rol === 'mesa' ? (
          <div className="mt-6">
            <GranCampeonato estado={estado} codigo={codigo} hacer={hacer} otroGrupo={grupos.length > 0} />
          </div>
        ) : null}

        {visibles.length === 0 ? (
          <p className="typo-meta mt-8">La inscripción todavía no se ha cerrado. Esta pantalla se actualiza sola.</p>
        ) : (
          <>
            {grupos.length > 1 && activa ? (
              <SelectorGrupo grupos={grupos} actual={activa.id} onElegir={elegirVista} />
            ) : null}

            {activa ? (
              <div className="mt-4 rounded-[12px] border border-gold/60 bg-surface px-4 py-3">
                <p className="typo-label">
                  {activa.fase === 'cerrada'
                    ? 'Categoría finalizada'
                    : grupos.length > 1
                      ? `Trabajando en el grupo ${grupos.findIndex((g) => g.id === activa.id) + 1} de ${grupos.length}`
                      : 'En pista'}
                </p>
                <p className="typo-name mt-1 text-lg">{activa.categoria}</p>
                <p className="typo-meta mt-1">
                  {etiquetaFase(activa.fase)}
                  {activa.fase !== 'cerrada' ? ' · No se cambia de categoría hasta que la mesa técnica la finalice.' : ''}
                </p>
                <div className="mt-3">
                  <PasosFlujo clase={activa} />
                </div>
                <p className="typo-meta mt-2">{siguienteAccion({ ...activa, enPista: activa.fase !== 'cerrada' })}</p>
              </div>
            ) : null}

            {aviso ? <p className="typo-meta mt-3 text-flag-red">{aviso}</p> : null}

            {estado.rol === 'mesa' ? (
              <div className="mt-6 space-y-8">
                <AbrirPorEvento estado={estado} codigo={codigo} hacer={hacer} onAbierta={elegirVista} />
                {!enCurso ? (
                  <ElegirCategoria estado={estado} codigo={codigo} hacer={hacer} onAbierta={elegirVista} />
                ) : (
                  <AbrirOtroGrupo estado={estado} codigo={codigo} hacer={hacer} onAbierta={elegirVista} />
                )}
                {activa ? (
                  <Mesa
                    key={activa.id}
                    clase={activa}
                    estado={estado}
                    codigo={codigo}
                    hacer={hacer}
                    onActa={() => setActaId(activa.id)}
                  />
                ) : null}
                <Actas clases={visibles} onActa={setActaId} />
              </div>
            ) : (
              <>
                {enCurso ? (
                  <div className="mt-6">
                    {enCurso.modoCaptura === 'resultados' ? (
                      <AvisoResultados />
                    ) : (
                      <>
                        {estado.rol === 'prepista' ? (
                          <PrePista
                            key={enCurso.id}
                            clase={enCurso}
                            codigo={codigo}
                            hacer={hacer}
                            activa={estado.competencia.prepistaActiva === true}
                            fecha={estado.competencia.fecha}
                          />
                        ) : null}
                        {estado.rol === 'juez' ? (
                          <Juez key={enCurso.id} clase={enCurso} estado={estado} codigo={codigo} hacer={hacer} />
                        ) : null}
                      </>
                    )}
                  </div>
                ) : (
                  <p className="typo-meta mt-8">
                    {activa ? 'Esta categoría ya se finalizó. Gracias. ' : ''}
                    Esperando a que la mesa técnica saque la siguiente categoría a pista. Esta pantalla se actualiza sola.
                  </p>
                )}
                {estado.rol === 'prepista' ? (
                  <ProximasCategorias
                    clases={visibles.filter((c) => c.fase === 'prepista' && !grupos.some((g) => g.id === c.id))}
                    codigo={codigo}
                    hacer={hacer}
                  />
                ) : null}
              </>
            )}
          </>
        )}
      </Marco>
      {acta && estado.rol === 'mesa' ? createPortal(<Acta clase={acta} estado={estado} />, document.body) : null}
    </>
  )
}

type Hacer = (accion: () => Promise<void>) => Promise<void>

function computoDe(clase: ClasePista, puestos: number[]) {
  const lista = numerados(clase)
  const votos = clase.votos.map((v) => ({ juezPuesto: v.juezPuesto, lugar: v.lugar, ejemplarNumero: v.numero }))
  const ejemplares = lista.map((item) => ({
    numero: item.numero!,
    nombre: (esNinos(clase) ? item.montador : item.nombre) ?? '',
    escogido: item.escogido && !item.excusa,
  }))
  const computo = clase.esGranCampeonato
    ? hojaGranCampeonato(ejemplares, puestos, votos)
    : hojaDeComputo(ejemplares, puestos, votos, clase.primeroDesierto)
  return computo.sort(
    (a, b) => (a.puesto ?? 99) - (b.puesto ?? 99) || a.numero - b.numero,
  )
}

function numerados(clase: ClasePista): EjemplarPista[] {
  return clase.ejemplares.filter((item) => item.numero != null)
}

/** En pista: no faltó y no fue excusado. */
function enPista(item: EjemplarPista): boolean {
  return item.asistio !== false && !item.excusa
}

/** Jinetes y amazonas: se juzga al niño o la niña, no al caballo. */
function esNinos(clase: ClasePista): boolean {
  return esClaseEquitacion(clase.categoria)
}

function estiloDe(estado: EstadoPista): EstiloJueces {
  return estado.competencia.etiquetaJueces === 'letra' ? 'letra' : 'numero'
}

function nombreJuez(estado: EstadoPista, puesto: number): string {
  const nombre = estado.jueces.find((j) => j.puesto === puesto)?.nombre
  const etiqueta = `Juez ${etiquetaJuez(puesto, estiloDe(estado))}`
  return nombre ? `${etiqueta} · ${formatNombre(nombre)}` : etiqueta
}

function Boton({
  activo,
  onClick,
  children,
  disabled,
}: {
  activo: boolean
  onClick: () => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={[
        'typo-btn rounded-[10px] border px-3 py-2 disabled:opacity-40',
        activo ? 'border-gold bg-gold text-bg' : 'border-border text-ink',
      ].join(' ')}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Pre-pista
// ---------------------------------------------------------------------------

function AvisoCapturaManual() {
  return (
    <p className="typo-lead mt-6 rounded-[12px] border border-gold/40 bg-surface px-4 py-4">
      La mesa técnica está digitando esta categoría. Usted puede ver el paso, pero no modificarla.
    </p>
  )
}

function AvisoResultados() {
  return (
    <p className="typo-lead mt-6 rounded-[12px] border border-gold/40 bg-surface px-4 py-4">
      Esta categoría se está digitando después de la competencia. Los puestos no pueden modificarla.
    </p>
  )
}

function ListaSoloLectura({ clase, fecha }: { clase: ClasePista; fecha: string }) {
  const lista = numerados(clase)
  return (
    <ul className="mt-4 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
      {lista.map((item) => (
        <li key={item.id ?? item.numero} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
          <span className="flex items-start gap-3">
            <span className="w-10 shrink-0 text-center font-display text-xl font-semibold text-gold">{item.numero}</span>
            <DatosEjemplar item={item} fecha={fecha} ninos={esNinos(clase)} />
          </span>
          <span className="typo-caption">
            {etiquetaAsistencia(item, 'Sin marcar')}
          </span>
        </li>
      ))}
    </ul>
  )
}

function PrePista({
  clase,
  codigo,
  hacer,
  activa,
  fecha,
}: {
  clase: ClasePista
  codigo: string
  hacer: Hacer
  activa: boolean
  fecha: string
}) {
  const [excusando, setExcusando] = useState<string | null>(null)
  if (clase.modoCaptura === 'manual' && !activa) {
    return (
      <section>
        <p className="typo-lead mt-6 rounded-[12px] border border-gold/40 bg-surface px-4 py-4">
          La mesa técnica está digitando esta categoría. Usted puede ver la lista. Para confirmar caballos y poner
          números, la mesa técnica tiene que activar la pre-pista.
        </p>
        <ListaSoloLectura clase={clase} fecha={fecha} />
      </section>
    )
  }
  if (clase.prepistaCerrada) {
    return (
      <section>
        <p className="typo-lead mt-6 rounded-[12px] border border-gold/40 bg-surface px-4 py-4">
          La pre-pista de esta categoría ya se cerró. Si llega un ejemplar tarde, avise a la mesa técnica: solo ella
          puede reabrirla.
        </p>
        <ListaSoloLectura clase={clase} fecha={fecha} />
      </section>
    )
  }
  const abierta = clase.fase === 'prepista' || clase.fase === 'formato_a'
  const lista = numerados(clase)
  const presentes = lista.filter((item) => item.asistio === true).length
  return (
    <section>
      {clase.fase === 'prepista' ? <AsignarNumeros clase={clase} codigo={codigo} hacer={hacer} /> : null}
      <h2 className="typo-name mt-6 text-lg">Confirmar participantes</h2>
      <p className="typo-meta mt-1">
        {presentes} de {lista.length} participantes confirmados.
        {abierta ? '' : ` La clase está en ${etiquetaFase(clase.fase).toLowerCase()}; ya no se confirma.`}
      </p>
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
        {lista.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
            <div className="flex items-start gap-3">
              <span className="w-10 shrink-0 text-center font-display text-2xl font-semibold text-gold">{item.numero}</span>
              <div>
                <DatosEjemplar item={item} fecha={fecha} ninos={esNinos(clase)} />
                {item.asistio === true ? <span className="typo-caption block text-gold">Participante confirmado</span> : null}
                <CambiarMontador item={item} codigo={codigo} hacer={hacer} ninos={esNinos(clase)} disabled={!abierta} />
                <ExcusaGuardada item={item} codigo={codigo} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton
                activo={item.asistio === true}
                disabled={!abierta}
                onClick={() => void hacer(() => pistaAsistencia(codigo, item.id!, item.asistio === true ? null : true))}
              >
                Participante confirmado
              </Boton>
              <Boton
                activo={item.asistio === false && !item.excusaPrepista}
                disabled={!abierta}
                onClick={() =>
                  void hacer(() =>
                    pistaAsistencia(codigo, item.id!, item.asistio === false && !item.excusaPrepista ? null : false),
                  )
                }
              >
                No asistió
              </Boton>
              <Boton
                activo={item.asistio === false && Boolean(item.excusaPrepista)}
                disabled={!abierta}
                onClick={() => setExcusando(excusando === item.id ? null : (item.id ?? null))}
              >
                Excusado
              </Boton>
            </div>
            {excusando === item.id ? (
              <ExcusarPrepista item={item} codigo={codigo} hacer={hacer} onCerrar={() => setExcusando(null)} />
            ) : null}
          </li>
        ))}
      </ul>
      {abierta ? <BotonCerrarPrepista clase={clase} codigo={codigo} hacer={hacer} /> : null}
    </section>
  )
}

function tamanoLegible(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Excusar en pre-pista: nota del porqué y fotos o videos con la cámara o desde el celular. */
function ExcusarPrepista({
  item,
  codigo,
  hacer,
  onCerrar,
}: {
  item: EjemplarPista
  codigo: string
  hacer: Hacer
  onCerrar: () => void
}) {
  const [nota, setNota] = useState(item.excusaPrepista ?? '')
  const [archivos, setArchivos] = useState<File[]>([])
  const [aviso, setAviso] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState<number | null>(null)

  function agregar(lista: FileList | null) {
    if (!lista) return
    const nuevos = Array.from(lista)
    const grandes = nuevos.filter((f) => f.size > MAXIMO_ARCHIVO_EXCUSA)
    const validos = nuevos.filter((f) => f.size <= MAXIMO_ARCHIVO_EXCUSA)
    setAviso(
      grandes.length > 0
        ? `${grandes.map((f) => f.name || 'El video').join(', ')} pesa más de 50 MB. Grabe un video más corto (unos 30 segundos).`
        : null,
    )
    setArchivos((antes) => [...antes, ...validos].slice(0, 6))
  }

  const boton = 'typo-btn cursor-pointer rounded-[10px] border border-border px-3 py-2 text-sm'
  return (
    <div className="w-full rounded-[12px] border border-gold/60 bg-bg p-4">
      <p className="typo-name text-base">Excusar a {item.numero ?? ''} {formatNombre(item.nombre)}</p>
      <label className="typo-meta mt-3 block" htmlFor={`nota-${item.id}`}>
        ¿Por qué se excusa?
      </label>
      <textarea
        id={`nota-${item.id}`}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        rows={3}
        maxLength={1000}
        className="mt-1 w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-ink"
        placeholder="Ejemplo: cojea de la mano derecha"
      />
      <p className="typo-meta mt-3">Foto o video (opcional, hasta 6, máximo 50 MB cada uno):</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <label className={boton}>
          Tomar foto
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              agregar(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        <label className={boton}>
          Grabar video
          <input
            type="file"
            accept="video/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              agregar(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        <label className={boton}>
          Elegir del celular o tableta
          <input
            type="file"
            accept="image/*,video/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              agregar(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      {archivos.length > 0 ? (
        <ul className="typo-meta mt-2 space-y-1">
          {archivos.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2">
              <span>
                {f.type.startsWith('video/') ? 'Video' : 'Foto'} · {tamanoLegible(f.size)}
              </span>
              <button
                type="button"
                className="underline"
                disabled={subiendo !== null}
                onClick={() => setArchivos((antes) => antes.filter((_, k) => k !== i))}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {item.archivosPrepista ? (
        <p className="typo-caption mt-2">Ya tiene {item.archivosPrepista} archivo(s) guardado(s); los nuevos se suman.</p>
      ) : null}
      {aviso ? <p className="typo-meta mt-2 text-flag-red">{aviso}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={nota.trim().length < 3 || subiendo !== null}
          className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg disabled:opacity-50"
          onClick={() =>
            void hacer(async () => {
              setSubiendo(0)
              try {
                await pistaExcusarPrepista(codigo, item.id!, nota.trim(), archivos, setSubiendo)
                onCerrar()
              } finally {
                setSubiendo(null)
              }
            })
          }
        >
          {subiendo === null
            ? 'Guardar excusa'
            : archivos.length > 0
              ? `Subiendo ${Math.min(subiendo + 1, archivos.length)} de ${archivos.length}…`
              : 'Guardando…'}
        </button>
        <button
          type="button"
          disabled={subiendo !== null}
          className="typo-btn rounded-[10px] border border-border px-4 py-2"
          onClick={onCerrar}
        >
          Cancelar
        </button>
      </div>
      {nota.trim().length < 3 ? <p className="typo-caption mt-2">Escriba el motivo para poder guardar.</p> : null}
    </div>
  )
}

/** Cierra la pre-pista de la categoría: los que quedan sin marcar pasan a «No asistió». */
function BotonCerrarPrepista({ clase, codigo, hacer }: { clase: ClasePista; codigo: string; hacer: Hacer }) {
  const sinMarcar = numerados(clase).filter((item) => item.asistio == null).length
  return (
    <div className="mt-4 rounded-[12px] border border-border bg-surface p-4">
      <p className="typo-meta">
        Cuando termine de revisar a todos, cierre la pre-pista. Si llega un ejemplar tarde, ya no se podrá confirmar
        aquí; solo la mesa técnica puede reabrirla.
        {sinMarcar > 0 ? ` Hay ${sinMarcar} sin marcar: quedarán como «No asistió».` : ''}
      </p>
      <button
        type="button"
        className="typo-btn mt-3 rounded-[10px] bg-gold px-4 py-2 text-bg"
        onClick={() => {
          const aviso =
            sinMarcar > 0
              ? ` ${sinMarcar === 1 ? 'Uno sin marcar quedará' : `${sinMarcar} sin marcar quedarán`} como «No asistió».`
              : ''
          if (!window.confirm(`¿Cerrar la pre-pista de ${clase.categoria}?${aviso} Después solo la mesa técnica puede reabrirla.`)) return
          void hacer(async () => {
            await pistaCerrarPrepista(codigo, clase.id, true)
          })
        }}
      >
        Cerrar pre-pista
      </button>
    </div>
  )
}

/** Cambiar o corregir el montador (o el participante en jinetes y amazonas) de esta inscripción. */
function CambiarMontador({
  item,
  codigo,
  hacer,
  ninos,
  disabled,
}: {
  item: EjemplarPista
  codigo: string
  hacer: Hacer
  ninos: boolean
  disabled?: boolean
}) {
  const quien = ninos ? 'participante' : 'montador'
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const [sugerencias, setSugerencias] = useState<string[]>([])
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!abierto) return
    const buscado = texto.trim()
    if (buscado.length < 1 || elegido) {
      setSugerencias([])
      setBuscando(false)
      return
    }
    let vigente = true
    setBuscando(true)
    const espera = window.setTimeout(() => {
      void pistaBuscarMontadores(codigo, buscado).then((lista) => {
        if (!vigente) return
        setSugerencias(lista)
        setBuscando(false)
      })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(espera)
    }
  }, [abierto, texto, elegido, codigo])

  if (!abierto) {
    return (
      <button
        type="button"
        className="typo-meta mt-1 block underline disabled:opacity-50"
        disabled={disabled}
        onClick={() => {
          setTexto('')
          setElegido(null)
          setSugerencias([])
          setAbierto(true)
        }}
      >
        Cambiar {quien}
      </button>
    )
  }
  const escrito = texto.trim()
  const exacto = sugerencias.some((n) => n.toUpperCase() === escrito.toUpperCase())
  const aGuardar = elegido ?? escrito
  return (
    <div className="mt-2 w-full max-w-md rounded-[10px] border border-border bg-bg p-3">
      <p className="typo-meta">
        Ahora: {item.montador ? formatNombre(item.montador) : `sin ${quien}`}
      </p>
      <label className="typo-meta mt-2 block" htmlFor={`montador-${item.id}`}>
        Escriba el nombre y elíjalo de la lista, o agréguelo como nuevo
      </label>
      <input
        id={`montador-${item.id}`}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          setElegido(null)
        }}
        autoComplete="off"
        autoFocus
        placeholder="Nombre del montador"
        className="mt-1 w-full rounded-[10px] border border-border bg-surface px-3 py-2 uppercase text-ink"
      />
      {elegido ? (
        <p className="typo-caption mt-1 text-gold">Elegido: {formatNombre(elegido)}</p>
      ) : escrito ? (
        <ul className="mt-1 max-h-60 overflow-y-auto rounded-[10px] border border-border">
          {buscando && sugerencias.length === 0 ? <li className="typo-meta px-3 py-2">Buscando…</li> : null}
          {sugerencias.map((nombre) => (
            <li key={nombre}>
              <button
                type="button"
                className="typo-meta w-full px-3 py-2 text-left hover:bg-surface"
                onClick={() => {
                  setTexto(nombre)
                  setElegido(nombre)
                }}
              >
                {formatNombre(nombre)}
              </button>
            </li>
          ))}
          {!buscando && sugerencias.length === 0 ? (
            <li className="typo-meta px-3 py-2">No está en el registro de montadores.</li>
          ) : null}
          {!exacto ? (
            <li>
              <button
                type="button"
                className="typo-btn w-full px-3 py-2 text-left text-gold hover:bg-surface"
                onClick={() => setElegido(escrito.toUpperCase())}
              >
                + Agregar «{escrito.toUpperCase()}» como {quien} nuevo
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={guardando || !aGuardar}
          className="typo-btn rounded-[10px] bg-gold px-3 py-2 text-sm text-bg disabled:opacity-50"
          onClick={() =>
            void hacer(async () => {
              setGuardando(true)
              try {
                await pistaCambiarMontador(codigo, item.id!, aGuardar)
                setAbierto(false)
              } finally {
                setGuardando(false)
              }
            })
          }
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button type="button" className="typo-btn rounded-[10px] border border-border px-3 py-2 text-sm" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
      </div>
      <p className="typo-caption mt-1">
        Cambia solo esta inscripción. Uno nuevo queda solo con el nombre; su ficha se completa después desde el panel.
      </p>
    </div>
  )
}

/** Nota de la excusa de pre-pista y botón para ver sus fotos y videos. */
function ExcusaGuardada({ item, codigo }: { item: EjemplarPista; codigo: string }) {
  const [archivos, setArchivos] = useState<ArchivoExcusa[] | null>(null)
  const [borrando, setBorrando] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (item.asistio !== false || !item.excusaPrepista) return null
  const cuantos = item.archivosPrepista ?? 0
  return (
    <div className="mt-1">
      <span className="typo-caption block text-flag-red">Excusado en pre-pista: {item.excusaPrepista}</span>
      {cuantos > 0 ? (
        archivos ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {archivos.map((a) => (
              <div key={a.ruta} className="flex flex-col items-start gap-1">
                {a.tipo.startsWith('video/') ? (
                  <video src={a.url} controls playsInline className="max-h-64 max-w-full rounded-[10px]" />
                ) : (
                  <a href={a.url} target="_blank" rel="noreferrer">
                    <img src={a.url} alt="Foto de la excusa" className="max-h-64 max-w-full rounded-[10px]" />
                  </a>
                )}
                <button
                  type="button"
                  className="typo-meta text-flag-red underline"
                  disabled={borrando === a.ruta}
                  onClick={async () => {
                    const que = a.tipo.startsWith('video/') ? 'este video' : 'esta foto'
                    if (!window.confirm(`¿Borrar ${que}? No se puede recuperar.`)) return
                    setBorrando(a.ruta)
                    setError(null)
                    try {
                      await pistaBorrarArchivoPrepista(codigo, a.ruta)
                      setArchivos((antes) => (antes ?? []).filter((x) => x.ruta !== a.ruta))
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo borrar.')
                    } finally {
                      setBorrando(null)
                    }
                  }}
                >
                  {borrando === a.ruta ? 'Borrando…' : 'Borrar'}
                </button>
              </div>
            ))}
            <button type="button" className="typo-meta underline" onClick={() => setArchivos(null)}>
              Ocultar
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="typo-meta mt-1 underline"
            disabled={cargando}
            onClick={async () => {
              setCargando(true)
              setError(null)
              try {
                setArchivos(await pistaArchivosPrepista(codigo, item.id!))
              } catch (err) {
                setError(err instanceof Error ? err.message : 'No se pudieron cargar.')
              } finally {
                setCargando(false)
              }
            }}
          >
            {cargando ? 'Cargando…' : `Ver ${cuantos === 1 ? 'la foto o video' : `las ${cuantos} fotos o videos`}`}
          </button>
        )
      ) : null}
      {error ? <span className="typo-caption block text-flag-red">{error}</span> : null}
    </div>
  )
}

/** Mesa: interruptor que deja a la pre-pista confirmar y numerar mientras la mesa digita. */
function InterruptorPrepista({ estado, codigo, hacer }: { estado: EstadoPista; codigo: string; hacer: Hacer }) {
  const activa = estado.competencia.prepistaActiva === true
  const [guardando, setGuardando] = useState(false)
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="typo-name text-base">Pre-pista {activa ? 'activa' : 'apagada'}</p>
        <p className="typo-meta mt-1">
          {activa
            ? 'La pre-pista confirma los caballos que participan y les pone número en la categoría en pista. Usted también puede hacerlo.'
            : 'La pre-pista solo mira. Usted confirma los caballos y pone los números.'}
          {estado.competencia.hayPrepista === false ? ' No hay código de pre-pista: créelo en «Códigos de acceso».' : ''}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={activa}
        aria-label="Activar pre-pista"
        disabled={guardando}
        onClick={() =>
          void hacer(async () => {
            setGuardando(true)
            try {
              await pistaPrepistaActiva(codigo, !activa)
            } finally {
              setGuardando(false)
            }
          })
        }
        className={`relative h-8 w-14 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${
          activa ? 'border-gold bg-gold' : 'border-border bg-bg'
        }`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full transition-all ${activa ? 'left-7 bg-bg' : 'left-1 bg-ink/60'}`}
        />
      </button>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Juez
// ---------------------------------------------------------------------------

function FinalizarVotacion({
  clase,
  codigo,
  hacer,
  finalizado,
  titulo,
}: {
  clase: ClasePista
  codigo: string
  hacer: Hacer
  finalizado: boolean
  titulo: string
}) {
  if (finalizado) {
    return (
      <p className="typo-meta mt-6 rounded-[12px] border border-gold/60 bg-surface px-4 py-3 text-gold">
        {titulo} finalizado. Ya llegó a la mesa técnica. Si necesita corregir, pídale a la mesa que se lo reabra.
      </p>
    )
  }
  return (
    <button
      type="button"
      className="typo-btn mt-6 w-full rounded-[10px] bg-gold px-4 py-3 text-bg"
      onClick={() => {
        if (window.confirm(`¿Finalizar ${titulo.toLowerCase()}? Después no podrá cambiarlo.`)) {
          void hacer(() => pistaFinalizarVotacion(codigo, clase.id))
        }
      }}
    >
      Finalizar votación
    </button>
  )
}

/** El juez vota excusar; queda excusado cuando lo vota la mayoría de los jueces. */
function ExcusasJuez({
  clase,
  estado,
  codigo,
  hacer,
  bloqueado,
}: {
  clase: ClasePista
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  bloqueado: boolean
}) {
  const lista = numerados(clase).filter((item) => item.asistio !== false)
  const mios = new Map(clase.excusasVotos.map((v) => [v.numero, v.motivo]))
  const mayoria = mayoriaJueces(estado.jueces.length)
  return (
    <details className="mt-6 rounded-[12px] border border-border bg-surface p-4" open={mios.size > 0}>
      <summary className="typo-label cursor-pointer">Excusar un ejemplar</summary>
      <p className="typo-meta mt-2">
        Queda excusado si lo votan {mayoria} de {estado.jueces.length} jueces.
      </p>
      <ul className="mt-3 divide-y divide-border">
        {lista.map((item) => (
          <li key={item.numero} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span className="font-display text-2xl font-semibold text-gold">
              {item.numero}
              {item.excusa ? <span className="typo-caption ml-2 text-flag-red">Excusado · {etiquetaExcusa(item.excusa)}</span> : null}
            </span>
            <select
              aria-label={`Excusa del ${item.numero}`}
              value={mios.get(item.numero!) ?? ''}
              disabled={bloqueado}
              onChange={(e) => {
                const motivo = (e.target.value || null) as Excusa | null
                void hacer(() => pistaExcusaVoto(codigo, clase.id, item.numero!, motivo))
              }}
              className="rounded-[8px] border border-border bg-bg px-2 py-2 text-ink"
            >
              <option value="">No excusar</option>
              {EXCUSAS.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Juez({ clase, estado, codigo, hacer }: { clase: ClasePista; estado: EstadoPista; codigo: string; hacer: Hacer }) {
  const puesto = estado.juezPuesto ?? 0
  if (clase.modoCaptura === 'manual') return <AvisoCapturaManual />

  if (clase.fase === 'formato_a') {
    const finalizado = juezFinalizo(clase, puesto, 'formato_a')
    const marcados = new Set(clase.formatoA.map((m) => m.numero))
    const lleno = marcados.size >= MAXIMO_FORMATO_A
    const lista = numerados(clase).filter(enPista)
    return (
      <section>
        <h2 className="typo-name text-lg">Formato A</h2>
        <p className="typo-meta mt-1">
          Toque los números que quiere ver en el recorrido individual. Máximo {MAXIMO_FORMATO_A}.
        </p>
        <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6">
          {lista.map((item) => {
            const activo = marcados.has(item.numero!)
            return (
              <button
                key={item.numero}
                type="button"
                aria-pressed={activo}
                disabled={finalizado || (lleno && !activo)}
                onClick={() => void hacer(() => pistaFormatoA(codigo, clase.id, item.numero!, !activo))}
                className={[
                  'aspect-square rounded-[12px] border-2 font-display text-3xl font-semibold disabled:opacity-40',
                  activo ? 'border-gold bg-gold text-bg disabled:opacity-100' : 'border-border bg-surface text-ink',
                ].join(' ')}
              >
                {item.numero}
              </button>
            )
          })}
        </div>
        <p className="typo-meta mt-4">
          Marcados {marcados.size} de {MAXIMO_FORMATO_A}: {[...marcados].sort((a, b) => a - b).join(', ') || 'ninguno'}.
          {lleno && !finalizado ? ' Llegó al máximo; desmarque uno para cambiarlo.' : ''}
        </p>
        <ExcusasJuez clase={clase} estado={estado} codigo={codigo} hacer={hacer} bloqueado={finalizado} />
        <FinalizarVotacion clase={clase} codigo={codigo} hacer={hacer} finalizado={finalizado} titulo="Formato A" />
      </section>
    )
  }

  if (clase.fase === 'individual') {
    return (
      <section>
        <h2 className="typo-name text-lg">Recorrido individual</h2>
        <p className="typo-meta mt-1">
          Pasan: {numerados(clase).filter((item) => item.escogido && !item.excusa).map((item) => item.numero).join(' · ') || '—'}.
          La votación final se abre cuando la mesa técnica lo indique.
        </p>
        <ExcusasJuez clase={clase} estado={estado} codigo={codigo} hacer={hacer} bloqueado={false} />
      </section>
    )
  }

  if (clase.fase === 'votacion') {
    const finalizado = juezFinalizo(clase, puesto, 'votacion')
    const escogidos = numerados(clase).filter((item) => item.escogido && !item.excusa)
    const porLugar = new Map(clase.votos.map((v) => [v.lugar, v.numero]))
    const noContemplo = (lugar: string) => clase.votos.some((v) => v.lugar === lugar && v.numero == null)
    return (
      <section>
        <h2 className="typo-name text-lg">Votación final</h2>
        <p className="typo-meta mt-1">
          {clase.esGranCampeonato
            ? 'Elija el número para cada lugar. El 0 es el primero y el 1 el segundo. Un número no puede repetirse. Si no contempla ese lugar, pulse «No contempló».'
            : 'Elija el número para cada lugar. Un número no puede repetirse.'}
        </p>
        <div className="mt-4 space-y-4">
          {(clase.esGranCampeonato
            ? lugaresGranCampeonato(escogidos.length)
            : LUGARES_PUESTO.slice(0, Math.max(1, Math.min(LUGARES_PUESTO.length, escogidos.length)))
          ).map((lugar) => (
            <div key={lugar} className="rounded-[12px] border border-border bg-surface p-3">
              <p className="typo-label">{clase.esGranCampeonato ? etiquetaLugarGran(lugar as ReturnType<typeof lugaresGranCampeonato>[number]) : `${lugar}.º lugar`}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {escogidos.map((item) => {
                  const activo = porLugar.get(lugar) === item.numero
                  return (
                    <Boton
                      key={item.numero}
                      activo={activo}
                      disabled={finalizado}
                      onClick={() => void hacer(() => pistaVotar(codigo, clase.id, lugar, activo ? null : item.numero))}
                    >
                      <span className="px-1 font-display text-xl">{item.numero}</span>
                    </Boton>
                  )
                })}
                {clase.esGranCampeonato ? (
                  <Boton
                    activo={noContemplo(lugar)}
                    disabled={finalizado}
                    onClick={() => void hacer(() => pistaVotar(codigo, clase.id, lugar, null, false, null, !noContemplo(lugar)))}
                  >
                    <span className="px-1 text-sm">No contempló</span>
                  </Boton>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <ExcusasJuez clase={clase} estado={estado} codigo={codigo} hacer={hacer} bloqueado={finalizado} />
        <FinalizarVotacion clase={clase} codigo={codigo} hacer={hacer} finalizado={finalizado} titulo="Votación final" />
      </section>
    )
  }

  return <p className="typo-meta">La clase está en pre-pista. El formato A se abre cuando la mesa técnica lo indique.</p>
}

/** Orden por edad, igual que la base de datos: el más adulto primero; sin fecha, al final. */
function porEdad(a: EjemplarPista, b: EjemplarPista): number {
  if (a.nacimiento !== b.nacimiento) {
    if (!a.nacimiento) return 1
    if (!b.nacimiento) return -1
    return a.nacimiento < b.nacimiento ? -1 : 1
  }
  const na = a.nombre ?? ''
  const nb = b.nombre ?? ''
  if (na !== nb) return na < nb ? -1 : 1
  return (a.id ?? '') < (b.id ?? '') ? -1 : 1
}

/** "7, 12, 20-23" → [7, 12, 20, 21, 22, 23], ordenados y sin repetir. */
function leerNumeros(texto: string): number[] {
  const numeros = new Set<number>()
  for (const parte of texto.split(/[\s,;]+/)) {
    const rango = parte.match(/^(\d+)-(\d+)$/)
    if (rango) {
      const desde = Number(rango[1])
      const hasta = Number(rango[2])
      for (let n = Math.min(desde, hasta); n <= Math.max(desde, hasta) && numeros.size < 500; n++) numeros.add(n)
    } else if (/^\d+$/.test(parte)) {
      numeros.add(Number(parte))
    }
  }
  return [...numeros].filter((n) => n > 0).sort((a, b) => a - b)
}

/** Pre-pista: categorías ya cerradas que todavía no salen a pista, para prepararles los números. */
function ProximasCategorias({ clases, codigo, hacer }: { clases: ClasePista[]; codigo: string; hacer: Hacer }) {
  if (clases.length === 0) return null
  return (
    <section className="mt-10 border-t border-border pt-6">
      <h2 className="typo-name text-lg">Próximas categorías</h2>
      <p className="typo-meta mt-1">
        Ya cerradas, esperando pista. Puede asignarles números ahora; la mesa técnica los verá al sacarlas.
      </p>
      <ul className="mt-4 space-y-4">
        {clases.map((clase) => (
          <li key={clase.id} className="rounded-[12px] border border-border px-4 py-3">
            <p className="typo-name text-base">{clase.categoria}</p>
            <p className="typo-meta mt-1 mb-3">
              {[...clase.ejemplares]
                .sort((a, b) => (a.numero ?? 9999) - (b.numero ?? 9999))
                .map((item) => `${item.numero ?? '—'} ${formatNombre(item.nombre)}`)
                .join(' · ')}
            </p>
            <AsignarNumeros clase={clase} codigo={codigo} hacer={hacer} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function AsignarNumeros({ clase, codigo, hacer }: { clase: ClasePista; codigo: string; hacer: Hacer }) {
  const [abierto, setAbierto] = useState(false)
  const [porEdadAbierto, setPorEdadAbierto] = useState(false)
  useEffect(() => {
    setAbierto(false)
    setPorEdadAbierto(false)
  }, [clase.id])
  if (!abierto) {
    return (
      <button
        type="button"
        className="typo-btn mb-2 rounded-[10px] border border-border px-4 py-2"
        onClick={() => setAbierto(true)}
      >
        Cambiar números
      </button>
    )
  }
  return (
    <section className="mb-2 rounded-[12px] border border-gold/60 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="typo-name text-lg">Números de la pre-pista</h2>
        <button type="button" className="typo-meta underline" onClick={() => setAbierto(false)}>
          Cerrar
        </button>
      </div>
      {porEdadAbierto ? (
        <RepartirPorEdad clase={clase} codigo={codigo} hacer={hacer} onListo={() => setPorEdadAbierto(false)} />
      ) : (
        <>
          <p className="typo-meta mt-1">
            Escriba el número que le entregó a cada ejemplar y pulse «Poner». Si otro ya lo tenía, se intercambian.
            Solo se puede antes de que los jueces empiecen.
          </p>
          <ul className="mt-3 divide-y divide-border rounded-[10px] border border-border">
            {[...clase.ejemplares]
              .sort((a, b) => (a.numero ?? 99999) - (b.numero ?? 99999) || porEdad(a, b))
              .map((item) => (
                <NumeroEjemplar key={item.id} item={item} clase={clase} codigo={codigo} hacer={hacer} />
              ))}
          </ul>
          <button type="button" className="typo-meta mt-3 underline" onClick={() => setPorEdadAbierto(true)}>
            Repartir varios números por edad
          </button>
        </>
      )}
    </section>
  )
}

/** Una fila: el ejemplar y el número físico que le tocó. */
function NumeroEjemplar({ item, clase, codigo, hacer }: { item: EjemplarPista; clase: ClasePista; codigo: string; hacer: Hacer }) {
  const [texto, setTexto] = useState(item.numero != null ? String(item.numero) : '')
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    setTexto(item.numero != null ? String(item.numero) : '')
  }, [item.numero])
  const numero = /^\d{1,4}$/.test(texto.trim()) ? Number(texto.trim()) : null
  const cambia = numero != null && numero > 0 && numero !== item.numero
  const ocupado = cambia ? clase.ejemplares.find((otro) => otro.id !== item.id && otro.numero === numero) : undefined

  async function poner() {
    if (!cambia || numero == null || !item.id) return
    if (
      ocupado &&
      !window.confirm(
        `El ${numero} lo tiene ${formatNombre(ocupado.nombre)}. ` +
          (item.numero != null ? `¿Intercambiar? ${formatNombre(ocupado.nombre)} se queda con el ${item.numero}.` : `¿Quitárselo? Se queda sin número.`),
      )
    ) {
      return
    }
    setGuardando(true)
    await hacer(() => pistaNumeroEjemplar(codigo, clase.id, item.id!, numero))
    setGuardando(false)
  }

  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void poner()
        }}
      >
        <input
          aria-label={`Número de ${item.nombre ?? 'ejemplar'}`}
          inputMode="numeric"
          value={texto}
          onChange={(e) => setTexto(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="—"
          className="w-16 rounded-[10px] border border-border bg-bg px-2 py-2 text-center font-display text-xl font-semibold text-gold"
        />
        <button
          type="submit"
          disabled={!cambia || guardando}
          className="typo-btn rounded-[10px] bg-gold px-3 py-2 text-sm text-bg disabled:opacity-40"
        >
          {guardando ? '…' : 'Poner'}
        </button>
      </form>
      <span className="min-w-0">
        <span className="typo-name block text-sm">{esNinos(clase) ? nombreParticipante(item) : formatNombre(item.nombre)}</span>
        <span className="typo-meta block">
          {esNinos(clase) ? formatNombre(item.nombre) : item.montador ? formatNombre(item.montador) : 'Sin montador'}
          {ocupado ? ` · el ${numero} lo tiene ${formatNombre(ocupado.nombre)}` : ''}
        </span>
      </span>
    </li>
  )
}

/** Reparto por edad: se escriben los números disponibles y el menor va al más adulto. */
function RepartirPorEdad({ clase, codigo, hacer, onListo }: { clase: ClasePista; codigo: string; hacer: Hacer; onListo: () => void }) {
  const [texto, setTexto] = useState('')
  const ordenados = [...clase.ejemplares].sort(porEdad)
  const numeros = leerNumeros(texto)
  const faltan = ordenados.length - numeros.length
  return (
    <>
      <p className="typo-meta mt-1">
        Escriba los {ordenados.length} números disponibles, separados por coma (también vale un rango, por ejemplo 20-25).
        El número menor va al ejemplar más adulto. Solo se puede antes de que los jueces empiecen.
      </p>
      <input
        aria-label="Números disponibles"
        inputMode="numeric"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Ej.: 7, 12, 15"
        className="mt-3 w-full rounded-[10px] border border-border bg-bg px-3 py-3 text-ink"
      />
      <ul className="mt-3 divide-y divide-border rounded-[10px] border border-border">
        {ordenados.map((item, i) => (
          <li key={item.id} className="flex items-center gap-3 px-3 py-2">
            <span className="w-10 text-center font-display text-xl font-semibold text-gold">{numeros[i] ?? '—'}</span>
            <NombreEnPista item={item} ninos={esNinos(clase)} />
            <span className="typo-meta ml-auto">
              {item.nacimiento ? `nació ${item.nacimiento}` : 'sin fecha'}
              {item.numero != null && numeros[i] !== item.numero ? ` · antes ${item.numero}` : ''}
            </span>
          </li>
        ))}
      </ul>
      <p className="typo-meta mt-2">
        {faltan > 0 ? `Faltan ${faltan} números.` : faltan < 0 ? `Sobran ${-faltan} números.` : 'Listo para guardar.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={faltan !== 0}
          className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg disabled:opacity-50"
          onClick={() => {
            if (!window.confirm(`¿Guardar los números ${numeros.join(', ')}? La mesa técnica los verá enseguida.`)) return
            void hacer(async () => {
              await pistaAsignarNumeros(codigo, clase.id, numeros)
              setTexto('')
              onListo()
            })
          }}
        >
          Guardar números
        </button>
        <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-2" onClick={onListo}>
          Volver a uno por uno
        </button>
      </div>
    </>
  )
}
// ---------------------------------------------------------------------------
// Mesa técnica
// ---------------------------------------------------------------------------

function GranCampeonato({
  estado,
  codigo,
  hacer,
  otroGrupo,
}: {
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  otroGrupo: boolean
}) {
  const grandes = estado.clases.filter((clase) => clase.esGranCampeonato)
  return (
    <section className="rounded-[12px] border border-gold/40 bg-surface p-4">
      <h2 className="typo-name text-lg">Gran campeonato</h2>
      <p className="typo-meta mt-1">
        El 1.º y el 2.º de cada grupo de 49 meses en adelante entran solos cuando se cierra su categoría.
      </p>
      {grandes.length === 0 ? (
        <p className="typo-meta mt-3">Todavía no hay clasificados.</p>
      ) : (
        <div className="mt-4 space-y-4">
          {grandes.map((clase) => {
            const caballos = numerados(clase)
            return (
              <div key={clase.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="typo-name text-base">{clase.categoria}</p>
                    <p className="typo-meta mt-1">
                      {caballos.length} clasificados
                      {clase.fase === 'inscripcion' ? '' : ` · ${etiquetaFase(clase.fase)}`}
                    </p>
                  </div>
                  {clase.fase === 'inscripcion' ? (
                    <button
                      type="button"
                      disabled={caballos.length === 0}
                      className="typo-btn rounded-[10px] bg-gold px-4 py-3 text-bg disabled:opacity-50"
                      onClick={() => void hacer(() => pistaAbrirGran(codigo, clase.id, true, otroGrupo))}
                    >
                      Digitar
                    </button>
                  ) : null}
                </div>
                {clase.fase === 'inscripcion' ? (
                  <p className="typo-caption mt-2">La mesa digita el recorrido y la votación de cada juez.</p>
                ) : null}
                <ul className="mt-2 space-y-1">
                  {caballos.map((item) => (
                    <li key={item.id ?? item.numero} className="typo-meta">
                      <span className="font-semibold text-gold">{item.numero}</span> {formatNombre(item.nombre)}
                      {item.origen ? ` · ${item.origenPuesto}.º de ${item.origen}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function ElegirCategoria({
  estado,
  codigo,
  hacer,
  onAbierta,
  otroGrupo = false,
  onCancelar,
}: {
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  onAbierta: (id: string) => void
  otroGrupo?: boolean
  onCancelar?: () => void
}) {
  const pendientes = estado.clases.filter(
    (clase) =>
      clase.fase !== 'cerrada' &&
      !estado.clasesEnPista.includes(clase.id) &&
      (clase.esGranCampeonato ? numerados(clase).length > 0 : clase.fase !== 'inscripcion'),
  )
  const [elegida, setElegida] = useState('')
  const [preguntar, setPreguntar] = useState(false)
  const valor = pendientes.some((c) => c.id === elegida) ? elegida : (pendientes[0]?.id ?? '')
  const claseElegida = pendientes.find((c) => c.id === valor)
  if (pendientes.length === 0) {
    return (
      <p className="typo-meta">
        {otroGrupo ? 'No quedan otras categorías numeradas para abrir.' : 'No quedan categorías por juzgar.'}
      </p>
    )
  }
  return (
    <section className="rounded-[12px] border border-border bg-surface p-4">
      <h2 className="typo-name text-lg">{otroGrupo ? 'Abrir otro grupo en pista' : 'Sacar la siguiente categoría a pista'}</h2>
      <p className="typo-meta mt-1">
        {otroGrupo
          ? 'El grupo que ya está en pista sigue abierto. Mesa, jueces y pre-pista verán los dos grupos arriba y tocan el que están trabajando. Los votos de cada grupo se guardan aparte.'
          : 'Cuando la elija, nadie podrá cambiarla hasta que usted la finalice. Jueces y pre-pista la verán en su pantalla.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <select
          aria-label="Categoría"
          value={valor}
          onChange={(e) => {
            setElegida(e.target.value)
            setPreguntar(false)
          }}
          className="min-w-0 flex-1 rounded-[10px] border border-border bg-bg px-3 py-3 text-ink"
        >
          {pendientes.map((clase) => (
            <option key={clase.id} value={clase.id}>
              {clase.categoria}
              {clase.esGranCampeonato ? ' · campeonato' : ''}
              {clase.modoCaptura === 'manual' ? ' · digitación de la mesa' : ''} · {numerados(clase).length}{' '}
              {clase.esGranCampeonato ? 'clasificados' : 'ejemplares'}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!valor || preguntar}
          className="typo-btn rounded-[10px] bg-gold px-4 py-3 text-bg disabled:opacity-50"
          onClick={() => setPreguntar(true)}
        >
          {otroGrupo ? 'Abrir este grupo' : 'Sacar a pista'}
        </button>
        {onCancelar ? (
          <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-3" onClick={onCancelar}>
            Cerrar
          </button>
        ) : null}
      </div>
      {preguntar && claseElegida?.esGranCampeonato ? (
        <div role="alertdialog" className="mt-4 rounded-[12px] border border-gold bg-bg p-4">
          <p className="typo-name text-base">¿Abrir {claseElegida.categoria} en pista?</p>
          <p className="typo-meta mt-1">
            El campeonato no lleva pre-pista ni Formato A: los {numerados(claseElegida).length} clasificados pasan directo al
            recorrido individual.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg"
              onClick={() =>
                void hacer(async () => {
                  if (claseElegida.fase === 'inscripcion') {
                    await pistaAbrirGran(codigo, claseElegida.id, true, otroGrupo)
                  } else {
                    await pistaElegirClase(codigo, claseElegida.id, true, otroGrupo)
                  }
                  setPreguntar(false)
                  onAbierta(claseElegida.id)
                  onCancelar?.()
                })
              }
            >
              Abrir el campeonato
            </button>
            <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-2" onClick={() => setPreguntar(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : preguntar && claseElegida ? (
        <div role="alertdialog" className="mt-4 rounded-[12px] border border-gold bg-bg p-4">
          <p className="typo-name text-base">¿{claseElegida.categoria} lleva Formato A?</p>
          <p className="typo-meta mt-1">
            Sin Formato A, todos los ejemplares confirmados en pre-pista pasan directo al recorrido individual. Si se
            equivoca, lo puede cambiar después mientras no haya votos.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg"
              onClick={() =>
                void hacer(async () => {
                  await pistaElegirClase(codigo, claseElegida.id, true, otroGrupo)
                  await pistaLlevaFormatoA(codigo, claseElegida.id, true, true)
                  setPreguntar(false)
                  onAbierta(claseElegida.id)
                  onCancelar?.()
                })
              }
            >
              Sí, lleva Formato A
            </button>
            <button
              type="button"
              className="typo-btn rounded-[10px] border border-gold px-4 py-2 text-gold"
              onClick={() =>
                void hacer(async () => {
                  await pistaElegirClase(codigo, claseElegida.id, true, otroGrupo)
                  await pistaLlevaFormatoA(codigo, claseElegida.id, false, true)
                  setPreguntar(false)
                  onAbierta(claseElegida.id)
                  onCancelar?.()
                })
              }
            >
              No, sin Formato A
            </button>
            <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-2" onClick={() => setPreguntar(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

/** Botones para cambiar de grupo cuando hay dos o más en pista, juntos por evento. */
function SelectorGrupo({
  grupos,
  actual,
  onElegir,
}: {
  grupos: ClasePista[]
  actual: string
  onElegir: (id: string) => void
}) {
  const eventos = agruparPorEvento(grupos)
  return (
    <section className="mt-4 rounded-[12px] border border-gold bg-bg p-3">
      <p className="typo-label">Hay {grupos.length} grupos en pista. Toque el grupo que está trabajando.</p>
      <div className="mt-2 space-y-3">
        {eventos.map(([evento, clases]) => (
          <div key={evento}>
            {eventos.length > 1 ? <p className="typo-caption text-ink/70">{evento}</p> : null}
            <div className="mt-1 flex flex-wrap gap-2">
              {clases.map((grupo) => {
                const elegido = grupo.id === actual
                return (
                  <button
                    key={grupo.id}
                    type="button"
                    aria-pressed={elegido}
                    onClick={() => onElegir(grupo.id)}
                    className={`min-w-[9rem] flex-1 rounded-[10px] border px-3 py-2 text-left ${
                      elegido ? 'border-gold bg-gold text-bg' : 'border-border bg-surface text-ink'
                    }`}
                  >
                    <span className="typo-btn block">{grupo.categoria}</span>
                    <span className="typo-caption mt-0.5 block">{etiquetaFase(grupo.fase)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Evento al que pertenece una categoría, para abrir y mostrar los grupos juntos. */
function eventoDe(categoria: string): string {
  const t = categoria.toLowerCase()
  const jinete = /jinete/.test(t)
  const amazona = /amazona/.test(t)
  if (jinete && amazona) return 'Jinetes y amazonas'
  if (amazona) return 'Amazonas'
  if (jinete) return 'Jinetes'
  const modalidad = modalidadDeClase(categoria, null)
  return modalidad ? etiquetaModalidad(modalidad) : 'Otras'
}

function agruparPorEvento(clases: ClasePista[]): Array<[string, ClasePista[]]> {
  const mapa = new Map<string, ClasePista[]>()
  for (const clase of clases) {
    const evento = eventoDe(clase.categoria)
    mapa.set(evento, [...(mapa.get(evento) ?? []), clase])
  }
  return [...mapa.entries()]
}

/** La mesa abre de una vez todas las categorías numeradas de un evento. */
function AbrirPorEvento({
  estado,
  codigo,
  hacer,
  onAbierta,
}: {
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  onAbierta: (id: string) => void
}) {
  const [elegido, setElegido] = useState<string | null>(null)
  const sinGran = estado.clases.filter((c) => !c.esGranCampeonato && c.fase !== 'cerrada')
  const porAbrir = agruparPorEvento(
    sinGran.filter((c) => c.fase !== 'inscripcion' && !estado.clasesEnPista.includes(c.id)),
  )
  const enInscripcion = new Map(agruparPorEvento(sinGran.filter((c) => c.fase === 'inscripcion')))
  if (porAbrir.length === 0) return null
  const clasesElegidas = porAbrir.find(([evento]) => evento === elegido)?.[1] ?? []

  const abrir = (formatoA: boolean) =>
    void hacer(async () => {
      for (const clase of clasesElegidas) {
        await pistaElegirClase(codigo, clase.id, true, true)
        await pistaLlevaFormatoA(codigo, clase.id, formatoA, true)
      }
      if (clasesElegidas[0]) onAbierta(clasesElegidas[0].id)
      setElegido(null)
    })

  return (
    <section className="rounded-[12px] border border-border bg-surface p-4">
      <h2 className="typo-name text-lg">Abrir un evento completo</h2>
      <p className="typo-meta mt-1">
        Abre a la vez todas las categorías numeradas del evento. Los grupos que ya están en pista siguen abiertos, y cada
        grupo guarda sus votos aparte.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {porAbrir.map(([evento, clases]) => (
          <button
            key={evento}
            type="button"
            disabled={elegido !== null}
            className="typo-btn rounded-[10px] border border-gold px-4 py-3 text-gold disabled:opacity-50"
            onClick={() => setElegido(evento)}
          >
            {evento} ({clases.length})
          </button>
        ))}
      </div>
      {[...enInscripcion.entries()].length > 0 ? (
        <p className="typo-caption mt-2 text-ink/70">
          Todavía en inscripción, sin números:{' '}
          {[...enInscripcion.entries()].map(([evento, clases]) => `${evento} ${clases.length}`).join(' · ')}. Se
          abren cuando se cierren y numeren.
        </p>
      ) : null}
      {elegido && clasesElegidas.length > 0 ? (
        <div role="alertdialog" className="mt-4 rounded-[12px] border border-gold bg-bg p-4">
          <p className="typo-name text-base">
            ¿Abrir {clasesElegidas.length} {clasesElegidas.length === 1 ? 'categoría' : 'categorías'} de {elegido}?
          </p>
          <ul className="typo-meta mt-2 list-disc pl-5">
            {clasesElegidas.map((clase) => (
              <li key={clase.id}>
                {clase.categoria} · {numerados(clase).length} ejemplares
              </li>
            ))}
          </ul>
          <p className="typo-meta mt-2">
            ¿Llevan Formato A? Se aplica a todas. Lo puede cambiar en cada una después mientras no haya votos.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg" onClick={() => abrir(true)}>
              Abrir, con Formato A
            </button>
            <button
              type="button"
              className="typo-btn rounded-[10px] border border-gold px-4 py-2 text-gold"
              onClick={() => abrir(false)}
            >
              Abrir, sin Formato A
            </button>
            <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-2" onClick={() => setElegido(null)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

/** La mesa abre otro grupo sin finalizar el que está en pista. */
function AbrirOtroGrupo({
  estado,
  codigo,
  hacer,
  onAbierta,
}: {
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  onAbierta: (id: string) => void
}) {
  const [abierto, setAbierto] = useState(false)
  if (!abierto) {
    return (
      <button
        type="button"
        className="typo-btn w-full rounded-[10px] border border-gold px-4 py-3 text-gold"
        onClick={() => setAbierto(true)}
      >
        + Abrir otro grupo en pista
      </button>
    )
  }
  return (
    <ElegirCategoria
      estado={estado}
      codigo={codigo}
      hacer={hacer}
      otroGrupo
      onAbierta={onAbierta}
      onCancelar={() => setAbierto(false)}
    />
  )
}

function Actas({ clases, onActa }: { clases: ClasePista[]; onActa: (id: string) => void }) {
  const cerradas = clases.filter((clase) => clase.fase === 'cerrada')
  if (cerradas.length === 0) return null
  return (
    <section>
      <h2 className="typo-name text-lg">Actas de categorías finalizadas</h2>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
        {cerradas.map((clase) => (
          <li key={clase.id} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
            <span className="text-sm">{clase.categoria}</span>
            <button type="button" className="typo-meta underline" onClick={() => onActa(clase.id)}>
              Imprimir acta (PDF)
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Todos los datos del ejemplar, como en el «Formulario Dirección de Eventos». */
function DatosEjemplar({ item, fecha, ninos = false }: { item: EjemplarPista; fecha: string; ninos?: boolean }) {
  const sexo = item.sexo === 'H' ? 'Hembra' : item.sexo === 'M' ? 'Macho' : null
  const linea = (partes: (string | null | undefined)[]) => partes.filter((p) => p && p.trim()).join(' · ')
  const fila = (etiqueta: string, valor: string | null | undefined) =>
    valor && valor.trim() ? (
      <span className="block">
        <span className="text-muted">{etiqueta}:</span> {valor}
      </span>
    ) : null
  // Edad en meses el día de la competencia, la misma cuenta que usan las categorías.
  const meses = mesesCumplidos(item.nacimiento, fecha)
  const nacimiento = linea([
    sexo,
    item.nacimiento ? `nació ${formatFechaEmision(item.nacimiento)}` : null,
    meses != null ? `${meses} meses` : null,
  ])
  // Jinetes y amazonas: el participante va primero y en grande; el caballo pasa a ser un dato más.
  return (
    <div className="min-w-[16rem]">
      <span className="typo-name block text-sm">{ninos ? nombreParticipante(item) : formatNombre(item.nombre)}</span>
      <span className="typo-meta block">
        {ninos ? fila('Caballo', formatNombre(item.nombre)) : null}
        {nacimiento ? <span className="block">{nacimiento}</span> : null}
        {fila('Padre', item.padre ? formatNombre(item.padre) : null)}
        {fila('Madre', item.madre ? formatNombre(item.madre) : null)}
        {fila('Abuelo materno', item.abueloMaterno ? formatNombre(item.abueloMaterno) : null)}
        {fila('Criador', item.criador ? formatNombre(item.criador) : null)}
        {fila('Propietario', item.propietario ? formatNombre(item.propietario) : null)}
        {ninos ? null : fila('Montador', item.montador ? formatNombre(item.montador) : 'Sin montador')}
      </span>
    </div>
  )
}

function Mesa({
  clase,
  estado,
  codigo,
  hacer,
  onActa,
}: {
  clase: ClasePista
  estado: EstadoPista
  codigo: string
  hacer: Hacer
  onActa: () => void
}) {
  const lista = numerados(clase)
  const puestos = estado.jueces.map((j) => j.puesto)
  const fases = FASES.filter((f) => {
    if (f.value === 'inscripcion') return false
    if (clase.esGranCampeonato) return f.value === 'individual' || f.value === 'votacion' || f.value === 'cerrada'
    return clase.conFormatoA || f.value !== 'formato_a'
  })
  const [verTodos, setVerTodos] = useState(false)
  useEffect(() => setVerTodos(false), [clase.id])
  // Cuando todos los jueces terminaron el Formato A (o ya pasó), la mesa ve solo a los elegidos.
  const formatoAListo =
    clase.fase === 'formato_a' && puestos.length > 0 && puestos.every((p) => juezFinalizo(clase, p, 'formato_a'))
  const despuesDeFormatoA = clase.fase === 'individual' || clase.fase === 'votacion' || clase.fase === 'cerrada'
  const elegido = (item: EjemplarPista) =>
    despuesDeFormatoA ? item.escogido : item.escogido || clase.formatoA.some((m) => m.numero === item.numero)
  const filtrar = formatoAListo || despuesDeFormatoA
  const visibles = filtrar && !verTodos ? lista.filter(elegido) : lista
  const ocultos = lista.length - lista.filter(elegido).length
  const sinVotos = clase.votos.length === 0 && clase.fase !== 'votacion' && clase.fase !== 'cerrada'
  const puedeHabilitar = !clase.conFormatoA && sinVotos
  const puedeQuitar =
    clase.conFormatoA && sinVotos && clase.formatoA.length === 0 && (clase.fase === 'prepista' || clase.fase === 'formato_a')
  const [bloqueo, setBloqueo] = useState<{ fase: Fase; faltan: string[] } | null>(null)
  useEffect(() => setBloqueo(null), [clase.id, clase.fase])
  const escogen = clase.fase === 'formato_a' || clase.fase === 'individual'
  const pasan = lista.filter((item) => item.escogido && !item.excusa).map((item) => item.numero)
  const cerrada = clase.fase === 'cerrada'
  const computo = computoDe(clase, puestos)

  function abrir(destino: Fase) {
    const faltan = faltantesParaFase(clase, puestos, destino, estiloDe(estado))
    if (faltan.length > 0) {
      setBloqueo({ fase: destino, faltan })
      return false
    }
    setBloqueo(null)
    return true
  }

  // Reglamento: para seguir en competencia basta con que un juez lo marque en su formato A.
  function pasarMarcados() {
    void hacer(async () => {
      for (const item of lista) {
        if (!item.id) continue
        const marcado = clase.formatoA.some((m) => m.numero === item.numero)
        const debe = marcado && enPista(item)
        if (debe !== item.escogido) await pistaEscoger(codigo, item.id, debe, digita)
      }
    })
  }

  const faseJuez: 'formato_a' | 'votacion' | null =
    clase.fase === 'formato_a' ? 'formato_a' : clase.fase === 'votacion' ? 'votacion' : null
  const digita = clase.modoCaptura !== 'en_vivo'
  // En la votación final, las libretas de los jueces suben arriba y la pantalla va a ellas.
  const enVotacion = clase.fase === 'votacion'
  const votosRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (enVotacion) votosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [enVotacion])
  const bloqueVotos = (
    <div ref={votosRef} className="scroll-mt-4 space-y-4">
      <TablaVotos
        clase={clase}
        estado={estado}
        onVotar={
          enVotacion
            ? (puesto, lugar, numero, noContemplo) =>
                pistaVotar(codigo, clase.id, lugar, numero, true, puesto, noContemplo)
            : undefined
        }
        hacer={hacer}
      />
      {enVotacion || clase.fase === 'formato_a' ? (
        <MesaLibretas clase={clase} estado={estado} codigo={codigo} hacer={hacer} />
      ) : null}
    </div>
  )

  if (clase.modoCaptura === 'resultados') return <AvisoResultados />

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="typo-label">{clase.esGranCampeonato ? 'Gran campeonato' : 'Fase de la categoría'}</p>
          <p className="typo-caption">
            {clase.esGranCampeonato ? 'Recorrido individual y votación' : clase.conFormatoA ? 'Con Formato A' : 'Sin Formato A: pasan todos los confirmados'}
            {!clase.esGranCampeonato && puedeHabilitar ? (
              <button
                type="button"
                className="ml-3 underline"
                onClick={() => {
                  const texto =
                    clase.fase === 'individual'
                      ? '¿Habilitar Formato A? La categoría vuelve al Formato A y los jueces escogen quién pasa.'
                      : '¿Habilitar Formato A en esta categoría?'
                  if (window.confirm(texto)) void hacer(() => pistaLlevaFormatoA(codigo, clase.id, true, digita))
                }}
              >
                Habilitar Formato A
              </button>
            ) : null}
            {!clase.esGranCampeonato && puedeQuitar ? (
              <button
                type="button"
                className="ml-3 underline"
                onClick={() => {
                  if (window.confirm('¿Quitar el Formato A? Pasarán todos los confirmados en pre-pista.')) {
                    void hacer(() => pistaLlevaFormatoA(codigo, clase.id, false, digita))
                  }
                }}
              >
                Quitar Formato A
              </button>
            ) : null}
          </p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <ol className="flex items-start">
            {fases.map((fase, indice) => {
              const orden = fases.findIndex((item) => item.value === clase.fase)
              const hecho = indice < orden
              const activo = fase.value === clase.fase
              return (
                <li key={fase.value} className="flex min-w-0 flex-1 flex-col items-center">
                  <div className="flex w-full items-center">
                    <span className={['h-px flex-1', indice === 0 ? 'bg-transparent' : hecho || activo ? 'bg-gold' : 'bg-border'].join(' ')} />
                    <button
                      type="button"
                      aria-current={activo ? 'step' : undefined}
                      aria-label={fase.label}
                      onClick={() => {
                        if (fase.value === clase.fase) {
                          setBloqueo(null)
                          return
                        }
                        if (fase.value === 'cerrada') {
                          const desierta = !clase.esGranCampeonato && sinEjemplaresEnCompetencia(clase.ejemplares)
                          const texto = desierta
                            ? `¿Cerrar ${clase.categoria} como desierta? No queda ningún caballo en competencia y no pasa al gran campeonato.`
                            : `¿Finalizar ${clase.categoria}?${avisoSinVoto(clase, puestos, estiloDe(estado))}`
                          if (!window.confirm(texto)) return
                        }
                        if (abrir(fase.value)) void hacer(() => pistaFase(codigo, clase.id, fase.value, digita))
                      }}
                      className={[
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                        activo ? 'border-gold bg-gold text-bg' : hecho ? 'border-gold text-gold' : 'border-border text-muted',
                      ].join(' ')}
                    >
                      {hecho ? '✓' : indice + 1}
                    </button>
                    <span className={['h-px flex-1', indice === fases.length - 1 ? 'bg-transparent' : indice < orden ? 'bg-gold' : 'bg-border'].join(' ')} />
                  </div>
                  <span className={['typo-caption mt-2 px-1 text-center', activo ? 'text-gold' : 'text-muted'].join(' ')}>
                    {fase.label}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
        {bloqueo ? (
          <div role="alert" className="mt-4 rounded-[12px] border border-gold/60 bg-surface p-4">
            <p className="typo-label">Para abrir {etiquetaFase(bloqueo.fase)} falta</p>
            <ul className="typo-meta mt-2 list-disc space-y-1 pl-5">
              {bloqueo.faltan.map((texto, indice) => (
                <li key={`${indice}-${texto}`}>{texto}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {clase.fase === 'votacion' ? (
            <button
              type="button"
              className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg"
              onClick={() => {
                const desierta = !clase.esGranCampeonato && sinEjemplaresEnCompetencia(clase.ejemplares)
                const texto = desierta
                  ? `¿Cerrar ${clase.categoria} como desierta? No queda ningún caballo en competencia y no pasa al gran campeonato.`
                  : `¿Finalizar ${clase.categoria}? Después podrá sacar la siguiente a pista.${avisoSinVoto(clase, puestos, estiloDe(estado))}`
                if (!window.confirm(texto)) return
                if (abrir('cerrada')) void hacer(() => pistaFase(codigo, clase.id, 'cerrada', digita))
              }}
            >
              Finalizar categoría
            </button>
          ) : null}
          {cerrada ? (
            <button type="button" className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg" onClick={onActa}>
              Imprimir acta (PDF)
            </button>
          ) : null}
        </div>
        {clase.esGranCampeonato ? null : (
          <div className="mt-4">
            <PrimerLugarDesierto clase={clase} codigo={codigo} manual={digita} hacer={hacer} />
          </div>
        )}
        {cerrada ? (
          <p className="typo-meta mt-2">
            Imprima el acta para que la firmen los jueces y la mesa técnica. En la ventana de impresión puede elegir
            «Guardar como PDF».
          </p>
        ) : null}
      </section>

      {clase.esGranCampeonato && clase.ejemplares.some((e) => e.agregadoTarde && e.numero != null) ? (
        <section className="rounded-[12px] border border-flag-red/60 bg-surface p-4">
          <p className="typo-label text-flag-red">Entraron clasificados después de empezar la votación</p>
          <ul className="typo-meta mt-2 space-y-1">
            {clase.ejemplares
              .filter((e) => e.agregadoTarde && e.numero != null)
              .map((e) => (
                <li key={e.id ?? e.numero}>
                  <span className="font-semibold text-gold">{e.numero}</span> {formatNombre(e.nombre ?? '')}
                  {e.origen ? ` · ${e.origenPuesto}.º de ${e.origen}` : ''}
                </li>
              ))}
          </ul>
          <p className="typo-caption mt-2">
            Los jueces que ya votaron tienen que incluirlos. Si alguno ya finalizó su libreta, pulse «Reabrir» en ese juez.
          </p>
        </section>
      ) : null}

      <section className="rounded-[12px] border border-gold/60 bg-surface p-4">
        <p className="typo-label">{clase.esGranCampeonato ? 'Clasificados' : 'Para el narrador · pasan al recorrido individual'}</p>
        <p className="mt-2 font-display text-2xl font-semibold uppercase text-ink">{clase.categoria}</p>
        <p className="mt-1 font-display text-3xl font-semibold text-gold">
          {pasan.length > 0 ? pasan.join(' · ') : <span className="typo-meta">Todavía no hay números que pasen.</span>}
        </p>
        {escogen && !clase.esGranCampeonato ? (
          <button type="button" className="typo-meta mt-3 underline" onClick={pasarMarcados}>
            Pasar a todos los que marcó algún juez en el formato A
          </button>
        ) : null}
      </section>

      {enVotacion ? bloqueVotos : null}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="typo-name text-lg">
            {filtrar && !verTodos ? (despuesDeFormatoA ? 'Ejemplares que pasaron' : 'Ejemplares elegidos en el Formato A') : 'Ejemplares'}
          </h2>
          {filtrar && ocultos > 0 ? (
            <button type="button" className="typo-meta underline" onClick={() => setVerTodos(!verTodos)}>
              {verTodos ? 'Ver solo los elegidos' : `Ver también los ${ocultos} no elegidos`}
            </button>
          ) : null}
        </div>
        <div className="mt-3 overflow-x-auto rounded-[12px] border border-border">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="typo-caption">
              <tr className="border-b border-border">
                <th className="px-3 py-2">No.</th>
                <th className="px-3 py-2">{esNinos(clase) ? 'Participante' : 'Caballo'}</th>
                <th className="px-3 py-2">Pre-pista</th>
                <th className="px-3 py-2">Formato A</th>
                <th className="px-3 py-2">Pasa</th>
                <th className="px-3 py-2">Excusa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibles.map((item) => {
                const jueces = clase.formatoA.filter((m) => m.numero === item.numero).map((m) => m.juezPuesto)
                const excusas = clase.excusasVotos.filter((v) => v.numero === item.numero)
                return (
                  <tr key={item.id} className={item.asistio === false || item.excusa ? 'opacity-50' : ''}>
                    <td className="px-3 py-2 font-display text-xl font-semibold text-gold">{item.numero}</td>
                    <td className="px-3 py-2">
                      <DatosEjemplar item={item} fecha={estado.competencia.fecha} ninos={esNinos(clase)} />
                    </td>
                    <td className="px-3 py-2">
                      {etiquetaAsistencia(item)}
                      <ExcusaGuardada item={item} codigo={codigo} />
                    </td>
                    <td className="px-3 py-2">
                      {jueces.length > 0 ? (
                        <>
                          <strong>
                            {jueces.length}/{puestos.length}
                          </strong>
                          <span className="typo-meta block">{jueces
                            .sort((a, b) => a - b)
                            .map((p) => `J${etiquetaJuez(p, estiloDe(estado))}`)
                            .join(', ')}</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Pasa el ${item.numero}`}
                        checked={item.escogido}
                        disabled={!escogen || !enPista(item)}
                        onChange={(e) => void hacer(() => pistaEscoger(codigo, item.id!, e.target.checked, digita))}
                      />
                    </td>
                    <td className="px-3 py-2">
                      {item.excusa ? <strong className="text-flag-red">{etiquetaExcusa(item.excusa)}</strong> : null}
                      {excusas.length > 0 ? (
                        <span className="typo-meta block">
                          {excusas.length}/{puestos.length} votos:{' '}
                          {excusas.map((v) => `J${etiquetaJuez(v.juezPuesto, estiloDe(estado))} ${etiquetaExcusa(v.motivo).toLowerCase()}`).join(', ')}
                        </span>
                      ) : item.excusa ? null : (
                        '—'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="typo-meta mt-2">
          {digita
            ? `Anote la excusa de cada juez. Queda excusado con ${mayoriaJueces(puestos.length)} de ${puestos.length} votos.`
            : `Las excusas las votan los jueces desde su pantalla. Queda excusado con ${mayoriaJueces(puestos.length)} de ${puestos.length} votos.`}
        </p>
      </section>

      {clase.fase === 'prepista' ? <MesaAsistencia clase={clase} codigo={codigo} hacer={hacer} /> : null}
      {clase.fase === 'prepista' ? <AsignarNumeros clase={clase} codigo={codigo} hacer={hacer} /> : null}
      {clase.fase === 'formato_a' ? <MesaFormatoA clase={clase} estado={estado} codigo={codigo} hacer={hacer} /> : null}
      {clase.fase === 'formato_a' || clase.fase === 'individual' || clase.fase === 'votacion' ? (
        <MesaExcusas clase={clase} estado={estado} codigo={codigo} hacer={hacer} />
      ) : null}

      {enVotacion ? null : bloqueVotos}

      <section>
        <h2 className="typo-name text-lg">Hoja de cómputo</h2>
        <p className="typo-meta mt-1">
          {clase.esGranCampeonato
            ? 'El 0 es el primer lugar y el 1 el segundo. Gana la suma más baja. Si un juez marcó No contempló, ese juez no suma. Si llenó todos los lugares con números, quien no fue votado cuenta un lugar peor que el último votado.'
            : 'Suma de los lugares de cada juez. La suma más baja queda primera.'}
        </p>
        {clase.esGranCampeonato ? null : <Narrador clase={clase} estado={estado} computo={computo} />}
        <TablaComputo
          estilo={estiloDe(estado)}
          computo={computo}
          puestos={puestos}
          gran={clase.esGranCampeonato}
          fichas={lista}
          fecha={estado.competencia.fecha}
          ninos={esNinos(clase)}
        />
        {computo.length === 0 ? <p className="typo-meta mt-2">Todavía no hay ejemplares en el recorrido individual.</p> : null}
      </section>

      {puestos.length > 0 ? (
        <section>
          <h2 className="typo-name text-lg">Jueces</h2>
          {puestos.length % 2 === 0 ? (
            <p className="typo-meta mt-1 text-flag-red">
              Hay {puestos.length} jueces. Con un número impar (3 o 5) la mayoría para excusar es más clara.
            </p>
          ) : null}
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
            {puestos.map((puesto) => {
              const fa = juezFinalizo(clase, puesto, 'formato_a')
              const vf = juezFinalizo(clase, puesto, 'votacion')
              const reabrible = faseJuez != null && juezFinalizo(clase, puesto, faseJuez)
              return (
                <li key={puesto} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
                  <div>
                    <p className="typo-name text-sm">{nombreJuez(estado, puesto)}</p>
                    <p className="typo-meta">
                      Formato A: {fa ? 'finalizado ✓' : 'pendiente'} · Votación final: {vf ? 'finalizada ✓' : 'pendiente'}
                    </p>
                  </div>
                  {reabrible ? (
                    <button
                      type="button"
                      className="typo-meta underline"
                      onClick={() => {
                        if (window.confirm(`¿Devolverle la votación al juez ${etiquetaJuez(puesto, estiloDe(estado))} para que la corrija?`)) {
                          void hacer(() => pistaReabrirVotacion(codigo, clase.id, puesto, digita))
                        }
                      }}
                    >
                      Reabrir
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {/* En Formato A la asistencia ya se eligió en el paso anterior: queda al final, se puede cambiar. */}
      {clase.fase === 'formato_a' ? <MesaAsistencia clase={clase} codigo={codigo} hacer={hacer} /> : null}
    </div>
  )
}

function CasillaNumero({
  valor,
  disabled,
  etiqueta,
  onGuardar,
}: {
  valor: number | null
  disabled?: boolean
  etiqueta: string
  onGuardar: (numero: number | null) => Promise<void>
}) {
  const [texto, setTexto] = useState(valor?.toString() ?? '')
  useEffect(() => setTexto(valor?.toString() ?? ''), [valor])
  return (
    <input
      aria-label={etiqueta}
      inputMode="numeric"
      disabled={disabled}
      value={texto}
      onChange={(e) => setTexto(e.target.value.replace(/\D/g, '').slice(0, 4))}
      onBlur={() => {
        const numero = texto ? Number(texto) : null
        if (numero === valor || (numero == null && valor == null)) return
        void onGuardar(numero)
      }}
      className="w-16 rounded-[8px] border border-border bg-bg px-2 py-2 text-center font-display text-lg font-semibold text-gold disabled:opacity-50"
    />
  )
}

function MesaAsistencia({ clase, codigo, hacer }: { clase: ClasePista; codigo: string; hacer: Hacer }) {
  const [excusando, setExcusando] = useState<string | null>(null)
  const lista = numerados(clase)
  const presentes = lista.filter((item) => item.asistio === true).length
  return (
    <section>
      <h2 className="typo-name text-lg">Asistencia</h2>
      <p className="typo-meta mt-1">
        {presentes} de {lista.length} confirmados. La mesa marca quién está en pista.
      </p>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
        {lista.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
            <span>
              <span className="font-display text-xl font-semibold text-gold">{item.numero}</span>
              <NombreEnPista item={item} ninos={esNinos(clase)} className="ml-2" />
              <CambiarMontador item={item} codigo={codigo} hacer={hacer} ninos={esNinos(clase)} />
              <ExcusaGuardada item={item} codigo={codigo} />
            </span>
            <div className="flex flex-wrap gap-2">
              <Boton
                activo={item.asistio === true}
                onClick={() => void hacer(() => pistaAsistencia(codigo, item.id!, item.asistio === true ? null : true))}
              >
                Confirmado
              </Boton>
              <Boton
                activo={item.asistio === false && !item.excusaPrepista}
                onClick={() =>
                  void hacer(() =>
                    pistaAsistencia(codigo, item.id!, item.asistio === false && !item.excusaPrepista ? null : false),
                  )
                }
              >
                No asistió
              </Boton>
              <Boton
                activo={item.asistio === false && Boolean(item.excusaPrepista)}
                onClick={() => setExcusando(excusando === item.id ? null : (item.id ?? null))}
              >
                Excusado
              </Boton>
            </div>
            {excusando === item.id ? (
              <ExcusarPrepista item={item} codigo={codigo} hacer={hacer} onCerrar={() => setExcusando(null)} />
            ) : null}
          </li>
        ))}
      </ul>
      {clase.prepistaCerrada ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="typo-meta">Pre-pista cerrada: la pre-pista ya no puede marcar en esta categoría. Usted sí.</p>
          <button
            type="button"
            className="typo-btn rounded-[10px] border border-border px-3 py-2 text-sm"
            onClick={() => {
              if (window.confirm(`¿Reabrir la pre-pista de ${clase.categoria}? La pre-pista podrá volver a confirmar y excusar.`)) {
                void hacer(async () => {
                  await pistaCerrarPrepista(codigo, clase.id, false)
                })
              }
            }}
          >
            Reabrir pre-pista
          </button>
        </div>
      ) : (
        <BotonCerrarPrepista clase={clase} codigo={codigo} hacer={hacer} />
      )}
    </section>
  )
}

function MesaFormatoA({
  clase,
  estado,
  codigo,
  hacer,
}: {
  clase: ClasePista
  estado: EstadoPista
  codigo: string
  hacer: Hacer
}) {
  const puestos = estado.jueces.map((j) => j.puesto)
  const lista = numerados(clase).filter(enPista)
  return (
    <section>
      <h2 className="typo-name text-lg">Formato A de cada juez</h2>
      <p className="typo-meta mt-1">Marque hasta {MAXIMO_FORMATO_A} números por juez y finalice su libreta.</p>
      <div className="mt-3 overflow-x-auto rounded-[12px] border border-border">
        <table className="w-full min-w-[28rem] text-left text-sm">
          <thead className="typo-caption">
            <tr className="border-b border-border">
              <th className="px-3 py-2">{esNinos(clase) ? 'Participante' : 'Ejemplar'}</th>
              {puestos.map((puesto) => (
                <th key={puesto} className="px-3 py-2">
                  {nombreJuez(estado, puesto)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lista.map((item) => (
              <tr key={item.id}>
                <td className="px-3 py-2">
                  <span className="font-display text-xl font-semibold text-gold">{item.numero}</span>
                  <NombreEnPista item={item} ninos={esNinos(clase)} className="ml-2" />
                </td>
                {puestos.map((puesto) => {
                  const marcado = clase.formatoA.some((marca) => marca.juezPuesto === puesto && marca.numero === item.numero)
                  const propios = clase.formatoA.filter((marca) => marca.juezPuesto === puesto).length
                  const finalizado = juezFinalizo(clase, puesto, 'formato_a')
                  return (
                    <td key={puesto} className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`${nombreJuez(estado, puesto)} marca el ${item.numero}`}
                        checked={marcado}
                        disabled={finalizado || (!marcado && propios >= MAXIMO_FORMATO_A)}
                        onChange={() =>
                          void hacer(() => pistaFormatoA(codigo, clase.id, item.numero!, !marcado, true, puesto))
                        }
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MesaExcusas({
  clase,
  estado,
  codigo,
  hacer,
}: {
  clase: ClasePista
  estado: EstadoPista
  codigo: string
  hacer: Hacer
}) {
  const puestos = estado.jueces.map((j) => j.puesto)
  const lista = numerados(clase).filter((item) => item.asistio !== false)
  if (puestos.length === 0) return null
  return (
    <section>
      <h2 className="typo-name text-lg">Excusas de cada juez</h2>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
        {lista.map((item) => (
          <li key={item.id} className="bg-surface px-4 py-3">
            <p>
              <span className="font-display text-xl font-semibold text-gold">{item.numero}</span>
              <NombreEnPista item={item} ninos={esNinos(clase)} className="ml-2" />
              {item.excusa ? <span className="typo-caption ml-2 text-flag-red">{etiquetaExcusa(item.excusa)}</span> : null}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {puestos.map((puesto) => {
                const voto = clase.excusasVotos.find((itemVoto) => itemVoto.juezPuesto === puesto && itemVoto.numero === item.numero)
                const faseJuez = clase.fase === 'votacion' ? 'votacion' : clase.fase === 'formato_a' ? 'formato_a' : null
                const bloqueado = faseJuez != null && juezFinalizo(clase, puesto, faseJuez)
                return (
                  <label key={puesto} className="typo-caption">
                    {etiquetaJuez(puesto, estiloDe(estado))}
                    <select
                      aria-label={`Excusa de ${nombreJuez(estado, puesto)} para el ${item.numero}`}
                      value={voto?.motivo ?? ''}
                      disabled={bloqueado}
                      onChange={(e) => {
                        const motivo = (e.target.value || null) as Excusa | null
                        void hacer(() => pistaExcusaVoto(codigo, clase.id, item.numero!, motivo, true, puesto))
                      }}
                      className="mt-1 block rounded-[8px] border border-border bg-bg px-2 py-2 text-ink"
                    >
                      <option value="">No excusar</option>
                      {EXCUSAS.map((excusa) => (
                        <option key={excusa.value} value={excusa.value}>
                          {excusa.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function MesaLibretas({
  clase,
  estado,
  codigo,
  hacer,
}: {
  clase: ClasePista
  estado: EstadoPista
  codigo: string
  hacer: Hacer
}) {
  const puestos = estado.jueces.map((j) => j.puesto)
  const fase = clase.fase === 'votacion' ? 'votacion' : 'formato_a'
  return (
    <div className="flex flex-wrap gap-2">
      {puestos.map((puesto) => {
        const finalizado = juezFinalizo(clase, puesto, fase)
        return finalizado ? (
          <button
            key={puesto}
            type="button"
            className="typo-meta underline"
            onClick={() => void hacer(() => pistaReabrirVotacion(codigo, clase.id, puesto, true))}
          >
            Reabrir {etiquetaJuez(puesto, estiloDe(estado))}
          </button>
        ) : (
          <button
            key={puesto}
            type="button"
            className="typo-btn rounded-[10px] border border-gold px-3 py-2 text-gold"
            onClick={() => {
              if (!window.confirm(`¿Finalizar la libreta de ${nombreJuez(estado, puesto)}?`)) return
              void hacer(() => pistaFinalizarVotacion(codigo, clase.id, true, puesto))
            }}
          >
            Finalizar {etiquetaJuez(puesto, estiloDe(estado))}
          </button>
        )
      })}
    </div>
  )
}

function TablaVotos({
  clase,
  estado,
  impresa,
  onVotar,
  hacer,
}: {
  clase: ClasePista
  estado: EstadoPista
  impresa?: boolean
  onVotar?: (puesto: number, lugar: string, numero: number | null, noContemplo?: boolean) => Promise<void>
  hacer?: Hacer
}) {
  const puestos = estado.jueces.map((j) => j.puesto)
  const enFinal = numerados(clase).filter((item) => item.escogido && item.asistio !== false && !item.excusa)
  const lugares = clase.esGranCampeonato
    ? lugaresGranCampeonato(enFinal.length)
    : LUGARES_PUESTO.slice(0, Math.max(1, Math.min(LUGARES_PUESTO.length, enFinal.length || 1)))
  return (
    <section>
      <h2 className={impresa ? 'mt-6 text-base font-bold' : 'typo-name text-lg'}>Votación final</h2>
      {onVotar ? (
        <p className="typo-meta mt-1">
          {clase.esGranCampeonato
            ? 'Escriba el número de cada lugar. Un número no se repite en la misma libreta. Si el juez no contempló ese lugar, pulse «No contempló»: no se suman puntos de ese juez.'
            : 'Escriba el número de cada lugar. Un número no se repite en la misma libreta.'}
        </p>
      ) : null}
      {puestos.length === 0 ? (
        <p className="typo-meta mt-2">La competencia todavía no tiene jueces con código.</p>
      ) : (
        <div className={impresa ? 'mt-2' : 'mt-3 overflow-x-auto rounded-[12px] border border-border'}>
          <table className={impresa ? 'w-full border-collapse text-center text-sm' : 'w-full min-w-[28rem] text-center text-sm'}>
            <thead className={impresa ? '' : 'typo-caption'}>
              <tr className={impresa ? '' : 'border-b border-border'}>
                <th className={impresa ? CELDA_IMPRESA : 'px-3 py-2 text-left'}>Lugar</th>
                {puestos.map((p) => (
                  <th key={p} className={impresa ? CELDA_IMPRESA : 'px-3 py-2'}>
                    {nombreJuez(estado, p)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={impresa ? '' : 'divide-y divide-border'}>
              {(clase.esGranCampeonato ? lugaresGranCampeonato(enFinal.length) : onVotar ? lugares : LUGARES_PUESTO).map((lugar) => (
                <tr key={lugar}>
                  <th className={impresa ? CELDA_IMPRESA : 'px-3 py-2 text-left'}>
                    {clase.esGranCampeonato ? etiquetaLugarGran(lugar as ReturnType<typeof lugaresGranCampeonato>[number]) : `${lugar}.º`}
                  </th>
                  {puestos.map((p) => {
                    const voto = clase.votos.find((v) => v.juezPuesto === p && v.lugar === lugar)
                    const noContemplo = voto != null && voto.numero == null
                    const actual = voto?.numero ?? null
                    const cerrado = juezFinalizo(clase, p, 'votacion')
                    return (
                      <td key={p} className={impresa ? CELDA_IMPRESA : 'px-3 py-2 font-semibold'}>
                        {onVotar && hacer && !impresa ? (
                          <>
                            <CasillaNumero
                              valor={actual}
                              disabled={cerrado}
                              etiqueta={`${lugar} de ${nombreJuez(estado, p)}`}
                              onGuardar={(numero) => hacer(() => onVotar(p, lugar, numero))}
                            />
                            {clase.esGranCampeonato ? (
                              <button
                                type="button"
                                disabled={cerrado}
                                aria-pressed={noContemplo}
                                className={`typo-caption mt-1 block underline disabled:opacity-50 ${noContemplo ? 'font-semibold text-gold' : ''}`}
                                onClick={() => void hacer(() => onVotar(p, lugar, null, !noContemplo))}
                              >
                                No contempló
                              </button>
                            ) : null}
                          </>
                        ) : noContemplo ? (
                          'No contempló'
                        ) : (
                          (actual ?? '')
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/**
 * Juez que narra los lugares: el más certero (más ejemplares en el mismo lugar que el resultado final).
 * Sale cuando todos los jueces finalizaron la votación final. Si empatan, ellos deciden quién narra.
 */
function Narrador({
  clase,
  estado,
  computo,
  impresa,
}: {
  clase: ClasePista
  estado: EstadoPista
  computo: ReturnType<typeof hojaDeComputo>
  impresa?: boolean
}) {
  const puestos = estado.jueces.map((j) => j.puesto)
  const listo =
    clase.fase === 'cerrada' ||
    (clase.fase === 'votacion' && puestos.length > 0 && puestos.every((p) => juezFinalizo(clase, p, 'votacion')))
  if (!listo) return null
  const votos = clase.votos.map((v) => ({ juezPuesto: v.juezPuesto, lugar: v.lugar, ejemplarNumero: v.numero }))
  const { porJuez, ganadores } = juezMasCertero(computo, puestos, votos)
  if (ganadores.length === 0) return null
  const aciertos = porJuez.find((j) => j.juezPuesto === ganadores[0])?.aciertos ?? 0
  const plural = (n: number) => `${n} ${n === 1 ? 'acierto' : 'aciertos'}`
  const titulo =
    ganadores.length === 1
      ? `Narra los lugares: ${nombreJuez(estado, ganadores[0])}`
      : `Empate entre ${ganadores.map((p) => nombreJuez(estado, p)).join(' y ')}: ellos deciden quién narra`
  return (
    <div className={impresa ? 'mt-3 text-sm' : 'mt-3 rounded-[12px] border border-gold/60 bg-surface p-4'}>
      <p className={impresa ? 'font-semibold' : 'typo-label'}>Juez más certero</p>
      <p className={impresa ? '' : 'typo-name mt-1 text-base text-gold'}>
        {titulo} ({plural(aciertos)}).
      </p>
      <p className={impresa ? 'text-xs' : 'typo-meta mt-1'}>
        Aciertos = ejemplares en el mismo lugar que el resultado final:{' '}
        {porJuez.map((j) => `J${etiquetaJuez(j.juezPuesto, estiloDe(estado))} ${j.aciertos}`).join(' · ')}.
      </p>
    </div>
  )
}

function TablaComputo({
  computo,
  puestos,
  impresa,
  estilo = 'numero',
  gran = false,
  fichas,
  fecha,
  ninos = false,
}: {
  computo: ReturnType<typeof hojaDeComputo>
  puestos: number[]
  impresa?: boolean
  estilo?: EstiloJueces
  gran?: boolean
  /** En pantalla, la mesa ve la ficha completa de cada fila, como en la lista de ejemplares. */
  fichas?: EjemplarPista[]
  fecha?: string
  ninos?: boolean
}) {
  const celda = impresa ? CELDA_IMPRESA : 'px-3 py-2'
  return (
    <div className={impresa ? 'mt-2' : 'mt-3 overflow-x-auto rounded-[12px] border border-border'}>
      <table className={impresa ? 'w-full border-collapse text-center text-sm' : 'w-full min-w-[28rem] text-center text-sm'}>
        <thead className={impresa ? '' : 'typo-caption'}>
          <tr className={impresa ? '' : 'border-b border-border'}>
            <th className={`${celda} text-left`}>No.</th>
            {puestos.map((p) => (
              <th key={p} className={celda}>
                J{etiquetaJuez(p, estilo)}
              </th>
            ))}
            <th className={celda}>Total</th>
            <th className={celda}>Puesto</th>
          </tr>
        </thead>
        <tbody className={impresa ? '' : 'divide-y divide-border'}>
          {computo.map((fila) => {
            const ficha = impresa || !fecha ? undefined : fichas?.find((item) => item.numero === fila.numero)
            return (
              <tr key={fila.numero}>
                <th className={`${celda} text-left align-top`}>
                  {ficha && fecha ? (
                    <>
                      <span className="font-display text-xl font-semibold text-gold">{fila.numero}</span>
                      <span className="block font-normal">
                        <DatosEjemplar item={ficha} fecha={fecha} ninos={ninos} />
                      </span>
                    </>
                  ) : (
                    <>
                      {fila.numero}
                      <span className={impresa ? 'block text-xs font-normal' : 'typo-meta block font-normal'}>{formatNombre(fila.nombre)}</span>
                    </>
                  )}
                </th>
              {fila.porJuez.map((n, i) => (
                <td key={i} className={celda}>
                  {textoNotaComputo(n, fila.total, gran, computo.length)}
                </td>
              ))}
              <td className={`${celda} font-semibold`}>{fila.total ?? ''}</td>
              <td className={`${celda} font-semibold ${impresa ? '' : 'text-gold'}`}>
                {gran && fila.puesto ? PREMIO_GRAN[fila.puesto] : (fila.puesto ?? '')}
              </td>
            </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const CELDA_IMPRESA = 'border border-black px-2 py-1'

/** Acta de la categoría para imprimir y firmar (jueces y mesa técnica). */
function Acta({ clase, estado }: { clase: ClasePista; estado: EstadoPista }) {
  const lista = numerados(clase)
  const ninos = esNinos(clase)
  const puestos = estado.jueces.map((j) => j.puesto)
  const computo = computoDe(clase, puestos)

  return (
    <div className="hidden bg-white p-6 text-black print:block">
      <div className="flex items-center gap-4 border-b-2 border-black pb-3">
        <img src="/logo-adopaso.png" alt="ADOPASO" className="h-14 w-auto" />
        <div>
          <p className="text-xs uppercase tracking-widest">ADOPASO · Acta de juzgamiento</p>
          <h1 className="text-xl font-bold">{clase.categoria}</h1>
          <p className="text-sm">
            <span className="uppercase">{estado.competencia.nombre}</span> · {formatFechaEmision(estado.competencia.fecha)}
            {estado.competencia.lugar ? (
              <>
                {' · '}
                <span className="uppercase">{estado.competencia.lugar}</span>
              </>
            ) : null}
            {estado.competencia.simulacion ? ' · SIMULACIÓN (no oficial)' : ''}
          </p>
        </div>
      </div>

      <h2 className="mt-4 text-base font-bold">Ejemplares</h2>
      <table className="mt-2 w-full border-collapse text-left text-sm">
        <thead>
          <tr>
            <th className={CELDA_IMPRESA}>No.</th>
            {ninos ? <th className={CELDA_IMPRESA}>Participante</th> : null}
            <th className={CELDA_IMPRESA}>Caballo</th>
            <th className={CELDA_IMPRESA}>Propietario</th>
            {ninos ? null : <th className={CELDA_IMPRESA}>Montador</th>}
            <th className={CELDA_IMPRESA}>Pre-pista</th>
            <th className={CELDA_IMPRESA}>Formato A</th>
            <th className={CELDA_IMPRESA}>Pasa</th>
            <th className={CELDA_IMPRESA}>Excusa</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((item) => (
            <tr key={item.id}>
              <td className={CELDA_IMPRESA}>{item.numero}</td>
              {ninos ? <td className={CELDA_IMPRESA}>{formatNombre(item.montador)}</td> : null}
              <td className={CELDA_IMPRESA}>{formatNombre(item.nombre)}</td>
              <td className={CELDA_IMPRESA}>{formatNombre(item.propietario)}</td>
              {ninos ? null : <td className={CELDA_IMPRESA}>{formatNombre(item.montador)}</td>}
              <td className={CELDA_IMPRESA}>
                {etiquetaAsistencia(item)}
                {item.excusaPrepista ? ` · ${item.excusaPrepista}` : ''}
              </td>
              <td className={CELDA_IMPRESA}>
                {clase.formatoA.filter((m) => m.numero === item.numero).length || '—'}
              </td>
              <td className={CELDA_IMPRESA}>{item.escogido && !item.excusa ? 'Sí' : ''}</td>
              <td className={CELDA_IMPRESA}>{item.excusa ? etiquetaExcusa(item.excusa) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <TablaVotos clase={clase} estado={estado} impresa />

      <h2 className="mt-6 text-base font-bold">Hoja de cómputo</h2>
      {clase.primeroDesierto && !clase.esGranCampeonato ? (
        <p className="mt-1 text-sm font-semibold">Primer lugar desierto: no hay primero y la categoría no pasa al gran campeonato.</p>
      ) : null}
      <TablaComputo estilo={estiloDe(estado)} computo={computo} puestos={puestos} impresa gran={clase.esGranCampeonato} />
      {clase.esGranCampeonato ? null : <Narrador clase={clase} estado={estado} computo={computo} impresa />}

      <h2 className="mt-8 text-base font-bold">Firmas</h2>
      <div className="mt-6 grid grid-cols-2 gap-x-10 gap-y-12 text-sm">
        {puestos.map((p) => (
          <div key={p} className="border-t border-black pt-1">
            {nombreJuez(estado, p)}
          </div>
        ))}
        <div className="border-t border-black pt-1">Mesa técnica</div>
      </div>
      <p className="mt-10 text-xs">Impreso el {new Date().toLocaleString('es-DO')}</p>
    </div>
  )
}
