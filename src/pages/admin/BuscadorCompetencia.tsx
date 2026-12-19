import { useCallback, useEffect, useMemo, useState } from 'react'
import { SearchInput } from '../../components/SearchInput'
import { cargarParticipantes, coincidencias, type CampoBusqueda, type ParticipanteBusqueda } from '../../lib/buscador'
import { etiquetaExcusa, etiquetaFase } from '../../lib/competencia'
import { PREMIO_GRAN } from '../../lib/computo'
import { formatNombre } from '../../lib/format'
import { normalize } from '../../lib/normalize'

const MAXIMO = 60

type Tono = 'pista' | 'final' | 'fuera' | 'pendiente'

function estado(item: ParticipanteBusqueda): { texto: string; tono: Tono } {
  if (item.asistio === false) {
    return { texto: item.excusaPrepista ? 'Excusado en pre-pista' : 'No asistió', tono: 'fuera' }
  }
  if (item.excusa) return { texto: `Excusado · ${etiquetaExcusa(item.excusa)}`, tono: 'fuera' }
  if (item.fase === 'cerrada') {
    if (item.puesto == null) return { texto: 'Finalizada · sin lugar', tono: 'final' }
    const premio = item.esGranCampeonato ? PREMIO_GRAN[item.puesto] : `${item.puesto}.º lugar`
    return { texto: `Finalizada · ${premio || `${item.puesto}.º`}`, tono: 'final' }
  }
  if (item.enPista) return { texto: `En pista · ${etiquetaFase(item.fase)}`, tono: 'pista' }
  if (item.fase === 'inscripcion') return { texto: 'Pendiente · inscripción abierta', tono: 'pendiente' }
  if (item.fase === 'prepista') return { texto: 'Pendiente · pre-pista', tono: 'pendiente' }
  return { texto: `En juzgamiento · ${etiquetaFase(item.fase)}`, tono: 'pista' }
}

const COLOR: Record<Tono, string> = {
  pista: 'border-amber-400/70 text-amber-300',
  final: 'border-emerald-500/60 text-emerald-300',
  fuera: 'border-flag-red/60 text-flag-red',
  pendiente: 'border-border text-muted',
}

/** Busca a cualquier participante de la competencia: ejemplar, número, registro, montador, propietario o criador. */
export function BuscadorCompetencia({
  competenciaId,
  version,
  onIr,
}: {
  competenciaId: string
  /** Cambia cada vez que la pantalla recarga la competencia. */
  version: unknown
  /** Lleva a la categoría en la lista de abajo. */
  onIr: (claseId: string) => void
}) {
  const [consulta, setConsulta] = useState('')
  const [participantes, setParticipantes] = useState<ParticipanteBusqueda[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setParticipantes(await cargarParticipantes(competenciaId))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la lista para buscar.')
    }
  }, [competenciaId])

  useEffect(() => {
    void cargar()
  }, [cargar, version])

  // Mientras se busca, la lista se refresca sola para que el estado y el puesto estén al día.
  const buscando = consulta.trim().length > 0
  useEffect(() => {
    if (!buscando) return
    const reloj = window.setInterval(() => void cargar(), 20000)
    return () => window.clearInterval(reloj)
  }, [buscando, cargar])

  const q = normalize(consulta)
  const suficiente = q.length >= 2 || /^\d+$/.test(q)
  const resultados = useMemo(() => {
    if (!participantes || !suficiente) return []
    return participantes
      .map((item) => ({ item, campos: coincidencias(item, consulta) }))
      .filter((r) => r.campos.length > 0)
      .sort(
        (a, b) =>
          Number(b.item.enPista) - Number(a.item.enPista) ||
          a.item.orden - b.item.orden ||
          a.item.categoria.localeCompare(b.item.categoria) ||
          (a.item.numero ?? 9999) - (b.item.numero ?? 9999),
      )
  }, [participantes, consulta, suficiente])

  return (
    <section>
      <h2 className="typo-section">Buscar en esta competencia</h2>
      <p className="typo-meta mt-1">
        Ejemplar, número, registro, jinete o amazona, montador, propietario o criador. No importan las tildes.
      </p>
      <SearchInput
        className="mt-3"
        value={consulta}
        onChange={setConsulta}
        label="Buscar participante en la competencia"
        placeholder="Buscar participante…"
      />
      {error ? <p className="typo-meta mt-3 text-flag-red">{error}</p> : null}
      {buscando && !suficiente ? <p className="typo-meta mt-3">Escriba al menos 2 letras.</p> : null}
      {buscando && suficiente && participantes == null && !error ? <p className="typo-meta mt-3">Cargando…</p> : null}
      {buscando && suficiente && participantes != null ? (
        resultados.length === 0 ? (
          <p className="typo-meta mt-3">Nadie en esta competencia coincide con esa búsqueda.</p>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="typo-meta">
              {resultados.length === 1 ? '1 resultado' : `${resultados.length} resultados`}
              {resultados.length > MAXIMO ? ` · se muestran los primeros ${MAXIMO}, escriba más para afinar` : ''}
            </p>
            {resultados.slice(0, MAXIMO).map(({ item, campos }) => (
              <Resultado key={item.ejemplarId} item={item} campos={campos} onIr={onIr} />
            ))}
          </div>
        )
      ) : null}
    </section>
  )
}

function Resultado({
  item,
  campos,
  onIr,
}: {
  item: ParticipanteBusqueda
  campos: CampoBusqueda[]
  onIr: (claseId: string) => void
}) {
  const { texto, tono } = estado(item)
  const marca = (campo: CampoBusqueda) => (campos.includes(campo) ? 'font-semibold text-gold' : '')
  const personas: { campo: CampoBusqueda; rotulo: string; valor: string | null }[] = [
    { campo: 'montador', rotulo: item.equitacion ? 'Participante' : 'Montador', valor: item.montador },
    { campo: 'propietario', rotulo: 'Propietario', valor: item.propietario },
    { campo: 'criador', rotulo: 'Criador', valor: item.criador },
  ]
  if (campos.includes('padre')) personas.push({ campo: 'padre', rotulo: 'Padre', valor: item.padre })
  if (campos.includes('madre')) personas.push({ campo: 'madre', rotulo: 'Madre', valor: item.madre })

  return (
    <div className="rounded-[12px] border border-border bg-surface px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="typo-name text-base">
            <span className={['mr-2', marca('numero')].join(' ')}>{item.numero != null ? `No. ${item.numero}` : 'Sin número'}</span>
            <span className={marca('ejemplar')}>{formatNombre(item.nombre)}</span>
          </p>
          <p className="typo-meta">
            {item.categoria}
            {item.registro ? (
              <>
                {' · '}
                <span className={marca('registro')}>{item.registro}</span>
              </>
            ) : null}
          </p>
        </div>
        <span className={['typo-caption rounded-full border px-2.5 py-0.5 font-medium', COLOR[tono]].join(' ')}>{texto}</span>
      </div>
      <div className="typo-meta mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {personas.map((p) => (
            <span key={p.campo}>
              {p.rotulo}: <span className={marca(p.campo)}>{formatNombre(p.valor)}</span>
            </span>
          ))}
        </div>
        {!item.esGranCampeonato ? (
          <button type="button" className="font-medium text-gold underline" onClick={() => onIr(item.claseId)}>
            Ver en la categoría
          </button>
        ) : null}
      </div>
    </div>
  )
}
