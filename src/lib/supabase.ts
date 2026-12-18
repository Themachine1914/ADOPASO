import { createClient } from '@supabase/supabase-js'

// Se lee antes de crear el cliente, porque supabase-js borra el fragmento (#...) al procesarlo.
const fragmento = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
const datosFragmento = new URLSearchParams(fragmento)

/** true cuando la página se abrió desde el enlace del correo «Restablecer contraseña». */
export const llegoDeRecuperacion = datosFragmento.get('type') === 'recovery'

/** Código de error que Supabase pone en el enlace cuando venció o ya se usó (p. ej. otp_expired). */
export const errorDeEnlace = datosFragmento.get('error_code')

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** false cuando faltan las variables de entorno: el módulo admin lo avisa en pantalla. */
export const supabaseConfigurado = Boolean(url && key)

// Valores de relleno para que la app pública siga funcionando sin configuración.
export const supabase = createClient(url || 'http://localhost', key || 'sin-configurar')
