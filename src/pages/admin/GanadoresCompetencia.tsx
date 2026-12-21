import { useCallback, useEffect, useMemo, useState } from 'react'
import { esClaseEquitacion, esClaseFueraDeConcurso, etiquetaFase, type Fase } from '../../lib/competencia'
import { PREMIO_GRAN } from '../../lib/computo'
import { formatNombre } from '../../lib/format'
import { supabase } from '../../lib/supabase'

/** Cada cuánto se refresca sola la vista, en milisegundos. */
const REFRESCO = 30000
/** Puestos que se muestran por categoría. */
const PUESTOS_VISIBLES = 5
/** Filas de cada tabla de «Quién va sumando» antes de «Ver todos». */
const TOP = 10

interface Fila {
  claseId: string
  ejemplarId: string
  numero: number | null
  caballoCodigo: string | null
  caballo: string
  propietario: string | null
  montador: string | null
  asistio: boolean | null
  excusa: string | null
  puesto: number | null
  puntos: number
}

interface Clase {
  id: string
  categoria: string
  fase: Fase
  orden: number
  esGranCampeonato: boolean
  primeroDesierto: boolean
  equitacion: boolean
  fueraDeConcurso: boolean
  enPista: boolean
  filas: Fila[]
}

interface Suma {
  clave: string
  nombre: string
  detalle: string | null
  puntos: number
  premios: number
  primeros: number
}

type Vista = 'categorias' | 'campeonatos' | 'suma'

function texto(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Categorías y resultados de la competencia, con los puntos que da el reglamento del ranking. */
async function cargarGanadores(competenciaId: string): Promise<Clase[]> {
  const [competencia, clases, resultados] = await Promise.all([
    supabase.from('competencias').select('clase_activa, clases_en_pista').eq('id', competenciaId).maybeSingle(),
    supabase
      .from('juzgamientos')
      .select('id, categoria, fase, orden, es_gran_campeonato, primero_desierto')
      .eq('competencia_id', competenciaId),
    // Puesto y puntos se calculan en la base igual que la hoja de cómputo y la sincronización.
    supabase.rpc('resultados_competencia', { p_competencia: competenciaId }),
  ])
  if (clases.error) throw clases.error
  if (resultados.error) throw resultados.error

  const enPista = new Set<string>()
  if (!competencia.error) {
    const activa = texto(competencia.data?.clase_activa)
    if (activa) enPista.add(activa)
    for (const id of (competencia.data?.clases_en_pista as unknown[] | null) ?? []) {
      if (typeof id === 'string') enPista.add(id)
    }
  }

  const mapa = new Map<string, Clase>()
  for (const row of (clases.data ?? []) as Record<string, unknown>[]) {
    const categoria = String(row.categoria ?? '')
    mapa.set(String(row.id), {
      id: String(row.id),
      categoria,
      fase: String(row.fase ?? 'inscripcion') as Fase,
      orden: row.orden == null ? 9999 : Number(row.orden),
      esGranCampeonato: Boolean(row.es_gran_campeonato),
      primeroDesierto: Boolean(row.primero_desierto),
      equitacion: esClaseEquitacion(categoria),
      fueraDeConcurso: esClaseFueraDeConcurso(categoria),
      enPista: enPista.has(String(row.id)),
      filas: [],
    })
  }
  for (const row of (resultados.data ?? []) as Record<string, unknown>[]) {
    const clase = mapa.get(String(row.clase_id))
    if (!clase) continue
    clase.filas.push({
      claseId: clase.id,
      ejemplarId: String(row.ejemplar_id),
      numero: row.numero == null ? null : Number(row.numero),
      caballoCodigo: texto(row.caballo_codigo),
      caballo: String(row.caballo_nombre ?? ''),
      propietario: texto(row.propietario),
      montador: texto(row.montador),
      asistio: row.asistio == null ? null : Boolean(row.asistio),
      excusa: texto(row.excusa),
      // Solo cuenta el puesto de una categoría finalizada.
      puesto: clase.fase === 'cerrada' && row.puesto != null ? Number(row.puesto) : null,
      puntos: clase.fase === 'cerrada' ? Number(row.puntos ?? 0) : 0,
    })
  }
  return [...mapa.values()].sort((a, b) => a.orden - b.orden || a.categoria.localeCompare(b.categoria))
}

/** Nombre del premio en el gran campeonato, en femenino si la clase es de hembras. */
function premioGran(categoria: string, puesto: number): string {
  const base = PREMIO_GRAN[puesto] || `${puesto}.º`
  if (!/campeona/i.test(categoria)) return base
  return base.replace('Gran campeón reservado', 'Gran campeona reservada').replace('Gran campeón', 'Gran campeona')
}

function premio(clase: Clase, puesto: number): string {
  return clase.esGranCampeonato ? premioGran(clase.categoria, puesto) : `${puesto}.º`
}

/** Una categoría finalizada sin nadie que haya competido. */
function sinCompetidores(clase: Clase): boolean {
  return clase.filas.every((f) => f.numero == null || f.asistio === false || f.excusa != null)
}

function sumar(filas: { clave: string | null; nombre: string; detalle: string | null; puntos: number; puesto: number | null }[]): Suma[] {
  const mapa = new Map<string, Suma>()
  for (const f of filas) {
    if (!f.clave || f.puntos <= 0) continue
    const actual = mapa.get(f.clave) ?? { clave: f.clave, nombre: f.nombre, detalle: f.detalle, puntos: 0, premios: 0, primeros: 0 }
    actual.puntos += f.puntos
    actual.premios += 1
    if (f.puesto === 1) actual.primeros += 1
    if (!actual.detalle && f.detalle) actual.detalle = f.detalle
    mapa.set(f.clave, actual)
  }
  return [...mapa.values()].sort(
    (a, b) => b.puntos - a.puntos || b.primeros - a.primeros || a.nombre.localeCompare(b.nombre),
  )
}

function clavePersona(nombre: string | null): string | null {
  return nombre ? nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase() : null
}

/** Ganadores de cada categoría y campeonato, y quién va sumando más puntos en la competencia. */
export function GanadoresCompetencia({
  competenciaId,
  version,
  sincronizada,
}: {
  competenciaId: string
  /** Cambia cada vez que la pantalla recarga la competencia. */
  version: unknown
  /** Si los resultados ya pasaron al ranking. */
  sincronizada: boolean
}) {
  const [clases, setClases] = useState<Clase[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [actualizado, setActualizado] = useState<Date | null>(null)
  const [vista, setVista] = useState<Vista>('categorias')
  const [abierta, setAbierta] = useState(true)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setClases(await cargarGanadores(competenciaId))
      setActualizado(new Date())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los ganadores.')
    }
    setCargando(false)
  }, [competenciaId])

  useEffect(() => {
    void cargar()
  }, [cargar, version])

  // Se refresca sola mientras la sección está abierta y la pestaña del navegador está a la vista.
  useEffect(() => {
    if (!abierta) return
    const reloj = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar()
    }, REFRESCO)
    return () => window.clearInterval(reloj)
  }, [abierta, cargar])

  const resumen = useMemo(() => {
    const todas = clases ?? []
    const regulares = todas.filter((c) => !c.esGranCampeonato)
    const campeonatos = todas.filter((c) => c.esGranCampeonato)
    const finalizadas = regulares.filter((c) => c.fase === 'cerrada')
    // Mismas reglas que la sincronización: en jinetes y amazonas los puntos son solo del niño o la niña,
    // y en fuera de concurso no hay puntos.
    const caballos = todas.filter((c) => !c.equitacion && !c.fueraDeConcurso)
    const ejemplares = sumar(
      caballos.flatMap((c) =>
        c.filas.map((f) => ({
          clave: f.caballoCodigo ?? clavePersona(f.caballo),
          nombre: f.caballo,
          detalle: f.propietario,
          puntos: f.puntos,
          puesto: c.esGranCampeonato ? null : f.puesto,
        })),
      ),
    )
    const montadores = sumar(
      caballos.flatMap((c) =>
        c.filas.map((f) => ({ clave: clavePersona(f.montador), nombre: f.montador ?? '', detalle: null, puntos: f.puntos, puesto: c.esGranCampeonato ? null : f.puesto })),
      ),
    )
    const jinetes = sumar(
      todas
        .filter((c) => c.equitacion && !c.fueraDeConcurso)
        .flatMap((c) =>
          c.filas.map((f) => ({ clave: clavePersona(f.montador), nombre: f.montador ?? '', detalle: f.caballo, puntos: f.puntos, puesto: f.puesto })),
        ),
    )
    return { regulares, campeonatos, finalizadas, ejemplares, montadores, jinetes }
  }, [clases])

  const pestañas: { id: Vista; texto: string }[] = [
    { id: 'categorias', texto: `Categorías (${resumen.finalizadas.length}/${resumen.regulares.length})` },
    { id: 'campeonatos', texto: `Campeonatos (${resumen.campeonatos.filter((c) => c.fase === 'cerrada').length}/${resumen.campeonatos.length})` },
    { id: 'suma', texto: 'Quién va sumando' },
  ]

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="typo-section">Ganadores y puntos</h2>
          <p className="typo-meta mt-1">
            Lo que va quedando en cada categoría y campeonato finalizado, con los puntos del ranking: 1.º 25, 2.º 20, 3.º 15, 4.º 10 y 5.º 5;
            en el gran campeonato 50, 45, 40, 35, 30 y 25.{' '}
            {sincronizada ? 'Estos resultados ya están en el ranking.' : 'Todavía no están en el ranking: pasan al sincronizar en «Resultados».'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {actualizado ? (
            <span className="typo-caption text-muted">
              Actualizado {actualizado.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' })}
            </span>
          ) : null}
          <button
            type="button"
            disabled={cargando}
            className="typo-btn rounded-[10px] border border-border px-4 py-2 disabled:opacity-50"
            onClick={() => void cargar()}
          >
            {cargando ? 'Actualizando…' : 'Actualizar'}
          </button>
          <button type="button" className="typo-meta font-medium text-gold underline" onClick={() => setAbierta((v) => !v)}>
            {abierta ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
      </div>

      {error ? <p className="typo-meta mt-3 text-flag-red">{error}</p> : null}
      {abierta && clases == null && !error ? <p className="typo-meta mt-3">Cargando…</p> : null}

      {abierta && clases != null ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Conteo titulo="Categorías" clases={resumen.regulares} />
            <Conteo titulo="Campeonatos" clases={resumen.campeonatos} />
          </div>

          <div className="mt-4 flex flex-wrap gap-2" role="tablist">
            {pestañas.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={vista === p.id}
                className={[
                  'typo-caption rounded-full border px-3 py-1 font-medium',
                  vista === p.id ? 'border-gold bg-gold text-bg' : 'border-border text-muted hover:text-ink',
                ].join(' ')}
                onClick={() => setVista(p.id)}
              >
                {p.texto}
              </button>
            ))}
          </div>

          <div className="mt-4">
            {vista === 'categorias' ? <VistaCategorias clases={resumen.regulares} /> : null}
            {vista === 'campeonatos' ? <VistaCategorias clases={resumen.campeonatos} campeonatos /> : null}
            {vista === 'suma' ? (
              <div className="grid gap-4 lg:grid-cols-3">
                <TablaSuma titulo="Ejemplares" vacio="Ningún ejemplar tiene puntos todavía." filas={resumen.ejemplares} rotuloDetalle="Propietario" />
                <TablaSuma titulo="Montadores" vacio="Ningún montador tiene puntos todavía." filas={resumen.montadores} />
                <TablaSuma
                  titulo="Jinetes y amazonas"
                  vacio="Ningún niño o niña tiene puntos todavía."
                  filas={resumen.jinetes}
                  rotuloDetalle="Ejemplar"
                />
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  )
}

/** Estado de una categoría que todavía no está finalizada. */
function estadoPendiente(clase: Clase): { texto: string; color: string } {
  if (clase.enPista) return { texto: `En pista · ${etiquetaFase(clase.fase)}`, color: 'border-amber-400/70 text-amber-300' }
  if (clase.fase === 'inscripcion') return { texto: 'Inscripción abierta', color: 'border-border text-muted' }
  if (clase.fase === 'prepista') return { texto: 'En pre-pista', color: 'border-border text-muted' }
  return { texto: `Sin finalizar · ${etiquetaFase(clase.fase)}`, color: 'border-amber-400/70 text-amber-300' }
}

function Conteo({ titulo, clases }: { titulo: string; clases: Clase[] }) {
  const cerradas = clases.filter((c) => c.fase === 'cerrada').length
  const enPista = clases.filter((c) => c.fase !== 'cerrada' && c.enPista).length
  const faltan = clases.length - cerradas
  return (
    <div className="rounded-[12px] border border-border bg-surface px-4 py-3">
      <p className="typo-caption text-muted">{titulo}</p>
      <p className="typo-name mt-1 text-lg">
        {cerradas} de {clases.length} finalizadas
      </p>
      <p className={['typo-meta', faltan > 0 ? 'text-amber-300' : 'text-emerald-300'].join(' ')}>
        {faltan === 0 ? 'No falta ninguna' : `Faltan ${faltan}${enPista > 0 ? ` · ${enPista} en pista` : ''}`}
      </p>
    </div>
  )
}

function VistaCategorias({ clases, campeonatos = false }: { clases: Clase[]; campeonatos?: boolean }) {
  const finalizadas = clases.filter((c) => c.fase === 'cerrada')
  const pendientes = clases.filter((c) => c.fase !== 'cerrada')
  if (clases.length === 0) {
    return <p className="typo-meta">{campeonatos ? 'Esta competencia no tiene campeonatos todavía.' : 'No hay categorías todavía.'}</p>
  }
  return (
    <div className="space-y-3">
      {pendientes.length > 0 ? (
        <div className="rounded-[12px] border border-amber-400/50 px-4 py-3">
          <p className="typo-name text-base">
            {campeonatos ? 'Campeonatos que faltan' : 'Categorías que faltan'} ({pendientes.length})
          </p>
          <ul className="mt-2 space-y-1.5">
            {pendientes.map((c) => {
              const { texto: estadoTexto, color } = estadoPendiente(c)
              const inscritos = c.filas.filter((f) => f.asistio !== false && f.excusa == null).length
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="typo-meta">
                    {formatNombre(c.categoria)}
                    <span className="text-muted"> · {inscritos === 1 ? '1 ejemplar' : `${inscritos} ejemplares`}</span>
                  </span>
                  <span className={['typo-caption rounded-full border px-2.5 py-0.5 font-medium', color].join(' ')}>
                    {estadoTexto}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <p className="typo-meta text-emerald-300">{campeonatos ? 'Todos los campeonatos están finalizados.' : 'Todas las categorías están finalizadas.'}</p>
      )}
      {finalizadas.length === 0 ? (
        <p className="typo-meta">{campeonatos ? 'Ningún campeonato se ha finalizado todavía.' : 'Ninguna categoría se ha finalizado todavía.'}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {finalizadas.map((clase) => (
            <TarjetaClase key={clase.id} clase={clase} />
          ))}
        </div>
      )}
    </div>
  )
}

function TarjetaClase({ clase }: { clase: Clase }) {
  const premiados = clase.filas
    .filter((f) => f.puesto != null)
    .sort((a, b) => (a.puesto ?? 0) - (b.puesto ?? 0))
  const visibles = premiados.slice(0, clase.esGranCampeonato ? 6 : PUESTOS_VISIBLES)
  const desierta = !clase.esGranCampeonato && sinCompetidores(clase)
  const rotulo = clase.equitacion ? 'Participante' : 'Montador'

  return (
    <div className="rounded-[12px] border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="typo-name text-base">{formatNombre(clase.categoria)}</p>
        {clase.fueraDeConcurso ? (
          <span className="typo-caption rounded-full border border-border px-2.5 py-0.5 text-muted">Sin puntos</span>
        ) : null}
      </div>
      {desierta ? (
        <p className="typo-meta mt-2">Desierta: nadie compitió.</p>
      ) : visibles.length === 0 ? (
        <p className="typo-meta mt-2 text-amber-300">
          {clase.esGranCampeonato ? 'Sin ganador: primer lugar desierto o sin votos.' : 'Finalizada sin lugares: revise los votos.'}
        </p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {clase.primeroDesierto && !clase.esGranCampeonato ? (
            <li className="typo-meta flex gap-3">
              <span className="w-24 shrink-0 font-medium">1.º</span>
              <span className="italic">Desierto</span>
            </li>
          ) : null}
          {visibles.map((f) => {
            const persona = clase.equitacion ? f.montador : f.caballo
            const segundo = clase.equitacion ? f.caballo : f.montador
            return (
              <li key={f.ejemplarId} className="flex items-start gap-3">
                <span
                  className={[
                    'typo-meta shrink-0 font-medium',
                    clase.esGranCampeonato ? 'w-40' : 'w-24',
                    f.puesto === 1 ? 'text-gold' : '',
                  ].join(' ')}
                >
                  {premio(clase, f.puesto as number)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="typo-name block text-sm">
                    {f.numero != null ? <span className="mr-1.5 text-muted">No. {f.numero}</span> : null}
                    {formatNombre(persona)}
                  </span>
                  <span className="typo-caption block text-muted">
                    {clase.equitacion ? 'Ejemplar' : rotulo}: {formatNombre(segundo)}
                  </span>
                </span>
                <span className={['typo-meta shrink-0 font-semibold', f.puntos > 0 ? 'text-ink' : 'text-muted'].join(' ')}>
                  {f.puntos} pts
                </span>
              </li>
            )
          })}
        </ol>
      )}
      {premiados.length > visibles.length ? (
        <p className="typo-caption mt-2 text-muted">Y {premiados.length - visibles.length} más sin puntos.</p>
      ) : null}
    </div>
  )
}

function TablaSuma({
  titulo,
  vacio,
  filas,
  rotuloDetalle,
}: {
  titulo: string
  vacio: string
  filas: Suma[]
  rotuloDetalle?: string
}) {
  const [todos, setTodos] = useState(false)
  const visibles = todos ? filas : filas.slice(0, TOP)
  return (
    <div className="rounded-[12px] border border-border bg-surface px-4 py-3">
      <p className="typo-name text-base">{titulo}</p>
      {filas.length === 0 ? (
        <p className="typo-meta mt-2">{vacio}</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {visibles.map((f, i) => (
            <li key={f.clave} className="flex items-start gap-3">
              <span className={['typo-meta w-6 shrink-0 font-medium', i === 0 ? 'text-gold' : 'text-muted'].join(' ')}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="typo-name block text-sm">{formatNombre(f.nombre)}</span>
                <span className="typo-caption block text-muted">
                  {f.premios === 1 ? '1 premio' : `${f.premios} premios`}
                  {f.primeros > 0 ? ` · ${f.primeros === 1 ? '1 primero' : `${f.primeros} primeros`}` : ''}
                  {rotuloDetalle && f.detalle ? ` · ${rotuloDetalle}: ${formatNombre(f.detalle)}` : ''}
                </span>
              </span>
              <span className="typo-meta shrink-0 font-semibold text-ink">{f.puntos} pts</span>
            </li>
          ))}
        </ol>
      )}
      {filas.length > TOP ? (
        <button type="button" className="typo-caption mt-2 font-medium text-gold underline" onClick={() => setTodos((v) => !v)}>
          {todos ? 'Ver menos' : `Ver todos (${filas.length})`}
        </button>
      ) : null}
    </div>
  )
}
