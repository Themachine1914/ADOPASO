import { formatNombre } from './format'
import { normalize } from './normalize'
import type { EntradaReproductor, HijoReproductor } from '../types/publico'

export interface FichaReproductor {
  codigo: string
  nombre: string
  padre: string
  padreCodigo: string
}

export interface HijoConPadre {
  id: string
  nombre: string
  expositor: string
  criador: string
  padre: string
  padreCodigo: string
  puntos: number
  salidas: number
}

interface Grupo {
  id: string
  codigo: string | null
  nombre: string
  padre: string | null
  codigos: Set<string>
}

/** Nombre o padre listo para comparar: sin acentos, signos ni espacios de más. */
export function claveTexto(valor: string): string {
  return normalize(valor)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function preferirCodigo(actual: string | null, candidato: string): string {
  if (!actual) return candidato
  const actualG = actual.toUpperCase().startsWith('G-')
  const candidatoG = candidato.toUpperCase().startsWith('G-')
  if (actualG !== candidatoG) return candidatoG ? candidato : actual
  return candidato.localeCompare(actual, 'es') < 0 ? candidato : actual
}

function claveGrupo(ficha: FichaReproductor): string {
  const nombre = claveTexto(ficha.nombre)
  const padre = claveTexto(ficha.padre)
  if (nombre && padre) return `np:${nombre}|${padre}`
  return `c:${ficha.codigo}`
}

/**
 * Junta fichas del mismo padre cuando coinciden el nombre y el padre.
 * Homónimos con otro padre quedan aparte: «Príncipe» no es un solo caballo.
 */
export function agruparReproductores(fichas: FichaReproductor[]): {
  porCodigo: Map<string, Grupo>
  porNombre: Map<string, Grupo[]>
} {
  const grupos = new Map<string, Grupo>()
  const porCodigo = new Map<string, Grupo>()

  for (const ficha of fichas) {
    if (!ficha.codigo) continue
    const clave = claveGrupo(ficha)
    const actual = grupos.get(clave) ?? {
      id: ficha.codigo,
      codigo: ficha.codigo,
      nombre: ficha.nombre || ficha.codigo,
      padre: ficha.padre || null,
      codigos: new Set<string>(),
    }
    actual.codigos.add(ficha.codigo)
    actual.codigo = preferirCodigo(actual.codigo, ficha.codigo)
    actual.id = actual.codigo
    if (!actual.nombre && ficha.nombre) actual.nombre = ficha.nombre
    if (!actual.padre && ficha.padre) actual.padre = ficha.padre
    grupos.set(clave, actual)
    porCodigo.set(ficha.codigo, actual)
  }

  const porNombre = new Map<string, Grupo[]>()
  for (const grupo of grupos.values()) {
    const nombre = claveTexto(grupo.nombre)
    if (!nombre) continue
    const lista = porNombre.get(nombre)
    if (lista) lista.push(grupo)
    else porNombre.set(nombre, [grupo])
  }

  return { porCodigo, porNombre }
}

function grupoDeHijo(
  hijo: HijoConPadre,
  indice: ReturnType<typeof agruparReproductores>,
): Grupo | null {
  if (hijo.padreCodigo) {
    const porCodigo = indice.porCodigo.get(hijo.padreCodigo)
    if (porCodigo) return porCodigo
    return {
      id: hijo.padreCodigo,
      codigo: hijo.padreCodigo,
      nombre: hijo.padre || hijo.padreCodigo,
      padre: null,
      codigos: new Set([hijo.padreCodigo]),
    }
  }

  const nombre = claveTexto(hijo.padre)
  if (!nombre) return null
  const candidatos = indice.porNombre.get(nombre) ?? []
  if (candidatos.length === 1) return candidatos[0]
  return {
    id: `nombre:${nombre}`,
    codigo: null,
    nombre: hijo.padre,
    padre: null,
    codigos: new Set(),
  }
}

function ordenar<T extends { points: number; hijos?: number; name: string }>(filas: T[]): T[] {
  return [...filas].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if ((b.hijos ?? 0) !== (a.hijos ?? 0)) return (b.hijos ?? 0) - (a.hijos ?? 0)
    return a.name.localeCompare(b.name, 'es')
  })
}

function conPosicion<T extends { points: number; hijos?: number; name: string; position: number }>(filas: T[]): T[] {
  let posicion = 0
  let vistos = 0
  let claveAnterior = ''
  return ordenar(filas).map((fila) => {
    vistos += 1
    const clave = `${fila.points}|${fila.hijos ?? ''}`
    if (clave !== claveAnterior) {
      posicion = vistos
      claveAnterior = clave
    }
    return { ...fila, position: posicion }
  })
}

/** Ranking del año: cada padre suma los puntos de sus hijos. */
export function rankingDeReproductores(hijos: HijoConPadre[], fichas: FichaReproductor[]): EntradaReproductor[] {
  const indice = agruparReproductores(fichas)
  const acumulado = new Map<
    string,
    {
      id: string
      codigo: string | null
      name: string
      padre: string | null
      points: number
      salidas: number
      hijos: Set<string>
    }
  >()

  for (const hijo of hijos) {
    if (hijo.puntos <= 0) continue
    const grupo = grupoDeHijo(hijo, indice)
    if (!grupo) continue
    const actual = acumulado.get(grupo.id) ?? {
      id: grupo.id,
      codigo: grupo.codigo,
      name: formatNombre(grupo.nombre),
      padre: grupo.padre ? formatNombre(grupo.padre) : null,
      points: 0,
      salidas: 0,
      hijos: new Set<string>(),
    }
    actual.points += hijo.puntos
    actual.salidas += hijo.salidas
    actual.hijos.add(hijo.id)
    acumulado.set(grupo.id, actual)
  }

  return conPosicion(
    [...acumulado.values()].map((fila) => ({
      id: fila.id,
      codigo: fila.codigo,
      name: fila.name,
      padre: fila.padre,
      position: 0,
      points: fila.points,
      hijos: fila.hijos.size,
      salidas: fila.salidas,
    })),
  )
}

export function hijosDeReproductor(
  id: string,
  hijos: HijoConPadre[],
  fichas: FichaReproductor[],
): { reproductor: EntradaReproductor; hijos: HijoReproductor[] } | null {
  const ranking = rankingDeReproductores(hijos, fichas)
  const reproductor = ranking.find((fila) => fila.id === id || fila.codigo === id)
  if (!reproductor) return null

  const indice = agruparReproductores(fichas)
  const lista = hijos
    .filter((hijo) => hijo.puntos > 0 && grupoDeHijo(hijo, indice)?.id === reproductor.id)
    .map((hijo) => ({
      id: hijo.id,
      name: formatNombre(hijo.nombre),
      owner: formatNombre(hijo.expositor),
      stable: formatNombre(hijo.criador),
      points: hijo.puntos,
      salidas: hijo.salidas,
    }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'es'))

  return { reproductor, hijos: lista }
}
