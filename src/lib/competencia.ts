import {
  aniosCumplidos,
  esClaseFueraDeConcurso,
  mesesCumplidos,
  modalidadDeClase,
  sexoRegistro,
  type Modalidad,
} from './campeonato'
import { enMayusculas } from './format'
import { normalize } from './normalize'
import { etiquetaLugarGran, hojaDeComputo, lugaresCapturados, lugaresGranCampeonato, LUGARES_PUESTO, SIN_VOTO } from './computo'
import { nombreAncestro } from './genealogia'
import { valorModalidadRegistro } from './registro'
import { supabase } from './supabase'

/** Pasos de una clase en pista, en orden. */
export const FASES = [
  { value: 'inscripcion', label: 'Inscripción' },
  { value: 'prepista', label: 'Pre-pista' },
  { value: 'formato_a', label: 'Formato A' },
  { value: 'individual', label: 'Recorrido individual' },
  { value: 'votacion', label: 'Votación final' },
  { value: 'cerrada', label: 'Cerrada' },
] as const
export type Fase = (typeof FASES)[number]['value']

/** Únicos motivos para excusar un ejemplar. */
export const EXCUSAS = [
  { value: 'indocilidad', label: 'Acto de indocilidad' },
  { value: 'fuera_modalidad', label: 'Fuera de la modalidad' },
  { value: 'solicitud_exhibidor', label: 'Lo pidió el exhibidor' },
  { value: 'sanitaria', label: 'Situación sanitaria' },
] as const
export type Excusa = (typeof EXCUSAS)[number]['value']

export type RolAcceso = 'juez' | 'prepista' | 'mesa'

export function etiquetaFase(fase: string): string {
  return FASES.find((f) => f.value === fase)?.label ?? fase
}

export function etiquetaExcusa(excusa: string | null): string {
  return EXCUSAS.find((e) => e.value === excusa)?.label ?? ''
}

/** Cómo se llaman los puestos de juez en la competencia: 1, 2, 3 o A, B, C. */
export type EstiloJueces = 'numero' | 'letra'

/** Puesto 1 → "1" o "A"; puesto 2 → "2" o "B"… */
export function etiquetaJuez(puesto: number | null | undefined, estilo: EstiloJueces = 'numero'): string {
  if (puesto == null) return ''
  return estilo === 'letra' ? String.fromCharCode(64 + puesto) : String(puesto)
}

export function etiquetaAcceso(rol: RolAcceso, juezPuesto?: number | null, estilo: EstiloJueces = 'numero'): string {
  if (rol === 'juez') return `Juez ${etiquetaJuez(juezPuesto, estilo)}`.trim()
  return rol === 'prepista' ? 'Pre-pista' : 'Mesa técnica'
}

// ---------------------------------------------------------------------------
// Administración
// ---------------------------------------------------------------------------

export interface Competencia {
  id: string
  programaCodigo: number | null
  nombre: string
  fecha: string
  lugar: string | null
  estado: 'inscripcion' | 'en_curso' | 'finalizada'
  simulacion: boolean
  sincronizadoEn: string | null
  /** Jornada cerrada: jueces y pre-pista ya no entran; el administrador corrige antes de sincronizar. */
  enRevision: boolean
  etiquetaJueces: EstiloJueces
  /** Categoría que la mesa técnica tiene en pista. Null si no hay ninguna. */
  claseActiva: string | null
}

export interface Inscripcion {
  id: string
  numero: number | null
  caballoCodigo: string | null
  nombre: string
  sexo: string | null
  nacimiento: string | null
  propietario: string | null
  montador: string | null
  pagado: boolean
  asistio: boolean | null
  excusa?: Excusa | null
  /** Categoría de la que clasificó, solo en el gran campeonato. */
  origen?: string | null
  origenPuesto?: number | null
}

/** manual: la mesa técnica o el administrador digitan. en_vivo: pre-pista, jueces y mesa. */
export type ModoCaptura = 'manual' | 'en_vivo' | 'resultados'

export interface ClaseCompetencia {
  id: string
  eventoCodigo: number | null
  categoria: string
  fase: Fase
  /** Nulo hasta la primera anotación de verdad. Numerar no lo fija. */
  modoCaptura: ModoCaptura | null
  /** Lo arman el 1.º y el 2.º de los grupos adultos. No se inscribe como las demás. */
  esGranCampeonato: boolean
  /** Falso cuando la categoría no lleva Formato A. */
  conFormatoA: boolean
  inscritos: Inscripcion[]
}

export interface Acceso {
  codigo: string
  rol: RolAcceso
  juezPuesto: number | null
  nombre: string | null
}

export interface DetalleCompetencia {
  competencia: Competencia
  clases: ClaseCompetencia[]
  accesos: Acceso[]
}

export interface CategoriaCatalogo {
  codigo: number
  nombre: string
  sexo: string | null
  desde: number
  hasta: number
  modalidad: Modalidad | null
}

export interface CaballoInscribible {
  codigo: string
  nombre: string
  sexo: string | null
  nacimiento: string | null
  modalidad: string
  padre: string | null
  madre: string | null
  criador: string | null
  propietario: string | null
}

function texto(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function fecha(value: unknown): string | null {
  return typeof value === 'string' && value ? value.slice(0, 10) : null
}

function mapCompetencia(row: Record<string, unknown>): Competencia {
  return {
    id: String(row.id),
    programaCodigo: row.programa_codigo == null ? null : Number(row.programa_codigo),
    nombre: String(row.nombre ?? ''),
    fecha: fecha(row.fecha) ?? '',
    lugar: texto(row.lugar),
    estado: String(row.estado) as Competencia['estado'],
    simulacion: Boolean(row.simulacion),
    sincronizadoEn: typeof row.sincronizado_en === 'string' ? row.sincronizado_en : null,
    enRevision: Boolean(row.en_revision),
    etiquetaJueces: row.etiqueta_jueces === 'letra' ? 'letra' : 'numero',
    claseActiva: typeof row.clase_activa === 'string' ? row.clase_activa : null,
  }
}

export interface GranConsultaCaballo {
  id: string
  numero: number | null
  nombre: string
  origen: string | null
  origenPuesto: number | null
}

export interface GranConsultaClase {
  id: string
  categoria: string
  fase: Fase
  modoCaptura: ModoCaptura | null
  enPista: boolean
  caballos: GranConsultaCaballo[]
}

/** Una competencia y los gran campeonatos que ya tiene, para consultarlos aparte. */
export interface GranConsulta {
  id: string
  nombre: string
  fecha: string
  lugar: string | null
  estado: Competencia['estado']
  simulacion: boolean
  clases: GranConsultaClase[]
}

export async function listarConsultaGran(): Promise<GranConsulta[]> {
  const [abiertas, clases] = await Promise.all([
    supabase
      .from('competencias')
      .select('id, nombre, fecha, lugar, estado, simulacion, clase_activa')
      .neq('estado', 'finalizada')
      .order('fecha', { ascending: false }),
    supabase
      .from('juzgamientos')
      .select(
        'id, categoria, fase, modo_captura, competencia_id, competencias!juzgamientos_competencia_id_fkey (id, nombre, fecha, lugar, estado, simulacion, clase_activa), juzgamiento_ejemplares!juzgamiento_ejemplares_juzgamiento_id_fkey (id, numero, nombre, origen_categoria, origen_puesto)',
      )
      .eq('es_gran_campeonato', true)
      .order('categoria'),
  ])
  if (abiertas.error) throw abiertas.error
  if (clases.error) throw clases.error

  const porId = new Map<string, GranConsulta>()
  const tomar = (row: Record<string, unknown>) => {
    const id = String(row.id)
    const actual = porId.get(id)
    if (actual) return actual
    const creada: GranConsulta = {
      id,
      nombre: String(row.nombre ?? ''),
      fecha: fecha(row.fecha) ?? '',
      lugar: texto(row.lugar),
      estado: String(row.estado) as Competencia['estado'],
      simulacion: Boolean(row.simulacion),
      clases: [],
    }
    porId.set(id, creada)
    return creada
  }

  for (const row of abiertas.data ?? []) tomar(row as Record<string, unknown>)

  for (const row of clases.data ?? []) {
    const anidada = row.competencias as unknown
    const competencia = (Array.isArray(anidada) ? anidada[0] : anidada) as Record<string, unknown> | null
    if (!competencia) continue
    const consulta = tomar(competencia)
    const caballos = ((row.juzgamiento_ejemplares ?? []) as Record<string, unknown>[])
      .map((item) => ({
        id: String(item.id),
        numero: item.numero == null ? null : Number(item.numero),
        nombre: String(item.nombre ?? ''),
        origen: texto(item.origen_categoria),
        origenPuesto: item.origen_puesto == null ? null : Number(item.origen_puesto),
      }))
      .sort((a, b) => (a.numero ?? 9999) - (b.numero ?? 9999) || a.nombre.localeCompare(b.nombre))
    consulta.clases.push({
      id: String(row.id),
      categoria: String(row.categoria ?? ''),
      fase: String(row.fase) as Fase,
      modoCaptura: modoCapturaDe(row.modo_captura),
      enPista: competencia.clase_activa === row.id && String(row.fase) !== 'cerrada',
      caballos,
    })
  }

  return [...porId.values()].sort((a, b) => {
    const orden = (item: GranConsulta) => (item.estado === 'finalizada' ? 1 : 0)
    if (orden(a) !== orden(b)) return orden(a) - orden(b)
    return b.fecha.localeCompare(a.fecha)
  })
}

export async function listarCompetencias(): Promise<Competencia[]> {
  const { data, error } = await supabase
    .from('competencias')
    .select('*')
    .order('fecha', { ascending: false })
  if (error) throw error
  return (data ?? []).map(mapCompetencia)
}

export async function crearCompetencia(input: {
  programaCodigo: number | null
  nombre: string
  fecha: string
  lugar: string
  simulacion?: boolean
}): Promise<string> {
  const { data, error } = await supabase
    .from('competencias')
    .insert({
      programa_codigo: input.programaCodigo,
      nombre: enMayusculas(input.nombre.trim()),
      fecha: input.fecha,
      lugar: enMayusculas(input.lugar.trim()) || null,
      simulacion: input.simulacion ?? false,
    })
    .select('id')
    .single()
  if (error) throw error
  return String(data.id)
}

export async function cargarCompetencia(id: string): Promise<DetalleCompetencia | null> {
  const [competencia, clases, accesos] = await Promise.all([
    supabase.from('competencias').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('juzgamientos')
      .select(
        'id, evento_codigo, categoria, fase, orden, modo_captura, es_gran_campeonato, con_formato_a, juzgamiento_ejemplares!juzgamiento_ejemplares_juzgamiento_id_fkey (id, numero, caballo_codigo, nombre, sexo, nacimiento, propietario, montador, pagado, asistio, excusa, origen_categoria, origen_puesto)',
      )
      .eq('competencia_id', id)
      .order('orden', { ascending: true }),
    supabase.from('competencia_accesos').select('codigo, rol, juez_puesto, nombre').eq('competencia_id', id),
  ])
  if (competencia.error) throw competencia.error
  if (!competencia.data) return null
  if (clases.error) throw clases.error
  if (accesos.error) throw accesos.error
  return {
    competencia: mapCompetencia(competencia.data),
    clases: (clases.data ?? []).map((row) => ({
      id: String(row.id),
      eventoCodigo: row.evento_codigo == null ? null : Number(row.evento_codigo),
      categoria: String(row.categoria ?? ''),
      fase: String(row.fase) as Fase,
      modoCaptura: modoCapturaDe(row.modo_captura),
      esGranCampeonato: Boolean(row.es_gran_campeonato),
      conFormatoA: row.con_formato_a !== false,
      inscritos: ((row.juzgamiento_ejemplares ?? []) as Record<string, unknown>[])
        .map((e) => ({
          id: String(e.id),
          numero: e.numero == null ? null : Number(e.numero),
          caballoCodigo: texto(e.caballo_codigo),
          nombre: String(e.nombre ?? ''),
          sexo: texto(e.sexo),
          nacimiento: fecha(e.nacimiento),
          propietario: texto(e.propietario),
          montador: texto(e.montador),
          pagado: Boolean(e.pagado),
          asistio: e.asistio == null ? null : Boolean(e.asistio),
          excusa: (texto(e.excusa) as Excusa | null) ?? null,
          origen: texto(e.origen_categoria),
          origenPuesto: e.origen_puesto == null ? null : Number(e.origen_puesto),
        }))
        .sort((a, b) => (a.numero ?? 9999) - (b.numero ?? 9999) || a.nombre.localeCompare(b.nombre)),
    })),
    accesos: (accesos.data ?? [])
      .map((row) => ({
        codigo: String(row.codigo),
        rol: String(row.rol) as RolAcceso,
        juezPuesto: row.juez_puesto == null ? null : Number(row.juez_puesto),
        nombre: texto(row.nombre),
      }))
      .sort((a, b) => ordenAcceso(a) - ordenAcceso(b)),
  }
}

function ordenAcceso(acceso: Acceso): number {
  if (acceso.rol === 'mesa') return 0
  if (acceso.rol === 'prepista') return 1
  return 1 + (acceso.juezPuesto ?? 0)
}

/** Corrige nombre, fecha y lugar. El nombre y el lugar quedan en mayúsculas. */
export async function actualizarCompetencia(
  id: string,
  input: { nombre: string; fecha: string; lugar: string },
): Promise<void> {
  const nombre = enMayusculas(input.nombre.trim())
  const lugar = enMayusculas(input.lugar.trim())
  if (!nombre || !input.fecha) {
    throw new Error('Escriba el nombre y la fecha de la competencia.')
  }
  const { error } = await supabase
    .from('competencias')
    .update({ nombre, fecha: input.fecha, lugar: lugar || null })
    .eq('id', id)
  if (error) throw error
  // Si ya se sincronizó, el ranking agrupa por fecha y lugar: la corrección tiene que llegar ahí.
  const { error: errorRanking } = await supabase
    .from('participaciones')
    .update({ fecha: input.fecha, lugar: lugar || null })
    .eq('competencia_id', id)
  if (errorRanking) throw errorRanking
}

export async function finalizarCompetencia(id: string): Promise<void> {
  const { error } = await supabase.from('competencias').update({ estado: 'finalizada' }).eq('id', id)
  if (error) throw error
}

/** Cierra la jornada: saca todo de pista y deja la competencia en revisión hasta sincronizar. */
export async function cerrarParaRevision(id: string): Promise<void> {
  const { error } = await supabase
    .from('competencias')
    .update({ en_revision: true, clase_activa: null, clases_en_pista: [] })
    .eq('id', id)
  if (error) throw error
}

/** Quita la revisión: los códigos de jueces y pre-pista vuelven a entrar. */
export async function reabrirCompetencia(id: string): Promise<void> {
  const { error } = await supabase.from('competencias').update({ en_revision: false }).eq('id', id)
  if (error) throw error
}

export async function eliminarCompetencia(id: string): Promise<void> {
  const { error } = await supabase.from('competencias').delete().eq('id', id)
  if (error) throw error
}

/** Categorías por edad de ejemplares (sin grandes campeonatos ni clases de jinetes). */
export async function listarCatalogoCategorias(): Promise<CategoriaCatalogo[]> {
  const { data, error } = await supabase
    .from('eventos')
    .select('*')
    .order('codigo')
  if (error) throw error
  return (data ?? [])
    .filter((row) => {
      const tipo = texto(row.tipo)?.toUpperCase()
      return (
        // Las categorías retiradas (activo = false) ya no se ofrecen al inscribir.
        row.activo !== false &&
        tipo === 'M' &&
        texto(row.campeon)?.toUpperCase() !== 'X' &&
        texto(row.jinete)?.toUpperCase() !== 'X' &&
        Number(row.tiempo_hasta) > 0
      )
    })
    .map((row) => {
      const nombre = String(row.nombre ?? '').replace(/\s+/g, ' ').trim()
      return {
        codigo: Number(row.codigo),
        nombre,
        sexo: sexoRegistro(texto(row.sexo)),
        desde: Number(row.tiempo_desde),
        hasta: Number(row.tiempo_hasta),
        modalidad: modalidadDeClase(nombre, null),
      }
    })
}

/** La clase es de equitación (jinetes o amazonas), no del ejemplar. */
export function esClaseEquitacion(nombre: string | null | undefined): boolean {
  return /^\s*(jinete|amazona)/i.test(nombre ?? '')
}

export { esClaseFueraDeConcurso }

export interface FichaJinete {
  nombre: string
  clasificacion: 'jinete' | 'amazona' | null
  nacimiento: string | null
}

/**
 * Ficha del montador con ese nombre. El ranking agrupa por nombre.
 * Si hay varias, prefiere la que ya dice Jinete o Amazona. Puede no tener clasificación.
 */
export async function fichaJinete(nombre: string): Promise<FichaJinete | null> {
  const limpio = nombre.trim()
  if (!limpio) return null
  const { data, error } = await supabase
    .from('montadores')
    .select('nombre, clasificacion, fecha_nacimiento')
    .eq('nombre', limpio)
    .order('clasificacion', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const clasificacion = data.clasificacion === 'jinete' || data.clasificacion === 'amazona' ? data.clasificacion : null
  const nacimiento = data.fecha_nacimiento ? String(data.fecha_nacimiento).slice(0, 10) : null
  return { nombre: String(data.nombre), clasificacion, nacimiento }
}

/** Fila completa del montador con ese nombre, para completar su ficha de equitación. */
export async function filaMontador(nombre: string): Promise<Record<string, unknown> | null> {
  const limpio = nombre.trim()
  if (!limpio) return null
  const { data, error } = await supabase
    .from('montadores')
    .select('*')
    .eq('nombre', limpio)
    .order('clasificacion', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return (data as Record<string, unknown> | null) ?? null
}

/** Clase de equitación según la edad cumplida el día de la competencia y si es jinete o amazona. */
export function clasePorEdad(
  catalogo: CategoriaCatalogo[],
  ficha: FichaJinete,
  fecha: string,
): { anios: number; categoria: CategoriaCatalogo | null } | null {
  const anios = aniosCumplidos(ficha.nacimiento, fecha)
  if (anios == null) return null
  const sexo = ficha.clasificacion === 'amazona' ? 'H' : ficha.clasificacion === 'jinete' ? 'M' : null
  const categoria = sexo ? catalogo.find((c) => c.sexo === sexo && anios >= c.desde && anios <= c.hasta) ?? null : null
  return { anios, categoria }
}

/** Clases de equitación, por edad del niño o de la niña. No se filtran por la edad del caballo. */
export async function listarCatalogoEquitacion(): Promise<CategoriaCatalogo[]> {
  const { data, error } = await supabase
    .from('eventos')
    .select('codigo, nombre, tipo, sexo, tiempo_desde, tiempo_hasta, jinete')
    .order('codigo')
  if (error) throw error
  return (data ?? [])
    .filter((row) => texto(row.jinete)?.toUpperCase() === 'X')
    .map((row) => {
      const nombre = String(row.nombre ?? '').replace(/\s+/g, ' ').trim()
      return {
        codigo: Number(row.codigo),
        nombre,
        sexo: sexoRegistro(texto(row.sexo)),
        desde: Number(row.tiempo_desde),
        hasta: Number(row.tiempo_hasta),
        modalidad: null,
      }
    })
    .sort((a, b) => {
      const grupo = (a.sexo === 'M' ? 0 : 1) - (b.sexo === 'M' ? 0 : 1)
      return grupo || a.desde - b.desde || a.codigo - b.codigo
    })
}

/** Modalidades de competencia en que puede salir un caballo según la modalidad de su registro. */
const MODALIDADES_POR_REGISTRO: Record<string, Modalidad[]> = {
  'Paso Fino': ['paso_fino', 'bellas_formas', 'performance', 'placer'],
  Trocha: ['trocha_pura'],
  'Trote y galope': ['trote_galope'],
  'Trocha y galope': ['trocha_galope'],
}

export interface Sugerencia {
  categoria: CategoriaCatalogo
  /** true si además coincide con la modalidad del registro */
  recomendada: boolean
  /** true si es de la misma modalidad del último grupo en que compitió */
  ultimoGrupo: boolean
}

/** Categorías que le corresponden por sexo y edad cumplida el día de la competencia. */
export function categoriasDelCaballo(
  caballo: CaballoInscribible,
  fechaCompetencia: string,
  catalogo: CategoriaCatalogo[],
  modalidadUltima: Modalidad | null = null,
): { meses: number | null; sugerencias: Sugerencia[] } {
  const meses = mesesCumplidos(caballo.nacimiento, fechaCompetencia)
  const sexo = sexoRegistro(caballo.sexo)
  if (meses == null) return { meses, sugerencias: [] }
  const permitidas = MODALIDADES_POR_REGISTRO[caballo.modalidad]
  const sugerencias = catalogo
    .filter((c) => (!c.sexo || !sexo || c.sexo === sexo) && meses >= c.desde && meses <= c.hasta)
    .map((categoria) => ({
      categoria,
      recomendada:
        !esClaseFueraDeConcurso(categoria.nombre) &&
        (!permitidas || (categoria.modalidad != null && permitidas.includes(categoria.modalidad))),
      ultimoGrupo:
        !esClaseFueraDeConcurso(categoria.nombre) &&
        modalidadUltima != null &&
        categoria.modalidad === modalidadUltima,
    }))
    .sort(
      (a, b) =>
        Number(b.ultimoGrupo) - Number(a.ultimoGrupo) ||
        Number(b.recomendada) - Number(a.recomendada) ||
        a.categoria.codigo - b.categoria.codigo,
    )
  return { meses, sugerencias }
}

export async function buscarCaballos(busqueda: string): Promise<CaballoInscribible[]> {
  // Comas, paréntesis y comodines romperían el filtro «or» de PostgREST.
  // Las vocales van como comodín en el nombre para que las tildes no impidan encontrarlo.
  const limpio = busqueda.trim().replace(/[%_\\,()*"]/g, '')
  if (limpio.length < 2) return []
  const { data, error } = await supabase
    .from('caballos')
    .select(COLUMNAS_CABALLO)
    .or(`nombre.ilike.%${limpio.replace(/[aeiouáéíóúàèìòùäëïöü]/gi, '_')}%,codigo.ilike.${limpio}%`)
    .eq('ficha_incompleta', false)
    .is('fecha_muerte', null)
    .order('nombre')
    .limit(12)
  if (error) throw error
  return (data ?? []).map(mapCaballo)
}

export const COLUMNAS_CABALLO = 'codigo, nombre, sexo, fecha_nacimiento, raza, padre, madre, criador, expositor'

export function mapCaballo(row: Record<string, unknown>): CaballoInscribible {
  return {
    codigo: String(row.codigo),
    nombre: String(row.nombre ?? ''),
    sexo: texto(row.sexo),
    nacimiento: fecha(row.fecha_nacimiento),
    modalidad: valorModalidadRegistro(texto(row.raza)),
    padre: texto(row.padre),
    madre: texto(row.madre),
    criador: texto(row.criador),
    propietario: texto(row.expositor),
  }
}

/** Clase de la competencia para esa categoría; la crea la primera vez que se inscribe alguien. */
async function claseDeCategoria(competenciaId: string, categoria: CategoriaCatalogo): Promise<string> {
  const existente = await supabase
    .from('juzgamientos')
    .select('id')
    .eq('competencia_id', competenciaId)
    .eq('evento_codigo', categoria.codigo)
    .maybeSingle()
  if (existente.error) throw existente.error
  if (existente.data) return String(existente.data.id)
  const competencia = await supabase
    .from('competencias')
    .select('nombre, fecha, lugar, estado')
    .eq('id', competenciaId)
    .single()
  if (competencia.error) throw competencia.error
  const { data, error } = await supabase
    .from('juzgamientos')
    .insert({
      competencia_id: competenciaId,
      evento_codigo: categoria.codigo,
      orden: categoria.codigo,
      evento: competencia.data.nombre,
      fecha: competencia.data.fecha,
      lugar: competencia.data.lugar,
      categoria: categoria.nombre,
      codigo: String(categoria.codigo),
      // Si la competencia ya se numeró, la clase nueva queda en inscripción hasta volver a numerar.
      fase: 'inscripcion',
    })
    .select('id')
    .single()
  if (error) throw error
  return String(data.id)
}

export async function inscribir(
  competenciaId: string,
  categoria: CategoriaCatalogo,
  caballo: CaballoInscribible,
  pagado: boolean,
  montador: string | null = null,
): Promise<void> {
  const claseId = await claseDeCategoria(competenciaId, categoria)
  const { error } = await supabase.from('juzgamiento_ejemplares').insert({
    juzgamiento_id: claseId,
    numero: null,
    caballo_codigo: caballo.codigo,
    registro: caballo.codigo,
    asociacion: 'ADOPASO',
    nombre: caballo.nombre,
    sexo: caballo.sexo,
    nacimiento: caballo.nacimiento,
    padre: caballo.padre,
    madre: caballo.madre,
    criador: caballo.criador,
    propietario: caballo.propietario,
    montador,
    pagado,
    escogido: false,
  })
  if (error?.code === '23505') throw new Error(`${caballo.nombre} ya está inscrito en ${categoria.nombre}.`)
  if (error) throw error
}

/** Una fila del formulario de dirección de eventos, lista para imprimir. */
export interface FilaFormularioDireccion {
  id: string
  numero: number | null
  registro: string | null
  asociacion: string | null
  nombre: string
  sexo: string | null
  nacimiento: string | null
  padre: string | null
  madre: string | null
  abueloMaterno: string | null
  criador: string | null
  propietario: string | null
  montador: string | null
  /** Lugar de la votación final. Null si todavía no está capturada o el ejemplar no entró al recorrido. */
  lugar: number | null
}

function primero(...valores: (string | null | undefined)[]): string | null {
  for (const valor of valores) {
    const limpio = valor?.trim()
    if (limpio) return limpio
  }
  return null
}

/**
 * Ejemplares de la clase con los datos del formulario de dirección de eventos.
 * Lo que falta en la inscripción se completa desde el registro del caballo.
 */
export async function cargarFormularioDireccion(claseId: string): Promise<FilaFormularioDireccion[]> {
  const [ejemplares, clase, jueces, votos] = await Promise.all([
    supabase
      .from('juzgamiento_ejemplares')
      .select(
        'id, numero, caballo_codigo, registro, asociacion, nombre, sexo, nacimiento, padre, madre, criador, propietario, montador, escogido, excusa',
      )
      .eq('juzgamiento_id', claseId),
    supabase.from('juzgamientos').select('fase').eq('id', claseId).maybeSingle(),
    supabase.from('juzgamiento_jueces').select('puesto').eq('juzgamiento_id', claseId),
    supabase.from('juzgamiento_votos').select('juez_puesto, lugar, ejemplar_numero').eq('juzgamiento_id', claseId),
  ])
  if (ejemplares.error) throw ejemplares.error
  if (clase.error) throw clase.error
  if (jueces.error) throw jueces.error
  if (votos.error) throw votos.error

  const filas = (ejemplares.data ?? []) as Record<string, unknown>[]
  const votosComputo = ((votos.data ?? []) as Record<string, unknown>[]).map((row) => ({
    juezPuesto: Number(row.juez_puesto),
    lugar: String(row.lugar ?? ''),
    ejemplarNumero: row.ejemplar_numero == null ? null : Number(row.ejemplar_numero),
  }))
  let puestosJuez = ((jueces.data ?? []) as Record<string, unknown>[]).map((row) => Number(row.puesto))
  if (puestosJuez.length === 0 && clase.data?.fase === 'cerrada') {
    const dePuesto = new Set<string>(LUGARES_PUESTO)
    puestosJuez = [
      ...new Set(votosComputo.filter((voto) => dePuesto.has(voto.lugar)).map((voto) => voto.juezPuesto)),
    ].sort((a, b) => a - b)
  }
  const lugares = lugaresCapturados(
    filas
      .filter((fila) => fila.numero != null)
      .map((fila) => ({
        numero: Number(fila.numero),
        nombre: String(fila.nombre ?? ''),
        escogido: Boolean(fila.escogido) && !fila.excusa,
      })),
    puestosJuez,
    votosComputo,
    clase.data?.fase === 'cerrada',
  )
  const codigos = [
    ...new Set(filas.map((fila) => texto(fila.caballo_codigo)).filter((codigo): codigo is string => Boolean(codigo))),
  ]
  const caballos = new Map<string, Record<string, unknown>>()
  if (codigos.length > 0) {
    const consulta = await supabase
      .from('caballos')
      .select('codigo, asociacion_abrev, padre, madre, criador, ancestros')
      .in('codigo', codigos)
    if (consulta.error) throw consulta.error
    for (const caballo of (consulta.data ?? []) as Record<string, unknown>[]) {
      const codigo = texto(caballo.codigo)
      if (codigo) caballos.set(codigo, caballo)
    }
  }

  return filas
    .map((fila) => {
      const codigo = texto(fila.caballo_codigo)
      const caballo = codigo ? caballos.get(codigo) : undefined
      return {
        id: String(fila.id),
        numero: fila.numero == null ? null : Number(fila.numero),
        registro: primero(texto(fila.registro), codigo),
        asociacion: primero(caballo ? texto(caballo.asociacion_abrev) : null, texto(fila.asociacion)),
        nombre: String(fila.nombre ?? ''),
        sexo: texto(fila.sexo),
        nacimiento: fecha(fila.nacimiento),
        padre: primero(texto(fila.padre), caballo ? texto(caballo.padre) : null),
        madre: primero(texto(fila.madre), caballo ? texto(caballo.madre) : null),
        abueloMaterno: caballo ? nombreAncestro(caballo.ancestros, 'compabuelo') : null,
        criador: primero(texto(fila.criador), caballo ? texto(caballo.criador) : null),
        propietario: texto(fila.propietario),
        montador: texto(fila.montador),
        lugar: fila.numero == null ? null : (lugares.get(Number(fila.numero)) ?? null),
      }
    })
    .sort((a, b) => (a.numero ?? 9999) - (b.numero ?? 9999) || a.nombre.localeCompare(b.nombre, 'es'))
}

export async function marcarPagado(inscripcionId: string, pagado: boolean): Promise<void> {
  const { error } = await supabase.from('juzgamiento_ejemplares').update({ pagado }).eq('id', inscripcionId)
  if (error) throw error
}

export async function cambiarMontador(inscripcionId: string, montador: string | null): Promise<void> {
  const { error } = await supabase.from('juzgamiento_ejemplares').update({ montador }).eq('id', inscripcionId)
  if (error) throw error
}

/**
 * Cambia la inscripción de categoría sin borrarla. Queda sin número hasta volver a numerar;
 * si la categoría anterior se queda vacía, la base la borra sola.
 */
export async function moverInscripcion(
  competenciaId: string,
  inscripcionId: string,
  categoria: CategoriaCatalogo,
  nombreCaballo: string,
): Promise<void> {
  const claseId = await claseDeCategoria(competenciaId, categoria)
  const { error } = await supabase
    .from('juzgamiento_ejemplares')
    .update({ juzgamiento_id: claseId, numero: null, asistio: null, escogido: false })
    .eq('id', inscripcionId)
  if (error?.code === '23505') throw new Error(`${nombreCaballo} ya está inscrito en ${categoria.nombre}.`)
  if (error) throw error
}

/** Último grupo (categoría) en que compitió el caballo, según los resultados guardados. */
export interface UltimoGrupo {
  categoria: string
  fecha: string
  modalidad: Modalidad | null
  montador: string | null
}

export async function ultimoGrupo(caballoCodigo: string): Promise<UltimoGrupo | null> {
  // La clase (Yeguas Performance de 60 a 101 meses) quedó guardada en «juez».
  // «categoria_nombre» solo dice FUNCIONAL o BELLAS FORMAS y no distingue Performance ni Placer.
  const { data, error } = await supabase
    .from('participaciones')
    .select('fecha, juez, montador, montador_codigo')
    .eq('caballo_codigo', caballoCodigo)
    .not('juez', 'is', null)
    .order('fecha', { ascending: false })
    .limit(15)
  if (error) throw error
  for (const row of data ?? []) {
    const categoria = String(row.juez ?? '').replace(/\s+/g, ' ').trim()
    const modalidad = modalidadDeClase(categoria, null)
    if (!categoria || !modalidad) continue
    const montador = await nombreDeMontador(String(row.montador ?? ''), Number(row.montador_codigo) || null)
    return { categoria, fecha: fecha(row.fecha) ?? '', modalidad, montador }
  }
  return null
}

/** Nombre que debe verse ya elegido en el campo, el del catálogo si coincide. */
async function nombreDeMontador(escrito: string, codigo: number | null): Promise<string | null> {
  let nombre = escrito.replace(/\s+/g, ' ').trim()
  if (!nombre && codigo && codigo > 0) {
    const porCodigo = await supabase.from('montadores').select('nombre').eq('codigo', codigo).limit(1).maybeSingle()
    nombre = String(porCodigo.data?.nombre ?? '').replace(/\s+/g, ' ').trim()
  }
  if (!nombre) return null
  const seguro = nombre.replace(/[%_\\]/g, '')
  const porNombre = await supabase.from('montadores').select('nombre').ilike('nombre', seguro).limit(8)
  const oficial = (porNombre.data ?? []).find((fila) => normalize(String(fila.nombre ?? '')) === normalize(nombre))
  return String(oficial?.nombre ?? nombre)
}

/** Montador que ya monta a otro caballo en esa categoría (el mismo no puede montar dos a la vez). */
export function montadorRepetido(
  clases: ClaseCompetencia[],
  eventoCodigo: number,
  montador: string | null,
  excepto?: string,
): Inscripcion | null {
  const nombre = montador?.trim().toUpperCase()
  if (!nombre) return null
  const clase = clases.find((c) => c.eventoCodigo === eventoCodigo)
  return clase?.inscritos.find((i) => i.id !== excepto && i.montador?.trim().toUpperCase() === nombre) ?? null
}

export async function quitarInscripcion(inscripcionId: string): Promise<void> {
  const { error } = await supabase.from('juzgamiento_ejemplares').delete().eq('id', inscripcionId)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Resultados: revisión y sincronización con el ranking
// ---------------------------------------------------------------------------

/** Resultado de un ejemplar, calculado en la base igual que la hoja de cómputo. */
export interface ResultadoEjemplar {
  claseId: string
  categoria: string
  fase: Fase
  numero: number | null
  caballoNombre: string
  propietario: string | null
  criador: string | null
  montador: string | null
  asistio: boolean | null
  escogido: boolean
  excusa: Excusa | null
  total: number | null
  puesto: number | null
  puntos: number
}

export async function resultadosCompetencia(competenciaId: string): Promise<ResultadoEjemplar[]> {
  const { data, error } = await supabase.rpc('resultados_competencia', { p_competencia: competenciaId })
  if (error) throw error
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    claseId: String(row.clase_id),
    categoria: String(row.categoria ?? ''),
    fase: String(row.fase) as Fase,
    numero: row.numero == null ? null : Number(row.numero),
    caballoNombre: String(row.caballo_nombre ?? ''),
    propietario: texto(row.propietario),
    criador: texto(row.criador),
    montador: texto(row.montador),
    asistio: row.asistio == null ? null : Boolean(row.asistio),
    escogido: Boolean(row.escogido),
    excusa: (texto(row.excusa) as Excusa | null) ?? null,
    total: row.total == null ? null : Number(row.total),
    puesto: row.puesto == null ? null : Number(row.puesto),
    puntos: Number(row.puntos ?? 0),
  }))
}

/** Pasa los resultados a Resultados y al ranking. Devuelve cuántas filas se agregaron. */
export async function sincronizarCompetencia(competenciaId: string): Promise<number> {
  const { data, error } = await supabase.rpc('sincronizar_competencia', { p_competencia: competenciaId })
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

export async function deshacerSincronizacion(competenciaId: string): Promise<number> {
  const { data, error } = await supabase.rpc('deshacer_sincronizacion', { p_competencia: competenciaId })
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

/** Cierra la inscripción: numera cada categoría del más adulto (1) al más joven. */
/** Cierra una sola categoría: la numera por edad y la pasa a pre-pista. A los inscritos tarde les da el siguiente número libre. */
/** Fase actual de la categoría, leída de la base (la pantalla puede estar desactualizada). */
export async function faseDeCategoria(claseId: string): Promise<Fase> {
  const { data, error } = await supabase.from('juzgamientos').select('fase').eq('id', claseId).single()
  if (error) throw error
  return data.fase as Fase
}

export async function numerarCategoria(claseId: string): Promise<void> {
  const { error } = await supabase.rpc('numerar_categoria', { p_clase: claseId })
  if (error) throw error
}

export async function numerarCompetencia(competenciaId: string): Promise<void> {
  const { error } = await supabase.rpc('numerar_competencia', { p_competencia: competenciaId })
  if (error) throw error
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function nuevoCodigo(): string {
  const azar = crypto.getRandomValues(new Uint32Array(8))
  return Array.from(azar, (n) => LETRAS[n % LETRAS.length]).join('')
}

export async function crearAcceso(
  competenciaId: string,
  acceso: { rol: RolAcceso; juezPuesto?: number; juezCodigo?: number; nombre?: string },
): Promise<void> {
  const { error } = await supabase.from('competencia_accesos').insert({
    codigo: nuevoCodigo(),
    competencia_id: competenciaId,
    rol: acceso.rol,
    juez_puesto: acceso.juezPuesto ?? null,
    juez_codigo: acceso.juezCodigo ?? null,
    nombre: acceso.nombre ?? null,
  })
  if (error?.code === '23505') throw new Error('Ese puesto de juez ya tiene código.')
  if (error) throw error
}

export async function cambiarEstiloJueces(competenciaId: string, estilo: EstiloJueces): Promise<void> {
  const { error } = await supabase.from('competencias').update({ etiqueta_jueces: estilo }).eq('id', competenciaId)
  if (error) throw error
}

/** Cambia a la persona sentada en un puesto de juez. Los votos del puesto se quedan. */
export async function reasignarJuez(competenciaId: string, puesto: number, juezCodigo: number | null, nombre: string): Promise<void> {
  const { error } = await supabase.rpc('reasignar_juez', {
    p_competencia: competenciaId,
    p_puesto: puesto,
    p_juez_codigo: juezCodigo,
    p_nombre: nombre,
  })
  if (error) throw new Error(error.message)
}

export async function borrarAcceso(codigo: string): Promise<void> {
  const { error } = await supabase.from('competencia_accesos').delete().eq('codigo', codigo)
  if (error) throw error
}

export function enlaceAcceso(codigo: string): string {
  return `${window.location.origin}/pista/${codigo}`
}

/** Enlace para mandar el acceso por WhatsApp; la persona elige el contacto en su teléfono. */
export function enlaceWhatsApp(acceso: Acceso, competencia: string, estilo: EstiloJueces = 'numero'): string {
  const puesto = etiquetaAcceso(acceso.rol, acceso.juezPuesto, estilo)
  const texto = [
    `ADOPASO · ${competencia}`,
    `Acceso de ${puesto}${acceso.nombre ? ` (${acceso.nombre})` : ''}.`,
    `Abra este enlace en su celular: ${enlaceAcceso(acceso.codigo)}`,
    `Código: ${acceso.codigo}`,
  ].join('\n')
  return `https://wa.me/?text=${encodeURIComponent(texto)}`
}

// ---------------------------------------------------------------------------
// Pista: lo que ven jueces, pre-pista y mesa técnica con su código
// ---------------------------------------------------------------------------

export interface EjemplarPista {
  /** Los jueces no reciben id, nombre ni propietario. */
  id?: string
  numero: number | null
  nombre?: string
  sexo?: string | null
  nacimiento?: string | null
  propietario?: string | null
  montador?: string | null
  pagado?: boolean
  asistio: boolean | null
  escogido: boolean
  excusa: Excusa | null
  excusaFase?: 'formato_a' | 'final' | null
  /** Datos del formulario de dirección de eventos (mesa y pre-pista). */
  registro?: string | null
  asociacion?: string | null
  padre?: string | null
  madre?: string | null
  abueloMaterno?: string | null
  criador?: string | null
  adn?: string | null
  microchip?: string | null
  /** Categoría de la que clasificó. Los jueces no la reciben. */
  origen?: string | null
  origenPuesto?: number | null
  /** Nota de la pre-pista al excusarlo antes de entrar a pista (con asistio = false). */
  excusaPrepista?: string | null
  /** Cuántas fotos o videos tiene esa excusa. */
  archivosPrepista?: number
  /** Gran campeonato: entró después de que algún juez ya votó. */
  agregadoTarde?: boolean
}

/** Texto de la columna «Pre-pista»: Confirmado, Excusado, No asistió o —. */
export function etiquetaAsistencia(item: EjemplarPista, vacio = '—'): string {
  if (item.asistio === true) return 'Confirmado'
  if (item.asistio === false) return item.excusaPrepista ? 'Excusado en pre-pista' : 'No asistió'
  return vacio
}

/** Tamaño máximo de cada foto o video de una excusa de pre-pista (igual que el bucket). */
export const MAXIMO_ARCHIVO_EXCUSA = 50 * 1024 * 1024
const BUCKET_EXCUSAS = 'prepista-excusas'

export interface ArchivoExcusa {
  url: string
  tipo: string
  ruta: string
}

/**
 * Pre-pista o mesa: cierra la pre-pista de la categoría (los que no se marcaron quedan como
 * «No asistió»). Con cerrar = false, solo la mesa la reabre. Devuelve cuántos quedaron sin asistir.
 */
export async function pistaCerrarPrepista(codigo: string, claseId: string, cerrar: boolean): Promise<number> {
  const { data, error } = await supabase.rpc('acceso_cerrar_prepista', {
    p_codigo: codigo,
    p_clase: claseId,
    p_cerrar: cerrar,
  })
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('Cerrar la pre-pista todavía no está activo en la base de datos.')
  }
  if (error) throw mensaje(error)
  return Number(data ?? 0)
}

/** Pre-pista o mesa: borra una foto o un video de una excusa (del almacenamiento y de la lista). */
export async function pistaBorrarArchivoPrepista(codigo: string, ruta: string): Promise<void> {
  const permiso = await supabase.rpc('acceso_prepista_borrar_archivo', { p_codigo: codigo, p_ruta: ruta })
  if (permiso.error?.code === 'PGRST202' || permiso.error?.code === '42883') {
    throw new Error('Borrar fotos o videos todavía no está activo en la base de datos.')
  }
  if (permiso.error) throw mensaje(permiso.error)
  const borrado = await supabase.storage.from(BUCKET_EXCUSAS).remove([ruta])
  if (borrado.error) throw new Error(borrado.error.message)
  const { error } = await supabase.rpc('acceso_prepista_archivo_borrado', { p_codigo: codigo, p_ruta: ruta })
  if (error) throw mensaje(error)
}

/** Pre-pista o mesa: cambia o corrige el montador de este ejemplar (solo en esta inscripción). */
export async function pistaCambiarMontador(codigo: string, ejemplarId: string, montador: string): Promise<void> {
  const { error } = await supabase.rpc('acceso_cambiar_montador', {
    p_codigo: codigo,
    p_ejemplar: ejemplarId,
    p_montador: montador,
  })
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('Cambiar el montador todavía no está activo en la base de datos.')
  }
  if (error) throw mensaje(error)
}

/** Pre-pista o mesa: montadores del registro cuyo nombre contiene el texto (sin importar tildes). */
export async function pistaBuscarMontadores(codigo: string, texto: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('acceso_buscar_montadores', { p_codigo: codigo, p_texto: texto })
  if (error) return []
  return (data ?? []) as string[]
}

/**
 * Pre-pista o mesa: excusa al ejemplar antes de entrar a pista con una nota y sube sus fotos
 * o videos. Queda fuera igual que «No asistió». Avisa con onAvance cuántos archivos van.
 */
export async function pistaExcusarPrepista(
  codigo: string,
  ejemplarId: string,
  nota: string,
  archivos: File[],
  onAvance?: (subidos: number) => void,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_excusar_prepista', {
    p_codigo: codigo,
    p_ejemplar: ejemplarId,
    p_nota: nota,
  })
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('El excusado de pre-pista todavía no está activo en la base de datos.')
  }
  if (error) throw mensaje(error)
  let subidos = 0
  const fallidos: string[] = []
  for (const archivo of archivos) {
    try {
      const tipo = archivo.type || (/\.(mov|mp4|m4v|3gp|webm)$/i.test(archivo.name) ? 'video/mp4' : 'image/jpeg')
      const extension = archivo.name.includes('.') ? archivo.name.split('.').pop() ?? '' : ''
      const pedido = await supabase.rpc('acceso_prepista_subida', {
        p_codigo: codigo,
        p_ejemplar: ejemplarId,
        p_tipo: tipo,
        p_extension: extension,
      })
      if (pedido.error) throw mensaje(pedido.error)
      const subida = await supabase.storage
        .from(BUCKET_EXCUSAS)
        .upload(pedido.data as string, archivo, { contentType: tipo, upsert: false })
      if (subida.error) throw new Error(subida.error.message)
      subidos += 1
      onAvance?.(subidos)
    } catch {
      fallidos.push(archivo.name || 'archivo')
    }
  }
  if (fallidos.length > 0) {
    throw new Error(
      `La excusa quedó guardada, pero no se pudo subir: ${fallidos.join(', ')}. Pruebe otra vez con «Excusado» o con un video más corto.`,
    )
  }
}

/** Mesa o pre-pista: enlaces de 1 hora para ver las fotos y videos de una excusa de pre-pista. */
export async function pistaArchivosPrepista(codigo: string, ejemplarId: string): Promise<ArchivoExcusa[]> {
  const { data, error } = await supabase.rpc('acceso_prepista_archivos', { p_codigo: codigo, p_ejemplar: ejemplarId })
  if (error) throw mensaje(error)
  const lista = (data ?? []) as Array<{ ruta: string; tipo: string }>
  if (lista.length === 0) return []
  const firmadas = await supabase.storage.from(BUCKET_EXCUSAS).createSignedUrls(
    lista.map((a) => a.ruta),
    3600,
  )
  if (firmadas.error) throw new Error(firmadas.error.message)
  return lista.flatMap((a, i) => {
    const url = firmadas.data?.[i]?.signedUrl
    return url ? [{ url, tipo: a.tipo, ruta: a.ruta }] : []
  })
}

export interface ClasePista {
  id: string
  categoria: string
  orden: number | null
  fase: Fase
  /** Falso cuando la mesa decidió que la categoría no lleva Formato A: pasan todos los presentes. */
  conFormatoA: boolean
  /** Nulo hasta la primera anotación. Después no cambia. */
  modoCaptura: ModoCaptura | null
  esGranCampeonato: boolean
  /** Los jueces no eligieron primero: todos bajan un puesto y nadie pasa al gran campeonato. */
  primeroDesierto: boolean
  /** La pre-pista de esta categoría ya se cerró: la pre-pista solo mira; la mesa puede reabrirla. */
  prepistaCerrada?: boolean
  ejemplares: EjemplarPista[]
  formatoA: Array<{ juezPuesto: number; numero: number }>
  votos: Array<{ juezPuesto: number; lugar: string; numero: number | null }>
  excusasVotos: Array<{ juezPuesto: number; numero: number; motivo: Excusa }>
  finalizados: Array<{ juezPuesto: number; fase: 'formato_a' | 'votacion' }>
}

/** Máximo de ejemplares que cada juez marca en el formato A. */
export const MAXIMO_FORMATO_A = 6

/** Jueces que hacen falta para excusar: más de la mitad (2 de 3, 3 de 5). */
export function mayoriaJueces(jueces: number): number {
  return Math.floor(jueces / 2) + 1
}

export function juezFinalizo(clase: ClasePista, puesto: number, fase: 'formato_a' | 'votacion'): boolean {
  return clase.finalizados.some((f) => f.juezPuesto === puesto && f.fase === fase)
}

type EjemplarCompetencia = {
  numero: number | null
  asistio: boolean | null
  excusa?: string | null
}

/** Nadie queda para juzgar: cada numerado faltó o fue excusado, y la asistencia ya está marcada. */
export function sinEjemplaresEnCompetencia(ejemplares: EjemplarCompetencia[]): boolean {
  const numerados = ejemplares.filter((item) => item.numero != null)
  if (numerados.length === 0) return false
  if (numerados.some((item) => item.asistio == null)) return false
  return numerados.every((item) => item.asistio === false || Boolean(item.excusa))
}

/** Categoría cerrada sin ningún caballo en competencia. No tiene puestos ni pasa al gran campeonato. */
export function claseDesierta(clase: {
  fase: string
  esGranCampeonato?: boolean
  ejemplares: EjemplarCompetencia[]
}): boolean {
  return clase.fase === 'cerrada' && !clase.esGranCampeonato && sinEjemplaresEnCompetencia(clase.ejemplares)
}

const ORDEN_FASE: Fase[] = ['inscripcion', 'prepista', 'formato_a', 'individual', 'votacion', 'cerrada']

function nombreEjemplar(item: EjemplarPista): string {
  const nombre = item.nombre?.trim()
  return nombre ? `${item.numero} (${nombre})` : String(item.numero)
}

/** El gran campeonato no pide pre-pista ni Formato A. El 0 es el primer lugar y el 1 el segundo. */
function faltantesGran(clase: ClasePista, jueces: number[], destino: Fase, estilo: EstiloJueces): string[] {
  const j = (puesto: number) => etiquetaJuez(puesto, estilo)
  const actual = ORDEN_FASE.indexOf(clase.fase)
  const hasta = ORDEN_FASE.indexOf(destino)
  const faltan: string[] = []
  const enFinal = clase.ejemplares.filter((item) => item.numero != null && item.escogido && item.asistio !== false && !item.excusa)
  if (jueces.length === 0) faltan.push('La competencia no tiene jueces con código.')
  if (enFinal.length === 0) faltan.push('No hay clasificados en este gran campeonato.')
  if (hasta >= ORDEN_FASE.indexOf('votacion') && actual < ORDEN_FASE.indexOf('individual')) {
    faltan.push('Primero hay que abrir el recorrido individual.')
  }
  if (hasta >= ORDEN_FASE.indexOf('cerrada')) {
    if (actual < ORDEN_FASE.indexOf('votacion')) faltan.push('Primero hay que abrir la votación final.')
    const lugares = lugaresGranCampeonato(enFinal.length)
    const validos = new Set(enFinal.map((item) => item.numero))
    for (const puesto of jueces) {
      const propios = clase.votos.filter((voto) => voto.juezPuesto === puesto && lugares.includes(voto.lugar as (typeof lugares)[number]))
      const numeros = propios.flatMap((voto) => (voto.numero == null ? [] : [voto.numero]))
      if (new Set(numeros).size !== numeros.length) {
        faltan.push(`El juez ${j(puesto)} repitió un número en la votación.`)
      }
      for (const voto of propios) {
        if (voto.numero != null && !validos.has(voto.numero)) {
          faltan.push(`El juez ${j(puesto)} votó al ejemplar ${voto.numero}, que no está en el recorrido.`)
        }
      }
      const votados = new Set(propios.map((voto) => voto.lugar))
      const sinVotar = lugares.filter((lugar) => !votados.has(lugar))
      if (sinVotar.length > 0) {
        faltan.push(`Al juez ${j(puesto)} le falta votar ${sinVotar.map((lugar) => etiquetaLugarGran(lugar)).join(', ')}.`)
      } else if (!juezFinalizo(clase, puesto, 'votacion')) {
        faltan.push(`El juez ${j(puesto)} no ha finalizado su votación.`)
      }
    }
  }
  return faltan
}

/**
 * Lo que impide abrir una fase posterior. Volver a una fase anterior no exige nada.
 * La edad no entra: se mira la asistencia, el formato A, quién pasa y la votación.
 */
export function faltantesParaFase(
  clase: ClasePista,
  jueces: number[],
  destino: Fase,
  estilo: EstiloJueces = 'numero',
): string[] {
  const j = (puesto: number) => etiquetaJuez(puesto, estilo)
  const actual = ORDEN_FASE.indexOf(clase.fase)
  const hasta = ORDEN_FASE.indexOf(destino)
  if (hasta <= actual) return []

  if (clase.esGranCampeonato) return faltantesGran(clase, jueces, destino, estilo)

  if (destino === 'cerrada' && clase.fase !== 'inscripcion' && sinEjemplaresEnCompetencia(clase.ejemplares)) {
    return []
  }

  const faltan: string[] = []
  const lista = clase.ejemplares.filter((item) => item.numero != null)
  const pasa = (item: EjemplarPista) => item.escogido && item.asistio !== false && !item.excusa

  if (hasta >= ORDEN_FASE.indexOf('formato_a')) {
    for (const item of lista) {
      if (item.asistio == null) {
        faltan.push(`El ejemplar ${nombreEjemplar(item)} no tiene asistencia de pre-pista.`)
      }
    }
  }

  if (destino === 'formato_a' && !clase.conFormatoA) {
    faltan.push('Esta categoría no lleva Formato A. Si se eligió mal, pulse «Habilitar Formato A».')
  }

  if (hasta >= ORDEN_FASE.indexOf('individual') && !clase.conFormatoA) {
    // Sin Formato A: al abrir el individual pasan todos los presentes. Solo falta tener jueces.
    if (jueces.length === 0) faltan.push('La competencia no tiene jueces con código.')
    if (actual < ORDEN_FASE.indexOf('individual') && !lista.some((item) => item.asistio === true && !item.excusa)) {
      faltan.push('No hay ningún ejemplar confirmado en pre-pista.')
    }
  } else if (hasta >= ORDEN_FASE.indexOf('individual')) {
    if (jueces.length === 0) faltan.push('La competencia no tiene jueces con código.')
    for (const puesto of jueces) {
      if (!juezFinalizo(clase, puesto, 'formato_a')) {
        faltan.push(`El juez ${j(puesto)} no ha finalizado su formato A.`)
      }
    }
    for (const item of lista) {
      if (item.escogido && (item.asistio === false || item.excusa)) {
        faltan.push(`El ejemplar ${nombreEjemplar(item)} está ausente o excusado y está marcado como que pasa.`)
      }
    }
    if (!lista.some(pasa)) faltan.push('Falta marcar quién pasa al recorrido individual.')
  }

  if (hasta >= ORDEN_FASE.indexOf('votacion') && actual < ORDEN_FASE.indexOf('individual')) {
    faltan.push('Primero hay que abrir el recorrido individual.')
  }

  if (hasta >= ORDEN_FASE.indexOf('cerrada')) {
    if (actual < ORDEN_FASE.indexOf('votacion')) {
      faltan.push('Primero hay que abrir la votación final.')
    }
    const enFinal = lista.filter(pasa)
    const validos = new Set(enFinal.map((item) => item.numero))
    const lugares = Math.min(LUGARES_PUESTO.length, enFinal.length)
    for (const puesto of jueces) {
      const propios = clase.votos.filter((voto) => voto.juezPuesto === puesto)
      const numeros = propios.map((voto) => voto.numero)
      if (new Set(numeros).size !== numeros.length) {
        faltan.push(`El juez ${j(puesto)} repitió un número en la votación final.`)
      }
      for (const voto of propios) {
        if (!validos.has(voto.numero)) {
          faltan.push(`El juez ${j(puesto)} votó al ejemplar ${voto.numero}, que no está en el recorrido.`)
        }
      }
      const votados = new Set(propios.map((voto) => voto.lugar))
      const sinVotar = LUGARES_PUESTO.slice(0, lugares).filter((lugar) => !votados.has(lugar))
      if (sinVotar.length > 0) {
        // En vivo, si un juez no eligió, el ejemplar cuenta 6 (se avisa al finalizar). Al digitar
        // resultados después de la competencia sí hace falta la votación completa.
        if (clase.modoCaptura === 'resultados') {
          faltan.push(`Al juez ${j(puesto)} le falta votar ${sinVotar.map((lugar) => `${lugar}.º`).join(', ')}.`)
        }
      } else if (!juezFinalizo(clase, puesto, 'votacion')) {
        faltan.push(`El juez ${j(puesto)} no ha finalizado su votación final.`)
      }
    }
    if (clase.modoCaptura !== 'resultados') {
      const empate = empateEnComputo(clase, jueces)
      if (empate) faltan.push(empate)
    }
  }

  return faltan
}

/**
 * Empate técnico: misma suma y mismos lugares (igual cantidad de primeros, segundos…). No se
 * desempata por número: se vuelve a juzgar en pista. Solo cuenta si toca del 1.º al 5.º puesto.
 */
export function empateEnComputo(clase: ClasePista, jueces: number[]): string | null {
  if (clase.esGranCampeonato || jueces.length === 0) return null
  const ejemplares = clase.ejemplares
    .filter((item) => item.numero != null)
    .map((item) => ({
      numero: item.numero!,
      nombre: item.nombre ?? '',
      escogido: item.escogido && item.asistio !== false && !item.excusa,
    }))
  const votos = clase.votos.map((v) => ({ juezPuesto: v.juezPuesto, lugar: v.lugar, ejemplarNumero: v.numero }))
  const filas = hojaDeComputo(ejemplares, jueces, votos, clase.primeroDesierto)
    .filter((fila) => fila.total != null && fila.puesto != null)
    .sort((a, b) => (a.puesto ?? 0) - (b.puesto ?? 0))
  const lugares = (fila: (typeof filas)[number]) =>
    [1, 2, 3, 4, 5].map((lugar) => fila.porJuez.filter((n) => n === lugar).length).join(',')
  for (let i = 1; i < filas.length; i += 1) {
    const antes = filas[i - 1]
    const fila = filas[i]
    if ((antes.puesto ?? 99) > LUGARES_PUESTO.length) break
    if (antes.total === fila.total && lugares(antes) === lugares(fila)) {
      const empatados = filas.filter((f) => f.total === antes.total && lugares(f) === lugares(antes)).map((f) => f.numero)
      return `Empate entre los números ${empatados.join(' y ')} (${antes.total} puntos y los mismos lugares). Desempate en pista: pulse «Reabrir» en cada juez para que voten de nuevo.`
    }
  }
  return null
}

/** Jueces a los que les faltan lugares en la votación final; donde no votaron cuenta 6. */
export function avisoSinVoto(clase: ClasePista, jueces: number[], estilo: EstiloJueces = 'numero'): string {
  if (clase.esGranCampeonato || clase.modoCaptura === 'resultados') return ''
  const enFinal = clase.ejemplares.filter(
    (item) => item.numero != null && item.escogido && item.asistio !== false && !item.excusa,
  ).length
  const lugares = LUGARES_PUESTO.slice(0, Math.min(LUGARES_PUESTO.length, enFinal))
  const lineas = jueces.flatMap((puesto) => {
    const votados = new Set(clase.votos.filter((v) => v.juezPuesto === puesto).map((v) => v.lugar))
    const faltan = lugares.filter((lugar) => !votados.has(lugar))
    return faltan.length > 0
      ? [`Al juez ${etiquetaJuez(puesto, estilo)} le falta votar ${faltan.map((lugar) => `${lugar}.º`).join(', ')}.`]
      : []
  })
  return lineas.length > 0 ? `\n\n${lineas.join(' ')} Donde un juez no votó, el ejemplar cuenta ${SIN_VOTO}.` : ''
}

/** Texto corto de lo que sigue, para que la mesa y el administrador sepan cómo avanzar. */
export function siguienteAccion(clase: {
  fase: Fase
  modoCaptura?: ModoCaptura | null
  esGranCampeonato?: boolean
  conFormatoA?: boolean
  ejemplares: Array<{
    numero: number | null
    asistio: boolean | null
    escogido?: boolean
    excusa?: string | null
  }>
  enPista?: boolean
}): string {
  if (clase.fase === 'cerrada') {
    return claseDesierta(clase)
      ? 'Categoría desierta. No hay puestos y no pasa al gran campeonato.'
      : 'Categoría cerrada. Imprima el acta y siga con la siguiente.'
  }
  if (clase.fase === 'inscripcion') {
    return clase.esGranCampeonato
      ? 'Cuando haya clasificados, la mesa abre el gran campeonato.'
      : 'Cierre la inscripción y numere la categoría.'
  }
  if (clase.enPista === false) {
    return 'Ya está numerada. Espere a que la mesa la saque a pista, o sáquela cuando termine la que está en curso.'
  }
  const lista = clase.ejemplares.filter((item) => item.numero != null)
  const sinMarca = lista.filter((item) => item.asistio == null).length
  if (clase.fase === 'prepista') {
    if (sinMarca > 0) return `Confirme la asistencia: faltan ${sinMarca} por marcar.`
    if (clase.conFormatoA !== false && !clase.esGranCampeonato) return 'Asistencia lista. Siga al Formato A o abra el recorrido si no lleva Formato A.'
    return 'Asistencia lista. Abra el recorrido individual.'
  }
  if (clase.fase === 'formato_a') return 'Anote el Formato A de cada juez, finalice las libretas y marque quién pasa.'
  if (clase.fase === 'individual') return 'Revise quién sigue en pista y las excusas. Después abra la votación final.'
  if (clase.fase === 'votacion') {
    if (!clase.esGranCampeonato && sinEjemplaresEnCompetencia(clase.ejemplares)) {
      return 'No queda ningún caballo en competencia. Cierre la categoría: queda desierta y no pasa al gran campeonato.'
    }
    return clase.esGranCampeonato
      ? 'Anote los lugares de cada juez: el 0 es el primero y el 1 el segundo. Después finalice las libretas y cierre el gran campeonato.'
      : 'Anote el 1.º al 5.º de cada juez, finalice las libretas y cierre la categoría.'
  }
  return etiquetaFase(clase.fase)
}

export interface EstadoPista {
  rol: RolAcceso
  juezPuesto: number | null
  nombre: string | null
  competencia: {
    id: string
    nombre: string
    fecha: string
    lugar: string | null
    estado: string
    simulacion: boolean
    etiquetaJueces?: EstiloJueces
    /** La mesa técnica activó la pre-pista: confirma y numera aunque la mesa digite. */
    prepistaActiva?: boolean
    /** Hay un código de pre-pista en esta competencia. */
    hayPrepista?: boolean
  }
  jueces: Array<{ puesto: number; nombre: string | null }>
  /** Categoría que la mesa técnica tiene en pista (la última que abrió). */
  claseActiva: string | null
  /** Grupos en pista sin finalizar, en orden. Más de uno cuando suben dos grupos juntos. */
  clasesEnPista: string[]
  clases: ClasePista[]
}

function mensaje(error: { message: string }): Error {
  return new Error(error.message)
}

function modoCapturaDe(valor: unknown): ModoCaptura | null {
  return valor === 'manual' || valor === 'en_vivo' || valor === 'resultados' ? valor : null
}

export function limpiarCodigo(codigo: string): string {
  return codigo.replace(/[^a-z0-9]/gi, '').toUpperCase()
}

export async function estadoPista(codigo: string): Promise<EstadoPista> {
  const { data, error } = await supabase.rpc('acceso_estado', { p_codigo: codigo })
  if (error) throw mensaje(error)
  const estado = data as EstadoPista
  // Por si la base todavía no trae los campos nuevos.
  return {
    ...estado,
    competencia: {
      ...estado.competencia,
      prepistaActiva: estado.competencia.prepistaActiva ?? false,
      hayPrepista: estado.competencia.hayPrepista ?? true,
    },
    claseActiva: estado.claseActiva ?? null,
    clasesEnPista: Array.isArray(estado.clasesEnPista)
      ? estado.clasesEnPista
      : estado.claseActiva && estado.clases.some((c) => c.id === estado.claseActiva && c.fase !== 'cerrada')
        ? [estado.claseActiva]
        : [],
    clases: estado.clases.map((clase) => ({
      ...clase,
      conFormatoA: clase.conFormatoA ?? true,
      modoCaptura: modoCapturaDe(clase.modoCaptura),
      esGranCampeonato: clase.esGranCampeonato ?? false,
      primeroDesierto: clase.primeroDesierto ?? false,
      prepistaCerrada: clase.prepistaCerrada ?? false,
      excusasVotos: clase.excusasVotos ?? [],
      finalizados: clase.finalizados ?? [],
    })),
  }
}

export async function pistaAsistencia(
  codigo: string,
  ejemplarId: string,
  asistio: boolean | null,
  manual = false,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_asistencia', {
    p_codigo: codigo,
    p_ejemplar: ejemplarId,
    p_asistio: asistio,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}

export async function pistaFormatoA(
  codigo: string,
  claseId: string,
  numero: number,
  marcado: boolean,
  manual = false,
  juezPuesto: number | null = null,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_formato_a', {
    p_codigo: codigo,
    p_clase: claseId,
    p_numero: numero,
    p_marcado: marcado,
    p_manual: manual,
    p_juez: juezPuesto,
  })
  if (error) throw mensaje(error)
}

export async function pistaVotar(
  codigo: string,
  claseId: string,
  lugar: string,
  numero: number | null,
  manual = false,
  juezPuesto: number | null = null,
  noContemplo = false,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_votar', {
    p_codigo: codigo,
    p_clase: claseId,
    p_lugar: lugar,
    p_numero: numero,
    p_manual: manual,
    p_juez: juezPuesto,
    p_no_contemplo: noContemplo,
  })
  if (error) throw mensaje(error)
}

export async function pistaEscoger(codigo: string, ejemplarId: string, escogido: boolean, manual = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_escoger', {
    p_codigo: codigo,
    p_ejemplar: ejemplarId,
    p_escogido: escogido,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}

export async function pistaExcusaVoto(
  codigo: string,
  claseId: string,
  numero: number,
  motivo: Excusa | null,
  manual = false,
  juezPuesto: number | null = null,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_excusa_voto', {
    p_codigo: codigo,
    p_clase: claseId,
    p_numero: numero,
    p_motivo: motivo ?? '',
    p_manual: manual,
    p_juez: juezPuesto,
  })
  if (error) throw mensaje(error)
}

export async function pistaFinalizarVotacion(
  codigo: string,
  claseId: string,
  manual = false,
  juezPuesto: number | null = null,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_finalizar_votacion', {
    p_codigo: codigo,
    p_clase: claseId,
    p_manual: manual,
    p_juez: juezPuesto,
  })
  if (error) throw mensaje(error)
}

export async function pistaReabrirVotacion(
  codigo: string,
  claseId: string,
  juezPuesto: number,
  manual = false,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_reabrir_votacion', {
    p_codigo: codigo,
    p_clase: claseId,
    p_juez: juezPuesto,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}

/** Pre-pista o mesa: reparte los números disponibles por edad (el menor al más adulto). */
export async function pistaAsignarNumeros(codigo: string, claseId: string, numeros: number[], manual = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_asignar_numeros', {
    p_codigo: codigo,
    p_clase: claseId,
    p_numeros: numeros,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}

/**
 * Pre-pista o mesa: pone a un ejemplar el número físico que le tocó. Si otro de la categoría
 * ya lo tenía, se intercambian.
 */
export async function pistaNumeroEjemplar(
  codigo: string,
  claseId: string,
  ejemplarId: string,
  numero: number,
  manual = false,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_numero_ejemplar', {
    p_codigo: codigo,
    p_clase: claseId,
    p_ejemplar: ejemplarId,
    p_numero: numero,
    p_manual: manual,
  })
  // Mientras la base no tenga la función nueva, se usa el reparto por edad.
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('Esta opción todavía no está activa. Use «Repartir varios números por edad».')
  }
  if (error) throw mensaje(error)
}

/** Mesa: la categoría en pista lleva o no Formato A. Se puede corregir mientras no haya marcas ni votos. */
export async function pistaLlevaFormatoA(codigo: string, claseId: string, lleva: boolean, manual = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_lleva_formato_a', {
    p_codigo: codigo,
    p_clase: claseId,
    p_lleva: lleva,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}

export async function pistaAbrirResultados(codigo: string, claseId: string): Promise<void> {
  const { error } = await supabase.rpc('acceso_abrir_resultados', {
    p_codigo: codigo,
    p_clase: claseId,
  })
  if (error) throw mensaje(error)
}

export async function pistaExcusarResultado(
  codigo: string,
  claseId: string,
  numero: number,
  motivo: Excusa | null,
): Promise<void> {
  const { error } = await supabase.rpc('acceso_excusar_resultado', {
    p_codigo: codigo,
    p_clase: claseId,
    p_numero: numero,
    p_motivo: motivo,
  })
  if (error) throw mensaje(error)
}

export async function pistaAbrirGran(codigo: string, claseId: string, manual = false, otroGrupo = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_abrir_gran_campeonato', {
    p_codigo: codigo,
    p_clase: claseId,
    p_manual: manual,
    ...(otroGrupo ? { p_otro_grupo: true } : {}),
  })
  if (error) throw mensaje(error)
}

/** Mesa: los jueces no eligieron primer lugar. Se marca o se quita antes de finalizar la categoría. */
export async function pistaPrimeroDesierto(codigo: string, claseId: string, desierto: boolean, manual = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_primero_desierto', {
    p_codigo: codigo,
    p_clase: claseId,
    p_desierto: desierto,
    p_manual: manual,
  })
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('El primer lugar desierto todavía no está activo en la base de datos.')
  }
  if (error) throw mensaje(error)
}

/** Mesa: enciende o apaga la pre-pista de la competencia. */
export async function pistaPrepistaActiva(codigo: string, activa: boolean): Promise<void> {
  const { error } = await supabase.rpc('acceso_prepista_activa', { p_codigo: codigo, p_activa: activa })
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    throw new Error('Este interruptor todavía no está activo en la base de datos.')
  }
  if (error) throw mensaje(error)
}

/**
 * Saca una categoría a pista. Con otroGrupo la abre junto a las que ya están en
 * pista (cuando suben dos grupos juntos); sin él hay que finalizar la anterior.
 */
export async function pistaElegirClase(codigo: string, claseId: string, manual = false, otroGrupo = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_elegir_clase', {
    p_codigo: codigo,
    p_clase: claseId,
    p_manual: manual,
    ...(otroGrupo ? { p_otro_grupo: true } : {}),
  })
  if (error) throw mensaje(error)
}

export async function pistaFase(codigo: string, claseId: string, fase: Fase, manual = false): Promise<void> {
  const { error } = await supabase.rpc('acceso_fase', {
    p_codigo: codigo,
    p_clase: claseId,
    p_fase: fase,
    p_manual: manual,
  })
  if (error) throw mensaje(error)
}
