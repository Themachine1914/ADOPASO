import { FASES, etiquetaFase, type ClasePista, type Fase } from '../lib/competencia'

function fasesVisibles(clase: {
  esGranCampeonato?: boolean
  conFormatoA?: boolean
}): Array<{ value: Fase; label: string }> {
  return FASES.filter((fase) => {
    if (fase.value === 'inscripcion') return false
    if (clase.esGranCampeonato) return fase.value === 'individual' || fase.value === 'votacion' || fase.value === 'cerrada'
    return clase.conFormatoA !== false || fase.value !== 'formato_a'
  })
}

/** Barra de pasos de una categoría, con el paso actual marcado. */
export function PasosFlujo({
  clase,
  compacto = false,
}: {
  clase: Pick<ClasePista, 'fase' | 'esGranCampeonato' | 'conFormatoA'> | {
    fase: Fase
    esGranCampeonato?: boolean
    conFormatoA?: boolean
  }
  compacto?: boolean
}) {
  const fases =
    clase.fase === 'inscripcion'
      ? FASES.filter((fase) => fase.value === 'inscripcion' || fase.value === 'prepista')
      : fasesVisibles(clase)
  const indice = Math.max(
    0,
    fases.findIndex((fase) => fase.value === clase.fase),
  )

  return (
    <ol className={compacto ? 'flex flex-wrap gap-1.5' : 'flex flex-wrap gap-2'} aria-label="Pasos de la categoría">
      {fases.map((fase, orden) => {
        const activo = fase.value === clase.fase
        const hecho = orden < indice
        return (
          <li key={fase.value}>
            <span
              aria-current={activo ? 'step' : undefined}
              className={[
                compacto ? 'typo-caption rounded-[8px] border px-2 py-1' : 'typo-btn rounded-[10px] border px-3 py-2',
                activo ? 'border-gold bg-gold text-bg' : hecho ? 'border-gold text-gold' : 'border-border text-muted',
              ].join(' ')}
            >
              {orden + 1}. {fase.label}
            </span>
          </li>
        )
      })}
      {clase.fase !== 'inscripcion' && indice < 0 ? (
        <li className="typo-caption text-muted">{etiquetaFase(clase.fase)}</li>
      ) : null}
    </ol>
  )
}
