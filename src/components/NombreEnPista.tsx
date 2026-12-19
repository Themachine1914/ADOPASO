import type { EjemplarPista } from '../lib/competencia'
import { formatNombre } from '../lib/format'

/** En jinetes y amazonas se juzga al niño o la niña: su nombre va donde en las demás va el caballo. */
export function nombreParticipante(item: EjemplarPista): string {
  return item.montador ? formatNombre(item.montador) : 'Sin participante'
}

/** Lo que va primero: el participante en jinetes y amazonas; el caballo en las demás categorías. */
export function NombreEnPista({ item, ninos, className = '' }: { item: EjemplarPista; ninos: boolean; className?: string }) {
  if (!ninos) return <span className={`typo-name text-sm ${className}`}>{formatNombre(item.nombre)}</span>
  return (
    <span className={className}>
      <span className="typo-name text-sm">{nombreParticipante(item)}</span>
      <span className="typo-meta"> · {formatNombre(item.nombre)}</span>
    </span>
  )
}
