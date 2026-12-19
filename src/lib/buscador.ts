import { esClaseEquitacion, type Excusa, type Fase } from './competencia'
import { normalize } from './normalize'
import { supabase } from './supabase'

/** Un inscrito de la competencia, con todo lo que se puede buscar de él. */
export interface ParticipanteBusqueda {
  ejemplarId: string
  claseId: string
  categoria: string
  orden: number
  fase: Fase
  esGranCampeonato: boolean
  /** Clase de jinetes y amazonas: el montador es el participante. */
  equitacion: boolean
  enPista: boolean
  numero: number | null
  nombre: string
  registro: string | null
  propietario: string | null
  criador: string | null
  montador: string | null
  padre: string | null
  madre: string | null
  asistio: boolean | null
  excusa: Excusa | null
  excusaPrepista: string | null
  /** Solo cuando la categoría ya está finalizada. */
  puesto: number | null
}

export type CampoBusqueda = 'ejemplar' | 'numero' | 'registro' | 'montador' | 'propietario' | 'criador' | 'padre' | 'madre'

function texto(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Todos los inscritos de la competencia, con su categoría, estado y puesto si ya hay. */
export async function cargarParticipantes(competenciaId: string): Promise<ParticipanteBusqueda[]> {
  const [competencia, clases] = await Promise.all([
    supabase.from('competencias').select('clase_activa, clases_en_pista').eq('id', competenciaId).maybeSingle(),
    supabase
      .from('juzgamientos')
      .select('id, categoria, fase, orden, es_gran_campeonato')
      .eq('competencia_id', competenciaId),
  ])
  if (competencia.error) throw competencia.error
  if (clases.error) throw clases.error

  const filasClase = (clases.data ?? []) as Record<string, unknown>[]
  const ids = filasClase.map((row) => String(row.id))
  if (ids.length === 0) return []

  const enPista = new Set<string>()
  const activa = texto(competencia.data?.clase_activa)
  if (activa) enPista.add(activa)
  for (const id of (competencia.data?.clases_en_pista as unknown[] | null) ?? []) {
    if (typeof id === 'string') enPista.add(id)
  }

  const [ejemplares, resultados] = await Promise.all([
    supabase
      .from('juzgamiento_ejemplares')
      .select(
        'id, juzgamiento_id, numero, caballo_codigo, registro, nombre, propietario, criador, montador, padre, madre, asistio, excusa, excusa_prepista',
      )
      .in('juzgamiento_id', ids),
    // El puesto se calcula en la base igual que la hoja de cómputo.
    supabase.rpc('resultados_competencia', { p_competencia: competenciaId }),
  ])
  if (ejemplares.error) throw ejemplares.error
  const filas = (ejemplares.data ?? []) as Record<string, unknown>[]

  // Lo que la inscripción no trae (criador, padre, madre) se completa desde el registro del caballo.
  const codigos = [
    ...new Set(filas.map((fila) => texto(fila.caballo_codigo)).filter((codigo): codigo is string => Boolean(codigo))),
  ]
  const caballos = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < codigos.length; i += 150) {
    const consulta = await supabase
      .from('caballos')
      .select('codigo, padre, madre, criador')
      .in('codigo', codigos.slice(i, i + 150))
    if (consulta.error) break
    for (const caballo of (consulta.data ?? []) as Record<string, unknown>[]) {
      const codigo = texto(caballo.codigo)
      if (codigo) caballos.set(codigo, caballo)
    }
  }

  // Si el cálculo de puestos falla, la búsqueda sigue funcionando sin puestos.
  const puestos = new Map<string, number | null>()
  for (const fila of (resultados.error ? [] : (resultados.data ?? [])) as Record<string, unknown>[]) {
    if (fila.ejemplar_id) puestos.set(String(fila.ejemplar_id), fila.puesto == null ? null : Number(fila.puesto))
  }

  const porClase = new Map(filasClase.map((row) => [String(row.id), row]))
  return filas.map((fila) => {
    const clase = porClase.get(String(fila.juzgamiento_id)) ?? {}
    const categoria = String(clase.categoria ?? '')
    const fase = String(clase.fase ?? 'inscripcion') as Fase
    const codigo = texto(fila.caballo_codigo)
    const caballo = codigo ? caballos.get(codigo) : undefined
    const id = String(fila.id)
    return {
      ejemplarId: id,
      claseId: String(fila.juzgamiento_id),
      categoria,
      orden: clase.orden == null ? 9999 : Number(clase.orden),
      fase,
      esGranCampeonato: Boolean(clase.es_gran_campeonato),
      equitacion: esClaseEquitacion(categoria),
      enPista: enPista.has(String(fila.juzgamiento_id)) && fase !== 'cerrada',
      numero: fila.numero == null ? null : Number(fila.numero),
      nombre: String(fila.nombre ?? ''),
      registro: texto(fila.registro) ?? codigo,
      propietario: texto(fila.propietario),
      criador: texto(fila.criador) ?? (caballo ? texto(caballo.criador) : null),
      montador: texto(fila.montador),
      padre: texto(fila.padre) ?? (caballo ? texto(caballo.padre) : null),
      madre: texto(fila.madre) ?? (caballo ? texto(caballo.madre) : null),
      asistio: fila.asistio == null ? null : Boolean(fila.asistio),
      excusa: (texto(fila.excusa) as Excusa | null) ?? null,
      excusaPrepista: texto(fila.excusa_prepista),
      puesto: fase === 'cerrada' ? (puestos.get(id) ?? null) : null,
    }
  })
}

/** Campos en que coincide la búsqueda (sin tildes ni mayúsculas). Vacío si no coincide. */
export function coincidencias(item: ParticipanteBusqueda, consulta: string): CampoBusqueda[] {
  const q = normalize(consulta)
  if (!q) return []
  const campos: CampoBusqueda[] = []
  const tiene = (valor: string | null) => valor != null && normalize(valor).includes(q)
  const soloNumero = q.replace(/^#|^no\.?\s*/, '')
  if (/^\d+$/.test(soloNumero) && item.numero != null && String(item.numero) === soloNumero) campos.push('numero')
  if (tiene(item.nombre)) campos.push('ejemplar')
  if (item.registro && normalize(item.registro).replace(/[\s-]/g, '').includes(q.replace(/[\s-]/g, ''))) {
    campos.push('registro')
  }
  if (tiene(item.montador)) campos.push('montador')
  if (tiene(item.propietario)) campos.push('propietario')
  if (tiene(item.criador)) campos.push('criador')
  if (tiene(item.padre)) campos.push('padre')
  if (tiene(item.madre)) campos.push('madre')
  return campos
}
