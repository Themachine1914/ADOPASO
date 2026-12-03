import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { AyudaGuia } from '../../components/AyudaGuia'
import { PageHeader } from '../../components/PageHeader'
import { Skeleton } from '../../components/Skeleton'
import { useAuth } from '../../lib/auth-context'
import {
  CARGOS_DIRECTIVA,
  cargarDirectiva,
  esMesa,
  etiquetaCargo,
  mensajeDirectiva,
  ordenarMesaAdmin,
  ordenarVocales,
  type CargoDirectiva,
  type MiembroDirectiva,
} from '../../lib/directiva'
import { supabase } from '../../lib/supabase'

const campo =
  'typo-meta w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink outline-none focus:border-gold'

export function AdminDirectiva() {
  const { perfil } = useAuth()
  const [miembros, setMiembros] = useState<MiembroDirectiva[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [cargo, setCargo] = useState<CargoDirectiva>('vocal')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    let vigente = true
    cargarDirectiva()
      .then((lista) => {
        if (vigente) setMiembros(lista)
      })
      .catch(() => {
        if (!vigente) return
        setError('No se pudo cargar la directiva.')
        setMiembros([])
      })
    return () => {
      vigente = false
    }
  }, [])

  if (perfil?.rol !== 'admin') return <Navigate to="/admin" replace />

  function reemplazar(actualizado: MiembroDirectiva) {
    setMiembros((lista) => lista?.map((m) => (m.id === actualizado.id ? actualizado : m)) ?? null)
  }

  async function agregar(event: FormEvent) {
    event.preventDefault()
    const limpio = nombre.trim()
    if (!limpio || !miembros) return
    setGuardando(true)
    setError(null)
    const delCargo = miembros.filter((m) => m.cargo === cargo)
    const orden = delCargo.reduce((max, m) => Math.max(max, m.orden), 0) + 1
    const { data, error: err } = await supabase
      .from('directiva')
      .insert({ nombre: limpio, cargo, orden, activo: true })
      .select('id, nombre, cargo, orden, activo')
      .single()
    setGuardando(false)
    if (err || !data) {
      setError(mensajeDirectiva(err, cargo))
      return
    }
    setMiembros((lista) => [...(lista ?? []), data as MiembroDirectiva])
    setNombre('')
    setCargo('vocal')
  }

  async function guardar(
    miembro: MiembroDirectiva,
    cambios: Partial<Pick<MiembroDirectiva, 'nombre' | 'cargo' | 'activo' | 'orden'>>,
  ) {
    setError(null)
    const { error: err } = await supabase.from('directiva').update(cambios).eq('id', miembro.id)
    if (err) {
      setError(mensajeDirectiva(err, cambios.cargo ?? miembro.cargo))
      return false
    }
    reemplazar({ ...miembro, ...cambios })
    return true
  }

  async function cambiarCargo(miembro: MiembroDirectiva, siguiente: CargoDirectiva) {
    if (siguiente === miembro.cargo || !miembros) return
    const delCargo = miembros.filter((m) => m.cargo === siguiente && m.id !== miembro.id)
    const orden = delCargo.reduce((max, m) => Math.max(max, m.orden), 0) + 1
    await guardar(miembro, { cargo: siguiente, orden })
  }

  async function mover(miembro: MiembroDirectiva, direccion: -1 | 1) {
    if (!miembros) return
    const grupo = ordenarVocales(miembros, true)
    const indice = grupo.findIndex((m) => m.id === miembro.id)
    const destino = indice + direccion
    if (indice < 0 || destino < 0 || destino >= grupo.length) return
    const reordenado = grupo.slice()
    const [extraido] = reordenado.splice(indice, 1)
    reordenado.splice(destino, 0, extraido)
    setError(null)
    const cambios = reordenado.map((m, i) => ({ ...m, orden: i + 1 }))
    const resultados = await Promise.all(
      cambios.map((m) => supabase.from('directiva').update({ orden: m.orden }).eq('id', m.id)),
    )
    const fallo = resultados.find((r) => r.error)
    if (fallo?.error) {
      setError('No se pudo cambiar el orden.')
      return
    }
    setMiembros((lista) =>
      lista?.map((m) => cambios.find((c) => c.id === m.id) ?? m) ?? null,
    )
  }

  async function eliminar(miembro: MiembroDirectiva) {
    if (!window.confirm(`¿Eliminar a ${miembro.nombre} de la directiva?`)) return
    setError(null)
    const { error: err } = await supabase.from('directiva').delete().eq('id', miembro.id)
    if (err) {
      setError('No se pudo eliminar.')
      return
    }
    setMiembros((lista) => lista?.filter((m) => m.id !== miembro.id) ?? null)
  }

  const mesa = miembros ? ordenarMesaAdmin(miembros) : []
  const vocales = miembros ? ordenarVocales(miembros, true) : []

  return (
    <div>
      <PageHeader
        eyebrow="Asociación"
        title="Directiva"
        description="Estos nombres se publican en Nosotros. Desmarque «Visible» para ocultar a alguien sin borrarlo."
        action={<AyudaGuia id="directiva" />}
      />

      {error ? (
        <p role="alert" className="typo-meta mb-4 rounded-[12px] border border-flag-red/50 bg-flag-red/10 p-4">
          {error}
        </p>
      ) : null}

      <form onSubmit={agregar} className="mb-8 grid gap-3 rounded-[12px] border border-border bg-surface p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <label className="block">
          <span className="typo-label">Nombre</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            maxLength={120}
            placeholder="Nombre y apellido"
            className={`${campo} mt-1.5`}
          />
        </label>
        <label className="block">
          <span className="typo-label">Cargo</span>
          <select
            value={cargo}
            onChange={(e) => setCargo(e.target.value as CargoDirectiva)}
            className={`${campo} mt-1.5`}
          >
            {CARGOS_DIRECTIVA.map((opcion) => (
              <option key={opcion} value={opcion}>
                {etiquetaCargo(opcion)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={guardando || nombre.trim().length === 0}
          className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {guardando ? 'Agregando…' : 'Agregar'}
        </button>
      </form>

      {miembros === null ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-8">
          <Grupo titulo="Mesa directiva" miembros={mesa} onGuardar={guardar} onCargo={cambiarCargo} onEliminar={eliminar} />
          <Grupo
            titulo="Vocales"
            miembros={vocales}
            onGuardar={guardar}
            onCargo={cambiarCargo}
            onEliminar={eliminar}
            onMover={mover}
          />
        </div>
      )}
    </div>
  )
}

function Grupo({
  titulo,
  miembros,
  onGuardar,
  onCargo,
  onEliminar,
  onMover,
}: {
  titulo: string
  miembros: MiembroDirectiva[]
  onGuardar: (
    miembro: MiembroDirectiva,
    cambios: Partial<Pick<MiembroDirectiva, 'nombre' | 'activo'>>,
  ) => Promise<boolean>
  onCargo: (miembro: MiembroDirectiva, cargo: CargoDirectiva) => Promise<void>
  onEliminar: (miembro: MiembroDirectiva) => Promise<void>
  onMover?: (miembro: MiembroDirectiva, direccion: -1 | 1) => Promise<void>
}) {
  return (
    <section>
      <h2 className="typo-label mb-3 px-1">{titulo}</h2>
      {miembros.length === 0 ? (
        <p className="typo-meta rounded-[12px] border border-dashed border-border px-4 py-6">Nadie en este grupo.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-[12px] border border-border">
          {miembros.map((miembro, indice) => (
            <Fila
              key={miembro.id}
              miembro={miembro}
              puedeSubir={Boolean(onMover) && indice > 0}
              puedeBajar={Boolean(onMover) && indice < miembros.length - 1}
              onGuardar={onGuardar}
              onCargo={onCargo}
              onEliminar={onEliminar}
              onMover={onMover}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function Fila({
  miembro,
  puedeSubir,
  puedeBajar,
  onGuardar,
  onCargo,
  onEliminar,
  onMover,
}: {
  miembro: MiembroDirectiva
  puedeSubir: boolean
  puedeBajar: boolean
  onGuardar: (
    miembro: MiembroDirectiva,
    cambios: Partial<Pick<MiembroDirectiva, 'nombre' | 'activo'>>,
  ) => Promise<boolean>
  onCargo: (miembro: MiembroDirectiva, cargo: CargoDirectiva) => Promise<void>
  onEliminar: (miembro: MiembroDirectiva) => Promise<void>
  onMover?: (miembro: MiembroDirectiva, direccion: -1 | 1) => Promise<void>
}) {
  const [nombre, setNombre] = useState(miembro.nombre)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    setNombre(miembro.nombre)
  }, [miembro.nombre])

  async function confirmarNombre() {
    const limpio = nombre.trim()
    if (!limpio || limpio === miembro.nombre) {
      setNombre(miembro.nombre)
      return
    }
    setOcupado(true)
    const ok = await onGuardar(miembro, { nombre: limpio })
    setOcupado(false)
    if (!ok) setNombre(miembro.nombre)
  }

  return (
    <li className={['bg-bg px-4 py-3', miembro.activo ? '' : 'opacity-60'].join(' ')}>
      <div className="grid gap-3 lg:grid-cols-[1fr_11rem_auto] lg:items-center">
        <input
          value={nombre}
          aria-label={`Nombre de ${miembro.nombre}`}
          maxLength={120}
          disabled={ocupado}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={() => {
            void confirmarNombre()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
          className={campo}
        />
        <select
          value={miembro.cargo}
          aria-label={`Cargo de ${miembro.nombre}`}
          disabled={ocupado}
          onChange={(e) => {
            void onCargo(miembro, e.target.value as CargoDirectiva)
          }}
          className={campo}
        >
          {CARGOS_DIRECTIVA.map((opcion) => (
            <option key={opcion} value={opcion}>
              {etiquetaCargo(opcion)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-3">
          <label className="typo-meta inline-flex items-center gap-2 text-ink">
            <input
              type="checkbox"
              checked={miembro.activo}
              disabled={ocupado}
              onChange={(e) => {
                void onGuardar(miembro, { activo: e.target.checked })
              }}
              aria-label={`Visible en el sitio: ${miembro.nombre}`}
              className="h-4 w-4 accent-[#d4af37]"
            />
            Visible
          </label>
          {onMover && !esMesa(miembro.cargo) ? (
            <div className="flex gap-1">
              <button
                type="button"
                disabled={!puedeSubir || ocupado}
                onClick={() => {
                  void onMover(miembro, -1)
                }}
                aria-label={`Subir a ${miembro.nombre}`}
                className="typo-btn rounded-[8px] border border-border px-2 py-1 text-muted hover:text-ink disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={!puedeBajar || ocupado}
                onClick={() => {
                  void onMover(miembro, 1)
                }}
                aria-label={`Bajar a ${miembro.nombre}`}
                className="typo-btn rounded-[8px] border border-border px-2 py-1 text-muted hover:text-ink disabled:opacity-30"
              >
                ↓
              </button>
            </div>
          ) : null}
          <button
            type="button"
            disabled={ocupado}
            onClick={() => {
              void onEliminar(miembro)
            }}
            className="typo-btn rounded-[8px] border border-flag-red/50 px-2.5 py-1 text-flag-red hover:bg-flag-red/10 disabled:opacity-40"
          >
            Eliminar
          </button>
        </div>
      </div>
    </li>
  )
}
