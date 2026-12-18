import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { FranjaAdmin } from './AdminLayout'
import { useAuth } from '../../lib/auth-context'
import { supabaseConfigurado } from '../../lib/supabase'

export function AdminLogin() {
  const { session, cargando, iniciarSesion, enviarRecuperacion } = useAuth()
  const [modo, setModo] = useState<'entrar' | 'recuperar'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [correoEnviado, setCorreoEnviado] = useState(false)

  if (session && !cargando) return <Navigate to="/admin" replace />

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    setError(await iniciarSesion(email.trim(), password))
    setEnviando(false)
  }

  async function pedirCorreo(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setError(null)
    const fallo = await enviarRecuperacion(email.trim())
    setEnviando(false)
    if (fallo) setError(fallo)
    else setCorreoEnviado(true)
  }

  function cambiarModo(nuevo: 'entrar' | 'recuperar') {
    setModo(nuevo)
    setError(null)
    setCorreoEnviado(false)
  }

  const claseCampo =
    'typo-body mt-1.5 w-full rounded-[12px] border border-border bg-surface px-4 py-3 text-ink focus:border-gold/50 focus:outline-none'
  const claseBoton =
    'typo-btn w-full rounded-[12px] bg-gold px-4 py-3 text-bg transition-opacity hover:opacity-90 disabled:opacity-50'

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <FranjaAdmin />
      <div className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <img src="/logo-adopaso.png" alt="ADOPASO" className="mx-auto mb-6 h-16 w-auto rounded-[12px]" />
        <p className="typo-eyebrow text-center">Administración</p>
        <h1 className="typo-section mt-2 text-center">
          {modo === 'entrar' ? 'Iniciar sesión' : 'Recuperar contraseña'}
        </h1>

        {!supabaseConfigurado ? (
          <p className="typo-meta mt-6 rounded-[12px] border border-flag-red/50 bg-flag-red/10 p-4">
            Falta configurar la conexión con Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).
          </p>
        ) : null}

        {modo === 'entrar' ? (
          <form onSubmit={enviar} className="mt-8 space-y-4">
            <label className="block">
              <span className="typo-label">Correo</span>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={claseCampo}
              />
            </label>
            <label className="block">
              <span className="typo-label">Contraseña</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={claseCampo}
              />
            </label>
            {error ? (
              <p role="alert" className="typo-meta text-flag-red">
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={enviando || !supabaseConfigurado} className={claseBoton}>
              {enviando ? 'Entrando…' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={() => cambiarModo('recuperar')}
              className="typo-meta block w-full text-center text-gold hover:underline"
            >
              ¿Olvidó su contraseña?
            </button>
          </form>
        ) : correoEnviado ? (
          <div className="mt-8 space-y-4">
            <p role="status" className="typo-body rounded-[12px] border border-gold/40 bg-gold/10 p-4">
              Si <strong>{email.trim()}</strong> tiene una cuenta, en unos minutos le llegará un correo con un enlace
              para poner una contraseña nueva. Revise también la carpeta de spam.
            </p>
            <button type="button" onClick={() => cambiarModo('entrar')} className={claseBoton}>
              Volver a iniciar sesión
            </button>
          </div>
        ) : (
          <form onSubmit={pedirCorreo} className="mt-8 space-y-4">
            <p className="typo-meta">
              Escriba el correo con el que entra. Le enviaremos un enlace para poner una contraseña nueva.
            </p>
            <label className="block">
              <span className="typo-label">Correo</span>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={claseCampo}
              />
            </label>
            {error ? (
              <p role="alert" className="typo-meta text-flag-red">
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={enviando || !supabaseConfigurado} className={claseBoton}>
              {enviando ? 'Enviando…' : 'Enviar enlace'}
            </button>
            <button
              type="button"
              onClick={() => cambiarModo('entrar')}
              className="typo-meta block w-full text-center text-gold hover:underline"
            >
              Volver a iniciar sesión
            </button>
          </form>
        )}
        <p className="typo-caption mt-6 text-center">
          El acceso lo crea un administrador. No hay registro abierto.
        </p>
      </div>
      </div>
    </div>
  )
}
