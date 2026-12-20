import { etiquetaModalidad, modalidadDeClase } from './campeonato'
import { hojaDeComputo, hojaGranCampeonato, type FilaComputo } from './computo'
import type { EstiloJueces } from './competencia'
import { formatNombre } from './format'
import { supabase, supabaseConfigurado } from './supabase'

/** Pantalla pública «En vivo»: lo que devuelve publico_en_vivo en la base. */

export interface EjemplarVivo {
  numero: number
  nombre: string
  montador: string
  propietario: string
  criador: string
  padre: string
  madre: string
  escogido: boolean
  excusado: boolean
  noAsistio: boolean
}

export interface VotoVivo {
  juez: number
  lugar: string
  /** Nulo cuando el juez marcó No contempló (gran campeonato). */
  numero: number | null
}

export type FaseVivo = 'prepista' | 'formato_a' | 'individual' | 'votacion' | 'cerrada'

export interface ClaseVivo {
  id: string
  categoria: string
  orden: number | null
  fase: FaseVivo
  esGranCampeonato: boolean
  primeroDesierto: boolean
  conFormatoA: boolean
  jueces: number[]
  /** Jueces que ya cerraron su libreta de la votación final. */
  finalizados: number[]
  cerradaEn: string | null
  ejemplares: EjemplarVivo[]
  votos: VotoVivo[]
}

export interface CompetenciaVivo {
  id: string
  nombre: string
  fecha: string
  lugar: string
  estado: 'en_curso' | 'finalizada'
  estiloJueces: EstiloJueces
}

export interface EnVivo {
  competencia: CompetenciaVivo
  enPista: string[]
  clases: ClaseVivo[]
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function numero(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function lista<T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] {
  return Array.isArray(v) ? v.map((x) => map((x ?? {}) as Record<string, unknown>)) : []
}

function numeros(v: unknown): number[] {
  return Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number') : []
}

const FASES: FaseVivo[] = ['prepista', 'formato_a', 'individual', 'votacion', 'cerrada']

function clase(x: Record<string, unknown>): ClaseVivo {
  const fase = FASES.includes(x.fase as FaseVivo) ? (x.fase as FaseVivo) : 'prepista'
  return {
    id: texto(x.id),
    categoria: texto(x.categoria),
    orden: numero(x.orden),
    fase,
    esGranCampeonato: x.esGranCampeonato === true,
    primeroDesierto: x.primeroDesierto === true,
    conFormatoA: x.conFormatoA === true,
    jueces: numeros(x.jueces),
    finalizados: numeros(x.finalizados),
    cerradaEn: texto(x.cerradaEn) || null,
    ejemplares: lista(x.ejemplares, (e) => ({
      numero: numero(e.numero) ?? 0,
      nombre: texto(e.nombre),
      montador: texto(e.montador),
      propietario: texto(e.propietario),
      criador: texto(e.criador),
      padre: texto(e.padre),
      madre: texto(e.madre),
      escogido: e.escogido === true,
      excusado: e.excusado === true,
      noAsistio: e.noAsistio === true,
    })),
    votos: lista(x.votos, (v) => ({ juez: numero(v.juez) ?? 0, lugar: texto(v.lugar), numero: numero(v.numero) })),
  }
}

export async function cargarEnVivo(competenciaId?: string | null): Promise<EnVivo | null> {
  if (!supabaseConfigurado) return null
  const { data, error } = await supabase.rpc('publico_en_vivo', competenciaId ? { p_competencia: competenciaId } : {})
  if (error) throw error
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const c = (d.competencia ?? {}) as Record<string, unknown>
  return {
    competencia: {
      id: texto(c.id),
      nombre: texto(c.nombre),
      fecha: texto(c.fecha),
      lugar: texto(c.lugar),
      estado: c.estado === 'finalizada' ? 'finalizada' : 'en_curso',
      estiloJueces: c.estiloJueces === 'letra' ? 'letra' : 'numero',
    },
    enPista: Array.isArray(d.enPista) ? d.enPista.filter((x): x is string => typeof x === 'string') : [],
    clases: lista(d.clases, clase),
  }
}

/** Evento al que pertenece una categoría (igual que en la mesa técnica). */
export function eventoDeCategoria(c: ClaseVivo): string {
  if (c.esGranCampeonato) return 'Campeonatos'
  const t = c.categoria.toLowerCase()
  const jinete = /jinete/.test(t)
  const amazona = /amazona/.test(t)
  if (jinete && amazona) return 'Jinetes y amazonas'
  if (amazona) return 'Amazonas'
  if (jinete) return 'Jinetes'
  const modalidad = modalidadDeClase(c.categoria, null)
  return modalidad ? etiquetaModalidad(modalidad) : 'Otras'
}

/** En jinetes y amazonas se juzga al niño o la niña: su nombre va primero. */
export function esDeNinos(c: ClaseVivo): boolean {
  return /jinete|amazona/i.test(c.categoria)
}

/** Ejemplares que compiten en la votación final: en la final, sin excusa y presentes. */
export function enLaFinal(c: ClaseVivo): EjemplarVivo[] {
  return c.ejemplares.filter((e) => e.escogido && !e.excusado && !e.noAsistio)
}

export interface Resultado {
  /** Filas con su lugar, ordenadas: primero las que tienen lugar. */
  filas: FilaComputo[]
  /** Todas las libretas cerradas (o la categoría ya se cerró): ya hay lugares. */
  conLugares: boolean
}

/**
 * Hoja de cómputo pública. Mientras se vota, cada juez sin libreta cerrada queda vacío y no se dan
 * lugares, para no mostrar un orden que va a cambiar.
 */
export function resultadoDe(c: ClaseVivo): Resultado {
  const ejemplares = enLaFinal(c).map((e) => ({ numero: e.numero, nombre: e.nombre, escogido: true }))
  const votos = c.votos.map((v) => ({ juezPuesto: v.juez, lugar: v.lugar, ejemplarNumero: v.numero }))
  const cerrada = c.fase === 'cerrada'
  const todos = c.jueces.length > 0 && c.jueces.every((j) => c.finalizados.includes(j))
  const conLugares = (cerrada || (c.fase === 'votacion' && todos)) && votos.length > 0
  const hoja = c.esGranCampeonato
    ? hojaGranCampeonato(ejemplares, c.jueces, votos)
    : hojaDeComputo(ejemplares, c.jueces, votos, c.primeroDesierto)
  const filas = hoja.map((f) => (conLugares ? f : { ...f, puesto: null }))
  filas.sort((a, b) => {
    if (a.puesto != null && b.puesto != null) return a.puesto - b.puesto
    if (a.puesto != null) return -1
    if (b.puesto != null) return 1
    return a.numero - b.numero
  })
  return { filas, conLugares }
}

const GRAN_MASC = ['', 'Gran campeón', 'Gran campeón reservado', '1.er finalista', '2.º finalista', '3.er finalista', '4.º finalista']
const GRAN_FEM = ['', 'Gran campeona', 'Gran campeona reservada', '1.ª finalista', '2.ª finalista', '3.ª finalista', '4.ª finalista']

const CAMP_MASC = ['', 'Campeón', 'Campeón reservado', '1.er finalista', '2.º finalista', '3.er finalista', '4.º finalista']
const CAMP_FEM = ['', 'Campeona', 'Campeona reservada', '1.ª finalista', '2.ª finalista', '3.ª finalista', '4.ª finalista']

/**
 * Categorías de paso fino de potros y potrancas que se premian como un campeonato dentro de su
 * propia categoría (regla de Genesis, 20 dic): 31-35 meses es «Proceso» y 36-48 meses es
 * «Campeonato Joven». Solo cambia cómo se muestran; el cómputo y el ranking siguen igual.
 */
export type PremiacionEspecial = 'proceso' | 'joven'

export function premiacionEspecial(c: ClaseVivo): PremiacionEspecial | null {
  if (c.esGranCampeonato) return null
  const n = c.categoria.toLowerCase()
  if (!n.includes('paso fino') || !/\bpotr(o|a)/.test(n)) return null
  if (/\b31 a 35\b/.test(n)) return 'proceso'
  if (/\b36 a 48\b/.test(n)) return 'joven'
  return null
}

/** Nombre de la categoría para el público, con «(Proceso)» o «(Campeonato Joven)» donde toca. */
export function nombreCategoria(c: ClaseVivo): string {
  const base = formatNombre(c.categoria)
  const tipo = premiacionEspecial(c)
  if (tipo === 'proceso') return `${base} (Proceso)`
  if (tipo === 'joven') return `${base} (Campeonato Joven)`
  return base
}

/** Se premia con títulos y lazos de campeonato: el gran campeonato y las de Proceso y Campeonato Joven. */
function comoCampeonato(c: ClaseVivo): boolean {
  return c.esGranCampeonato || premiacionEspecial(c) != null
}

const esFemenina = (c: ClaseVivo) => /campeona|yegua|potranca/i.test(c.categoria)

/** Título del lugar: «1.º», en el gran campeonato «Gran campeona», en Proceso o Campeonato Joven «Campeona». */
export function tituloLugar(c: ClaseVivo, puesto: number): string {
  if (c.esGranCampeonato) return (esFemenina(c) ? GRAN_FEM : GRAN_MASC)[puesto] ?? `${puesto}.º`
  if (premiacionEspecial(c)) return (esFemenina(c) ? CAMP_FEM : CAMP_MASC)[puesto] ?? `${puesto}.º`
  return `${puesto}.º`
}

/** Colores de los lazos de premiación, en hexadecimal. */
export const COLOR_LAZO = {
  azul: '#1d4ed8',
  rojo: '#dc2626',
  amarillo: '#facc15',
  verde: '#16a34a',
  blanco: '#f8fafc',
} as const
export type ColorLazo = keyof typeof COLOR_LAZO

/** Lazo de cada lugar en una categoría: 1 azul, 2 rojo, 3 amarillo, 4 verde, 5 blanco. */
const LAZO_CATEGORIA: ColorLazo[][] = [[], ['azul'], ['rojo'], ['amarillo'], ['verde'], ['blanco']]
/** En el gran campeonato: campeón azul y rojo, reservado rojo y azul, finalistas azul, rojo, amarillo y verde. */
const LAZO_CAMPEONATO: ColorLazo[][] = [[], ['azul', 'rojo'], ['rojo', 'azul'], ['azul'], ['rojo'], ['amarillo'], ['verde']]

/** Colores del lazo de un puesto (1 = primero). Vacío si ese puesto no lleva lazo. */
export function lazoDe(c: ClaseVivo, puesto: number): ColorLazo[] {
  return (comoCampeonato(c) ? LAZO_CAMPEONATO : LAZO_CATEGORIA)[puesto] ?? []
}

/** Etiqueta corta del puesto: «1»; en el campeonato «GC», «R», «F1»…; en Proceso y Campeonato Joven «C», «R», «F1»… */
export function lugarCorto(c: ClaseVivo, puesto: number): string {
  if (!comoCampeonato(c) || puesto > 6) return String(puesto)
  if (puesto === 1) return c.esGranCampeonato ? 'GC' : 'C'
  return puesto === 2 ? 'R' : `F${puesto - 2}`
}

/** Puesto (1 = primero) que corresponde a un lugar escrito en la libreta. */
export function puestoDeLibreta(c: ClaseVivo, lugar: string): number {
  if (!c.esGranCampeonato) return Number(lugar)
  if (lugar === 'GC') return 1
  if (lugar === 'GCR') return 2
  return Number(lugar) + 2
}

/** Lo que escribió un juez en su libreta, corto para la tabla. */
export function celdaVoto(c: ClaseVivo, valor: number | null): string {
  if (valor == null) return ''
  if (c.esGranCampeonato) {
    if (valor === -1) return 'NC'
    return ['GC', 'GCR', 'F1', 'F2', 'F3', 'F4'][valor] ?? String(valor)
  }
  return String(valor)
}

/** Libreta de un juez: lugar → ejemplar, en el orden del papel. */
export function libretaDe(c: ClaseVivo, juez: number): Array<{ lugar: string; ejemplar: EjemplarVivo | null }> {
  const orden = c.esGranCampeonato ? ['GC', 'GCR', '1', '2', '3', '4'] : ['1', '2', '3', '4', '5']
  return c.votos
    .filter((v) => v.juez === juez && orden.includes(v.lugar))
    .sort((a, b) => orden.indexOf(a.lugar) - orden.indexOf(b.lugar))
    .map((v) => ({ lugar: v.lugar, ejemplar: c.ejemplares.find((e) => e.numero === v.numero) ?? null }))
}

export function etiquetaLugarLibreta(c: ClaseVivo, lugar: string): string {
  if (premiacionEspecial(c)) return lugarCorto(c, Number(lugar))
  if (!c.esGranCampeonato) return `${lugar}.º`
  if (lugar === 'GC') return 'GC'
  if (lugar === 'GCR') return 'GCR'
  return `F${lugar}`
}

/** Cuanto más avanzada la categoría, más arriba: votación, recorrido individual, formato A y al final pre-pista. */
const PESO_FASE: Record<FaseVivo, number> = { votacion: 0, individual: 1, formato_a: 2, prepista: 3, cerrada: 4 }

/**
 * Categorías en pista en el orden en que se muestran al público. Las que la mesa ya pasó de
 * pre-pista suben al principio; dentro del mismo paso se respeta el orden del programa.
 */
export function clasesEnPista(d: EnVivo): ClaseVivo[] {
  return d.enPista
    .map((id, i) => ({ clase: d.clases.find((c) => c.id === id), i }))
    .filter((x): x is { clase: ClaseVivo; i: number } => Boolean(x.clase))
    .sort((a, b) => PESO_FASE[a.clase.fase] - PESO_FASE[b.clase.fase] || a.i - b.i)
    .map((x) => x.clase)
}
