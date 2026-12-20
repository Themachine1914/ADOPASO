import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { etiquetaJuez, type EstiloJueces } from '../lib/competencia'
import { formatNombre } from '../lib/format'
import { normalize } from '../lib/normalize'
import {
  cargarEnVivo,
  clasesEnPista,
  celdaVoto,
  enLaFinal,
  esDeNinos,
  etiquetaLugarLibreta,
  eventoDeCategoria,
  libretaDe,
  resultadoDe,
  puestoDeLibreta,
  type ClaseVivo,
  type EjemplarVivo,
  type EnVivo as DatosEnVivo,
  nombreCategoria,
} from '../lib/enVivo'
import { LazoLugar } from '../components/LazoLugar'

/** Cada cuánto se vuelve a leer la competencia. */
const REFRESCO_MS = 5000
const ZONA = 'America/Santo_Domingo'

function hora(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit', timeZone: ZONA })
}

function fechaLarga(iso: string): string {
  if (!iso) return ''
  const d = new Date(`${iso}T12:00:00`)
  const texto = d.toLocaleDateString('es-DO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return texto.charAt(0).toLocaleUpperCase('es-DO') + texto.slice(1)
}

const FASE_ETIQUETA: Record<ClaseVivo['fase'], string> = {
  prepista: 'Pre-pista',
  formato_a: 'Formato A',
  individual: 'Recorrido individual',
  votacion: 'Votación final',
  cerrada: 'Resultado oficial',
}

function nombreJuez(puesto: number, estilo: EstiloJueces): string {
  return `Juez ${etiquetaJuez(puesto, estilo)}`
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export function EnVivo({ pantalla = false }: { pantalla?: boolean }) {
  const [params] = useSearchParams()
  const competenciaId = params.get('c')
  const [datos, setDatos] = useState<DatosEnVivo | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [leidoEn, setLeidoEn] = useState<Date | null>(null)
  const [, setTic] = useState(0)

  const leer = useCallback(async () => {
    try {
      const d = await cargarEnVivo(competenciaId)
      setDatos(d)
      setError(null)
      setLeidoEn(new Date())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer la competencia.')
    } finally {
      setCargando(false)
    }
  }, [competenciaId])

  useEffect(() => {
    void leer()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void leer()
      setTic((t) => t + 1)
    }, REFRESCO_MS)
    const alVolver = () => {
      if (document.visibilityState === 'visible') void leer()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [leer])

  // En pantalla grande todo se ve un poco más grande, para proyectarlo.
  useEffect(() => {
    if (!pantalla) return
    document.documentElement.classList.add('modo-pantalla')
    return () => document.documentElement.classList.remove('modo-pantalla')
  }, [pantalla])

  if (cargando && !datos) {
    return (
      <div className={pantalla ? 'min-h-screen bg-bg' : ''}>
        <div className="container-app page-shell">
          <p className="typo-meta">Cargando la competencia…</p>
        </div>
      </div>
    )
  }

  if (!datos) {
    return (
      <div className={pantalla ? 'min-h-screen bg-bg' : ''}>
        <div className="container-app page-shell">
          <p className="typo-eyebrow">En vivo</p>
          <h1 className="typo-page mt-2">No hay competencia en curso</h1>
          <p className="typo-lead mt-3">
            {error ?? 'Cuando empiece la próxima competencia, aquí se verá la pista y la votación de los jueces.'}
          </p>
          <Link to="/competencias" className="typo-btn mt-6 inline-block rounded-[10px] border border-border px-4 py-2 text-ink">
            Ver competencias
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className={pantalla ? 'min-h-screen bg-bg text-ink' : ''}>
      <Encabezado datos={datos} leidoEn={leidoEn} error={error} pantalla={pantalla} />
      {pantalla ? <VistaPantalla datos={datos} /> : <VistaPagina datos={datos} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Encabezado
// ---------------------------------------------------------------------------

function Encabezado({
  datos,
  leidoEn,
  error,
  pantalla,
}: {
  datos: DatosEnVivo
  leidoEn: Date | null
  error: string | null
  pantalla: boolean
}) {
  const { competencia } = datos
  const enCurso = competencia.estado === 'en_curso'
  const hace = leidoEn ? Math.max(0, Math.round((Date.now() - leidoEn.getTime()) / 1000)) : null
  const cerradas = datos.clases.filter((c) => c.fase === 'cerrada').length

  return (
    <section className="relative isolate overflow-hidden border-b border-border">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(212,175,55,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(206,17,38,0.14),transparent_55%)]"
      />
      <div className={`container-app ${pantalla ? 'py-5' : 'py-8 md:py-10'}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {pantalla && (
              <img src="/logo-adopaso.png" alt="ADOPASO" className="h-14 w-auto shrink-0 rounded-[12px] object-contain" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                {enCurso ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-flag-red px-3 py-1 text-xs font-bold tracking-[0.18em] text-white">
                    <span className="relative flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
                      <span className="relative inline-flex size-2 rounded-full bg-white" />
                    </span>
                    EN VIVO
                  </span>
                ) : (
                  <span className="rounded-full border border-border px-3 py-1 text-xs font-bold tracking-[0.18em] text-muted">
                    FINALIZADA
                  </span>
                )}
                <span className="typo-caption">{fechaLarga(competencia.fecha)}</span>
              </div>
              <h1 className={`${pantalla ? 'typo-section' : 'typo-page'} mt-2 truncate`}>{competencia.nombre}</h1>
              {competencia.lugar && <p className="typo-meta mt-1">{competencia.lugar}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-[12px] border border-border bg-surface/70 px-4 py-2 text-center">
              <p className="typo-stat text-gold">{cerradas}</p>
              <p className="typo-caption">categorías con resultado</p>
            </div>
            {!pantalla && (
              <Link
                to={`/en-vivo/pantalla${datos.competencia.id ? `?c=${datos.competencia.id}` : ''}`}
                className="typo-btn rounded-[10px] border border-gold/50 px-4 py-2 text-gold transition-colors hover:bg-gold/10"
              >
                Modo pantalla grande
              </Link>
            )}
          </div>
        </div>
        <p className="typo-caption mt-4">
          {error
            ? 'Sin conexión por un momento. Se vuelve a intentar sola.'
            : `Se actualiza sola cada pocos segundos${hace != null ? ` · última lectura hace ${hace} s` : ''}. El voto de cada juez aparece cuando cierra su libreta.`}
        </p>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Página normal (celular y computadora)
// ---------------------------------------------------------------------------

function VistaPagina({ datos }: { datos: DatosEnVivo }) {
  const enPista = clasesEnPista(datos)
  const proximas = datos.clases.filter((c) => c.fase !== 'cerrada' && !datos.enPista.includes(c.id))

  return (
    <div className="container-app page-shell space-y-14">
      <section>
        <TituloSeccion eyebrow="Ahora" titulo="En pista" />
        {enPista.length === 0 ? (
          <Vacio texto="En este momento no hay ninguna categoría en pista. En cuanto la mesa técnica saque la siguiente, aparece aquí." />
        ) : (
          <div className={`mt-6 grid gap-6 ${enPista.length > 1 ? 'xl:grid-cols-2' : ''}`}>
            {enPista.map((c) => (
              <TarjetaEnPista key={c.id} clase={c} estilo={datos.competencia.estiloJueces} />
            ))}
          </div>
        )}
      </section>

      <Resultados datos={datos} />

      {proximas.length > 0 && (
        <section>
          <TituloSeccion eyebrow="Programa" titulo="Próximas categorías" />
          <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {proximas.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-surface/60 px-4 py-3">
                <span className="min-w-0">
                  <span className="typo-label block">{eventoDeCategoria(c)}</span>
                  <span className="text-sm font-medium text-ink">{nombreCategoria(c)}</span>
                </span>
                <span className="typo-caption shrink-0">{c.ejemplares.length} {c.ejemplares.length === 1 ? 'inscrito' : 'inscritos'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function TituloSeccion({ eyebrow, titulo, extra }: { eyebrow: string; titulo: string; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="typo-eyebrow">{eyebrow}</p>
        <h2 className="typo-section mt-1">{titulo}</h2>
      </div>
      {extra}
    </div>
  )
}

function Vacio({ texto }: { texto: string }) {
  return (
    <div className="mt-6 rounded-[var(--radius-card)] border border-dashed border-border px-6 py-10 text-center">
      <p className="typo-body">{texto}</p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Categoría en pista
// ---------------------------------------------------------------------------

function PasosFase({ clase }: { clase: ClaseVivo }) {
  const pasos: ClaseVivo['fase'][] = clase.conFormatoA
    ? ['prepista', 'formato_a', 'individual', 'votacion']
    : ['prepista', 'votacion']
  const actual = pasos.indexOf(clase.fase)
  return (
    <ol className="flex flex-wrap items-center gap-1.5">
      {pasos.map((p, i) => {
        const hecho = actual > i || clase.fase === 'cerrada'
        const ahora = actual === i
        return (
          <li key={p} className="flex items-center gap-1.5">
            <span
              className={[
                'rounded-full px-2.5 py-1 text-[0.7rem] font-semibold tracking-wide',
                ahora
                  ? 'bg-gold text-bg'
                  : hecho
                    ? 'bg-gold/15 text-gold'
                    : 'border border-border text-muted',
              ].join(' ')}
            >
              {FASE_ETIQUETA[p]}
            </span>
            {i < pasos.length - 1 && <span className="h-px w-3 bg-border" aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}

function TarjetaEnPista({ clase, estilo }: { clase: ClaseVivo; estilo: EstiloJueces }) {
  const ninos = esDeNinos(clase)
  const votando = clase.fase === 'votacion'
  const resultado = resultadoDe(clase)
  const presentes = clase.ejemplares.filter((e) => !e.excusado && !e.noAsistio)
  const fuera = clase.ejemplares.filter((e) => e.excusado || e.noAsistio)
  const mostrarFinal = clase.fase === 'individual' || votando

  return (
    <article className="@container min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-gold/40 bg-surface shadow-[0_0_0_1px_rgba(212,175,55,0.08),0_20px_50px_-30px_rgba(212,175,55,0.45)]">
      <header className="border-b border-border bg-surface-elevated/60 px-5 py-4 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="typo-eyebrow">{eventoDeCategoria(clase)}</p>
          <PasosFase clase={clase} />
        </div>
        <h3 className="typo-name-lg mt-2">{nombreCategoria(clase)}</h3>
        <p className="typo-caption mt-1">
          {presentes.length} {presentes.length === 1 ? 'ejemplar en pista' : 'ejemplares en pista'}
          {mostrarFinal && ` · ${enLaFinal(clase).length} en la votación final`}
        </p>
      </header>

      <div className="space-y-6 px-5 py-5 md:px-6">
        {votando && <EstadoJueces clase={clase} estilo={estilo} />}

        {votando && clase.finalizados.length > 0 && (
          <div>
            <p className="typo-label">Libretas cerradas</p>
            <div className="mt-3 grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
              {clase.jueces
                .filter((j) => clase.finalizados.includes(j))
                .map((j) => (
                  <Libreta key={j} clase={clase} juez={j} estilo={estilo} ninos={ninos} />
                ))}
            </div>
          </div>
        )}

        {votando && resultado.conLugares && (
          <div>
            <p className="typo-label">Resultado preliminar · falta que la mesa técnica lo confirme</p>
            <div className="mt-3">
              <TablaVotos clase={clase} estilo={estilo} />
            </div>
          </div>
        )}

        {!(votando && resultado.conLugares) && (
          <div>
            <p className="typo-label">{mostrarFinal ? 'Ejemplares' : 'En pista'}</p>
            <ul className="mt-3 divide-y divide-border/70 overflow-hidden rounded-[10px] border border-border">
              {presentes.map((e) => (
                <FilaEjemplar key={e.numero} e={e} ninos={ninos} marca={mostrarFinal && e.escogido ? 'En la final' : null} />
              ))}
            </ul>
          </div>
        )}

        {fuera.length > 0 && <Fuera ejemplares={fuera} ninos={ninos} />}
      </div>
    </article>
  )
}

function EstadoJueces({ clase, estilo }: { clase: ClaseVivo; estilo: EstiloJueces }) {
  return (
    <div className="flex flex-wrap gap-2">
      {clase.jueces.map((j) => {
        const listo = clase.finalizados.includes(j)
        return (
          <span
            key={j}
            className={[
              'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium',
              listo ? 'border-gold/60 bg-gold/10 text-gold' : 'border-border text-muted',
            ].join(' ')}
          >
            {listo ? (
              <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden>
                <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <span className="size-2 animate-pulse rounded-full bg-muted" aria-hidden />
            )}
            {nombreJuez(j, estilo)} · {listo ? 'votó' : 'votando…'}
          </span>
        )
      })}
    </div>
  )
}

function Libreta({ clase, juez, estilo, ninos }: { clase: ClaseVivo; juez: number; estilo: EstiloJueces; ninos: boolean }) {
  const filas = libretaDe(clase, juez)
  return (
    <div className="fade-up rounded-[10px] border border-border bg-bg/60 p-4">
      <p className="text-sm font-semibold text-gold">{nombreJuez(juez, estilo)}</p>
      {filas.length === 0 ? (
        <p className="typo-caption mt-2">Sin lugares marcados.</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {filas.map((f) => (
            <li key={f.lugar} className="flex items-center gap-2 text-sm">
              <LazoLugar clase={clase} puesto={puestoDeLibreta(clase, f.lugar)} texto={etiquetaLugarLibreta(clase, f.lugar)} tam="sm" />
              {f.ejemplar ? (
                <span className="min-w-0 break-words">
                  <span className="mr-1.5 font-mono text-gold">#{f.ejemplar.numero}</span>
                  <span className="text-ink">{ninos ? formatNombre(f.ejemplar.montador) : formatNombre(f.ejemplar.nombre)}</span>
                </span>
              ) : (
                <span className="text-muted">No contempló</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function NumeroInsignia({ numero, grande = false }: { numero: number; grande?: boolean }) {
  return (
    <span
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-[8px] border border-gold/40 bg-gold/10 font-mono font-bold text-gold',
        grande ? 'size-11 text-lg' : 'size-9 text-base',
      ].join(' ')}
    >
      {numero}
    </span>
  )
}

function Nombres({
  e,
  ninos,
  envolver = false,
  detalleSoloAncho = false,
}: {
  e: EjemplarVivo
  ninos: boolean
  envolver?: boolean
  detalleSoloAncho?: boolean
}) {
  const principal = ninos ? formatNombre(e.montador) : formatNombre(e.nombre)
  const detalle = ninos
    ? `en ${formatNombre(e.nombre)}`
    : [e.montador && `Monta ${formatNombre(e.montador)}`, e.propietario && formatNombre(e.propietario)]
        .filter(Boolean)
        .join(' · ')
  return (
    <span className="min-w-0">
      <span className={`block font-semibold text-ink ${envolver ? 'break-words leading-snug' : 'truncate'}`}>{principal}</span>
      {detalle && (
        <span className={`typo-caption ${detalleSoloAncho ? 'hidden sm:block' : 'block'} ${envolver ? 'break-words' : 'truncate'}`}>
          {detalle}
        </span>
      )}
    </span>
  )
}

function FilaEjemplar({ e, ninos, marca }: { e: EjemplarVivo; ninos: boolean; marca: string | null }) {
  return (
    <li className="flex items-center gap-3 bg-bg/40 px-3 py-2.5">
      <NumeroInsignia numero={e.numero} />
      <Nombres e={e} ninos={ninos} />
      {marca && (
        <span className="ml-auto shrink-0 rounded-full bg-gold/15 px-2 py-0.5 text-[0.7rem] font-semibold text-gold">{marca}</span>
      )}
    </li>
  )
}

function Fuera({ ejemplares, ninos }: { ejemplares: EjemplarVivo[]; ninos: boolean }) {
  return (
    <p className="typo-caption">
      {ejemplares
        .map((e) => `#${e.numero} ${ninos ? formatNombre(e.montador) : formatNombre(e.nombre)} (${e.excusado ? 'excusado' : 'no se presentó'})`)
        .join(' · ')}
    </p>
  )
}

// ---------------------------------------------------------------------------
// Tabla de votos (hoja de cómputo pública)
// ---------------------------------------------------------------------------

function TablaVotos({ clase, estilo, compacta = false }: { clase: ClaseVivo; estilo: EstiloJueces; compacta?: boolean }) {
  const ninos = esDeNinos(clase)
  const { filas, conLugares } = resultadoDe(clase)
  const ejemplar = (n: number) => clase.ejemplares.find((e) => e.numero === n)

  if (filas.length === 0) {
    return <p className="typo-caption">Sin votación registrada.</p>
  }

  return (
    <div className="overflow-x-auto rounded-[10px] border border-border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-surface-elevated/70 text-left">
            <th className="typo-label px-1.5 py-2.5 sm:px-3">Lugar</th>
            <th className="typo-label px-1.5 py-2.5 sm:px-3">Ejemplar</th>
            {clase.jueces.map((j) => (
              <th key={j} className="typo-label px-1 py-2.5 text-center sm:px-2">
                {compacta ? (
                  `J${etiquetaJuez(j, estilo)}`
                ) : (
                  <>
                    <span className="sm:hidden">J{etiquetaJuez(j, estilo)}</span>
                    <span className="hidden sm:inline">{nombreJuez(j, estilo)}</span>
                  </>
                )}
              </th>
            ))}
            <th className="typo-label px-1.5 py-2.5 text-center sm:px-3">Suma</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const e = ejemplar(f.numero)
            return (
              <tr key={f.numero} className={`border-t border-border/70 ${f.puesto === 1 ? 'bg-gold/10' : ''}`}>
                <td className="whitespace-nowrap px-1.5 py-2.5 align-middle sm:px-3">
                  {f.puesto != null ? (
                    <LazoLugar clase={clase} puesto={f.puesto} tam="sm" />
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td className="px-1.5 py-2.5 sm:px-3">
                  <span className="flex items-center gap-2 sm:gap-2.5">
                    <span className="hidden sm:inline-flex">
                      <NumeroInsignia numero={f.numero} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-xs font-bold text-gold sm:hidden">#{f.numero}</span>
                      {e ? (
                        <Nombres e={e} ninos={ninos} envolver detalleSoloAncho />
                      ) : (
                        <span className="break-words">{formatNombre(f.nombre)}</span>
                      )}
                    </span>
                  </span>
                </td>
                {f.porJuez.map((valor, i) => {
                  const juez = clase.jueces[i]
                  const pendiente = clase.fase === 'votacion' && !clase.finalizados.includes(juez)
                  return (
                    <td key={juez} className="px-1 py-2.5 text-center font-mono text-base sm:px-2">
                      {pendiente ? (
                        <span className="text-muted">…</span>
                      ) : valor == null ? (
                        <span className="text-muted" title="No lo colocó: cuenta como último">
                          {conLugares ? (clase.esGranCampeonato ? '–' : '6') : '–'}
                        </span>
                      ) : (
                        <span className="text-ink">{celdaVoto(clase, valor)}</span>
                      )}
                    </td>
                  )
                })}
                <td className="px-1.5 py-2.5 text-center font-mono text-base font-semibold text-ink sm:px-3">
                  {conLugares && f.total != null ? f.total : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {clase.esGranCampeonato && (
        <p className="typo-caption border-t border-border/70 px-3 py-2">
          GC gran campeón · GCR reservado · F1 a F4 finalistas · NC no contempló. Gana la suma más baja.
        </p>
      )}
      {!clase.esGranCampeonato && (
        <p className="typo-caption border-t border-border/70 px-3 py-2">
          Cada juez marca del 1.º al 5.º. Si un juez no lo colocó, cuenta 6. Gana la suma más baja.
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Resultados ya cerrados
// ---------------------------------------------------------------------------

function cerradasRecientes(datos: DatosEnVivo): ClaseVivo[] {
  return datos.clases
    .filter((c) => c.fase === 'cerrada')
    .sort((a, b) => {
      const ta = a.cerradaEn ? Date.parse(a.cerradaEn) : 0
      const tb = b.cerradaEn ? Date.parse(b.cerradaEn) : 0
      if (ta !== tb) return tb - ta
      return (a.orden ?? 0) - (b.orden ?? 0)
    })
}

function Resultados({ datos }: { datos: DatosEnVivo }) {
  const [evento, setEvento] = useState<string>('Todas')
  const [busqueda, setBusqueda] = useState('')
  const cerradas = useMemo(() => cerradasRecientes(datos), [datos])
  const eventos = useMemo(() => {
    const vistos: string[] = []
    for (const c of cerradas) {
      const e = eventoDeCategoria(c)
      if (!vistos.includes(e)) vistos.push(e)
    }
    return ['Todas', ...vistos]
  }, [cerradas])

  const q = normalize(busqueda)
  const visibles = cerradas.filter((c) => {
    if (evento !== 'Todas' && eventoDeCategoria(c) !== evento) return false
    if (!q) return true
    if (normalize(nombreCategoria(c)).includes(q)) return true
    return c.ejemplares.some((e) =>
      [e.nombre, e.montador, e.propietario, e.criador, String(e.numero)].some((t) => normalize(t).includes(q)),
    )
  })

  return (
    <section>
      <TituloSeccion
        eyebrow="Resultados"
        titulo="Categorías juzgadas"
        extra={<span className="typo-caption">{cerradas.length} con resultado · la más reciente primero</span>}
      />
      {cerradas.length === 0 ? (
        <Vacio texto="Todavía no se ha cerrado ninguna categoría." />
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-2">
              {eventos.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEvento(e)}
                  className={[
                    'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                    evento === e ? 'border-gold bg-gold text-bg' : 'border-border text-muted hover:text-ink',
                  ].join(' ')}
                >
                  {e}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={busqueda}
              onChange={(ev) => setBusqueda(ev.target.value)}
              placeholder="Buscar caballo, montador, número…"
              className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-gold focus:outline-none md:w-72"
            />
          </div>
          {visibles.length === 0 ? (
            <Vacio texto="Nada coincide con la búsqueda." />
          ) : (
            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              {visibles.map((c) => (
                <TarjetaResultado key={c.id} clase={c} estilo={datos.competencia.estiloJueces} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Podio({ clase, max = Number.POSITIVE_INFINITY }: { clase: ClaseVivo; max?: number }) {
  const ninos = esDeNinos(clase)
  const { filas } = resultadoDe(clase)
  const con = filas.filter((f) => f.puesto != null).slice(0, max)
  if (con.length === 0) return <p className="typo-caption">Sin votación registrada.</p>
  return (
    <ol className="space-y-2">
      {con.map((f) => {
        const e = clase.ejemplares.find((x) => x.numero === f.numero)
        const p = f.puesto ?? 0
        return (
          <li key={f.numero} className="flex items-center gap-3">
            <LazoLugar clase={clase} puesto={p} />
            <span className="font-mono text-sm text-gold">#{f.numero}</span>
            {e ? <Nombres e={e} ninos={ninos} /> : <span className="text-ink">{formatNombre(f.nombre)}</span>}
            {f.total != null && <span className="ml-auto shrink-0 font-mono text-xs text-muted">suma {f.total}</span>}
          </li>
        )
      })}
    </ol>
  )
}

function TarjetaResultado({ clase, estilo }: { clase: ClaseVivo; estilo: EstiloJueces }) {
  const [abierta, setAbierta] = useState(false)
  const ninos = esDeNinos(clase)
  const fuera = clase.ejemplares.filter((e) => e.excusado || e.noAsistio)
  return (
    <article className={`min-w-0 rounded-[var(--radius-card)] border bg-surface ${clase.esGranCampeonato ? 'border-gold/50' : 'border-border'}`}>
      <div className="px-5 pt-5">
        <div className="flex items-center justify-between gap-2">
          <p className="typo-eyebrow">{eventoDeCategoria(clase)}</p>
          {clase.cerradaEn && <span className="typo-caption">Cerrada {hora(clase.cerradaEn)}</span>}
        </div>
        <h3 className="typo-name mt-1.5">{nombreCategoria(clase)}</h3>
        {clase.primeroDesierto && (
          <p className="mt-2 rounded-[8px] border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs text-gold">
            Primer lugar desierto: los jueces no otorgaron el primero.
          </p>
        )}
      </div>
      <div className="px-5 py-4">
        <Podio clase={clase} />
        {fuera.length > 0 && (
          <div className="mt-3">
            <Fuera ejemplares={fuera} ninos={ninos} />
          </div>
        )}
      </div>
      {clase.votos.length > 0 && (
        <div className="border-t border-border px-3 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setAbierta((v) => !v)}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-gold/50 bg-gold/10 px-4 text-sm font-semibold text-gold active:bg-gold/20 sm:w-auto sm:hover:bg-gold/15"
            aria-expanded={abierta}
          >
            {abierta ? 'Ocultar votos de los jueces' : 'Ver votos de cada juez'}
            <span aria-hidden="true" className={`transition-transform ${abierta ? 'rotate-180' : ''}`}>▾</span>
          </button>
          {abierta && (
            <div className="mt-3">
              <TablaVotos clase={clase} estilo={estilo} compacta />
            </div>
          )}
        </div>
      )}
    </article>
  )
}

// ---------------------------------------------------------------------------
// Pantalla grande (proyector o televisor)
// ---------------------------------------------------------------------------

function VistaPantalla({ datos }: { datos: DatosEnVivo }) {
  const enPista = clasesEnPista(datos)
  const recientes = cerradasRecientes(datos).slice(0, 4)
  const estilo = datos.competencia.estiloJueces

  return (
    <div className="container-app grid gap-6 py-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <section>
        <TituloSeccion eyebrow="Ahora" titulo="En pista" />
        {enPista.length === 0 ? (
          <Vacio texto="En espera de la siguiente categoría." />
        ) : (
          <div className={`mt-4 grid gap-5 ${enPista.length > 1 ? 'lg:grid-cols-2' : ''}`}>
            {enPista.map((c) => (
              <TarjetaEnPista key={c.id} clase={c} estilo={estilo} />
            ))}
          </div>
        )}
      </section>
      <aside>
        <TituloSeccion eyebrow="Resultados" titulo="Últimas categorías" />
        <div className="mt-4 space-y-4">
          {recientes.length === 0 ? (
            <Vacio texto="Aún no hay resultados." />
          ) : (
            recientes.map((c) => (
              <article key={c.id} className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="typo-eyebrow">{eventoDeCategoria(c)}</p>
                  {c.cerradaEn && <span className="typo-caption">{hora(c.cerradaEn)}</span>}
                </div>
                <h3 className="typo-name mt-1">{nombreCategoria(c)}</h3>
                <div className="mt-3">
                  <Podio clase={c} />
                </div>
              </article>
            ))
          )}
        </div>
      </aside>
    </div>
  )
}
