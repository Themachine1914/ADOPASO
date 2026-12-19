import { pistaPrimeroDesierto, type ClasePista } from '../lib/competencia'

/**
 * Mesa técnica: los jueces no eligieron un primero. El mejor de la hoja queda 2.º, el siguiente 3.º…
 * y la categoría no manda a nadie al gran campeonato. Se marca o se quita antes de finalizar.
 */
export function PrimerLugarDesierto({
  clase,
  codigo,
  manual,
  hacer,
}: {
  clase: ClasePista
  codigo: string
  manual: boolean
  hacer: (accion: () => Promise<void>) => Promise<unknown>
}) {
  if (clase.esGranCampeonato) return null
  const cerrada = clase.fase === 'cerrada'
  if (cerrada && !clase.primeroDesierto) return null
  const puedeCambiar = clase.fase === 'individual' || clase.fase === 'votacion'
  if (!puedeCambiar && !clase.primeroDesierto) return null

  function cambiar(desierto: boolean) {
    const texto = desierto
      ? `¿Dejar desierto el primer lugar de ${clase.categoria}? El mejor de la hoja queda 2.º, el siguiente 3.º, y nadie de esta categoría pasa al gran campeonato.`
      : `¿Quitar el primer lugar desierto de ${clase.categoria}? El mejor de la hoja vuelve a quedar 1.º.`
    if (window.confirm(texto)) void hacer(() => pistaPrimeroDesierto(codigo, clase.id, desierto, manual))
  }

  return (
    <div
      className={[
        'rounded-[12px] border p-4',
        clase.primeroDesierto ? 'border-gold/60 bg-surface' : 'border-border',
      ].join(' ')}
    >
      <p className="typo-label">Primer lugar</p>
      <p className="typo-meta mt-1">
        {clase.primeroDesierto
          ? 'Desierto: los jueces no eligieron primero. El mejor de la hoja queda 2.º y nadie de esta categoría pasa al gran campeonato.'
          : 'Si los jueces no eligieron primero, márquelo antes de finalizar. El mejor de la hoja quedará 2.º y nadie pasará al gran campeonato.'}
      </p>
      {puedeCambiar ? (
        <button
          type="button"
          className="typo-btn mt-3 rounded-[10px] border border-border px-3 py-2 text-ink"
          onClick={() => cambiar(!clase.primeroDesierto)}
        >
          {clase.primeroDesierto ? 'Quitar primer lugar desierto' : 'Primer lugar desierto'}
        </button>
      ) : cerrada ? (
        <p className="typo-caption mt-2">Para cambiarlo, reabra la categoría.</p>
      ) : null}
    </div>
  )
}
