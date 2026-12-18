import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '../../components/Skeleton'
import { useAuth } from '../../lib/auth-context'
import { errorDeEnlace } from '../../lib/supabase'
import { FranjaAdmin } from './AdminLayout'

const MINIMO = 8

/** Página a la que lleva el correo «Restablecer contraseña». También sirve para cambiarla con la sesión abierta. */
export function AdminNuevaClave() {
  const { cargando, session, cambiarClave } = useAuth()
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < MINIMO) {
      setError(`La contraseña debe tener al menos ${MINIMO} caracteres.`)
      return
    }
    if (password !== repetir) {
      setError('Las dos contraseñas no coinciden.')
      return
    }
    setEnviando(true)
    const fallo = await cambiarClave(password)
    setEnviando(false)
    if (fallo) setError(fallo)
    else setListo(true)
  }

  const claseCampo =
    'typo-body mt-1.5 w-full rounded-[12px] border border-border bg-surface px-4 py-3 text-ink focus:border-gold/50 focus:outline-none'
  const claseBoton =
    'typo-btn block w-full rounded-[12px] bg-gold px-4 py-3 text-center text-bg transition-opacity hover:opacity-90 disabled:opacity-50'

  let contenido
  if (cargando) {
    contenido = (
      <div className="mt-8 space-y-4" role="status" aria-label="Cargando">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  } else if (listo) {
    contenido = (
      <div className="mt-8 space-y-4">
        <p role="status" className="typo-body rounded-[12px] border border-gold/40 bg-gold/10 p-4">
          Listo. Su contraseña nueva quedó guardada. Úsela la próxima vez que entre.
        </p>
        <Link to="/admin" className={claseBoton}>
          Ir a la administración
        </Link>
      </div>
    )
  } else if (!session) {
    contenido = (
      <div className="mt-8 space-y-4">
        <p role="alert" className="typo-body rounded-[12px] border border-flag-red/50 bg-flag-red/10 p-4">
          {errorDeEnlace
            ? 'Este enlace ya venció o ya se usó. Pida un correo nuevo y abra el enlace más reciente.'
            : 'Para poner una contraseña nueva, abra el enlace que le llegó por correo.'}
        </p>
        <Link to="/admin/login" className={claseBoton}>
          Pedir un correo nuevo
        </Link>
      </div>
    )
  } else {
    contenido = (
      <form onSubmit={guardar} className="mt-8 space-y-4">
        <p className="typo-meta">
          Cuenta: <strong>{session.user.email}</strong>
        </p>
        <label className="block">
          <span className="typo-label">Contraseña nueva</span>
          <input
            type="password"
            required
            autoComplete="new-password"
            minLength={MINIMO}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={claseCampo}
          />
        </label>
        <label className="block">
          <span className="typo-label">Repita la contraseña nueva</span>
          <input
            type="password"
            required
            autoComplete="new-password"
            minLength={MINIMO}
            value={repetir}
            onChange={(e) => setRepetir(e.target.value)}
            className={claseCampo}
          />
        </label>
        <p className="typo-caption">Al menos {MINIMO} caracteres.</p>
        {error ? (
          <p role="alert" className="typo-meta text-flag-red">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={enviando} className={claseBoton}>
          {enviando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <FranjaAdmin />
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <img src="/logo-adopaso.png" alt="ADOPASO" className="mx-auto mb-6 h-16 w-auto rounded-[12px]" />
          <p className="typo-eyebrow text-center">Administración</p>
          <h1 className="typo-section mt-2 text-center">Contraseña nueva</h1>
          {contenido}
        </div>
      </div>
    </div>
  )
}
