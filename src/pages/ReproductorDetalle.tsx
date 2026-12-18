import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { StatSummary } from '../components/StatSummary'
import { YearFilter } from '../components/YearFilter'
import { formatNombre, formatPoints } from '../lib/format'
import { anioPorDefecto, cargarAniosPublicos, cargarCaballo, cargarDetalleReproductor } from '../lib/publico'
import { supabaseConfigurado } from '../lib/supabase'
import type { EntradaReproductor, HijoReproductor } from '../types/publico'

export function ReproductorDetalle() {
  const { id: idParam } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = idParam ? decodeURIComponent(idParam) : ''
  const yearParam = Number(searchParams.get('year'))

  const [anios, setAnios] = useState<number[]>([])
  const [year, setYear] = useState<number | null>(Number.isFinite(yearParam) && yearParam > 0 ? yearParam : null)
  const [nombre, setNombre] = useState('')
  const [padre, setPadre] = useState<string | null>(null)
  const [codigo, setCodigo] = useState<string | null>(null)
  const [reproductor, setReproductor] = useState<EntradaReproductor | null>(null)
  const [hijos, setHijos] = useState<HijoReproductor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
        const years = lista.map((a) => a.anio)
        setAnios(years)
        setYear((actual) => (actual && years.includes(actual) ? actual : anioPorDefecto(lista)))
      })
      .catch((err: Error) => {
        if (!cancel) setError(err.message)
      })
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!id || id.startsWith('nombre:')) return
    let cancel = false
    cargarCaballo(id)
      .then((ficha) => {
        if (cancel || !ficha) return
        setNombre((actual) => actual || ficha.nombre)
        setPadre((actual) => actual ?? ficha.padre)
        setCodigo(ficha.codigo)
      })
      .catch(() => {
        /* el detalle del año puede bastar aunque la ficha no cargue */
      })
    return () => {
      cancel = true
    }
  }, [id])

  useEffect(() => {
    if (!year || !id) {
      setLoading(false)
      if (!id) setError('Reproductor no encontrado')
      return
    }
    let cancel = false
    setLoading(true)
    setError(null)
    cargarDetalleReproductor(year, id)
      .then((detalle) => {
        if (cancel) return
        setReproductor(detalle?.reproductor ?? null)
        setHijos(detalle?.hijos ?? [])
        if (detalle?.reproductor) {
          setNombre(detalle.reproductor.name)
          setPadre(detalle.reproductor.padre)
          setCodigo(detalle.reproductor.codigo)
        }
      })
      .catch((err: Error) => {
        if (!cancel) {
          setReproductor(null)
          setHijos([])
          setError(err.message || 'No se pudo cargar el reproductor.')
        }
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })
    return () => {
      cancel = true
    }
  }, [year, id])

  const titulo = nombre || (id.startsWith('nombre:') ? formatNombre(id.slice('nombre:'.length)) : '')

  if (error && !titulo) {
    return (
      <div className="container-app page-shell text-center">
        <h1 className="typo-page">Reproductor no encontrado</h1>
        <p className="typo-meta mt-3">{error}</p>
        <Link to="/ranking?vista=reproductor" className="typo-meta mt-6 inline-block font-medium text-gold hover:text-gold-soft">
          Volver al ranking
        </Link>
      </div>
    )
  }

  if (!loading && !error && !titulo && !reproductor) {
    return (
      <div className="container-app page-shell text-center">
        <h1 className="typo-page">Reproductor no encontrado</h1>
        <p className="typo-meta mt-3">No hay un reproductor con ese registro.</p>
        <Link to="/ranking?vista=reproductor" className="typo-meta mt-6 inline-block font-medium text-gold hover:text-gold-soft">
          Volver al ranking
        </Link>
      </div>
    )
  }

  return (
    <div>
      <section className="border-b border-border bg-surface/30">
        <div className="container-app py-10 md:py-14">
          <Link
            to="/ranking?vista=reproductor"
            className="typo-meta mb-4 inline-block font-medium transition-colors hover:text-gold"
          >
            ← Volver al ranking
          </Link>
          <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="typo-caption">Reproductor del año</p>
              <h1 className="typo-page mt-2">{titulo || 'Cargando…'}</h1>
              <p className="typo-meta mt-2">
                {padre ? `Hijo de ${padre}. ` : ''}
                Puntos de sus hijos{year ? ` en ${year}` : ''}.
              </p>
              {codigo ? (
                <Link
                  to={`/caballo/${encodeURIComponent(codigo)}`}
                  className="typo-meta mt-3 inline-block font-medium text-gold hover:text-gold-soft"
                >
                  Ver ficha del reproductor
                </Link>
              ) : null}
            </div>
            {year ? (
              <YearFilter
                value={year}
                years={anios}
                onChange={(siguiente) => {
                  setYear(siguiente)
                  setSearchParams({ year: String(siguiente) }, { replace: true })
                }}
              />
            ) : null}
          </div>
        </div>
      </section>

      <section className="container-app page-shell space-y-8">
        {loading ? (
          <p className="typo-meta">Cargando puntos…</p>
        ) : error ? (
          <p className="typo-meta">{error}</p>
        ) : !reproductor ? (
          <p className="typo-meta">No hay hijos con puntos de este reproductor en {year}.</p>
        ) : (
          <>
            <StatSummary
              items={[
                { label: `Puntos en ${year}`, value: formatPoints(reproductor.points) },
                { label: 'Hijos con puntos', value: String(reproductor.hijos) },
                { label: 'Posición', value: String(reproductor.position) },
              ]}
            />

            <div>
              <h2 className="typo-section">Hijos que sumaron puntos</h2>
              <p className="typo-meta mt-2">Cada hijo, con los puntos que aportó en {year}.</p>
              <div className="mt-6 overflow-hidden rounded-[12px] border border-border">
                <div className="divide-y divide-border">
                  {hijos.map((hijo) => (
                    <Link
                      key={hijo.id}
                      to={`/caballo/${encodeURIComponent(hijo.id)}?year=${year}`}
                      className="flex flex-col gap-3 bg-bg/40 px-5 py-4 transition-colors hover:bg-surface-elevated sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="typo-name text-base">{hijo.name}</p>
                        <p className="typo-meta mt-1">
                          {[hijo.owner !== '—' ? hijo.owner : '', hijo.stable !== '—' ? hijo.stable : '']
                            .filter(Boolean)
                            .join(' · ') || 'Sin expositor registrado'}
                          {` · ${hijo.salidas} ${hijo.salidas === 1 ? 'salida' : 'salidas'}`}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="typo-label">Puntos</p>
                        <p className="typo-points text-gold">{formatPoints(hijo.points)}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
