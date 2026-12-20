import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatNombre } from '../lib/format'
import {
  cargarEnVivo,
  clasesEnPista,
  esDeNinos,
  eventoDeCategoria,
  resultadoDe,
  tituloLugar,
  type ClaseVivo,
  type EnVivo,
  nombreCategoria,
} from '../lib/enVivo'
import { LazoLugar } from './LazoLugar'

/** En la portada basta con leer cada 20 segundos. */
const REFRESCO_MS = 20000
/** Una competencia «en curso» de hace más días ya no se anuncia (pudo quedar sin cerrar en el sistema). */
const DIAS_VIGENTE = 2

function hoyRD(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' })
}

function vigente(d: EnVivo | null): d is EnVivo {
  if (!d || d.competencia.estado !== 'en_curso' || !d.competencia.fecha) return false
  const dias = (Date.parse(hoyRD()) - Date.parse(d.competencia.fecha)) / 86400000
  return dias >= 0 && dias <= DIAS_VIGENTE
}

const FASE: Record<ClaseVivo['fase'], string> = {
  prepista: 'Pre-pista',
  formato_a: 'Formato A',
  individual: 'Recorrido individual',
  votacion: 'Votación',
  cerrada: 'Cerrada',
}

/** Bloque destacado arriba de la portada, solo mientras hay una competencia en vivo. */
export function EnVivoPortada() {
  const [datos, setDatos] = useState<EnVivo | null>(null)

  useEffect(() => {
    let cancel = false
    const leer = () => {
      if (document.visibilityState !== 'visible') return
      cargarEnVivo()
        .then((d) => {
          if (!cancel) setDatos(d)
        })
        .catch(() => {
          /* sin conexión: la portada sigue como siempre */
        })
    }
    leer()
    const id = window.setInterval(leer, REFRESCO_MS)
    return () => {
      cancel = true
      window.clearInterval(id)
    }
  }, [])

  if (!vigente(datos)) return null

  const enPista = clasesEnPista(datos)
  const ultima = datos.clases
    .filter((c) => c.fase === 'cerrada' && c.cerradaEn)
    .sort((a, b) => Date.parse(b.cerradaEn ?? '') - Date.parse(a.cerradaEn ?? ''))[0]
  const ganador = ultima ? resultadoDe(ultima).filas.find((f) => f.puesto != null) : undefined
  const ejemplarGanador = ultima && ganador ? ultima.ejemplares.find((e) => e.numero === ganador.numero) : undefined

  return (
    <section className="relative isolate overflow-hidden border-b border-gold/30 bg-surface">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,rgba(206,17,38,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(212,175,55,0.16),transparent_60%)]"
      />
      <div className="container-app grid gap-6 py-6 md:py-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-flag-red px-3 py-1 text-xs font-bold tracking-[0.18em] text-white">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-white" />
            </span>
            EN VIVO AHORA
          </span>
          <h2 className="typo-section mt-3">{datos.competencia.nombre}</h2>
          {datos.competencia.lugar && <p className="typo-meta mt-1">{datos.competencia.lugar}</p>}
          <Link
            to="/en-vivo"
            className="typo-btn mt-5 inline-flex items-center justify-center gap-2 rounded-[12px] bg-gold px-6 py-3 text-bg transition-colors duration-200 hover:bg-gold-soft"
          >
            Ver la competencia en vivo
            <span aria-hidden>→</span>
          </Link>
        </div>

        <div className="min-w-0 rounded-[12px] border border-border bg-bg/50 p-4">
          <p className="typo-label">En pista ahora</p>
          {enPista.length === 0 ? (
            <p className="typo-meta mt-2">Esperando la siguiente categoría.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {enPista.slice(0, 3).map((c) => (
                <li key={c.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold text-ink">{nombreCategoria(c)}</span>
                  <span className="shrink-0 text-xs font-medium text-gold">{FASE[c.fase]}</span>
                </li>
              ))}
              {enPista.length > 3 && <li className="typo-caption">y {enPista.length - 3} más</li>}
            </ul>
          )}
        </div>

        <div className="min-w-0 rounded-[12px] border border-border bg-bg/50 p-4">
          <p className="typo-label">Último resultado</p>
          {ultima && ganador ? (
            <div className="mt-2">
              <p className="typo-caption">
                {eventoDeCategoria(ultima)} · {nombreCategoria(ultima)}
              </p>
              <p className="mt-1 flex items-center gap-2">
                <LazoLugar clase={ultima} puesto={ganador.puesto ?? 1} tam="sm" />
                <span className="shrink-0 text-sm font-bold text-gold">{tituloLugar(ultima, ganador.puesto ?? 1)}</span>
                <span className="min-w-0 truncate font-semibold text-ink">
                  {ejemplarGanador && esDeNinos(ultima)
                    ? formatNombre(ejemplarGanador.montador)
                    : formatNombre(ejemplarGanador?.nombre ?? ganador.nombre)}
                </span>
              </p>
            </div>
          ) : (
            <p className="typo-meta mt-2">Todavía no hay categorías cerradas.</p>
          )}
        </div>
      </div>
    </section>
  )
}
