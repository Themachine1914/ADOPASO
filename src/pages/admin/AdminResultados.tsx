import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../../lib/auth-context'
import { hojaDeComputo, LUGARES_PUESTO } from '../../lib/computo'
import {
  EXCUSAS,
  cargarCompetencia,
  claseDesierta,
  estadoPista,
  etiquetaExcusa,
  etiquetaJuez,
  faltantesParaFase,
  sinEjemplaresEnCompetencia,
  juezFinalizo,
  pistaAbrirResultados,
  pistaExcusarResultado,
  pistaFase,
  pistaFinalizarVotacion,
  pistaReabrirVotacion,
  pistaVotar,
  type ClasePista,
  type EstadoPista,
  type EstiloJueces,
  type Excusa,
} from '../../lib/competencia'
import { formatNombre } from '../../lib/format'
import { PrimerLugarDesierto } from '../../components/PrimerLugarDesierto'

type Hacer = (accion: () => Promise<void>) => Promise<boolean>

/** La competencia ya pasó: una persona digita la votación de cada juez y las excusas. */
export function AdminResultados() {
  const { perfil } = useAuth()
  const { id = '', claseId = '' } = useParams()
  const [estado, setEstado] = useState<EstadoPista | null>(null)
  const [codigosJuez, setCodigosJuez] = useState<Map<number, string>>(new Map())
  const [mesa, setMesa] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [faltan, setFaltan] = useState<string[] | null>(null)

  const recargar = useCallback(async () => {
    const datos = await cargarCompetencia(id)
    const codigoMesa = datos?.accesos.find((acceso) => acceso.rol === 'mesa')?.codigo ?? null
    const jueces = new Map<number, string>()
    for (const acceso of datos?.accesos ?? []) {
      if (acceso.rol === 'juez' && acceso.juezPuesto != null) jueces.set(acceso.juezPuesto, acceso.codigo)
    }
    setMesa(codigoMesa)
    setCodigosJuez(jueces)
    setEstado(codigoMesa ? await estadoPista(codigoMesa) : null)
  }, [id])

  useEffect(() => {
    if (perfil?.rol !== 'admin' || !id) return
    let vigente = true
    setCargando(true)
    recargar()
      .catch((err: unknown) => {
        if (vigente) setError(err instanceof Error ? err.message : 'No se pudo abrir la digitación.')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [perfil?.rol, id, recargar])

  async function hacer(accion: () => Promise<void>): Promise<boolean> {
    setError(null)
    setFaltan(null)
    try {
      await accion()
      await recargar()
      return true
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      return false
    }
  }

  if (perfil?.rol !== 'admin') return <Navigate to="/admin" replace />
  if (cargando) return <p className="typo-meta">Cargando la digitación…</p>
  if (!mesa) {
    return (
      <Aviso id={id}>
        Esta competencia no tiene código de mesa técnica. Créelo en la competencia y vuelva a entrar.
      </Aviso>
    )
  }
  if (!estado) return <Aviso id={id}>{error ?? 'No se pudo leer la categoría.'}</Aviso>

  const clase = estado.clases.find((item) => item.id === claseId)
  if (!clase) return <Aviso id={id}>Esta categoría no tiene caballos inscritos.</Aviso>
  if (clase.esGranCampeonato) {
    return <Aviso id={id}>En el gran campeonato se digita con Anotar a mano, en el menú Gran campeonato.</Aviso>
  }
  if (clase.modoCaptura === 'en_vivo' || clase.modoCaptura === 'manual') {
    return <Aviso id={id}>Esta categoría ya se está capturando por otro camino.</Aviso>
  }

  const estilo: EstiloJueces = estado.competencia.etiquetaJueces === 'letra' ? 'letra' : 'numero'
  const otra = estado.clases.find(
    (item) => item.id === estado.claseActiva && item.id !== clase.id && item.fase !== 'cerrada',
  )

  return (
    <div className="space-y-8">
      <div>
        <Link to={`/admin/competencias/${id}`} className="typo-meta font-medium uppercase text-gold hover:text-gold-soft">
          ← {estado.competencia.nombre}
        </Link>
        <p className="typo-eyebrow mt-4">Digitar resultados</p>
        <h1 className="typo-page mt-2">{clase.categoria}</h1>
        <p className="typo-lead mt-2">
          La competencia ya pasó. Anote qué votó cada juez y, si hace falta, excuse a un caballo inscrito. La hoja de
          cómputo sale sola.
        </p>
        {error ? <p className="typo-meta mt-3 text-flag-red">{error}</p> : null}
      </div>

      {clase.modoCaptura !== 'resultados' ? (
        <Empezar clase={clase} mesa={mesa} otra={otra?.categoria ?? null} hacer={hacer} />
      ) : clase.fase === 'cerrada' ? (
        <Cierre
          clase={clase}
          estado={estado}
          estilo={estilo}
          onReabrir={() => {
            if (!window.confirm(`¿Reabrir ${clase.categoria} para corregir la votación?`)) return
            void hacer(() => pistaFase(mesa, clase.id, 'votacion', true))
          }}
        />
      ) : (
        <Votacion
          clase={clase}
          estado={estado}
          estilo={estilo}
          mesa={mesa}
          codigos={codigosJuez}
          hacer={hacer}
          faltan={faltan}
          onCerrar={() => {
            const puestos = estado.jueces.map((juez) => juez.puesto)
            const pendientes = faltantesParaFase(clase, puestos, 'cerrada', estilo)
            if (pendientes.length > 0) {
              setFaltan(pendientes)
              return
            }
            const desierta = sinEjemplaresEnCompetencia(clase.ejemplares)
            const texto = desierta
              ? `¿Cerrar ${clase.categoria} como desierta? No queda ningún caballo en competencia y no pasa al gran campeonato.`
              : `¿Cerrar ${clase.categoria}? Si el grupo clasifica, el 1.º y el 2.º pasan al gran campeonato.`
            if (!window.confirm(texto)) return
            void hacer(() => pistaFase(mesa, clase.id, 'cerrada', true))
          }}
        />
      )}
    </div>
  )
}

function Aviso({ id, children }: { id: string; children: string }) {
  return (
    <div className="space-y-3">
      <p className="typo-meta">{children}</p>
      <Link to={`/admin/competencias/${id}`} className="typo-meta font-medium text-gold underline">
        Volver a la competencia
      </Link>
    </div>
  )
}

function Empezar({
  clase,
  mesa,
  otra,
  hacer,
}: {
  clase: ClasePista
  mesa: string
  otra: string | null
  hacer: Hacer
}) {
  const numerados = clase.ejemplares.filter((item) => item.numero != null)
  const lista = clase.fase === 'inscripcion'
  return (
    <section className="space-y-4">
      {lista ? (
        <p className="typo-meta">Primero cierre la inscripción y numere la categoría. Después vuelva a esta pantalla.</p>
      ) : (
        <p className="typo-meta">
          {numerados.length} caballos numerados. Al empezar, todos quedan en la votación final. No hay pre-pista ni
          Formato A.
        </p>
      )}
      {otra ? <p className="typo-meta text-flag-red">Primero finalice {otra}.</p> : null}
      <ul className="space-y-1">
        {numerados.map((item) => (
          <li key={item.id} className="typo-meta">
            <span className="font-semibold text-gold">{item.numero}</span> {formatNombre(item.nombre)}
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={lista || numerados.length === 0 || otra != null}
        className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg disabled:opacity-50"
        onClick={() => {
          if (!window.confirm(`¿Digitar los resultados de ${clase.categoria}? Los puestos ya no podrán votarla en vivo.`)) return
          void hacer(() => pistaAbrirResultados(mesa, clase.id))
        }}
      >
        Empezar
      </button>
    </section>
  )
}

function Votacion({
  clase,
  estado,
  estilo,
  mesa,
  codigos,
  hacer,
  faltan,
  onCerrar,
}: {
  clase: ClasePista
  estado: EstadoPista
  estilo: EstiloJueces
  mesa: string
  codigos: Map<number, string>
  hacer: Hacer
  faltan: string[] | null
  onCerrar: () => void
}) {
  const puestos = estado.jueces.map((juez) => juez.puesto)
  const inscritos = clase.ejemplares.filter((item) => item.numero != null && item.asistio !== false)
  const enVoto = inscritos.filter((item) => !item.excusa)
  const desierta = sinEjemplaresEnCompetencia(clase.ejemplares)
  const lugares = LUGARES_PUESTO.slice(0, Math.min(LUGARES_PUESTO.length, enVoto.length))
  const computo = hojaDeComputo(
    enVoto.map((item) => ({ numero: item.numero!, nombre: item.nombre ?? '', escogido: true })),
    puestos,
    clase.votos.map((voto) => ({ juezPuesto: voto.juezPuesto, lugar: voto.lugar, ejemplarNumero: voto.numero })),
    clase.primeroDesierto,
  ).sort((a, b) => (a.puesto ?? 99) - (b.puesto ?? 99) || a.numero - b.numero)

  return (
    <div className="space-y-8">
      {puestos.length === 0 ? (
        <p className="typo-meta text-flag-red">
          Esta competencia no tiene jueces con código. Créelos en la competencia, en Códigos de acceso.
        </p>
      ) : null}

      {clase.esGranCampeonato ? null : (
        <PrimerLugarDesierto clase={clase} codigo={mesa} manual hacer={hacer} />
      )}

      <section>
        <h2 className="typo-name text-lg">Excusar un inscrito</h2>
        <p className="typo-meta mt-1">Si un caballo quedó fuera, elija el motivo. Sale de la votación.</p>
        <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
          {inscritos.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3">
              <span>
                <span className="font-display text-xl font-semibold text-gold">{item.numero}</span>
                <span className="typo-name ml-2 text-sm">{formatNombre(item.nombre)}</span>
              </span>
              <select
                aria-label={`Excusa del ${item.numero}`}
                value={item.excusa ?? ''}
                onChange={(event) => {
                  const motivo = (event.target.value || null) as Excusa | null
                  void hacer(() => pistaExcusarResultado(mesa, clase.id, item.numero!, motivo))
                }}
                className="rounded-[8px] border border-border bg-bg px-2 py-2 text-ink"
              >
                <option value="">Sin excusa</option>
                {EXCUSAS.map((excusa) => (
                  <option key={excusa.value} value={excusa.value}>
                    {excusa.label}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </section>

      {desierta ? (
        <p className="typo-meta">
          No queda ningún caballo en competencia. Puede cerrar la categoría: queda desierta y no pasa al gran campeonato.
        </p>
      ) : null}

      {desierta ? null : (
      <section>
        <h2 className="typo-name text-lg">Votación de cada juez</h2>
        <p className="typo-meta mt-1">Anote el número de cada lugar. Un número no se repite en la misma libreta.</p>
        <div className="mt-3 overflow-x-auto rounded-[12px] border border-border">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="typo-caption">
              <tr className="border-b border-border">
                <th className="px-3 py-2">Lugar</th>
                {puestos.map((puesto) => (
                  <th key={puesto} className="px-3 py-2">
                    Juez {etiquetaJuez(puesto, estilo)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lugares.map((lugar) => (
                <tr key={lugar}>
                  <th className="px-3 py-2 text-left">{lugar}.º</th>
                  {puestos.map((puesto) => {
                    const actual = clase.votos.find((voto) => voto.juezPuesto === puesto && voto.lugar === lugar)?.numero ?? ''
                    const codigo = codigos.get(puesto)
                    const finalizado = juezFinalizo(clase, puesto, 'votacion')
                    return (
                      <td key={puesto} className="px-3 py-2">
                        <select
                          aria-label={`${lugar}.º del juez ${etiquetaJuez(puesto, estilo)}`}
                          value={actual}
                          disabled={finalizado || !codigo}
                          onChange={(event) => {
                            if (!codigo) return
                            const numero = event.target.value ? Number(event.target.value) : null
                            void hacer(() => pistaVotar(codigo, clase.id, lugar, numero, true))
                          }}
                          className="rounded-[8px] border border-border bg-bg px-2 py-2 text-ink"
                        >
                          <option value="">—</option>
                          {enVoto.map((item) => (
                            <option key={item.numero} value={item.numero ?? ''}>
                              {item.numero}
                            </option>
                          ))}
                        </select>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {puestos.map((puesto) => {
            const codigo = codigos.get(puesto)
            const finalizado = juezFinalizo(clase, puesto, 'votacion')
            if (!codigo) return null
            return finalizado ? (
              <button
                key={puesto}
                type="button"
                className="typo-meta underline"
                onClick={() => void hacer(() => pistaReabrirVotacion(mesa, clase.id, puesto, true))}
              >
                Reabrir juez {etiquetaJuez(puesto, estilo)}
              </button>
            ) : (
              <button
                key={puesto}
                type="button"
                className="typo-btn rounded-[10px] border border-gold px-3 py-2 text-gold"
                onClick={() => {
                  if (!window.confirm(`¿Finalizar la libreta del juez ${etiquetaJuez(puesto, estilo)}?`)) return
                  void hacer(() => pistaFinalizarVotacion(codigo, clase.id, true))
                }}
              >
                Finalizar juez {etiquetaJuez(puesto, estilo)}
              </button>
            )
          })}
        </div>
      </section>
      )}

      {computo.some((fila) => fila.puesto != null) ? (
        <section>
          <h2 className="typo-name text-lg">Hoja de cómputo</h2>
          <ul className="mt-2 space-y-1">
            {computo.map((fila) => (
              <li key={fila.numero} className="typo-meta">
                <span className="font-semibold text-gold">{fila.puesto ?? '—'}</span> · {fila.numero}{' '}
                {formatNombre(fila.nombre)}
                {fila.total != null ? ` · suma ${fila.total}` : ''}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {faltan && faltan.length > 0 ? (
        <div role="alert" className="rounded-[12px] border border-gold/60 bg-surface p-4">
          <p className="typo-label">Para cerrar falta</p>
          <ul className="typo-meta mt-2 list-disc space-y-1 pl-5">
            {faltan.map((texto) => (
              <li key={texto}>{texto}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <button type="button" className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg" onClick={onCerrar}>
        {desierta ? 'Cerrar como desierta' : 'Cerrar categoría'}
      </button>
    </div>
  )
}

function Cierre({
  clase,
  estado,
  estilo,
  onReabrir,
}: {
  clase: ClasePista
  estado: EstadoPista
  estilo: EstiloJueces
  onReabrir: () => void
}) {
  const puestos = estado.jueces.map((juez) => juez.puesto)
  const enVoto = clase.ejemplares.filter((item) => item.numero != null && item.escogido && !item.excusa)
  const computo = hojaDeComputo(
    enVoto.map((item) => ({ numero: item.numero!, nombre: item.nombre ?? '', escogido: true })),
    puestos,
    clase.votos.map((voto) => ({ juezPuesto: voto.juezPuesto, lugar: voto.lugar, ejemplarNumero: voto.numero })),
    clase.primeroDesierto,
  ).sort((a, b) => (a.puesto ?? 99) - (b.puesto ?? 99) || a.numero - b.numero)
  const excusados = clase.ejemplares.filter((item) => item.excusa)
  const desierta = claseDesierta(clase)

  return (
    <section className="space-y-4">
      <p className="typo-meta">
        {desierta
          ? 'Categoría desierta. No hay puestos y no pasa al gran campeonato.'
          : clase.primeroDesierto
            ? 'Categoría cerrada con el primer lugar desierto. No pasa al gran campeonato.'
            : 'Categoría cerrada. El 1.º y el 2.º ya están en el gran campeonato, si su grupo clasifica.'}
      </p>
      <ul className="space-y-1">
        {computo.map((fila) => (
          <li key={fila.numero} className="typo-meta">
            <span className="font-semibold text-gold">{fila.puesto ?? '—'}</span> · {fila.numero} {formatNombre(fila.nombre)}
          </li>
        ))}
      </ul>
      {excusados.length > 0 ? (
        <ul className="space-y-1">
          {excusados.map((item) => (
            <li key={item.id} className="typo-meta">
              {item.numero} {formatNombre(item.nombre)} · {etiquetaExcusa(item.excusa ?? null)}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="typo-caption">Jueces: {puestos.map((puesto) => etiquetaJuez(puesto, estilo)).join(', ') || '—'}.</p>
      <button type="button" className="typo-meta underline" onClick={onReabrir}>
        Reabrir para corregir
      </button>
    </section>
  )
}
