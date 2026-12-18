import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { formatNombre } from '../lib/format'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { FilterGroup } from '../components/FilterChips'
import { PageHeader } from '../components/PageHeader'
import { PeopleTable } from '../components/PeopleTable'
import { RankTable } from '../components/RankTable'
import { ReproductorTable } from '../components/ReproductorTable'
import { SearchInput } from '../components/SearchInput'
import { RankTableSkeleton } from '../components/Skeleton'
import { YearFilter } from '../components/YearFilter'
import { matchesSearch } from '../lib/normalize'
import {
  CAMPEONATOS,
  MODALIDADES,
  SEXOS,
  etiquetaCampeonato,
  etiquetaModalidad,
  etiquetaSexo,
  type CampeonatoEdad,
  type Modalidad,
  type SexoEjemplar,
} from '../lib/campeonato'
import { supabaseConfigurado } from '../lib/supabase'
import {
  ROLES_PERSONA,
  anioPorDefecto,
  cargarAniosPublicos,
  cargarCalendario,
  cargarCategorias,
  cargarClases,
  cargarClasesJinetes,
  cargarRankingCampeonato,
  cargarRankingCategoria,
  cargarRankingCompetencia,
  cargarRankingPersonas,
  cargarRankingReproductores,
  esRolPersona,
} from '../lib/publico'
import type {
  AnioRanking,
  CategoriaAnio,
  ClaseAnio,
  ClaseJinete,
  CompetenciaResumen,
  EntradaPersona,
  EntradaRanking,
  EntradaReproductor,
  ModoRanking,
} from '../types/publico'

const modosCaballo: { value: ModoRanking; label: string }[] = [
  { value: 'campeonato', label: 'Ranking' },
  { value: 'categoria', label: 'Por categoría' },
  { value: 'competencia', label: 'Por competencia' },
  { value: 'reproductor', label: 'Reproductor del año' },
]

const modosPersona: { value: ModoRanking; label: string }[] = ROLES_PERSONA.map((r) => ({
  value: r.value,
  label: r.label,
}))

const modalidadesExpositor: { value: Modalidad | 'general'; label: string }[] = [
  { value: 'general', label: 'General' },
  ...MODALIDADES,
]

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}) {
  return (
    <label className="block min-w-[16rem] flex-1">
      <span className="typo-label mb-2 block">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="typo-body w-full rounded-[12px] border border-border bg-surface px-3.5 py-3 text-ink transition-colors duration-200 focus:border-gold/50 focus:outline-none"
      >
        {children}
      </select>
    </label>
  )
}

function modoInicial(valor: string | null): ModoRanking {
  if (
    valor === 'campeonato' ||
    valor === 'categoria' ||
    valor === 'competencia' ||
    valor === 'reproductor' ||
    esRolPersona(valor ?? undefined)
  ) {
    return valor as ModoRanking
  }
  return 'campeonato'
}

export function Ranking() {
  const [searchParams] = useSearchParams()
  const [anios, setAnios] = useState<AnioRanking[]>([])
  const [year, setYear] = useState<number | null>(null)
  const [modo, setModo] = useState<ModoRanking>(() => modoInicial(searchParams.get('vista')))
  const [modalidad, setModalidad] = useState<Modalidad>('paso_fino')
  const [modalidadExpositor, setModalidadExpositor] = useState<Modalidad | 'general'>('general')
  const [campeonato, setCampeonato] = useState<CampeonatoEdad>('general')
  const [sexo, setSexo] = useState<SexoEjemplar>('M')
  const [tipo, setTipo] = useState('')
  const [clase, setClase] = useState('')
  const [categorias, setCategorias] = useState<CategoriaAnio[]>([])
  const [clases, setClases] = useState<ClaseAnio[]>([])
  const [competenciaId, setCompetenciaId] = useState('')
  const [competencias, setCompetencias] = useState<CompetenciaResumen[]>([])
  const [ranking, setRanking] = useState<EntradaRanking[]>([])
  const [reproductores, setReproductores] = useState<EntradaReproductor[]>([])
  const [personas, setPersonas] = useState<EntradaPersona[]>([])
  const [clasesJinete, setClasesJinete] = useState<ClaseJinete[]>([])
  const [claseJinete, setClaseJinete] = useState('')
  const [compPersona, setCompPersona] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const deferredQuery = useDeferredValue(query)
  const yearList = anios.map((a) => a.anio)
  const rolPersona = esRolPersona(modo) ? modo : null
  const rolInfo = ROLES_PERSONA.find((r) => r.value === rolPersona)

  useEffect(() => {
    if (!supabaseConfigurado) {
      setLoading(false)
      setError('Falta la conexión con Supabase.')
      return
    }
    let cancel = false
    cargarAniosPublicos()
      .then((lista) => {
        if (cancel) return
        setAnios(lista)
        setYear(anioPorDefecto(lista))
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message)
      })
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!year) return
    let cancel = false
    Promise.all([cargarCategorias(year), cargarCalendario(year)])
      .then(([cats, comps]) => {
        if (cancel) return
        setCategorias(cats)
        setTipo((actual) => (cats.some((c) => c.tipo === actual) ? actual : cats[0]?.tipo ?? ''))
        setCompetencias(comps)
        setCompetenciaId((actual) => (comps.some((c) => c.id === actual) ? actual : comps[0]?.id ?? ''))
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message)
      })
    return () => {
      cancel = true
    }
  }, [year])

  useEffect(() => {
    if (!year || !tipo) {
      setClases([])
      return
    }
    let cancel = false
    cargarClases(year, tipo)
      .then((lista) => {
        if (cancel) return
        setClases(lista)
        setClase((actual) => (lista.some((c) => c.clase === actual) ? actual : ''))
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message)
      })
    return () => {
      cancel = true
    }
  }, [year, tipo])

  useEffect(() => {
    if (!year) return
    let cancel = false
    cargarClasesJinetes(year)
      .then((lista) => {
        if (cancel) return
        setClasesJinete(lista)
        setClaseJinete((actual) => (lista.some((c) => c.clase === actual) ? actual : lista[0]?.clase ?? ''))
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message)
      })
    setCompPersona('')
    return () => {
      cancel = true
    }
  }, [year])

  useEffect(() => {
    if (!year) return
    let cancel = false
    setLoading(true)
    setError(null)

    if (modo === 'reproductor') {
      cargarRankingReproductores(year)
        .then((filas) => {
          if (!cancel) setReproductores(filas)
        })
        .catch((err: Error) => {
          if (!cancel) {
            setReproductores([])
            setError(err.message || 'No se pudo cargar el ranking.')
          }
        })
        .finally(() => {
          if (!cancel) setLoading(false)
        })
      return () => {
        cancel = true
      }
    }

    if (rolPersona) {
      const comp = competencias.find((c) => c.id === compPersona)
      const pedirPersonas =
        rolPersona === 'jinete' && !claseJinete
          ? Promise.resolve([])
          : cargarRankingPersonas(year, rolPersona, {
              categoria:
                rolPersona === 'jinete'
                  ? claseJinete
                  : rolPersona === 'propietario' && modalidadExpositor !== 'general'
                    ? modalidadExpositor
                    : '',
              fecha: comp?.fecha,
              lugar: comp?.lugarClave,
            })
      pedirPersonas
        .then((filas) => {
          if (!cancel) setPersonas(filas)
        })
        .catch((err: Error) => {
          if (!cancel) {
            setPersonas([])
            setError(err.message || 'No se pudo cargar el ranking.')
          }
        })
        .finally(() => {
          if (!cancel) setLoading(false)
        })
      return () => {
        cancel = true
      }
    }

    const pedir =
      modo === 'campeonato'
        ? cargarRankingCampeonato(year, modalidad, sexo, campeonato)
        : modo === 'categoria' && tipo
          ? cargarRankingCategoria(year, tipo, clase || undefined)
          : modo === 'competencia' && competenciaId
            ? (() => {
                const actual = competencias.find((c) => c.id === competenciaId)
                if (actual && actual.resultados > 0) {
                  return cargarRankingCompetencia(year, actual.fecha, actual.lugarClave)
                }
                return Promise.resolve([])
              })()
            : Promise.resolve([])

    pedir
      .then((filas) => {
        if (cancel) return
        setRanking(filas)
      })
      .catch((err: Error) => {
        if (!cancel) {
          setRanking([])
          setError(err.message || 'No se pudo cargar el ranking.')
        }
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })

    return () => {
      cancel = true
    }
  }, [year, modo, rolPersona, modalidad, modalidadExpositor, sexo, campeonato, tipo, clase, competenciaId, competencias, claseJinete, compPersona])

  const filtered = useMemo(() => {
    return ranking.filter((horse) =>
      matchesSearch(`${horse.name} ${horse.owner} ${horse.stable}`, deferredQuery),
    )
  }, [ranking, deferredQuery])

  const reproductoresFiltrados = useMemo(
    () => reproductores.filter((fila) => matchesSearch(`${fila.name} ${fila.padre ?? ''}`, deferredQuery)),
    [reproductores, deferredQuery],
  )

  const personasFiltradas = useMemo(
    () => personas.filter((p) => matchesSearch(p.nombre, deferredQuery)),
    [personas, deferredQuery],
  )
  const conResultados = competencias.filter((c) => c.resultados > 0)
  const compPersonaActual = competencias.find((c) => c.id === compPersona)
  const total = rolPersona
    ? personasFiltradas.length
    : modo === 'reproductor'
      ? reproductoresFiltrados.length
      : filtered.length

  const searching = query !== deferredQuery
  const isFiltering = Boolean(query.trim())
  const competenciaActual = competencias.find((c) => c.id === competenciaId)
  const anioActual = anios.find((a) => a.anio === year)
  const sinPuntos = Boolean(year && anioActual && anioActual.puntos === 0)
  const sinPuntosFecha = Boolean(
    modo === 'competencia' && competenciaActual && competenciaActual.resultados === 0,
  )

  const detalleExpositor =
    rolPersona === 'propietario'
      ? modalidadExpositor === 'general'
        ? ' · General, todas las modalidades'
        : ` · ${etiquetaModalidad(modalidadExpositor)}`
      : ''

  const descripcion = modo === 'reproductor'
    ? `Cada reproductor suma los puntos que sacaron sus hijos${year ? ` en ${year}` : ''}.`
    : rolPersona
    ? `Puntos de ${rolInfo?.plural ?? ''}${
        rolPersona === 'jinete' && claseJinete ? ` · ${formatNombre(claseJinete)}` : ''
      }${detalleExpositor}${compPersonaActual ? ` en ${compPersonaActual.nombre} (${compPersonaActual.fecha})` : ` en ${year ?? ''}`}.`
    : sinPuntosFecha
    ? `${competenciaActual?.nombre ?? 'Esta fecha'} está en el calendario, pero todavía no tiene resultados.`
    : sinPuntos
    ? `Hay calendario de ${year}, pero todavía no hay resultados con puntos de ese año.`
      : modo === 'campeonato'
        ? `${etiquetaModalidad(modalidad)} · Ranking ${etiquetaCampeonato(campeonato)} · ${etiquetaSexo(sexo)}${year ? ` (${year})` : ''}.`
        : modo === 'categoria' && tipo
          ? `Todos los caballos que compitieron en ${tipo}${clase ? ` · ${formatNombre(clase)}` : ''} (${year ?? ''}), ordenados por puntos.`
        : modo === 'competencia' && competenciaActual
          ? `Resultados de ${competenciaActual.nombre} en ${competenciaActual.lugar}.`
          : `Clasificación por puntos acumulados${year ? ` en ${year}` : ''}.`

  return (
    <div className="container-app page-shell">
      <PageHeader
        eyebrow="Leaderboard"
        title="Ranking de puntuaciones"
        description={descripcion}
        action={year ? <YearFilter value={year} years={yearList} onChange={setYear} /> : null}
      >
        <p className="typo-meta mt-3">
          Resultados con puntos hasta la última competencia cargada.{' '}
          <Link to="/caballos" className="font-medium text-gold hover:text-gold-soft">
            Ir al directorio
          </Link>
        </p>
      </PageHeader>

      <div className="mb-6 space-y-4">
        <div className="rounded-[12px] border border-border bg-surface/40 p-4">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:gap-10">
            <FilterGroup label="Caballos" value={modo} options={modosCaballo} onChange={setModo} />
            <FilterGroup label="Personas" value={modo} options={modosPersona} onChange={setModo} />
          </div>
        </div>

        <div className="space-y-4 rounded-[12px] border border-border bg-bg/40 px-4 py-4">
          {modo === 'categoria' ? (
            <>
              <FilterGroup
                label="Categoría"
                value={tipo}
                options={categorias.map((c) => ({ value: c.tipo, label: c.tipo }))}
                onChange={setTipo}
              />
              {clases.length > 0 ? (
                <SelectField label="Clase" value={clase} onChange={setClase}>
                  <option value="">Todas las clases de {tipo}</option>
                  {clases.map((c) => (
                    <option key={c.clase} value={c.clase}>
                      {formatNombre(c.clase)} ({c.caballos})
                    </option>
                  ))}
                </SelectField>
              ) : null}
            </>
          ) : null}

          {modo === 'campeonato' ? (
            <>
              <FilterGroup label="Modalidad" value={modalidad} options={MODALIDADES} onChange={setModalidad} />
              <FilterGroup
                label="Edad"
                value={campeonato}
                options={CAMPEONATOS.map((c) => ({ value: c.value, label: `${c.label} · ${c.detalle}` }))}
                onChange={setCampeonato}
              />
              <FilterGroup label="Sexo" value={sexo} options={SEXOS} onChange={setSexo} />
            </>
          ) : null}

          {modo === 'competencia' ? (
            <SelectField label="Competencia" value={competenciaId} onChange={setCompetenciaId}>
              {competencias.length === 0 ? (
                <option value="">No hay competencias en el calendario de este año</option>
              ) : (
                competencias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fecha} · {c.nombre} · {c.lugar}
                    {c.resultados > 0 ? '' : ' (sin puntos)'}
                  </option>
                ))
              )}
            </SelectField>
          ) : null}

          {rolPersona === 'propietario' ? (
            <div className="space-y-2">
              <FilterGroup
                label="Modalidad"
                value={modalidadExpositor}
                options={modalidadesExpositor}
                onChange={setModalidadExpositor}
              />
              {modalidadExpositor === 'general' ? (
                <p className="typo-caption">General reúne todas las modalidades. Cada una muestra solo sus puntos.</p>
              ) : null}
            </div>
          ) : null}

          {rolPersona === 'jinete' ? (
            <SelectField label="Clase" value={claseJinete} onChange={setClaseJinete}>
              {clasesJinete.length === 0 ? (
                <option value="">No hay clases de jinetes o amazonas con puntos este año</option>
              ) : (
                clasesJinete.map((c) => (
                  <option key={c.clase} value={c.clase}>
                    {c.nombre} ({c.personas})
                  </option>
                ))
              )}
            </SelectField>
          ) : null}

          {modo === 'reproductor' ? (
            <p className="typo-caption">
              El primero de esta lista es el reproductor del año. Cada padre suma los puntos de sus hijos.
            </p>
          ) : null}

          {rolPersona ? (
            <SelectField label="Competencia" value={compPersona} onChange={setCompPersona}>
              <option value="">Todo el año {year ?? ''}</option>
              {conResultados.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fecha} · {c.nombre} · {c.lugar}
                </option>
              ))}
            </SelectField>
          ) : null}
        </div>

        <SearchInput
          value={query}
          onChange={setQuery}
          label="Buscar en ranking"
          placeholder={
            rolPersona
              ? `Buscar ${rolInfo?.singular ?? 'persona'} por nombre…`
              : modo === 'reproductor'
                ? 'Buscar reproductor por nombre…'
                : 'Buscar por caballo, expositor o criador…'
          }
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="typo-meta">
          {loading || searching
            ? 'Actualizando resultados…'
              : rolPersona
              ? `${total} ${total === 1 ? 'persona' : 'personas'}`
              : modo === 'reproductor'
                ? `${total} ${total === 1 ? 'reproductor' : 'reproductores'}`
                : `${total} ${total === 1 ? 'caballo' : 'caballos'}`}
          {!loading && !searching && isFiltering ? ' con estos filtros' : ''}
        </p>
        {isFiltering && !loading ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="typo-meta font-medium text-gold transition-colors hover:text-gold-soft"
          >
            Limpiar búsqueda
          </button>
        ) : null}
      </div>

      {error ? (
        <EmptyState title="No se pudo cargar el ranking" description={error} />
      ) : loading || !year ? (
        <RankTableSkeleton />
      ) : modo === 'reproductor' ? (
        reproductoresFiltrados.length === 0 ? (
          <EmptyState
            title="No hay reproductores con puntos"
            description={
              isFiltering
                ? 'Prueba con otro nombre.'
                : 'No hay hijos con puntos registrados este año. Prueba con otro año.'
            }
          />
        ) : (
          <ReproductorTable rows={reproductoresFiltrados} year={year} />
        )
      ) : rolPersona ? (
        personasFiltradas.length === 0 ? (
          <EmptyState
            title={`No hay ${rolInfo?.plural ?? 'personas'} con puntos`}
            description={
              isFiltering
                ? 'Prueba con otro nombre.'
                : 'No hay puntos registrados con estos filtros. Prueba con otro año o competencia.'
            }
          />
        ) : (
          <PeopleTable people={personasFiltradas} rol={rolPersona} year={year} />
        )
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            sinPuntosFecha
              ? 'Esta competencia no tiene ranking'
              : sinPuntos
                ? `Sin ranking en ${year}`
                : 'No hay caballos con estos filtros'
          }
          description={
            sinPuntosFecha || sinPuntos
              ? 'Esta fecha está en el calendario, pero sus resultados todavía no se han cargado.'
              : 'Prueba con otra modalidad, otra categoría o el otro sexo.'
          }
          action={
            sinPuntosFecha || sinPuntos ? (
              <Link
                to="/competencias"
                className="typo-btn rounded-[12px] bg-gold px-5 py-2.5 text-bg transition-colors hover:bg-gold-soft"
              >
                Ver calendario {year}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setModo('campeonato')
                }}
                className="typo-btn rounded-[12px] bg-gold px-5 py-2.5 text-bg transition-colors hover:bg-gold-soft"
              >
                Ver ranking
              </button>
            )
          }
        />
      ) : (
        <RankTable horses={filtered} year={year} showPlace={modo === 'competencia'} />
      )}
    </div>
  )
}