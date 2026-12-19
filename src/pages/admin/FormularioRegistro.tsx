import { useEffect, useState, type FormEvent } from 'react'
import { categoriaPorSlug, type CampoForm, type Categoria } from '../../admin/categorias'
import {
  buscarNombre,
  caballoConDato,
  cargarOpciones,
  guardarReferencia,
  guardarRegistro,
  leerRegistro,
  nombreCategoriaCaballo,
  siguienteCodigo,
  validar,
  valoresIniciales,
  type OpcionBusqueda,
  type Valores,
} from '../../lib/registro'
import { SelectorBusqueda } from './SelectorBusqueda'

type Fila = Record<string, unknown>
type Opcion = { valor: string; etiqueta: string }

const CAMPO =
  'typo-body mt-1 w-full rounded-[10px] border border-border bg-bg px-3 py-2.5 text-ink transition-colors focus:border-gold/50 focus:outline-none disabled:opacity-60'

interface Alta {
  campo: string
  categoria: Categoria
  fijos?: Valores
  padresOpcionales?: boolean
  titulo: string
}

interface Referencia {
  campo: string
  sexo: 'M' | 'H'
  nombre: string
  titulo: string
}

interface Props {
  categoria: Categoria
  /** null = registro nuevo */
  fila: Fila | null
  onCerrar: () => void
  onGuardado: (clave: string) => void
  /** Valores que no se pueden cambiar (el sexo al crear un padre o una madre). */
  fijos?: Valores
  /** Un padre o una madre creados desde el caballo pueden guardarse sin los suyos. */
  padresOpcionales?: boolean
  /** Formularios abiertos encima de otro. */
  nivel?: number
  tituloForzado?: string
}

export function FormularioRegistro({
  categoria,
  fila,
  onCerrar,
  onGuardado,
  fijos,
  padresOpcionales = false,
  nivel = 0,
  tituloForzado,
}: Props) {
  const campos = categoria.formulario ?? []
  const creando = fila === null
  const [valores, setValores] = useState<Valores>(() => ({ ...valoresIniciales(campos, fila), ...fijos }))
  const [opciones, setOpciones] = useState<Record<string, Opcion[]>>({})
  const [avisos, setAvisos] = useState<Record<string, string>>({})
  const [repetidos, setRepetidos] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [alta, setAlta] = useState<Alta | null>(null)
  const [referencia, setReferencia] = useState<Referencia | null>(null)
  const [errorReferencia, setErrorReferencia] = useState<string | null>(null)
  const [guardandoReferencia, setGuardandoReferencia] = useState(false)
  /** Nombre escrito en el buscador de padre o madre sin elegirlo de la lista. */
  const [escritos, setEscritos] = useState<Record<string, string>>({})
  /** Ya se avisó que falta padre o madre; el siguiente Registrar guarda sin ellos. */
  const [avisoSinPadres, setAvisoSinPadres] = useState(false)

  useEffect(() => {
    let vigente = true
    if (creando && categoria.codigoNuevo) {
      siguienteCodigo(categoria)
        .then((codigo) => {
          if (vigente) setValores((v) => (v.codigo ? v : { ...v, codigo }))
        })
        .catch(() => undefined)
    }
    for (const campo of categoria.formulario ?? []) {
      if (!campo.opcionesDe) continue
      cargarOpciones(campo.opcionesDe)
        .then((lista) => {
          if (vigente) setOpciones((o) => ({ ...o, [campo.clave]: lista }))
        })
        .catch(() => undefined)
    }
    return () => {
      vigente = false
    }
  }, [categoria, creando])

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || guardando || guardandoReferencia || alta || document.querySelector('[data-buscador-abierto]')) {
        return
      }
      if (referencia) {
        setReferencia(null)
        return
      }
      onCerrar()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar, guardando, guardandoReferencia, alta, referencia])

  function cambiar(clave: string, valor: string) {
    setValores((v) => ({ ...v, [clave]: valor }))
    setError(null)
    if (clave === 'adn' || clave === 'microchip') {
      setRepetidos((r) => ({ ...r, [clave]: '' }))
    }
  }

  async function revisarDato(campo: 'adn' | 'microchip', valor: string): Promise<string> {
    const texto = valor.trim()
    if (!texto) {
      setRepetidos((r) => ({ ...r, [campo]: '' }))
      return ''
    }
    try {
      const otro = await caballoConDato(campo, texto, valores.codigo)
      const mensaje = otro
        ? campo === 'adn'
          ? `Este ADN ya está registrado en ${otro}.`
          : `Este microchip ya está registrado en ${otro}.`
        : ''
      setRepetidos((r) => ({ ...r, [campo]: mensaje }))
      return mensaje
    } catch {
      const mensaje = 'No se pudo comprobar si ya está registrado.'
      setRepetidos((r) => ({ ...r, [campo]: mensaje }))
      return mensaje
    }
  }

  function elegirLista(campo: CampoForm, opcion: OpcionBusqueda | null) {
    const copia = campo.buscaLista?.copiaEn
    setValores((v) => ({
      ...v,
      [campo.clave]: opcion?.valor ?? '',
      ...(copia ? { [copia]: opcion?.etiqueta ?? '' } : {}),
    }))
    setError(null)
  }

  function pedirReferencia(campo: CampoForm, nombreEscrito: string) {
    const crear = campo.buscaLista?.crear
    if (!crear?.soloNombre || !crear.sexo) return
    setErrorReferencia(null)
    setReferencia({
      campo: campo.clave,
      sexo: crear.sexo,
      nombre: nombreEscrito,
      titulo: crear.sexo === 'H' ? 'Nueva madre, solo con nombre' : 'Nuevo padre, solo con nombre',
    })
  }

  async function confirmarReferencia(event: FormEvent) {
    event.preventDefault()
    if (!referencia) return
    const nombre = referencia.nombre.trim()
    if (!nombre) {
      setErrorReferencia('Falta el nombre.')
      return
    }
    const campo = campos.find((item) => item.clave === referencia.campo)
    if (!campo) return
    setErrorReferencia(null)
    setGuardandoReferencia(true)
    try {
      const creado = await guardarReferencia(nombre, referencia.sexo)
      elegirLista(campo, { valor: creado.codigo, etiqueta: creado.nombre, extra: 'Información incompleta' })
      setReferencia(null)
    } catch (err) {
      setErrorReferencia(err instanceof Error ? err.message : 'No se pudo guardar la referencia.')
    } finally {
      setGuardandoReferencia(false)
    }
  }

  function pedirAlta(campo: CampoForm) {
    const crear = campo.buscaLista?.crear
    if (!crear) return
    const destino = categoriaPorSlug(crear.slug)
    if (!destino) return
    setAlta({
      campo: campo.clave,
      categoria: destino,
      fijos: crear.sexo ? { sexo: crear.sexo } : undefined,
      padresOpcionales: crear.padresOpcionales,
      titulo: crear.titulo,
    })
  }

  async function aplicarAlta(clave: string) {
    const pendiente = alta
    if (!pendiente) return
    const campo = campos.find((item) => item.clave === pendiente.campo)
    const busca = campo?.buscaLista
    if (!campo || !busca) {
      setAlta(null)
      return
    }
    try {
      const creado = await leerRegistro(pendiente.categoria.tabla, pendiente.categoria.pk, clave, [
        busca.valor,
        busca.etiqueta,
      ])
      const valor = creado?.[busca.valor] || (pendiente.categoria.pk === busca.valor ? clave : '')
      elegirLista(campo, valor ? { valor, etiqueta: creado?.[busca.etiqueta] ?? '', extra: null } : null)
    } catch {
      setError('Se creó el registro, pero no se pudo seleccionarlo. Búsquelo en la lista.')
    }
    setAlta(null)
  }

  async function completarNombre(campo: CampoForm) {
    const busca = campo.buscaNombre
    if (!busca) return
    const codigo = valores[campo.clave] ?? ''
    if (!codigo.trim()) {
      setAvisos((a) => ({ ...a, [campo.clave]: '' }))
      return
    }
    try {
      const nombre = await buscarNombre(busca, codigo)
      if (nombre) {
        setValores((v) => ({ ...v, [busca.campo]: nombre }))
        setAvisos((a) => ({ ...a, [campo.clave]: `Encontrado: ${nombre}` }))
      } else {
        setAvisos((a) => ({ ...a, [campo.clave]: 'No está en el registro. Escriba el nombre a mano.' }))
      }
    } catch {
      setAvisos((a) => ({ ...a, [campo.clave]: 'No se pudo buscar ese código.' }))
    }
  }

  async function enviar(event: FormEvent) {
    event.preventDefault()
    let datos = valores
    let sinPadres = padresOpcionales
    if (categoria.tabla === 'caballos') {
      const [adn, microchip] = await Promise.all([
        revisarDato('adn', datos.adn ?? ''),
        revisarDato('microchip', datos.microchip ?? ''),
      ])
      if (adn || microchip) return
    }
    if (categoria.tabla === 'caballos' && creando && !padresOpcionales) {
      // Si el padre o la madre no aparecen en la lista, no se bloquea el registro:
      // con un nombre escrito se agrega solo con nombre; sin nombre, se avisa y se deja seguir.
      const faltan = campos.filter(
        (c) =>
          (c.clave === 'padre_codigo' || c.clave === 'madre_codigo') && c.requerido && !(datos[c.clave] ?? '').trim(),
      )
      const sinNombre: string[] = []
      for (const campo of faltan) {
        const nombre = (escritos[campo.clave] ?? '').trim()
        const sexo = campo.buscaLista?.crear?.sexo
        if (nombre && sexo) {
          const otros = validar(campos, datos, creando, { padresOpcionales: true })
          if (otros) {
            setError(otros)
            return
          }
          try {
            setGuardando(true)
            const creado = await guardarReferencia(nombre, sexo)
            const copia = campo.buscaLista?.copiaEn
            datos = { ...datos, [campo.clave]: creado.codigo, ...(copia ? { [copia]: creado.nombre } : {}) }
            setValores(datos)
            setEscritos((e) => ({ ...e, [campo.clave]: '' }))
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo agregar el nombre.')
            setGuardando(false)
            return
          }
          setGuardando(false)
        } else {
          sinNombre.push(campo.clave === 'padre_codigo' ? 'el padre' : 'la madre')
        }
      }
      if (sinNombre.length > 0) {
        if (!avisoSinPadres) {
          setAvisoSinPadres(true)
          setError(
            `No eligió ${sinNombre.join(' ni ')}. Si no aparece, escriba su nombre en el buscador y se agregará solo con nombre. Si no lo sabe, toque Registrar otra vez y el caballo quedará sin ${sinNombre.join(' ni ')}, pendiente de completar.`,
          )
          return
        }
      }
      sinPadres = true
    }
    const problema = validar(campos, datos, creando, { padresOpcionales: sinPadres })
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    setError(null)
    try {
      const clave = await guardarRegistro(categoria, datos, fila)
      onGuardado(clave)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.')
      setGuardando(false)
    }
  }

  const titulo =
    tituloForzado ?? `${creando ? (categoria.femenino ? 'Nueva' : 'Nuevo') : 'Editar'} ${categoria.singular ?? 'registro'}`

  return (
    <>
      <div
        className="fixed inset-0 flex justify-end bg-black/60"
        style={{ zIndex: 50 + nivel * 10 }}
        onClick={() => (guardando || guardandoReferencia || alta || referencia ? undefined : onCerrar())}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
      >
        <form
          onSubmit={enviar}
          onClick={(e) => e.stopPropagation()}
          className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface"
          noValidate
        >
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <h2 className="typo-name-lg first-letter:uppercase">{titulo}</h2>
            <button
              type="button"
              onClick={onCerrar}
              disabled={guardando}
              className="typo-btn rounded-[10px] border border-border px-3 py-1.5 text-muted hover:text-ink"
            >
              Cancelar
            </button>
          </div>

          <div className="grid flex-1 content-start gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
            {padresOpcionales ? (
              <p className="typo-caption sm:col-span-2">
                Este caballo puede registrarse sin padre ni madre. Si los tiene, búsquelos o agréguelos.
              </p>
            ) : null}
            {campos.map((campo) => {
              if (campo.oculto) return null
              const id = `campo-${campo.clave}-${nivel}`
              const bloqueado = (campo.soloNuevo && !creando) || fijos?.[campo.clave] !== undefined
              const esPadre = campo.clave === 'padre_codigo' || campo.clave === 'madre_codigo'
              const obligatorio = campo.requerido && creando && !(padresOpcionales && esPadre)
              const listaBase = campo.opciones ?? opciones[campo.clave] ?? []
              const valorActual = fijos?.[campo.clave] ?? valores[campo.clave] ?? ''
              const lista =
                campo.tipo === 'opciones' && valorActual && !listaBase.some((o) => o.valor === valorActual)
                  ? [
                      {
                        valor: valorActual,
                        etiqueta:
                          campo.clave === 'categoria' ? nombreCategoriaCaballo(valorActual) : valorActual,
                      },
                      ...listaBase,
                    ]
                  : listaBase
              const pista =
                campo.buscaLista?.copiaEn && !(valores[campo.clave] ?? '').trim()
                  ? (valores[campo.buscaLista.copiaEn] ?? '').trim()
                  : ''
              const ayuda = bloqueado && fijos?.[campo.clave]
                ? campo.clave === 'sexo'
                  ? fijos.sexo === 'H'
                    ? 'Queda registrada como hembra.'
                    : 'Queda registrado como macho.'
                  : 'Este dato queda fijo.'
                : padresOpcionales && esPadre
                  ? 'Opcional aquí. Puede buscarlo o dejarlo vacío.'
                  : bloqueado
                    ? 'Es la clave del registro: no se puede cambiar.'
                    : campo.ayuda
              return (
                <div key={campo.clave} className={campo.completo || campo.tipo === 'area' ? 'sm:col-span-2' : ''}>
                  <label htmlFor={id} className="typo-label">
                    {campo.etiqueta}
                    {obligatorio ? <span className="text-gold"> *</span> : null}
                  </label>
                  {campo.buscaLista ? (
                    <SelectorBusqueda
                      id={id}
                      busca={campo.buscaLista}
                      valor={valores[campo.clave] ?? ''}
                      etiqueta={campo.buscaLista.copiaEn ? (valores[campo.buscaLista.copiaEn] ?? '') : ''}
                      excluir={
                        campo.buscaLista.tabla === 'caballos' && valores.codigo ? valores.codigo : undefined
                      }
                      disabled={guardando}
                      onElegir={(opcion) => elegirLista(campo, opcion)}
                      onCrear={campo.buscaLista.crear ? () => pedirAlta(campo) : undefined}
                      onCrearSoloNombre={
                        campo.buscaLista.crear?.soloNombre ? (nombre) => pedirReferencia(campo, nombre) : undefined
                      }
                      onEscribir={
                        esPadre
                          ? (texto) => {
                              setEscritos((e) => ({ ...e, [campo.clave]: texto }))
                              setAvisoSinPadres(false)
                            }
                          : undefined
                      }
                    />
                  ) : campo.tipo === 'area' ? (
                    <textarea
                      id={id}
                      rows={3}
                      value={valores[campo.clave] ?? ''}
                      onChange={(e) => cambiar(campo.clave, e.target.value)}
                      className={CAMPO}
                    />
                  ) : campo.tipo === 'opciones' ? (
                    <select
                      id={id}
                      value={fijos?.[campo.clave] ?? valores[campo.clave] ?? ''}
                      disabled={bloqueado}
                      onChange={(e) => cambiar(campo.clave, e.target.value)}
                      className={CAMPO}
                    >
                      <option value="">—</option>
                      {lista.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.etiqueta}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      type={campo.tipo === 'fecha' ? 'date' : 'text'}
                      inputMode={campo.tipo === 'numero' ? 'numeric' : undefined}
                      list={campo.sugerencias ? `${id}-lista` : undefined}
                      value={valores[campo.clave] ?? ''}
                      disabled={bloqueado}
                      onChange={(e) => cambiar(campo.clave, e.target.value)}
                      onBlur={(e) => {
                        if (campo.clave === 'adn' || campo.clave === 'microchip') {
                          void revisarDato(campo.clave, e.currentTarget.value)
                        }
                        void completarNombre(campo)
                      }}
                      className={CAMPO}
                    />
                  )}
                  {campo.sugerencias ? (
                    <datalist id={`${id}-lista`}>
                      {campo.sugerencias.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  ) : null}
                  {esPadre && !(valores[campo.clave] ?? '').trim() && (escritos[campo.clave] ?? '').trim() ? (
                    <span className="typo-caption mt-1 block text-gold">
                      «{(escritos[campo.clave] ?? '').trim().toUpperCase()}» no está en la lista. Al registrar se agrega solo con
                      nombre, como información incompleta.
                    </span>
                  ) : repetidos[campo.clave] ? (
                    <span className="typo-caption mt-1 block text-flag-red">{repetidos[campo.clave]}</span>
                  ) : avisos[campo.clave] ? (
                    <span className="typo-caption mt-1 block text-gold">{avisos[campo.clave]}</span>
                  ) : pista ? (
                    <span className="typo-caption mt-1 block">En el libro figura «{pista}» sin código. Elija el registro.</span>
                  ) : ayuda ? (
                    <span className="typo-caption mt-1 block">{ayuda}</span>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="border-t border-border px-6 py-4">
            {error ? (
              <p role="alert" className="typo-meta mb-3 rounded-[10px] border border-flag-red/50 bg-flag-red/10 px-3 py-2">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={guardando}
              className="typo-btn w-full rounded-[12px] bg-gold px-4 py-3 text-bg transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {guardando ? 'Guardando…' : creando ? 'Registrar' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
      {referencia ? (
        <div
          className="fixed inset-0 flex items-center justify-center bg-black/70 p-4"
          style={{ zIndex: 60 + nivel * 10 }}
          role="dialog"
          aria-modal="true"
          aria-label={referencia.titulo}
        >
          <form
            onSubmit={confirmarReferencia}
            className="w-full max-w-md rounded-[16px] border border-border bg-surface p-6"
          >
            <h2 className="typo-name-lg">{referencia.titulo}</h2>
            <p className="typo-caption mt-2">
              Se guarda solo el nombre, con un código REF-. La ficha queda como información incompleta: entra al
              árbol genealógico y no sale en el directorio público. El sexo queda{' '}
              {referencia.sexo === 'H' ? 'hembra' : 'macho'}.
            </p>
            <label htmlFor={`referencia-nombre-${nivel}`} className="typo-label mt-4 block">
              Nombre <span className="text-gold">*</span>
            </label>
            <input
              id={`referencia-nombre-${nivel}`}
              value={referencia.nombre}
              autoFocus
              disabled={guardandoReferencia}
              onChange={(e) => setReferencia({ ...referencia, nombre: e.target.value })}
              className={CAMPO}
            />
            {errorReferencia ? (
              <p role="alert" className="typo-meta mt-3 rounded-[10px] border border-flag-red/50 bg-flag-red/10 px-3 py-2">
                {errorReferencia}
              </p>
            ) : null}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={guardandoReferencia}
                onClick={() => setReferencia(null)}
                className="typo-btn flex-1 rounded-[12px] border border-border px-4 py-3 text-muted hover:text-ink disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoReferencia}
                className="typo-btn flex-1 rounded-[12px] bg-gold px-4 py-3 text-bg transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {guardandoReferencia ? 'Guardando…' : 'Registrar referencia'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
      {alta ? (
        <FormularioRegistro
          categoria={alta.categoria}
          fila={null}
          fijos={alta.fijos}
          padresOpcionales={alta.padresOpcionales}
          nivel={nivel + 1}
          tituloForzado={alta.titulo}
          onCerrar={() => setAlta(null)}
          onGuardado={(clave) => {
            void aplicarAlta(clave)
          }}
        />
      ) : null}
    </>
  )
}
