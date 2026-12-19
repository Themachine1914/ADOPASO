/** Lugares de la libreta F-2, en el orden del papel. */
export const LUGARES_F2 = ['GC', 'GCR', 'MJ', '1', '2', '3', '4', '5'] as const
export type LugarF2 = (typeof LUGARES_F2)[number]

export const LUGARES_PUESTO = ['1', '2', '3', '4', '5'] as const

/** Lugares del gran campeonato, en el orden de la libreta. */
export const LUGARES_GRAN = ['GC', 'GCR', '1', '2', '3', '4'] as const

/** 0 es el primer lugar y 1 el segundo. Con dos ejemplares solo se usan esos dos. */
export const RANGO_GRAN: Record<(typeof LUGARES_GRAN)[number], number> = {
  GC: 0,
  GCR: 1,
  '1': 2,
  '2': 3,
  '3': 4,
  '4': 5,
}

/** Lugares que se votan: uno por ejemplar, hasta seis. Con dos ejemplares son solo 0 y 1. */
export function lugaresGranCampeonato(enFinal: number): Array<(typeof LUGARES_GRAN)[number]> {
  return LUGARES_GRAN.slice(0, Math.min(LUGARES_GRAN.length, Math.max(0, enFinal)))
}

/** Quien no fue votado cuenta un lugar peor que el último que sí se vota. Con dos ejemplares, cuenta como 2. */
export function sinVotoGran(enFinal: number): number {
  return lugaresGranCampeonato(enFinal).length
}

/** En la hoja, ese juez marcó No contempló: el ejemplar no lleva nada de esa libreta. */
export const NO_CONTEMPLO = -1

/** Texto de la casilla de un juez. No contempló no entra en la suma. */
export function textoNotaComputo(
  nota: number | null,
  total: number | null,
  gran: boolean,
  enFinal: number,
): string {
  if (nota === NO_CONTEMPLO) return 'No contempló'
  if (nota != null) return String(nota)
  if (total == null) return ''
  return String(gran ? sinVotoGran(enFinal) : SIN_VOTO)
}

export const ETIQUETA_GRAN: Record<(typeof LUGARES_GRAN)[number], string> = {
  GC: 'Gran campeón',
  GCR: 'Gran campeón reservado',
  '1': 'Primer finalista',
  '2': 'Segundo finalista',
  '3': 'Tercer finalista',
  '4': 'Cuarto finalista',
}

export function etiquetaLugarGran(lugar: (typeof LUGARES_GRAN)[number]): string {
  return `${RANGO_GRAN[lugar]} · ${ETIQUETA_GRAN[lugar]}`
}

/** Título del puesto ya calculado: 1 es gran campeón y 6 es cuarto finalista. */
export const PREMIO_GRAN = [
  '',
  'Gran campeón',
  'Gran campeón reservado',
  'Primer finalista',
  'Segundo finalista',
  'Tercer finalista',
  'Cuarto finalista',
]

/** Reglamento 2019: donde un juez no puso al ejemplar en su votación final, cuenta como 6. */
export const SIN_VOTO = 6

export const LEYENDA_F2: Record<(typeof LUGARES_F2)[number], string> = {
  GC: 'Gran campeón',
  GCR: 'Gran campeón de reserva',
  MJ: 'MJ',
  '1': 'Primer lugar',
  '2': 'Segundo lugar',
  '3': 'Tercer lugar',
  '4': 'Cuarto lugar',
  '5': 'Quinto lugar',
}

export interface FilaComputo {
  numero: number
  nombre: string
  porJuez: Array<number | null>
  total: number | null
  completo: boolean
  puesto: number | null
}

interface EjemplarComputo {
  numero: number
  nombre: string
  escogido: boolean
}

interface VotoComputo {
  juezPuesto: number
  lugar: string
  /** Nulo cuando el juez marcó No contempló en ese lugar. */
  ejemplarNumero: number | null
}

/**
 * Hoja de cómputo: cada juez aporta el número de lugar (1 es mejor); si un juez no lo votó, cuenta
 * SIN_VOTO (6). Entra en el orden todo ejemplar con al menos un voto. Gana la suma más baja; si
 * empatan, gana quien tenga a la mayoría de los jueces a su favor (lo pusieron más arriba);
 * si sigue el empate, más primeros, luego más segundos… y por último el número menor.
 * Con el primer lugar desierto, el mejor de la hoja queda 2.º, el siguiente 3.º… (igual que
 * resultados_competencia en la base).
 */
export function hojaDeComputo(
  ejemplares: EjemplarComputo[],
  jueces: number[],
  votos: VotoComputo[],
  primeroDesierto = false,
): FilaComputo[] {
  const puestos = new Set<string>(LUGARES_PUESTO)
  const escogidos = ejemplares.filter((e) => e.escogido).sort((a, b) => a.numero - b.numero)

  const filas: FilaComputo[] = escogidos.map((ejemplar) => {
    const porJuez = jueces.map((puesto) => {
      const voto = votos.find(
        (v) => v.juezPuesto === puesto && v.ejemplarNumero === ejemplar.numero && puestos.has(v.lugar),
      )
      return voto ? Number(voto.lugar) : null
    })
    const completo = jueces.length > 0 && porJuez.every((n) => n != null)
    const votado = jueces.length > 0 && porJuez.some((n) => n != null)
    const total = votado ? porJuez.reduce<number>((suma, n) => suma + (n ?? SIN_VOTO), 0) : null
    return { numero: ejemplar.numero, nombre: ejemplar.nombre, porJuez, total, completo, puesto: null }
  })

  // Empate en la suma: gana quien tenga a la mayoría de los jueces a su favor frente a los
  // otros empatados (cada juez lo puso más arriba). Con más de dos empatados cuenta a cuántos
  // de ellos le gana así.
  const votadas = filas.filter((fila) => fila.total != null)
  const mayoria = new Map<number, number>()
  for (const fila of votadas) {
    const rivales = votadas.filter((otra) => otra !== fila && otra.total === fila.total)
    mayoria.set(fila.numero, rivales.filter((otra) => ganaPorMayoria(fila, otra)).length)
  }

  const ordenadas = votadas
    .sort((a, b) => {
      if (a.total !== b.total) return (a.total ?? 0) - (b.total ?? 0)
      const porMayoria = (mayoria.get(b.numero) ?? 0) - (mayoria.get(a.numero) ?? 0)
      if (porMayoria !== 0) return porMayoria
      for (let lugar = 1; lugar <= 5; lugar += 1) {
        const deA = a.porJuez.filter((n) => n === lugar).length
        const deB = b.porJuez.filter((n) => n === lugar).length
        if (deA !== deB) return deB - deA
      }
      return a.numero - b.numero
    })

  ordenadas.forEach((fila, indice) => {
    const original = filas.find((item) => item.numero === fila.numero)
    if (original) original.puesto = indice + 1 + (primeroDesierto ? 1 : 0)
  })

  return filas
}

/** Más jueces pusieron a «a» por encima de «b» que al revés. Donde un juez no votó cuenta 6. */
function ganaPorMayoria(a: FilaComputo, b: FilaComputo): boolean {
  let aFavor = 0
  let enContra = 0
  a.porJuez.forEach((lugarA, i) => {
    const deA = lugarA ?? SIN_VOTO
    const deB = b.porJuez[i] ?? SIN_VOTO
    if (deA < deB) aFavor += 1
    else if (deA > deB) enContra += 1
  })
  return aFavor > enContra
}

/**
 * Cada juez ya escribió todos los lugares de la votación final (1.º al 5.º, o menos si hay
 * menos ejemplares en el recorrido).
 */
export function votacionFinalCapturada(jueces: number[], votos: VotoComputo[], enFinal: number): boolean {
  if (jueces.length === 0 || enFinal <= 0) return false
  const lugares = new Set<string>(LUGARES_PUESTO.slice(0, Math.min(LUGARES_PUESTO.length, enFinal)))
  return jueces.every((puesto) => {
    const votados = new Set(
      votos.filter((voto) => voto.juezPuesto === puesto && lugares.has(voto.lugar)).map((voto) => voto.lugar),
    )
    return votados.size === lugares.size
  })
}

/**
 * Lugar de cada ejemplar (1 es el primero) cuando ya se puede publicar: la categoría está
 * cerrada, o cada juez completó su votación final. Si todavía faltan votos, queda vacío
 * para no imprimir un orden que va a cambiar.
 */
export function lugaresCapturados(
  ejemplares: EjemplarComputo[],
  jueces: number[],
  votos: VotoComputo[],
  cerrada: boolean,
): Map<number, number> {
  const enFinal = ejemplares.filter((ejemplar) => ejemplar.escogido).length
  if (enFinal === 0) return new Map()
  if (!cerrada && !votacionFinalCapturada(jueces, votos, enFinal)) return new Map()
  const mapa = new Map<number, number>()
  for (const fila of hojaDeComputo(ejemplares, jueces, votos)) {
    if (fila.puesto != null) mapa.set(fila.numero, fila.puesto)
  }
  return mapa
}

/**
 * Hoja del gran campeonato. 0 es el primer lugar y 1 el segundo. Con dos ejemplares solo entran esos dos.
 * Si un juez marcó No contempló, el ejemplar que no colocó no suma nada de ese juez.
 */
export function hojaGranCampeonato(
  ejemplares: EjemplarComputo[],
  jueces: number[],
  votos: VotoComputo[],
): FilaComputo[] {
  const escogidos = ejemplares.filter((e) => e.escogido).sort((a, b) => a.numero - b.numero)
  const lugares = lugaresGranCampeonato(escogidos.length)
  const sinVoto = sinVotoGran(escogidos.length)
  const lugaresVoto = new Set<string>(lugares)
  const noContemplo = new Set(
    jueces.filter((puesto) =>
      votos.some((voto) => voto.juezPuesto === puesto && voto.ejemplarNumero == null && lugaresVoto.has(voto.lugar)),
    ),
  )

  const filas: FilaComputo[] = escogidos.map((ejemplar) => {
    const porJuez = jueces.map((puesto) => {
      const voto = votos.find(
        (v) =>
          v.juezPuesto === puesto &&
          v.ejemplarNumero === ejemplar.numero &&
          lugares.includes(v.lugar as (typeof LUGARES_GRAN)[number]),
      )
      if (voto) return RANGO_GRAN[voto.lugar as keyof typeof RANGO_GRAN]
      return noContemplo.has(puesto) ? NO_CONTEMPLO : null
    })
    const votado = jueces.length > 0 && porJuez.some((n) => n != null && n !== NO_CONTEMPLO)
    const total = votado
      ? porJuez.reduce<number>((suma, n) => suma + (n == null ? sinVoto : n === NO_CONTEMPLO ? 0 : n), 0)
      : null
    return { numero: ejemplar.numero, nombre: ejemplar.nombre, porJuez, total, completo: votado, puesto: null }
  })

  const ordenadas = filas
    .filter((fila) => fila.total != null)
    .sort((a, b) => {
      if (a.total !== b.total) return (a.total ?? 0) - (b.total ?? 0)
      for (let lugar = 0; lugar < lugares.length; lugar += 1) {
        const deA = a.porJuez.filter((n) => n === lugar).length
        const deB = b.porJuez.filter((n) => n === lugar).length
        if (deA !== deB) return deB - deA
      }
      return a.numero - b.numero
    })

  ordenadas.forEach((fila, indice) => {
    const original = filas.find((item) => item.numero === fila.numero)
    if (original) original.puesto = indice + 1
  })

  return filas
}

export interface CerteroJuez {
  juezPuesto: number
  aciertos: number
}

/**
 * Juez más certero de la votación final: cuántos ejemplares puso en el mismo lugar que el resultado
 * final (1.º al 5.º). El que más aciertos tenga narra los lugares; si empatan, deciden ellos.
 */
export function juezMasCertero(
  computo: FilaComputo[],
  jueces: number[],
  votos: VotoComputo[],
): { porJuez: CerteroJuez[]; ganadores: number[] } {
  const finalPorLugar = new Map<string, number>()
  for (const fila of computo) {
    if (fila.puesto != null && fila.puesto <= LUGARES_PUESTO.length) finalPorLugar.set(String(fila.puesto), fila.numero)
  }
  const porJuez = jueces.map((juezPuesto) => ({
    juezPuesto,
    aciertos: votos.filter((v) => v.juezPuesto === juezPuesto && finalPorLugar.get(v.lugar) === v.ejemplarNumero).length,
  }))
  const mejor = Math.max(0, ...porJuez.map((j) => j.aciertos))
  const ganadores = finalPorLugar.size === 0 ? [] : porJuez.filter((j) => j.aciertos === mejor).map((j) => j.juezPuesto)
  return { porJuez, ganadores }
}
