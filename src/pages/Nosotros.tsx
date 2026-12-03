import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'
import { Skeleton } from '../components/Skeleton'
import {
  cargarDirectiva,
  etiquetaCargo,
  ordenarMesa,
  ordenarVocales,
  type MiembroDirectiva,
} from '../lib/directiva'
import { formatNombre } from '../lib/format'
import { supabaseConfigurado } from '../lib/supabase'

export function Nosotros() {
  const [miembros, setMiembros] = useState<MiembroDirectiva[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const titulo = document.title
    document.title = 'Nosotros — ADOPASO'
    return () => {
      document.title = titulo
    }
  }, [])

  useEffect(() => {
    if (!supabaseConfigurado) {
      setError('Falta la conexión con Supabase.')
      setMiembros([])
      return
    }
    let vigente = true
    cargarDirectiva({ soloActivos: true })
      .then((lista) => {
        if (vigente) setMiembros(lista)
      })
      .catch(() => {
        if (!vigente) return
        setError('No se pudo cargar la directiva.')
        setMiembros([])
      })
    return () => {
      vigente = false
    }
  }, [])

  const mesa = miembros ? ordenarMesa(miembros) : []
  const vocales = miembros ? ordenarVocales(miembros) : []

  return (
    <div className="container-app page-shell">
      <PageHeader
        eyebrow="Asociación"
        title="Nosotros"
        description="Quiénes administran la Asociación Dominicana de Caballos de Paso."
      />

      {error ? (
        <EmptyState title="No se pudo mostrar la directiva" description={error} />
      ) : miembros === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" role="status" aria-label="Cargando directiva">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
          <span className="sr-only">Cargando…</span>
        </div>
      ) : mesa.length === 0 && vocales.length === 0 ? (
        <EmptyState
          title="La directiva todavía no está publicada"
          description="Cuando la asociación cargue sus miembros, aparecerán en esta página."
        />
      ) : (
        <div className="space-y-14">
          {mesa.length > 0 ? (
            <section aria-labelledby="directiva-mesa">
              <h2 id="directiva-mesa" className="typo-section">
                Directiva
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {mesa.map((miembro) => (
                  <article
                    key={miembro.id}
                    className={[
                      'rounded-[12px] border bg-surface p-5',
                      miembro.cargo === 'presidente' ? 'border-gold/50' : 'border-border',
                    ].join(' ')}
                  >
                    <p className="typo-eyebrow">{etiquetaCargo(miembro.cargo)}</p>
                    <h3 className="typo-name-lg mt-3">{formatNombre(miembro.nombre)}</h3>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {vocales.length > 0 ? (
            <section aria-labelledby="directiva-vocales">
              <h2 id="directiva-vocales" className="typo-section">
                Vocales
              </h2>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {vocales.map((miembro) => (
                  <li
                    key={miembro.id}
                    className="rounded-[12px] border border-border bg-surface px-5 py-4"
                  >
                    <p className="typo-label">Vocal</p>
                    <p className="typo-name mt-2">{formatNombre(miembro.nombre)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  )
}
