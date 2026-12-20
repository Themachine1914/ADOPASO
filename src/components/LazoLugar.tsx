import { COLOR_LAZO, lazoDe, lugarCorto, tituloLugar, type ClaseVivo } from '../lib/enVivo'

const TEXTO_OSCURO = new Set(['amarillo', 'blanco'])

/**
 * Insignia redonda del puesto con el color del lazo que se entrega en pista.
 * Los lazos de dos colores (gran campeón y reservado) se parten en diagonal.
 */
export function LazoLugar({
  clase,
  puesto,
  texto,
  tam = 'md',
}: {
  clase: ClaseVivo
  puesto: number
  texto?: string
  tam?: 'sm' | 'md'
}) {
  const colores = lazoDe(clase, puesto)
  const etiqueta = texto ?? lugarCorto(clase, puesto)
  const medida = tam === 'sm' ? 'h-7 min-w-7 text-xs' : 'h-8 min-w-8 text-sm'
  const base = `inline-flex ${medida} shrink-0 items-center justify-center rounded-full px-1.5 font-bold`
  if (colores.length === 0) {
    return (
      <span className={`${base} border border-border text-muted`} title={tituloLugar(clase, puesto)}>
        {etiqueta}
      </span>
    )
  }
  const [a, b] = colores.map((c) => COLOR_LAZO[c])
  const oscuro = colores.length === 1 && TEXTO_OSCURO.has(colores[0])
  return (
    <span
      className={`${base} ring-1 ring-white/25 ${oscuro ? 'text-[#0b1424]' : 'text-white'}`}
      style={{
        background: b ? `linear-gradient(135deg, ${a} 0 50%, ${b} 50% 100%)` : a,
        textShadow: oscuro ? undefined : '0 1px 2px rgb(0 0 0 / 0.55)',
      }}
      title={`${tituloLugar(clase, puesto)} · lazo ${colores.join(' y ')}`}
    >
      {etiqueta}
    </span>
  )
}
