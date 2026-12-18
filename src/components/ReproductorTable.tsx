import { Link } from 'react-router-dom'
import type { EntradaReproductor } from '../types/publico'
import { formatPoints } from '../lib/format'

interface ReproductorTableProps {
  rows: EntradaReproductor[]
  year: number
}

function enlace(row: EntradaReproductor, year: number) {
  return `/reproductor/${encodeURIComponent(row.id)}?year=${year}`
}

function Meta({ row }: { row: EntradaReproductor }) {
  const bits = [
    `${row.hijos} ${row.hijos === 1 ? 'hijo' : 'hijos'}`,
    row.padre ? `hijo de ${row.padre}` : '',
  ].filter(Boolean)
  return bits.join(' · ')
}

export function ReproductorTable({ rows, year }: ReproductorTableProps) {
  return (
    <>
      <div className="space-y-2 md:hidden">
        {rows.map((row) => (
          <Link
            key={row.id}
            to={enlace(row, year)}
            className="flex items-center gap-3 rounded-[12px] border border-border bg-surface px-3 py-3 transition-colors duration-200 hover:border-gold/50 hover:bg-surface-elevated"
          >
            <span className="w-8 shrink-0 text-center font-display text-xl font-semibold text-gold">
              {row.position}
            </span>
            <div className="min-w-0 flex-1">
              <p className="typo-name truncate text-base">{row.name}</p>
              <p className="typo-caption truncate">
                <Meta row={row} />
              </p>
            </div>
            <div className="text-right">
              <p className="typo-points">{formatPoints(row.points)}</p>
              <p className="typo-caption">pts</p>
            </div>
          </Link>
        ))}
      </div>

      <div className="hidden overflow-hidden rounded-[12px] border border-border md:block">
        <table className="w-full border-collapse text-left">
          <thead className="bg-surface">
            <tr className="border-b border-border">
              <th className="typo-label px-5 py-3 font-medium">Pos</th>
              <th className="typo-label px-5 py-3 font-medium">Reproductor</th>
              <th className="typo-label px-5 py-3 text-right font-medium">Hijos</th>
              <th className="typo-label px-5 py-3 text-right font-medium">Salidas</th>
              <th className="typo-label px-5 py-3 text-right font-medium">Puntos</th>
            </tr>
          </thead>
          <tbody className="bg-bg">
            {rows.map((row) => (
              <tr
                key={row.id}
                className="group border-b border-border/70 transition-colors duration-200 last:border-b-0 hover:bg-surface-elevated"
              >
                <td className="px-5 py-3">
                  <span className="font-display text-lg font-semibold text-gold">{row.position}</span>
                </td>
                <td className="px-5 py-3">
                  <Link
                    to={enlace(row, year)}
                    className="typo-name text-base transition-colors duration-200 group-hover:text-gold"
                    aria-label={`Ver hijos de ${row.name}, posición ${row.position}, ${formatPoints(row.points)} puntos`}
                  >
                    {row.name}
                  </Link>
                  {row.padre ? <p className="typo-caption">Hijo de {row.padre}</p> : null}
                </td>
                <td className="px-5 py-3 text-right typo-meta">{row.hijos}</td>
                <td className="px-5 py-3 text-right typo-meta">{row.salidas}</td>
                <td className="px-5 py-3 text-right">
                  <span className="typo-points transition-colors group-hover:text-gold">
                    {formatPoints(row.points)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
