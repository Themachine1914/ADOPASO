import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useNavigate } from 'react-router-dom'
import { AuthContext, type AuthState, type Perfil } from './auth-context'
import { errorDeEnlace, llegoDeRecuperacion, supabase, supabaseConfigurado } from './supabase'

export const RUTA_NUEVA_CLAVE = '/admin/nueva-clave'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [cargandoSesion, setCargandoSesion] = useState(supabaseConfigurado)
  const [cargandoPerfil, setCargandoPerfil] = useState(false)
  const navigate = useNavigate()

  // Si Supabase devolvió el enlace de recuperación a otra página (p. ej. la portada,
  // cuando la dirección no está en «Redirect URLs»), se lleva a la persona a poner su clave nueva.
  useEffect(() => {
    if ((llegoDeRecuperacion || errorDeEnlace) && window.location.pathname !== RUTA_NUEVA_CLAVE) {
      navigate(RUTA_NUEVA_CLAVE, { replace: true })
    }
  }, [navigate])

  useEffect(() => {
    if (!supabaseConfigurado) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCargandoSesion(false)
    })
    // Dentro del callback solo se guarda la sesión: llamar a la API aquí puede bloquear supabase-js.
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSession(nueva)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null
  useEffect(() => {
    if (!userId) {
      setPerfil(null)
      setCargandoPerfil(false)
      return
    }
    let vigente = true
    setCargandoPerfil(true)
    supabase
      .from('perfiles')
      .select('id, email, nombre, rol, activo')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!vigente) return
        setPerfil((data as Perfil | null) ?? null)
        setCargandoPerfil(false)
      })
    return () => {
      vigente = false
    }
  }, [userId])

  const valor = useMemo<AuthState>(
    () => ({
      cargando: cargandoSesion || cargandoPerfil,
      session,
      perfil,
      iniciarSesion: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (!error) return null
        return error.message === 'Invalid login credentials'
          ? 'Correo o contraseña incorrectos.'
          : 'No se pudo iniciar sesión. Intente de nuevo.'
      },
      enviarRecuperacion: async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}${RUTA_NUEVA_CLAVE}`,
        })
        if (!error) return null
        if (error.status === 429 || /rate limit/i.test(error.message)) {
          return 'Se enviaron demasiados correos en poco tiempo. Espere unos minutos e intente de nuevo.'
        }
        return 'No se pudo enviar el correo. Intente más tarde o avise al administrador.'
      },
      cambiarClave: async (password) => {
        const { error } = await supabase.auth.updateUser({ password })
        if (!error) return null
        if (error.code === 'same_password') return 'La contraseña nueva debe ser distinta de la anterior.'
        if (error.code === 'weak_password') return 'La contraseña es muy débil. Use una más larga, con letras y números.'
        if (error.code === 'session_not_found' || error.status === 401 || error.status === 403) {
          return 'El enlace ya no es válido. Pida un correo nuevo desde la pantalla de entrada.'
        }
        return 'No se pudo guardar la contraseña. Intente de nuevo.'
      },
      cerrarSesion: async () => {
        await supabase.auth.signOut()
      },
    }),
    [cargandoSesion, cargandoPerfil, session, perfil],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
