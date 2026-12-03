import { supabase } from './supabase'

export const CARGOS_DIRECTIVA = [
  'presidente',
  'vicepresidente',
  'secretario',
  'tesorero',
  'vocal',
] as const

export type CargoDirectiva = (typeof CARGOS_DIRECTIVA)[number]

export const CARGOS_MESA = ['presidente', 'vicepresidente', 'secretario', 'tesorero'] as const

export type CargoMesa = (typeof CARGOS_MESA)[number]

const ETIQUETAS: Record<CargoDirectiva, string> = {
  presidente: 'Presidente',
  vicepresidente: 'Vicepresidente',
  secretario: 'Secretario',
  tesorero: 'Tesorero',
  vocal: 'Vocal',
}

export interface MiembroDirectiva {
  id: number
  nombre: string
  cargo: CargoDirectiva
  orden: number
  activo: boolean
}

export function etiquetaCargo(cargo: CargoDirectiva): string {
  return ETIQUETAS[cargo]
}

export function esCargoDirectiva(valor: string): valor is CargoDirectiva {
  return (CARGOS_DIRECTIVA as readonly string[]).includes(valor)
}

export function esMesa(cargo: CargoDirectiva): cargo is CargoMesa {
  return cargo !== 'vocal'
}

function fila(row: Record<string, unknown>): MiembroDirectiva | null {
  const id = typeof row.id === 'number' ? row.id : Number(row.id)
  const nombre = typeof row.nombre === 'string' ? row.nombre.trim() : ''
  const cargo = typeof row.cargo === 'string' ? row.cargo : ''
  const orden = typeof row.orden === 'number' ? row.orden : Number(row.orden)
  if (!Number.isFinite(id) || !nombre || !esCargoDirectiva(cargo) || !Number.isFinite(orden)) return null
  return { id, nombre, cargo, orden, activo: row.activo !== false }
}

export async function cargarDirectiva(opciones?: { soloActivos?: boolean }): Promise<MiembroDirectiva[]> {
  let consulta = supabase.from('directiva').select('id, nombre, cargo, orden, activo').order('orden')
  if (opciones?.soloActivos) consulta = consulta.eq('activo', true)
  const { data, error } = await consulta
  if (error) throw new Error('No se pudo cargar la directiva.')
  return (data ?? []).flatMap((row) => {
    const miembro = fila(row as Record<string, unknown>)
    return miembro ? [miembro] : []
  })
}

export function mensajeDirectiva(error: { code?: string; message?: string } | null, cargo?: CargoDirectiva): string {
  if (error?.code === '23505') {
    const puesto = cargo && cargo !== 'vocal' ? etiquetaCargo(cargo).toLowerCase() : 'ese cargo'
    return `Ya hay un ${puesto} visible. Desactive al actual o cambie su cargo antes de asignar otro.`
  }
  return 'No se pudo guardar el cambio.'
}

export function ordenarMesa(miembros: MiembroDirectiva[]): MiembroDirectiva[] {
  return CARGOS_MESA.flatMap((cargo) => miembros.filter((m) => m.cargo === cargo && m.activo))
}

export function ordenarVocales(miembros: MiembroDirectiva[], incluirInactivos = false): MiembroDirectiva[] {
  return miembros
    .filter((m) => m.cargo === 'vocal' && (incluirInactivos || m.activo))
    .slice()
    .sort((a, b) => a.orden - b.orden || a.id - b.id)
}

export function ordenarMesaAdmin(miembros: MiembroDirectiva[]): MiembroDirectiva[] {
  return CARGOS_MESA.flatMap((cargo) =>
    miembros
      .filter((m) => m.cargo === cargo)
      .slice()
      .sort((a, b) => Number(b.activo) - Number(a.activo) || a.orden - b.orden || a.id - b.id),
  )
}
