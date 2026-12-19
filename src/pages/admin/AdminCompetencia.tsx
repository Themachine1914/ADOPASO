import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AyudaGuia } from '../../components/AyudaGuia'
import { PasosFlujo } from '../../components/PasosFlujo'
import { SearchInput } from '../../components/SearchInput'
import { categoriaPorSlug, type BuscaLista } from '../../admin/categorias'
import { useAuth } from '../../lib/auth-context'
import { esClaseCapon, esClaseFueraDeConcurso, sexoRegistro } from '../../lib/campeonato'
import {
  borrarAcceso,
  cambiarEstiloJueces,
  actualizarCompetencia,
  buscarCaballos,
  cambiarMontador,
  cargarCompetencia,
  categoriasDelCaballo,
  crearAcceso,
  eliminarCompetencia,
  enlaceAcceso,
  enlaceWhatsApp,
  etiquetaAcceso,
  etiquetaJuez,
  claseDesierta,
  clasePorEdad,
  esClaseEquitacion,
  fichaJinete,
  filaMontador,
  type FichaJinete,
  etiquetaFase,
  faseDeCategoria,
  finalizarCompetencia,
  cerrarParaRevision,
  reabrirCompetencia,
  inscribir,
  listarCatalogoCategorias,
  listarCatalogoEquitacion,
  marcarPagado,
  montadorRepetido,
  moverInscripcion,
  numerarCategoria,
  numerarCompetencia,
  quitarInscripcion,
  reasignarJuez,
  siguienteAccion,
  ultimoGrupo,
  type CaballoInscribible,
  type CategoriaCatalogo,
  type ClaseCompetencia,
  type Competencia,
  type DetalleCompetencia,
  type Inscripcion as InscripcionCompetencia,
  type UltimoGrupo,
} from '../../lib/competencia'
import { enMayusculas, formatFechaEmision, formatNombre } from '../../lib/format'
import { matchesSearch, normalize } from '../../lib/normalize'
import { listarJueces, type JuezCatalogo } from '../../lib/juzgamiento'
import { leerRegistro } from '../../lib/registro'
import { cerrarSimulacion } from '../../lib/simulacion'
import { BotonFormularioDireccion } from './FormularioDireccion'
import { BuscadorCompetencia } from './BuscadorCompetencia'
import { GanadoresCompetencia } from './GanadoresCompetencia'
import { FormularioRegistro } from './FormularioRegistro'
import { ResultadosCompetencia } from './ResultadosCompetencia'
import { SelectorBusqueda } from './SelectorBusqueda'

/** El ranking agrupa a las personas por nombre, así que del montador se guarda el nombre. */
const MONTADORES: BuscaLista = { tabla: 'montadores', valor: 'nombre', etiqueta: 'nombre' }
/**
 * Todos los montadores, como en las otras clases. Muchas fichas aún no dicen si son
 * jinete o amazona; al elegir una así, se ofrece completarla para calcular la clase.
 */
const JINETES: BuscaLista = {
  tabla: 'montadores',
  valor: 'nombre',
  etiqueta: 'nombre',
  placeholder: 'Buscar niño o niña',
}

export function AdminCompetencia() {
  const { perfil } = useAuth()
  const navigate = useNavigate()
  const { id = '' } = useParams()
  const [detalle, setDetalle] = useState<DetalleCompetencia | null>(null)
  const [catalogo, setCatalogo] = useState<CategoriaCatalogo[]>([])
  const [catalogoEquitacion, setCatalogoEquitacion] = useState<CategoriaCatalogo[]>([])
  const [jueces, setJueces] = useState<JuezCatalogo[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [agregando, setAgregando] = useState<string | null>(null)
  const [busquedaCategoria, setBusquedaCategoria] = useState('')

  async function recargar() {
    setDetalle(await cargarCompetencia(id))
  }

  async function hacer(accion: () => Promise<void>) {
    setError(null)
    try {
      await accion()
      await recargar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
    }
  }

  useEffect(() => {
    if (perfil?.rol !== 'admin' || !id) return
    let vigente = true
    setCargando(true)
    Promise.all([cargarCompetencia(id), listarCatalogoCategorias(), listarCatalogoEquitacion(), listarJueces()])
      .then(([datos, categorias, equitacion, catalogoJueces]) => {
        if (!vigente) return
        setDetalle(datos)
        setCatalogo(categorias)
        setCatalogoEquitacion(equitacion)
        setJueces(catalogoJueces)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [id, perfil?.rol])

  if (perfil?.rol !== 'admin') return <Navigate to="/admin" replace />
  if (cargando) return <p className="typo-meta">Cargando la competencia…</p>
  if (!detalle) return <p className="typo-meta">{error ?? 'Esta competencia no existe.'}</p>

  const { competencia, clases } = detalle
  const regulares = clases.filter((clase) => !clase.esGranCampeonato)
  const clasesVisibles = regulares.filter((clase) => matchesSearch(clase.categoria, busquedaCategoria))
  const inscritos = regulares.reduce((suma, clase) => suma + clase.inscritos.length, 0)
  const porCerrar = (clase: ClaseCompetencia) =>
    !clase.esGranCampeonato &&
    (clase.fase === 'inscripcion' || (clase.fase === 'prepista' && clase.inscritos.some((item) => item.numero == null)))
  const abiertas = regulares.filter(porCerrar).length
  const finalizada = competencia.estado === 'finalizada'
  const enRevision = competencia.enRevision && !finalizada
  // Lo que todavía impide sincronizar: categorías sin cerrar. Un gran campeonato sin abrir no lo impide,
  // pero si ya tiene clasificados, al sincronizar queda fuera del ranking.
  const sinCerrar = regulares.filter((clase) => clase.fase !== 'cerrada')
  const camposSinJuzgar = clases.filter(
    (clase) => clase.esGranCampeonato && clase.fase !== 'cerrada' && (clase.fase !== 'inscripcion' || clase.inscritos.length > 0),
  )

  return (
    <div className="space-y-10">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/admin/competencias" className="typo-meta font-medium text-gold hover:text-gold-soft">
            ← Competencias
          </Link>
          <AyudaGuia id="competencias-en-vivo" />
        </div>
        <p className="typo-eyebrow mt-4">Competencia</p>
        <DatosCompetencia
          competencia={competencia}
          inscritos={inscritos}
          categorias={regulares.length}
          onGuardar={async (datos) => {
            await actualizarCompetencia(competencia.id, datos)
            await recargar()
          }}
        />
        {competencia.simulacion ? (
          <div className="typo-meta mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-gold/60 px-3 py-2">
            <p>
              Esta es una simulación: no es oficial y su puntuación no va al ranking.{' '}
              <Link to={`/admin/competencias/${competencia.id}/simulacion`} className="font-medium text-gold underline">
                Ir al ensayo
              </Link>
            </p>
            <button
              type="button"
              className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg"
              onClick={() => {
                const texto =
                  '¿Cerrar la simulación? Se borra con sus categorías, votos y códigos de acceso. ' +
                  'No queda como competencia ni como puntuación oficial. La competencia real no se toca.'
                if (!window.confirm(texto)) return
                setError(null)
                cerrarSimulacion(competencia)
                  .then((real) => navigate(real ? `/admin/competencias/${real}` : '/admin/competencias'))
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cerrar la simulación.'))
              }}
            >
              Cerrar simulación
            </button>
          </div>
        ) : null}
        {error ? <p className="typo-meta mt-3 text-flag-red">{error}</p> : null}
        {enRevision ? (
          <AvisoRevision
            sinCerrar={sinCerrar.map((c) => c.categoria)}
            campeonatos={camposSinJuzgar.map((c) => c.categoria)}
            onReabrir={() => {
              const texto =
                '¿Volver a abrir la competencia? Los códigos de jueces y pre-pista vuelven a entrar en sus tablets.'
              if (window.confirm(texto)) void hacer(() => reabrirCompetencia(competencia.id))
            }}
          />
        ) : null}
      </div>

      <BuscadorCompetencia
        competenciaId={competencia.id}
        version={detalle}
        onIr={(claseId) => {
          setBusquedaCategoria('')
          window.setTimeout(() => {
            document.getElementById(`clase-${claseId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }, 50)
        }}
      />

      <GanadoresCompetencia
        competenciaId={competencia.id}
        version={detalle}
        sincronizada={Boolean(competencia.sincronizadoEn)}
      />

      {!finalizada && !enRevision ? (
        <CuadroInscripcion
          fecha={competencia.fecha}
          catalogo={catalogo}
          catalogoEquitacion={catalogoEquitacion}
          clases={clases}
          onInscribir={(categoria, caballo, pagado, montador) =>
            hacer(() => inscribir(competencia.id, categoria, caballo, pagado, montador))
          }
        />
      ) : null}

      <section>
        <h2 className="typo-section">Categorías e inscritos</h2>

        {regulares.length === 0 ? (
          <p className="typo-meta mt-4">Todavía no hay caballos inscritos.</p>
        ) : (
          <div className="mt-4 space-y-4">
            <SearchInput
              value={busquedaCategoria}
              onChange={setBusquedaCategoria}
              label="Buscar categoría"
              placeholder="Buscar una categoría para inscribir…"
            />
            {clasesVisibles.length === 0 ? (
              <p className="typo-meta">Ninguna categoría coincide con esa búsqueda.</p>
            ) : null}
            {clasesVisibles.map((clase) => {
              // Se inscribe a última hora mientras la categoría no esté en juzgamiento.
              const categoriaClase =
                catalogo.find((c) => c.codigo === clase.eventoCodigo) ??
                catalogoEquitacion.find((c) => c.codigo === clase.eventoCodigo) ??
                null
              const esEquitacion = categoriaClase != null && esClaseEquitacion(categoriaClase.nombre)
              const admiteInscripcion =
                !finalizada && categoriaClase != null && (clase.fase === 'inscripcion' || clase.fase === 'prepista')
              const capturada = clase.fase === 'cerrada'
              const desierta = claseDesierta({ fase: clase.fase, esGranCampeonato: clase.esGranCampeonato, ejemplares: clase.inscritos })
              const enPista = competencia.claseActiva === clase.id && !capturada
              return (
              <div
                key={clase.id}
                id={`clase-${clase.id}`}
                className={[
                  'overflow-hidden rounded-[12px] border',
                  capturada ? 'border-emerald-500/60' : enPista ? 'border-amber-400/80' : 'border-border',
                ].join(' ')}
              >
                <div
                  className={[
                    'flex flex-wrap items-center justify-between gap-2 px-4 py-3',
                    capturada ? 'bg-emerald-500/10' : enPista ? 'bg-amber-400/10' : 'bg-surface',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-3">
                    <p className="typo-name text-base">{clase.categoria}</p>
                    {admiteInscripcion ? (
                      <button
                        type="button"
                        aria-label={`Inscribir un caballo en ${clase.categoria}`}
                        title="Inscribir un caballo en esta categoría"
                        aria-expanded={agregando === clase.id}
                        className={[
                          'flex h-8 w-8 items-center justify-center rounded-full border text-lg font-semibold leading-none',
                          agregando === clase.id ? 'border-gold bg-gold text-bg' : 'border-gold/60 text-gold hover:bg-gold hover:text-bg',
                        ].join(' ')}
                        onClick={() => setAgregando(agregando === clase.id ? null : clase.id)}
                      >
                        {agregando === clase.id ? '×' : '+'}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={[
                        'typo-caption',
                        capturada ? 'font-medium text-emerald-300' : enPista ? 'font-medium text-amber-300' : 'text-gold',
                      ].join(' ')}
                    >
                      {capturada
                        ? desierta
                          ? 'Desierta'
                          : 'Capturada'
                        : enPista
                          ? `En pista · ${etiquetaFase(clase.fase)}`
                          : clase.fase === 'inscripcion'
                            ? 'Inscripción abierta'
                            : etiquetaFase(clase.fase)}
                    </span>
                    {clase.modoCaptura === 'manual' ? (
                      <span className="typo-caption font-medium text-gold">Mesa digita</span>
                    ) : clase.modoCaptura === 'en_vivo' ? (
                      <span className="typo-caption font-medium text-amber-300">En vivo</span>
                    ) : clase.modoCaptura === 'resultados' ? (
                      <span className="typo-caption font-medium text-gold">Resultados</span>
                    ) : null}
                    {!finalizada && porCerrar(clase) ? (
                      <button
                        type="button"
                        className="typo-btn rounded-[10px] bg-gold px-3 py-1.5 text-sm text-bg"
                        onClick={() => {
                          const texto =
                            clase.fase === 'inscripcion'
                              ? `¿Cerrar la inscripción de ${clase.categoria} y numerarla? La mesa técnica la podrá sacar a pista.`
                              : `¿Dar número a los inscritos tarde en ${clase.categoria}? Los demás conservan el suyo.`
                          if (window.confirm(texto)) void hacer(() => numerarCategoria(clase.id))
                        }}
                      >
                        {clase.fase === 'inscripcion' ? 'Cerrar y numerar' : 'Numerar los nuevos'}
                      </button>
                    ) : null}
                    {clase.modoCaptura === 'resultados' ? (
                      <button
                        type="button"
                        disabled
                        className="typo-btn rounded-[10px] border border-border px-3 py-1.5 text-sm text-muted disabled:opacity-60"
                        title="Esta categoría se está digitando como resultados."
                      >
                        Digitar de respaldo
                      </button>
                    ) : (
                      <Link
                        to={`/admin/competencias/${competencia.id}/captura/${clase.id}`}
                        className="typo-btn rounded-[10px] bg-gold px-3 py-1.5 text-sm text-bg"
                      >
                        Digitar de respaldo
                      </Link>
                    )}
                    {!clase.esGranCampeonato &&
                    clase.modoCaptura !== 'en_vivo' &&
                    clase.modoCaptura !== 'manual' &&
                    (clase.fase === 'prepista' || clase.modoCaptura === 'resultados') ? (
                      <Link
                        to={`/admin/competencias/${competencia.id}/resultados/${clase.id}`}
                        className="typo-btn rounded-[10px] border border-gold px-3 py-1.5 text-sm text-gold"
                      >
                        Digitar resultados
                      </Link>
                    ) : null}
                    <BotonFormularioDireccion
                      claseId={clase.id}
                      categoria={clase.categoria}
                      evento={competencia.nombre}
                      fecha={competencia.fecha}
                      lugar={competencia.lugar}
                      onError={setError}
                    />
                    <Link to={`/admin/juzgamiento/${clase.id}`} className="typo-meta underline">
                      Libretas y cómputo
                    </Link>
                  </div>
                </div>
                <div className="border-t border-border px-4 py-3">
                  <PasosFlujo
                    compacto
                    clase={{
                      fase: clase.fase,
                      esGranCampeonato: clase.esGranCampeonato,
                      conFormatoA: clase.conFormatoA,
                    }}
                  />
                  <p className="typo-meta mt-2">
                    {siguienteAccion({
                      fase: clase.fase,
                      modoCaptura: clase.modoCaptura,
                      esGranCampeonato: clase.esGranCampeonato,
                      conFormatoA: clase.conFormatoA,
                      ejemplares: clase.inscritos,
                      enPista: competencia.claseActiva === clase.id && clase.fase !== 'cerrada',
                    })}
                  </p>
                </div>
                {admiteInscripcion && agregando === clase.id ? (
                  <InscribirEnCategoria
                    clase={clase}
                    categoria={categoriaClase}
                    equitacion={esEquitacion}
                    catalogoEquitacion={catalogoEquitacion}
                    clases={clases}
                    fecha={competencia.fecha}
                    onCerrar={() => setAgregando(null)}
                    onInscribir={async (caballo, pagado, montador) => {
                      // Si la categoría ya estaba cerrada, el nuevo recibe el siguiente número libre.
                      // La mesa técnica pudo haber sacado la categoría a pista mientras esta pantalla estaba abierta.
                      const fase = await faseDeCategoria(clase.id)
                      if (fase !== 'inscripcion' && fase !== 'prepista') {
                        await recargar().catch(() => undefined)
                        throw new Error(`${clase.categoria} ya entró a juzgamiento; no se puede inscribir.`)
                      }
                      await inscribir(competencia.id, categoriaClase, caballo, pagado, montador)
                      try {
                        if (fase === 'prepista') await numerarCategoria(clase.id)
                      } catch {
                        throw new Error(
                          `${formatNombre(caballo.nombre)} quedó inscrito, pero sin número. Pulse «Numerar los nuevos» en ${clase.categoria}.`,
                        )
                      } finally {
                        await recargar().catch(() => undefined)
                      }
                    }}
                  />
                ) : null}
                <table className="w-full text-left text-sm">
                  <thead className="typo-caption">
                    <tr className="border-b border-border">
                      <th className="px-4 py-2">No.</th>
                      <th className="px-4 py-2">Caballo</th>
                      <th className="hidden px-4 py-2 sm:table-cell">Propietario</th>
                      <th className="px-4 py-2">{esEquitacion ? 'Jinete o amazona' : 'Montador'}</th>
                      <th className="px-4 py-2">Pagó</th>
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {clase.inscritos.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-2 font-semibold">{item.numero ?? '—'}</td>
                        <td className="px-4 py-2">
                          {formatNombre(item.nombre)}
                          <span className="typo-meta block">
                            {item.caballoCodigo}
                            {item.nacimiento ? ` · nació ${item.nacimiento}` : ' · sin fecha de nacimiento'}
                          </span>
                        </td>
                        <td className="hidden px-4 py-2 sm:table-cell">{formatNombre(item.propietario)}</td>
                        <td className="px-4 py-2">
                          {item.montador ? (
                            formatNombre(item.montador)
                          ) : (
                            <span className="text-flag-red">{esEquitacion ? 'Sin jinete' : 'Sin montador'}</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <input
                            type="checkbox"
                            aria-label={`Pagó ${item.nombre}`}
                            checked={item.pagado}
                            disabled={finalizada}
                            onChange={(e) => void hacer(() => marcarPagado(item.id, e.target.checked))}
                          />
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right">
                          {!finalizada ? (
                            <button
                              type="button"
                              className="typo-meta mr-3 underline"
                              onClick={() => setEditando(editando === item.id ? null : item.id)}
                            >
                              Editar
                            </button>
                          ) : null}
                          {clase.fase === 'inscripcion' || clase.fase === 'prepista' ? (
                            <button
                              type="button"
                              className="typo-meta underline"
                              onClick={() => {
                                if (window.confirm(`¿Quitar a ${item.nombre} de esta categoría?`)) {
                                  void hacer(() => quitarInscripcion(item.id))
                                }
                              }}
                            >
                              Quitar
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    )).flatMap((fila, indice) => {
                      const item = clase.inscritos[indice]
                      if (editando !== item.id) return [fila]
                      return [
                        fila,
                        <tr key={`${item.id}-editar`}>
                          <td colSpan={6} className="bg-bg/40 px-4 py-4">
                            <EditarInscripcion
                              item={item}
                              clase={clase}
                              clases={clases}
                              fecha={competencia.fecha}
                              catalogo={esEquitacion ? catalogoEquitacion : catalogo}
                              equitacion={esEquitacion}
                              onCancelar={() => setEditando(null)}
                              onGuardar={async (cambio) => {
                                await hacer(async () => {
                                  if (cambio.categoria) {
                                    await moverInscripcion(competencia.id, item.id, cambio.categoria, item.nombre)
                                  }
                                  if (cambio.montador !== item.montador) await cambiarMontador(item.id, cambio.montador)
                                  if (cambio.pagado !== item.pagado) await marcarPagado(item.id, cambio.pagado)
                                })
                                setEditando(null)
                              }}
                            />
                          </td>
                        </tr>,
                      ]
                    })}
                  </tbody>
                </table>
              </div>
              )
            })}
          </div>
        )}
        {!finalizada && abiertas > 0 ? (
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              className="typo-btn rounded-[10px] border border-border px-4 py-2.5 text-muted hover:text-ink"
              onClick={() => {
                const texto = `¿Cerrar y numerar las ${abiertas} categorías abiertas? Las que ya están cerradas conservan sus números.`
                if (window.confirm(texto)) void hacer(() => numerarCompetencia(competencia.id))
              }}
            >
              Cerrar todas las categorías ({abiertas})
            </button>
          </div>
        ) : null}
      </section>

      <ResultadosCompetencia competencia={competencia} onCambio={recargar} />

      <Accesos
        detalle={detalle}
        jueces={jueces}
        onCrear={(acceso) => hacer(() => crearAcceso(competencia.id, acceso))}
        onBorrar={(codigo) => hacer(() => borrarAcceso(codigo))}
        onEstilo={(estilo) => hacer(() => cambiarEstiloJueces(competencia.id, estilo))}
        onReasignar={(puesto, juez) => hacer(() => reasignarJuez(competencia.id, puesto, juez.codigo, juez.nombre))}
      />

      <section className="flex flex-wrap gap-3 border-t border-border pt-6">
        {!finalizada && !enRevision && !competencia.simulacion ? (
          <button
            type="button"
            className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg"
            onClick={() => {
              const faltan = sinCerrar.length
              const texto =
                '¿Cerrar la jornada y dejar la competencia en revisión? Se saca todo de pista y los códigos de jueces y ' +
                'pre-pista dejan de entrar en sus tablets. La mesa técnica y usted pueden seguir corrigiendo, y el ranking ' +
                'se sincroniza después, cuando todo esté revisado.' +
                (faltan > 0 ? ` Quedan ${faltan} categorías sin finalizar.` : '')
              if (window.confirm(texto)) void hacer(() => cerrarParaRevision(competencia.id))
            }}
          >
            Cerrar jornada y dejar en revisión
          </button>
        ) : null}
        {!finalizada ? (
          <button
            type="button"
            className="typo-btn rounded-[10px] border border-border px-4 py-2.5"
            onClick={() => {
              const texto =
                '¿Finalizar la competencia? Todos los códigos dejan de funcionar, también el de la mesa técnica, y ya no se ' +
                'podrá digitar ni corregir. Si todavía hay algo que revisar, use «Cerrar jornada y dejar en revisión».'
              if (window.confirm(texto)) {
                void hacer(() => finalizarCompetencia(competencia.id))
              }
            }}
          >
            Finalizar competencia
          </button>
        ) : (
          <p className="typo-meta">Competencia finalizada. Los códigos ya no funcionan.</p>
        )}
        {/* Una competencia ya sincronizada no se borra: primero hay que deshacer la sincronización. */}
        {!competencia.sincronizadoEn ? (
          <button
            type="button"
            className="typo-meta text-muted underline"
            onClick={async () => {
              if (!window.confirm('¿Eliminar la competencia con sus inscripciones y votaciones?')) return
              await eliminarCompetencia(competencia.id)
              navigate('/admin/competencias')
            }}
          >
            Eliminar competencia
          </button>
        ) : null}
      </section>
    </div>
  )
}

function AvisoRevision({
  sinCerrar,
  campeonatos,
  onReabrir,
}: {
  sinCerrar: string[]
  campeonatos: string[]
  onReabrir: () => void
}) {
  return (
    <div className="mt-4 rounded-[12px] border-2 border-amber-400/70 bg-amber-400/10 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="typo-name text-base">Jornada cerrada · en revisión</p>
          <p className="typo-meta mt-1">
            No hay nada en pista y los códigos de jueces y pre-pista ya no entran en sus tablets. Usted puede corregir con
            «Digitar resultados» o «Digitar de respaldo», y la mesa técnica con su código. Cuando todo esté revisado,
            sincronice en «Resultados».
          </p>
        </div>
        <button type="button" className="typo-btn rounded-[10px] border border-border px-4 py-2" onClick={onReabrir}>
          Volver a abrir
        </button>
      </div>
      {sinCerrar.length > 0 ? (
        <p className="typo-meta mt-2 text-amber-300">
          Faltan {sinCerrar.length === 1 ? '1 categoría' : `${sinCerrar.length} categorías`} por finalizar antes de
          sincronizar: {sinCerrar.map((c) => formatNombre(c)).join(' · ')}. Una que no se juzgó se puede cerrar como desierta
          o eliminar.
        </p>
      ) : (
        <p className="typo-meta mt-2 text-emerald-300">Todas las categorías están finalizadas.</p>
      )}
      {campeonatos.length > 0 ? (
        <p className="typo-meta mt-1 text-amber-300">
          {campeonatos.length === 1 ? 'Un campeonato tiene' : `${campeonatos.length} campeonatos tienen`} clasificados sin
          finalizar: {campeonatos.map((c) => formatNombre(c)).join(' · ')}. Si se sincroniza así, no entran al ranking.
        </p>
      ) : null}
    </div>
  )
}

function DatosCompetencia({
  competencia,
  inscritos,
  categorias,
  onGuardar,
}: {
  competencia: Competencia
  inscritos: number
  categorias: number
  onGuardar: (datos: { nombre: string; fecha: string; lugar: string }) => Promise<void>
}) {
  const [editando, setEditando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState('')
  const [lugar, setLugar] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorLocal, setErrorLocal] = useState<string | null>(null)

  function abrir() {
    setNombre(enMayusculas(competencia.nombre))
    setFecha(competencia.fecha)
    setLugar(enMayusculas(competencia.lugar ?? ''))
    setErrorLocal(null)
    setEditando(true)
  }

  async function guardar(event: FormEvent) {
    event.preventDefault()
    if (!enMayusculas(nombre).trim() || !fecha) {
      setErrorLocal('Escriba el nombre y la fecha de la competencia.')
      return
    }
    setGuardando(true)
    setErrorLocal(null)
    try {
      await onGuardar({ nombre, fecha, lugar })
      setEditando(false)
    } catch (err) {
      setErrorLocal(err instanceof Error ? err.message : 'No se pudo guardar.')
    } finally {
      setGuardando(false)
    }
  }

  if (!editando) {
    return (
      <>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <h1 className="typo-page uppercase">{competencia.nombre}</h1>
          <button type="button" onClick={abrir} className="typo-btn rounded-[10px] border border-gold px-4 py-2 text-gold">
            Editar
          </button>
        </div>
        <p className="typo-lead mt-2">
          {formatFechaEmision(competencia.fecha)}
          {competencia.lugar ? (
            <>
              {' · '}
              <span className="uppercase">{competencia.lugar}</span>
            </>
          ) : null}{' '}
          · {inscritos} inscripciones en {categorias} categorías
        </p>
      </>
    )
  }

  return (
    <form onSubmit={(event) => void guardar(event)} className="mt-4 grid gap-3 rounded-[12px] border border-border bg-surface p-5 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className="typo-label">Nombre</span>
        <input
          value={nombre}
          autoCapitalize="characters"
          onChange={(event) => setNombre(enMayusculas(event.target.value))}
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink uppercase"
        />
      </label>
      <label>
        <span className="typo-label">Fecha</span>
        <input
          type="date"
          value={fecha}
          onChange={(event) => setFecha(event.target.value)}
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
        />
      </label>
      <label>
        <span className="typo-label">Lugar</span>
        <input
          value={lugar}
          autoCapitalize="characters"
          onChange={(event) => setLugar(enMayusculas(event.target.value))}
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink uppercase"
        />
      </label>
      <p className="typo-meta sm:col-span-2">
        El nombre y el lugar se guardan en mayúsculas.
        {inscritos > 0 ? ' Cambiar la fecha no mueve a los caballos ya inscritos de categoría.' : ''}
        {competencia.sincronizadoEn ? ' El lugar y la fecha también se corrigen en el ranking.' : ''}
      </p>
      {errorLocal ? <p className="typo-meta text-flag-red sm:col-span-2">{errorLocal}</p> : null}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={guardando}
          className="typo-btn rounded-[10px] bg-gold px-4 py-2.5 text-bg disabled:opacity-60"
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button
          type="button"
          disabled={guardando}
          onClick={() => setEditando(false)}
          className="typo-btn rounded-[10px] border border-border px-4 py-2.5"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}

function preguntarFueraDeRango(nombre: string, categoria: string): boolean {
  return window.confirm(
    `${formatNombre(nombre)} está fuera del rango que le pertenece en ${categoria}. ¿Desea inscribirlo de todas formas?`,
  )
}

/** Categorías que no le corresponden por sexo, edad o modalidad. */
function categoriasQueNoAplican(
  caballo: CaballoInscribible,
  fecha: string,
  catalogo: CategoriaCatalogo[],
): CategoriaCatalogo[] {
  const aplicables = new Set(
    categoriasDelCaballo(caballo, fecha, catalogo).sugerencias
      .filter((s) => s.recomendada)
      .map((s) => s.categoria.codigo),
  )
  const macho = sexoRegistro(caballo.sexo) === 'M'
  return catalogo.filter(
    (c) =>
      !aplicables.has(c.codigo) &&
      (macho || !esClaseCapon(c.nombre)) &&
      !esClaseFueraDeConcurso(c.nombre),
  )
}

/** Buscador de equitación, con alta y la edad calculada el día de la competencia. */
function SelectorJinete({
  valor,
  fecha,
  catalogo,
  onElegir,
  onClase,
}: {
  valor: string | null
  fecha: string
  catalogo: CategoriaCatalogo[]
  onElegir: (nombre: string | null) => void
  /** Solo cuando la persona se elige o se crea: marca la clase que le toca por edad. */
  onClase?: (categoria: CategoriaCatalogo) => void
}) {
  const [ficha, setFicha] = useState<FichaJinete | null>(null)
  const [alta, setAlta] = useState(false)
  const [completar, setCompletar] = useState<Record<string, unknown> | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  const categoriaAlta = categoriaPorSlug('jinetes-amazonas')
  const edad = ficha ? clasePorEdad(catalogo, ficha, fecha) : null
  const faltan = ficha
    ? [ficha.clasificacion ? null : 'si es jinete o amazona', ficha.nacimiento ? null : 'la fecha de nacimiento'].filter(
        (parte): parte is string => Boolean(parte),
      )
    : []

  async function abrirFicha() {
    if (!valor) return
    setAbriendo(true)
    try {
      const fila = await filaMontador(valor)
      if (fila) setCompletar(fila)
    } finally {
      setAbriendo(false)
    }
  }

  useEffect(() => {
    if (!valor) {
      setFicha(null)
      return
    }
    let vigente = true
    fichaJinete(valor)
      .then((encontrada) => {
        if (vigente) setFicha(encontrada)
      })
      .catch(() => {
        if (vigente) setFicha(null)
      })
    return () => {
      vigente = false
    }
  }, [valor])

  function sugerir(encontrada: FichaJinete | null) {
    const calculo = encontrada ? clasePorEdad(catalogo, encontrada, fecha) : null
    if (calculo?.categoria && onClase) onClase(calculo.categoria)
  }

  return (
    <>
      <SelectorBusqueda
        busca={JINETES}
        valor={valor ?? ''}
        etiqueta={valor ? formatNombre(valor) : ''}
        onElegir={(opcion) => {
          const nombre = opcion?.valor ?? null
          onElegir(nombre)
          if (!nombre) {
            setFicha(null)
            return
          }
          void fichaJinete(nombre)
            .then((encontrada) => {
              setFicha(encontrada)
              sugerir(encontrada)
            })
            .catch(() => setFicha(null))
        }}
        onCrear={() => setAlta(true)}
      />
      <button type="button" className="typo-meta mt-1 text-gold underline" onClick={() => setAlta(true)}>
        Agregar niño o niña
      </button>
      {valor && ficha && faltan.length > 0 ? (
        <p className="typo-caption mt-1 text-muted">
          A esta ficha le falta {faltan.join(' y ')}. Complétela para calcular la clase, o elija la clase a mano.{' '}
          <button
            type="button"
            className="text-gold underline disabled:opacity-60"
            disabled={abriendo}
            onClick={() => void abrirFicha()}
          >
            {abriendo ? 'Abriendo…' : 'Completar ficha'}
          </button>
        </p>
      ) : valor && edad ? (
        <p className="typo-caption mt-1 text-muted">
          {edad.anios === 1 ? '1 año' : `${edad.anios} años`} el día de la competencia.
          {edad.categoria ? ` Le corresponde ${edad.categoria.nombre}.` : ' No hay una clase para esa edad.'}
        </p>
      ) : null}
      {completar && categoriaAlta ? (
        <FormularioRegistro
          categoria={categoriaAlta}
          fila={completar}
          tituloForzado="Completar jinete o amazona"
          onCerrar={() => setCompletar(null)}
          onGuardado={() => {
            setCompletar(null)
            if (!valor) return
            void fichaJinete(valor)
              .then((encontrada) => {
                setFicha(encontrada)
                sugerir(encontrada)
              })
              .catch(() => undefined)
          }}
        />
      ) : null}
      {alta && categoriaAlta ? (
        <FormularioRegistro
          categoria={categoriaAlta}
          fila={null}
          tituloForzado="Nuevo jinete o amazona"
          onCerrar={() => setAlta(false)}
          onGuardado={(clave) => {
            void leerRegistro('montadores', 'id', clave, ['nombre', 'clasificacion', 'fecha_nacimiento']).then((row) => {
              setAlta(false)
              const nombre = row?.nombre ?? ''
              if (!nombre) return
              const creada: FichaJinete = {
                nombre,
                clasificacion: row?.clasificacion === 'amazona' || row?.clasificacion === 'jinete' ? row.clasificacion : null,
                nacimiento: row?.fecha_nacimiento ? row.fecha_nacimiento.slice(0, 10) : null,
              }
              setFicha(creada)
              onElegir(nombre)
              sugerir(creada)
            })
          }}
        />
      ) : null}
    </>
  )
}

/** Un solo recuadro. Jinetes y amazonas se abre con el botón, para no parecer otra inscripción. */
function CuadroInscripcion({
  fecha,
  catalogo,
  catalogoEquitacion,
  clases,
  onInscribir,
}: {
  fecha: string
  catalogo: CategoriaCatalogo[]
  catalogoEquitacion: CategoriaCatalogo[]
  clases: ClaseCompetencia[]
  onInscribir: (
    categoria: CategoriaCatalogo,
    caballo: CaballoInscribible,
    pagado: boolean,
    montador: string | null,
  ) => Promise<void>
}) {
  const [equitacion, setEquitacion] = useState(false)
  const puedeEquitacion = catalogoEquitacion.length > 0

  return (
    <section className="rounded-[12px] border-2 border-gold bg-gold/10 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="typo-section text-gold">{equitacion ? 'Jinetes y amazonas' : 'Inscribir un caballo'}</h2>
        {puedeEquitacion ? (
          <button
            type="button"
            className="typo-btn rounded-[10px] border border-gold px-3 py-2 text-sm text-gold"
            onClick={() => setEquitacion((actual) => !actual)}
          >
            {equitacion ? 'Inscribir un caballo' : 'Jinetes y amazonas'}
          </button>
        ) : null}
      </div>
      {equitacion ? (
        <InscripcionEquitacion
          fecha={fecha}
          catalogo={catalogoEquitacion}
          clases={clases}
          onInscribir={onInscribir}
        />
      ) : (
        <Inscripcion fecha={fecha} catalogo={catalogo} clases={clases} onInscribir={onInscribir} />
      )}
    </section>
  )
}

function Inscripcion({
  fecha,
  catalogo,
  clases,
  onInscribir,
}: {
  fecha: string
  catalogo: CategoriaCatalogo[]
  clases: ClaseCompetencia[]
  onInscribir: (
    categoria: CategoriaCatalogo,
    caballo: CaballoInscribible,
    pagado: boolean,
    montador: string | null,
  ) => Promise<void>
}) {
  const [busqueda, setBusqueda] = useState('')
  const [resultados, setResultados] = useState<CaballoInscribible[]>([])
  const [caballo, setCaballo] = useState<CaballoInscribible | null>(null)
  const [pagado, setPagado] = useState(false)
  const [montador, setMontador] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ultimo, setUltimo] = useState<UltimoGrupo | null>(null)
  const [eleccion, setEleccion] = useState<{ clave: string; codigo: number } | null>(null)
  const [mostrarOtras, setMostrarOtras] = useState(false)
  const [otraCodigo, setOtraCodigo] = useState<number | null>(null)
  const montadorManual = useRef(false)

  // Último grupo en que compitió: se sugiere esa modalidad con la categoría de su edad de hoy.
  useEffect(() => {
    setUltimo(null)
    if (!caballo) return
    let vigente = true
    ultimoGrupo(caballo.codigo)
      .then((grupo) => {
        if (!vigente) return
        setUltimo(grupo)
        if (!montadorManual.current && grupo?.montador) setMontador(grupo.montador)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [caballo])

  useEffect(() => {
    let vigente = true
    const espera = window.setTimeout(() => {
      buscarCaballos(busqueda)
        .then((filas) => {
          if (vigente) setResultados(filas)
        })
        .catch(() => {
          if (vigente) setResultados([])
        })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(espera)
    }
  }, [busqueda])

  const { meses, sugerencias } = useMemo(
    () =>
      caballo
        ? categoriasDelCaballo(caballo, fecha, catalogo, ultimo?.modalidad ?? null)
        : { meses: null, sugerencias: [] },
    [caballo, fecha, catalogo, ultimo],
  )
  const recomendadas = sugerencias.filter((s) => s.recomendada)
  const ultimaClase = normalize(ultimo?.categoria ?? '').replace(/\s+/g, ' ')
  const deLaUltimaClase = recomendadas.find(
    (s) => s.ultimoGrupo && normalize(s.categoria.nombre).replace(/\s+/g, ' ') === ultimaClase,
  )
  const defecto = (deLaUltimaClase ?? recomendadas.find((s) => s.ultimoGrupo) ?? recomendadas[0])?.categoria.codigo ?? null
  const claveDefecto = `${caballo?.codigo ?? ''}|${ultimo?.modalidad ?? ''}|${recomendadas.map((s) => s.categoria.codigo).join(',')}`
  const categoriaCodigo = eleccion?.clave === claveDefecto ? eleccion.codigo : defecto
  const categoriaElegida = recomendadas.find((s) => s.categoria.codigo === categoriaCodigo)?.categoria ?? null
  const otras = caballo && meses != null ? categoriasQueNoAplican(caballo, fecha, catalogo) : []
  const otraCodigoEfectivo = otras.some((c) => c.codigo === otraCodigo) ? otraCodigo : (otras[0]?.codigo ?? null)
  const otraElegida = otras.find((c) => c.codigo === otraCodigoEfectivo) ?? null
  const listaOtrasVisible = mostrarOtras || (caballo != null && meses != null && recomendadas.length === 0)
  const ratificacion =
    caballo && meses != null
      ? (catalogo.find((c) => esClaseFueraDeConcurso(c.nombre) && meses >= c.desde && meses <= c.hasta) ?? null)
      : null
  const yaEnRatificacion =
    ratificacion != null &&
    clases.some(
      (clase) =>
        clase.eventoCodigo === ratificacion.codigo &&
        clase.inscritos.some((item) => item.caballoCodigo === caballo?.codigo),
    )

  async function inscribirEn(categoria: CategoriaCatalogo | null, fuera: boolean) {
    if (!caballo || !categoria) return
    setAviso(null)
    if (fuera && !preguntarFueraDeRango(caballo.nombre, categoria.nombre)) return
    const otro = montadorRepetido(clases, categoria.codigo, montador)
    if (
      otro &&
      !window.confirm(
        `${formatNombre(montador)} ya monta a ${formatNombre(otro.nombre)} en ${categoria.nombre}. Un montador no puede llevar dos caballos en la misma categoría. ¿Inscribir de todas formas?`,
      )
    ) {
      return
    }
    try {
      await onInscribir(categoria, caballo, pagado, montador)
      setAviso(`${formatNombre(caballo.nombre)} quedó inscrito en ${categoria.nombre}.`)
      setMostrarOtras(false)
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No se pudo inscribir.')
    }
  }

  return (
    <>
      <label className="mt-4 block">
        <span className="typo-label">Buscar por nombre o registro</span>
        <input
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value)
            setCaballo(null)
            setAviso(null)
          }}
          placeholder="Ej.: Bandolero"
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
        />
      </label>

      {!caballo && resultados.length > 0 ? (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-[10px] border border-border">
          {resultados.map((item) => (
            <li key={item.codigo}>
              <button
                type="button"
                className="block w-full bg-bg/40 px-4 py-2 text-left hover:bg-surface-elevated"
                onClick={() => {
                  setCaballo(item)
                  setPagado(false)
                  setMostrarOtras(false)
                  setOtraCodigo(null)
                  montadorManual.current = false
                  setMontador(null)
                }}
              >
                <span className="typo-name text-sm">{formatNombre(item.nombre)}</span>
                <span className="typo-meta block">
                  {item.codigo} · {item.sexo === 'H' ? 'Hembra' : item.sexo === 'M' ? 'Macho' : 'Sin sexo'}
                  {item.modalidad ? ` · ${item.modalidad}` : ''}
                  {item.propietario ? ` · ${formatNombre(item.propietario)}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {caballo ? (
        <div className="mt-4 rounded-[10px] border border-border bg-bg/40 p-4">
          <p className="typo-name text-base">{formatNombre(caballo.nombre)}</p>
          <p className="typo-meta mt-1">
            {caballo.codigo}
            {caballo.modalidad ? ` · ${caballo.modalidad}` : ''}
            {meses != null ? ` · ${meses} meses el día de la competencia` : ''}
          </p>
          {ultimo ? (
            <p className="typo-meta mt-1">
              Último grupo en que compitió: {ultimo.categoria}
              {ultimo.fecha ? ` (${formatFechaEmision(ultimo.fecha)})` : ''}.
            </p>
          ) : null}

          <div className="mt-4 max-w-sm">
            <span className="typo-label">Montador</span>
            <SelectorBusqueda
              busca={MONTADORES}
              valor={montador ?? ''}
              etiqueta={montador ? formatNombre(montador) : ''}
              onElegir={(opcion) => {
                montadorManual.current = true
                setMontador(opcion?.valor ?? null)
              }}
            />
            <p className="typo-caption mt-1 text-muted">
              {montador
                ? 'Viene de la última salida. Cámbielo solo si esta vez lo monta otra persona.'
                : ultimo
                  ? 'Esta salida no tiene montador guardado. Búsquelo.'
                  : 'Buscando el montador de la última salida…'}
            </p>
          </div>

          {meses == null ? (
            <p className="typo-meta mt-3 text-flag-red">
              Este caballo no tiene fecha de nacimiento en el registro. Complétela antes de inscribirlo.
            </p>
          ) : (
            <>
              <label className="typo-meta mt-4 flex items-center gap-2">
                <input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />
                Pagó la inscripción
              </label>
              {recomendadas.length === 0 ? (
                <p className="typo-meta mt-3 text-flag-red">Ninguna categoría corresponde a su modalidad, sexo y edad.</p>
              ) : (
                <>
                  <p className="typo-label mt-4">Categoría</p>
                  {recomendadas.some((s) => esClaseCapon(s.categoria.nombre)) ? (
                    <p className="typo-caption mt-1 text-muted">
                      Capones es la clase del macho castrado, sin división de edad. No reemplaza la de su edad: elíjala solo si el caballo es capón.
                    </p>
                  ) : null}
                  <ul className="mt-2 space-y-2">
                    {recomendadas.map(({ categoria, ultimoGrupo: delUltimo }) => {
                      const marcada = categoria.codigo === categoriaCodigo
                      return (
                        <li key={categoria.codigo}>
                          <label
                            className={`flex cursor-pointer items-start gap-2 rounded-[10px] border px-3 py-2 ${marcada ? 'border-gold bg-gold/10' : 'border-border'}`}
                          >
                            <input
                              type="radio"
                              name={`categoria-${caballo.codigo}`}
                              className="mt-1 accent-[#d4af37]"
                              checked={marcada}
                              onChange={() => setEleccion({ clave: claveDefecto, codigo: categoria.codigo })}
                            />
                            <span className="text-sm">
                              {categoria.nombre}
                              {delUltimo && categoria.codigo === defecto ? (
                                <span className="typo-caption ml-2 text-gold">Última en que compitió</span>
                              ) : null}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                  <button
                    type="button"
                    className="typo-btn mt-4 rounded-[10px] bg-gold px-4 py-2 text-bg disabled:opacity-50"
                    disabled={!categoriaElegida}
                    onClick={() => void inscribirEn(categoriaElegida, false)}
                  >
                    Inscribir
                  </button>
                </>
              )}
              {ratificacion ? (
                <div className="mt-4 rounded-[10px] border border-border bg-surface px-3 py-3">
                  <p className="typo-label">{ratificacion.nombre}</p>
                  <p className="typo-caption mt-1 text-muted">
                    Machos y hembras juntos, desde los 31 meses. Se juzga como las demás clases y no da puntos de
                    ranking. El caballo puede estar también en la clase de su edad.
                  </p>
                  <button
                    type="button"
                    className="typo-btn mt-3 rounded-[10px] border border-gold px-4 py-2 text-gold disabled:opacity-50"
                    disabled={yaEnRatificacion}
                    onClick={() => void inscribirEn(ratificacion, false)}
                  >
                    {yaEnRatificacion ? 'Ya está en esta clase' : 'Inscribir en esta clase'}
                  </button>
                </div>
              ) : null}
              {otras.length > 0 && recomendadas.length > 0 ? (
                <button
                  type="button"
                  className="typo-btn mt-3 rounded-[10px] border border-border px-4 py-2"
                  onClick={() => setMostrarOtras((visible) => !visible)}
                >
                  {mostrarOtras ? 'Ocultar otras categorías' : 'Inscribir en otra categoría'}
                </button>
              ) : null}
              {otras.length > 0 && listaOtrasVisible ? (
                <div className="mt-3">
                  <label className="block">
                    <span className="typo-label">Otra categoría</span>
                    <select
                      value={otraCodigoEfectivo ?? ''}
                      onChange={(e) => setOtraCodigo(Number(e.target.value))}
                      className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-sm text-ink"
                    >
                      {otras.map((categoria) => (
                        <option key={categoria.codigo} value={categoria.codigo}>
                          {categoria.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="typo-caption mt-1 text-muted">Está fuera del rango que le pertenece.</p>
                  <button
                    type="button"
                    className="typo-btn mt-3 rounded-[10px] border border-border px-4 py-2 disabled:opacity-50"
                    disabled={!otraElegida}
                    onClick={() => void inscribirEn(otraElegida, true)}
                  >
                    Inscribir de todas formas
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {aviso ? <p className="typo-meta mt-3">{aviso}</p> : null}
    </>
  )
}

/** Inscripción de equitación: la clase es por la edad del niño o de la niña, no del caballo. */
function InscripcionEquitacion({
  fecha,
  catalogo,
  clases,
  onInscribir,
}: {
  fecha: string
  catalogo: CategoriaCatalogo[]
  clases: ClaseCompetencia[]
  onInscribir: (
    categoria: CategoriaCatalogo,
    caballo: CaballoInscribible,
    pagado: boolean,
    montador: string | null,
  ) => Promise<void>
}) {
  const [codigo, setCodigo] = useState(catalogo[0] ? String(catalogo[0].codigo) : '')
  const [busqueda, setBusqueda] = useState('')
  const [resultados, setResultados] = useState<CaballoInscribible[]>([])
  const [caballo, setCaballo] = useState<CaballoInscribible | null>(null)
  const [pagado, setPagado] = useState(false)
  const [montador, setMontador] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const categoria = catalogo.find((c) => String(c.codigo) === codigo) ?? null

  useEffect(() => {
    let vigente = true
    const espera = window.setTimeout(() => {
      buscarCaballos(busqueda)
        .then((filas) => {
          if (vigente) setResultados(filas)
        })
        .catch(() => {
          if (vigente) setResultados([])
        })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(espera)
    }
  }, [busqueda])

  if (catalogo.length === 0) return null

  return (
    <>
      <p className="typo-meta mt-3">
        Elija el caballo y el niño o la niña. Si no está, agréguelo aquí con su fecha de nacimiento: la clase se marca sola. Los puntos son solo de esa persona.
      </p>
      <label className="mt-4 block max-w-lg">
        <span className="typo-label">Clase</span>
        <select
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
        >
          {catalogo.map((c) => (
            <option key={c.codigo} value={c.codigo}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-4 block">
        <span className="typo-label">Caballo</span>
        <input
          value={caballo ? formatNombre(caballo.nombre) : busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value)
            setCaballo(null)
            setAviso(null)
          }}
          placeholder="Nombre o registro"
          className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
        />
      </label>
      {!caballo && resultados.length > 0 ? (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-[10px] border border-border">
          {resultados.map((item) => (
            <li key={item.codigo}>
              <button
                type="button"
                className="block w-full bg-bg/40 px-4 py-2 text-left hover:bg-surface-elevated"
                onClick={() => {
                  setCaballo(item)
                  setBusqueda('')
                  setPagado(false)
                  setMontador(null)
                  setAviso(null)
                }}
              >
                <span className="typo-name text-sm">{formatNombre(item.nombre)}</span>
                <span className="typo-meta block">
                  {item.codigo}
                  {item.propietario ? ` · ${formatNombre(item.propietario)}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-4 max-w-sm">
        <span className="typo-label">Niño o niña</span>
        <SelectorJinete
          valor={montador}
          fecha={fecha}
          catalogo={catalogo}
          onElegir={setMontador}
          onClase={(clase) => setCodigo(String(clase.codigo))}
        />
      </div>
      <label className="typo-meta mt-4 flex items-center gap-2">
        <input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />
        Pagó la inscripción
      </label>
      <button
        type="button"
        disabled={guardando || !caballo || !categoria}
        className="typo-btn mt-4 rounded-[10px] bg-gold px-4 py-2 text-bg disabled:opacity-60"
        onClick={async () => {
          if (!caballo || !categoria) return
          if (!montador) {
            setAviso('Elija al niño o a la niña. Sin esa persona no hay a quién darle los puntos.')
            return
          }
          const otro = montadorRepetido(clases, categoria.codigo, montador)
          if (otro) {
            setAviso(
              `${formatNombre(montador)} ya está en ${categoria.nombre} con ${formatNombre(otro.nombre)}.`,
            )
            return
          }
          setGuardando(true)
          setAviso(null)
          try {
            await onInscribir(categoria, caballo, pagado, montador)
            setAviso(`${formatNombre(caballo.nombre)} quedó inscrito en ${categoria.nombre}.`)
            setCaballo(null)
            setBusqueda('')
            setMontador(null)
            setPagado(false)
          } catch (err) {
            setAviso(err instanceof Error ? err.message : 'No se pudo inscribir.')
          } finally {
            setGuardando(false)
          }
        }}
      >
        {guardando ? 'Inscribiendo…' : 'Inscribir'}
      </button>
      {aviso ? <p className="typo-meta mt-3">{aviso}</p> : null}
    </>
  )
}

/** Inscripción de última hora directo en una categoría, desde el «+» de su tarjeta. */
function InscribirEnCategoria({
  clase,
  categoria,
  equitacion = false,
  catalogoEquitacion = [],
  clases,
  fecha,
  onCerrar,
  onInscribir,
}: {
  clase: ClaseCompetencia
  categoria: CategoriaCatalogo
  equitacion?: boolean
  catalogoEquitacion?: CategoriaCatalogo[]
  clases: ClaseCompetencia[]
  fecha: string
  onCerrar: () => void
  onInscribir: (caballo: CaballoInscribible, pagado: boolean, montador: string | null) => Promise<void>
}) {
  const [busqueda, setBusqueda] = useState('')
  const [resultados, setResultados] = useState<CaballoInscribible[]>([])
  const [caballo, setCaballo] = useState<CaballoInscribible | null>(null)
  const [montador, setMontador] = useState<string | null>(null)
  const [pagado, setPagado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const montadorManual = useRef(false)

  useEffect(() => {
    if (!caballo || equitacion) return
    let vigente = true
    ultimoGrupo(caballo.codigo)
      .then((grupo) => {
        if (vigente && !montadorManual.current && grupo?.montador) setMontador(grupo.montador)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [caballo, equitacion])

  useEffect(() => {
    let vigente = true
    const espera = window.setTimeout(() => {
      buscarCaballos(busqueda)
        .then((filas) => {
          if (vigente) setResultados(filas)
        })
        .catch(() => {
          if (vigente) setResultados([])
        })
    }, 250)
    return () => {
      vigente = false
      window.clearTimeout(espera)
    }
  }, [busqueda])

  const yaInscritos = new Set(clase.inscritos.map((item) => item.caballoCodigo))
  const { meses, sugerencias } = caballo && !equitacion
    ? categoriasDelCaballo(caballo, fecha, [categoria])
    : { meses: null, sugerencias: [] }
  const corresponde =
    equitacion ||
    (esClaseFueraDeConcurso(categoria.nombre)
      ? sugerencias.some((s) => s.categoria.codigo === categoria.codigo)
      : sugerencias.some((s) => s.recomendada))

  return (
    <div className="border-b border-border bg-bg/40 px-4 py-4">
      <p className="typo-name text-sm">Inscribir en {clase.categoria}</p>
      {clase.fase === 'prepista' ? (
        <p className="typo-meta mt-1">La categoría ya está cerrada: el caballo recibe el siguiente número libre y los demás conservan el suyo.</p>
      ) : null}

      {!caballo ? (
        <>
          <label className="mt-3 block max-w-md">
            <span className="typo-label">Buscar por nombre o registro</span>
            <input
              autoFocus
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value)
                setAviso(null)
              }}
              placeholder="Ej.: Bandolero"
              className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
            />
          </label>
          {resultados.length > 0 ? (
            <ul className="mt-2 max-w-md divide-y divide-border overflow-hidden rounded-[10px] border border-border">
              {resultados.map((item) => {
                const inscrito = yaInscritos.has(item.codigo)
                return (
                  <li key={item.codigo}>
                    <button
                      type="button"
                      disabled={inscrito}
                      className="block w-full bg-bg/40 px-4 py-2 text-left hover:bg-surface-elevated disabled:opacity-50"
                      onClick={() => {
                        setCaballo(item)
                        montadorManual.current = false
                        setMontador(null)
                        setPagado(false)
                        setAviso(null)
                      }}
                    >
                      <span className="typo-name text-sm">{formatNombre(item.nombre)}</span>
                      <span className="typo-meta block">
                        {item.codigo} · {item.sexo === 'H' ? 'Hembra' : item.sexo === 'M' ? 'Macho' : 'Sin sexo'}
                        {item.propietario ? ` · ${formatNombre(item.propietario)}` : ''}
                        {inscrito ? ' · ya está en esta categoría' : ''}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : null}
        </>
      ) : (
        <div className="mt-3 space-y-4">
          <div>
            <p className="typo-name text-base">{formatNombre(caballo.nombre)}</p>
            <p className="typo-meta mt-1">
              {caballo.codigo}
              {caballo.modalidad ? ` · ${caballo.modalidad}` : ''}
              {meses != null ? ` · ${meses} meses el día de la competencia` : ''}
            </p>
            {!equitacion && meses == null ? (
              <p className="typo-meta mt-2 text-flag-red">
                Este caballo no tiene fecha de nacimiento en el registro. Complétela antes de inscribirlo.
              </p>
            ) : !corresponde ? (
              <p className="typo-meta mt-2">Está fuera del rango que le pertenece.</p>
            ) : null}
          </div>
          {equitacion || meses != null ? (
            <>
              <div className="max-w-sm">
                <span className="typo-label">{equitacion ? 'Niño o niña' : 'Montador'}</span>
                {equitacion ? (
                  <SelectorJinete
                    valor={montador}
                    fecha={fecha}
                    catalogo={catalogoEquitacion}
                    onElegir={(nombre) => {
                      montadorManual.current = true
                      setMontador(nombre)
                    }}
                  />
                ) : (
                  <SelectorBusqueda
                    busca={MONTADORES}
                    valor={montador ?? ''}
                    etiqueta={montador ? formatNombre(montador) : ''}
                    onElegir={(opcion) => {
                      montadorManual.current = true
                      setMontador(opcion?.valor ?? null)
                    }}
                  />
                )}
              </div>
              <label className="typo-meta flex items-center gap-2">
                <input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />
                Pagó la inscripción
              </label>
            </>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            {equitacion || meses != null ? (
              <button
                type="button"
                disabled={guardando}
                className={`typo-btn rounded-[10px] px-4 py-2 disabled:opacity-60 ${corresponde ? 'bg-gold text-bg' : 'border border-border'}`}
                onClick={async () => {
                  if (equitacion && !montador) {
                    setAviso('Elija al niño o a la niña. Sin esa persona no hay a quién darle los puntos.')
                    return
                  }
                  if (!corresponde && !preguntarFueraDeRango(caballo.nombre, categoria.nombre)) return
                  const otro = montadorRepetido(clases, categoria.codigo, montador)
                  if (equitacion && otro) {
                    setAviso(
                      `${formatNombre(montador)} ya está en ${categoria.nombre} con ${formatNombre(otro.nombre)}.`,
                    )
                    return
                  }
                  if (
                    otro &&
                    !window.confirm(
                      `${formatNombre(montador)} ya monta a ${formatNombre(otro.nombre)} en ${categoria.nombre}. Un montador no puede llevar dos caballos en la misma categoría. ¿Inscribir de todas formas?`,
                    )
                  ) {
                    return
                  }
                  setGuardando(true)
                  setAviso(null)
                  try {
                    await onInscribir(caballo, pagado, montador)
                    setAviso(`${formatNombre(caballo.nombre)} quedó inscrito en ${categoria.nombre}.`)
                    setCaballo(null)
                    setBusqueda('')
                  } catch (err) {
                    setAviso(err instanceof Error ? err.message : 'No se pudo inscribir.')
                  } finally {
                    setGuardando(false)
                  }
                }}
              >
                {guardando ? 'Inscribiendo…' : corresponde ? 'Inscribir aquí' : 'Inscribir de todas formas'}
              </button>
            ) : null}
            <button type="button" className="typo-meta underline" onClick={() => setCaballo(null)}>
              Elegir otro caballo
            </button>
          </div>
        </div>
      )}
      {aviso ? <p className="typo-meta mt-3">{aviso}</p> : null}
      <button type="button" className="typo-meta mt-3 block text-muted underline" onClick={onCerrar}>
        Cerrar
      </button>
    </div>
  )
}

function Accesos({
  detalle,
  jueces,
  onCrear,
  onBorrar,
  onEstilo,
  onReasignar,
}: {
  detalle: DetalleCompetencia
  jueces: JuezCatalogo[]
  onCrear: (acceso: { rol: 'juez' | 'prepista' | 'mesa'; juezPuesto?: number; juezCodigo?: number; nombre?: string }) => Promise<void>
  onBorrar: (codigo: string) => Promise<void>
  onEstilo: (estilo: 'numero' | 'letra') => Promise<void>
  onReasignar: (puesto: number, juez: JuezCatalogo) => Promise<void>
}) {
  const [juezCodigo, setJuezCodigo] = useState('')
  const [cambiando, setCambiando] = useState<number | null>(null)
  const { accesos } = detalle
  const estilo = detalle.competencia.etiquetaJueces
  const tiene = (rol: string) => accesos.some((a) => a.rol === rol)
  const puestoLibre = [1, 2, 3, 4, 5].find((puesto) => !accesos.some((a) => a.rol === 'juez' && a.juezPuesto === puesto))

  return (
    <section>
      <h2 className="typo-section">Códigos de acceso</h2>
      <p className="typo-meta mt-1">
        Cada persona abre el enlace en su celular o tablet, o entra a /pista y escribe el código. No necesita cuenta.
        Los jueces solo ven números, nunca nombres.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="typo-meta">Los jueces se llaman:</span>
        {(['numero', 'letra'] as const).map((opcion) => (
          <button
            key={opcion}
            type="button"
            aria-pressed={estilo === opcion}
            className={[
              'typo-btn rounded-[10px] border px-3 py-1.5',
              estilo === opcion ? 'border-gold bg-gold text-bg' : 'border-border',
            ].join(' ')}
            onClick={() => (estilo === opcion ? undefined : void onEstilo(opcion))}
          >
            {opcion === 'numero' ? '1 · 2 · 3' : 'A · B · C'}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {!tiene('mesa') ? (
          <button type="button" className="typo-btn rounded-[10px] border border-border px-3 py-2" onClick={() => void onCrear({ rol: 'mesa' })}>
            + Mesa técnica
          </button>
        ) : null}
        {!tiene('prepista') ? (
          <button type="button" className="typo-btn rounded-[10px] border border-border px-3 py-2" onClick={() => void onCrear({ rol: 'prepista' })}>
            + Pre-pista
          </button>
        ) : null}
        {puestoLibre ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Juez"
              value={juezCodigo}
              onChange={(e) => setJuezCodigo(e.target.value)}
              className="rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
            >
              <option value="">Elegir juez…</option>
              {jueces.map((juez) => (
                <option key={juez.codigo} value={juez.codigo}>
                  {formatNombre(juez.nombre)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!juezCodigo}
              className="typo-btn rounded-[10px] border border-border px-3 py-2 disabled:opacity-50"
              onClick={() => {
                const juez = jueces.find((j) => String(j.codigo) === juezCodigo)
                if (!juez) return
                void onCrear({ rol: 'juez', juezPuesto: puestoLibre, juezCodigo: juez.codigo, nombre: juez.nombre }).then(() =>
                  setJuezCodigo(''),
                )
              }}
            >
              + Juez {etiquetaJuez(puestoLibre, estilo)}
            </button>
          </div>
        ) : null}
      </div>

      {accesos.filter((a) => a.rol === 'juez').length % 2 === 0 && accesos.some((a) => a.rol === 'juez') ? (
        <p className="typo-meta mt-3 text-flag-red">
          Hay un número par de jueces. Para excusar hace falta la mayoría, así que conviene que sean 3 o 5.
        </p>
      ) : null}

      {accesos.length > 0 ? (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-[12px] border border-border">
          {accesos.map((acceso) => (
            <li key={acceso.codigo} className="flex flex-wrap items-center justify-between gap-3 bg-bg/40 px-4 py-3">
              <div>
                <p className="typo-name text-sm">
                  {etiquetaAcceso(acceso.rol, acceso.juezPuesto, estilo)}
                  {acceso.nombre ? ` · ${formatNombre(acceso.nombre)}` : ''}
                </p>
                <p className="mt-1 font-mono text-lg tracking-[0.2em] text-gold">{acceso.codigo}</p>
                {acceso.rol === 'juez' && acceso.juezPuesto != null && cambiando === acceso.juezPuesto ? (
                  <select
                    aria-label={`Nuevo juez para el puesto ${etiquetaJuez(acceso.juezPuesto, estilo)}`}
                    defaultValue=""
                    className="mt-2 rounded-[10px] border border-border bg-bg px-3 py-2 text-ink"
                    onChange={(e) => {
                      const juez = jueces.find((j) => String(j.codigo) === e.target.value)
                      const puesto = acceso.juezPuesto!
                      if (!juez) return
                      const texto =
                        `¿Poner a ${formatNombre(juez.nombre)} como Juez ${etiquetaJuez(puesto, estilo)}? ` +
                        'Usa el mismo código de acceso; los votos que ya tenga este puesto se quedan.'
                      if (window.confirm(texto)) void onReasignar(puesto, juez).then(() => setCambiando(null))
                    }}
                  >
                    <option value="">Elegir el nuevo juez…</option>
                    {jueces
                      .filter((j) => !accesos.some((a) => a.rol === 'juez' && a.juezPuesto !== acceso.juezPuesto && a.nombre === j.nombre))
                      .map((juez) => (
                        <option key={juez.codigo} value={juez.codigo}>
                          {formatNombre(juez.nombre)}
                        </option>
                      ))}
                  </select>
                ) : null}
              </div>
              <div className="flex items-center gap-3">
                {acceso.rol === 'juez' && acceso.juezPuesto != null ? (
                  <button
                    type="button"
                    className="typo-meta underline"
                    onClick={() => setCambiando(cambiando === acceso.juezPuesto ? null : acceso.juezPuesto)}
                  >
                    {cambiando === acceso.juezPuesto ? 'Cancelar' : 'Cambiar juez'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="typo-meta underline"
                  onClick={() => void navigator.clipboard?.writeText(enlaceAcceso(acceso.codigo))}
                >
                  Copiar enlace
                </button>
                <a
                  href={enlaceWhatsApp(acceso, detalle.competencia.nombre, estilo)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="typo-meta font-medium text-gold underline"
                >
                  Enviar por WhatsApp
                </a>
                <button
                  type="button"
                  className="typo-meta text-muted underline"
                  onClick={() => {
                    const extra = acceso.rol === 'juez' ? ' Se borran también sus votos.' : ''
                    if (window.confirm(`¿Quitar el código de ${etiquetaAcceso(acceso.rol, acceso.juezPuesto, estilo)}?${extra}`)) {
                      void onBorrar(acceso.codigo)
                    }
                  }}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function EditarInscripcion({
  item,
  clase,
  clases,
  fecha,
  catalogo,
  equitacion = false,
  onCancelar,
  onGuardar,
}: {
  item: InscripcionCompetencia
  clase: ClaseCompetencia
  clases: ClaseCompetencia[]
  fecha: string
  catalogo: CategoriaCatalogo[]
  equitacion?: boolean
  onCancelar: () => void
  onGuardar: (cambio: { categoria: CategoriaCatalogo | null; montador: string | null; pagado: boolean }) => Promise<void>
}) {
  const [codigo, setCodigo] = useState(String(clase.eventoCodigo ?? ''))
  const [montador, setMontador] = useState<string | null>(item.montador)
  const [pagado, setPagado] = useState(item.pagado)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  // Antes de la votación se puede cambiar de categoría; después, solo montador y pago.
  const mueve = clase.fase === 'inscripcion' || clase.fase === 'prepista'
  const opciones = useMemo(() => {
    const caballo: CaballoInscribible = {
      codigo: item.caballoCodigo ?? '',
      nombre: item.nombre,
      sexo: item.sexo,
      nacimiento: item.nacimiento,
      modalidad: '',
      padre: null,
      madre: null,
      criador: null,
      propietario: item.propietario,
    }
    // Solo categorías que todavía no están en juzgamiento (o que aún no existen en la competencia).
    const abierta = (codigoEvento: number) => {
      const destino = clases.find((c) => c.eventoCodigo === codigoEvento)
      return !destino || destino.fase === 'inscripcion' || destino.fase === 'prepista'
    }
    const actual = catalogo.find((c) => c.codigo === clase.eventoCodigo)
    const visibles = catalogo.filter((c) => abierta(c.codigo) || c.codigo === actual?.codigo)
    if (equitacion) return { propias: visibles, fuera: [] as CategoriaCatalogo[] }
    const aplicables = new Set(
      categoriasDelCaballo(caballo, fecha, catalogo).sugerencias
        .filter((s) => s.recomendada)
        .map((s) => s.categoria.codigo),
    )
    const enRango = new Set(
      categoriasDelCaballo(caballo, fecha, catalogo).sugerencias.map((s) => s.categoria.codigo),
    )
    return {
      propias: visibles.filter(
        (c) => aplicables.has(c.codigo) || (esClaseFueraDeConcurso(c.nombre) && enRango.has(c.codigo)),
      ),
      fuera: visibles.filter(
        (c) => !aplicables.has(c.codigo) && !(esClaseFueraDeConcurso(c.nombre) && enRango.has(c.codigo)),
      ),
    }
  }, [item, fecha, catalogo, clase.eventoCodigo, clases, equitacion])
  const destino = [...opciones.propias, ...opciones.fuera].find((c) => String(c.codigo) === codigo) ?? null
  const destinoFuera = destino != null && opciones.fuera.some((c) => c.codigo === destino.codigo)
  const cambiaCategoria = destino != null && destino.codigo !== clase.eventoCodigo

  return (
    <div className="space-y-4">
      <p className="typo-name text-sm">Editar a {formatNombre(item.nombre)}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="typo-label">Categoría</span>
          <select
            value={codigo}
            disabled={!mueve}
            onChange={(e) => setCodigo(e.target.value)}
            className="mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2 text-ink disabled:opacity-60"
          >
            {opciones.fuera.length > 0 ? (
              <>
                {opciones.propias.length > 0 ? (
                  <optgroup label="Le corresponden">
                    {opciones.propias.map((c) => (
                      <option key={c.codigo} value={c.codigo}>
                        {c.nombre}
                      </option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="Fuera del rango">
                  {opciones.fuera.map((c) => (
                    <option key={c.codigo} value={c.codigo}>
                      {c.nombre}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              opciones.propias.map((c) => (
                <option key={c.codigo} value={c.codigo}>
                  {c.nombre}
                </option>
              ))
            )}
          </select>
          {!mueve ? (
            <span className="typo-meta mt-1 block">La categoría ya está en juzgamiento; no se puede cambiar.</span>
          ) : cambiaCategoria ? (
            <span className="typo-meta mt-1 block">
              {destinoFuera ? 'Está fuera del rango que le pertenece. ' : ''}
              Queda sin número: después de guardar, pulse «Numerar los nuevos» en su nueva categoría.
            </span>
          ) : null}
        </label>
        <div>
          <span className="typo-label">{equitacion ? 'Niño o niña' : 'Montador'}</span>
          {equitacion ? (
            <SelectorJinete
              valor={montador}
              fecha={fecha}
              catalogo={catalogo}
              onElegir={setMontador}
              onClase={mueve ? (claseEdad) => setCodigo(String(claseEdad.codigo)) : undefined}
            />
          ) : (
            <SelectorBusqueda
              busca={MONTADORES}
              valor={montador ?? ''}
              etiqueta={formatNombre(montador)}
              onElegir={(opcion) => setMontador(opcion?.valor ?? null)}
            />
          )}
        </div>
      </div>
      <label className="typo-meta flex items-center gap-2">
        <input type="checkbox" checked={pagado} onChange={(e) => setPagado(e.target.checked)} />
        Pagó la inscripción
      </label>
      <div className="flex gap-3">
        <button
          type="button"
          disabled={guardando}
          className="typo-btn rounded-[10px] bg-gold px-4 py-2 text-bg disabled:opacity-60"
          onClick={async () => {
            if (equitacion && !montador) {
              setAviso('Elija al niño o a la niña. Sin esa persona no hay a quién darle los puntos.')
              return
            }
            if (!equitacion && cambiaCategoria && destinoFuera && destino && !preguntarFueraDeRango(item.nombre, destino.nombre)) return
            const evento = destino?.codigo ?? clase.eventoCodigo ?? 0
            const otro = montadorRepetido(clases, evento, montador, item.id)
            if (equitacion && otro) {
              setAviso(`${formatNombre(montador)} ya está en esa categoría con ${formatNombre(otro.nombre)}.`)
              return
            }
            setAviso(null)
            if (
              otro &&
              !window.confirm(
                `${formatNombre(montador)} ya monta a ${formatNombre(otro.nombre)} en esa categoría. Un montador no puede llevar dos caballos en la misma categoría. ¿Guardar de todas formas?`,
              )
            ) {
              return
            }
            setGuardando(true)
            await onGuardar({ categoria: cambiaCategoria ? destino : null, montador, pagado })
            setGuardando(false)
          }}
        >
          Guardar cambios
        </button>
        <button type="button" className="typo-meta underline" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
      {aviso ? <p className="typo-meta text-flag-red">{aviso}</p> : null}
    </div>
  )
}
