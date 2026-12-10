// Cliente de Supabase para autenticación (única parte que toca import.meta.env y el navegador).
// Solo usa la clave pública (anon/publishable): la seguridad real la dan RLS y las funciones de la base.
// La sesión vive en sessionStorage: al cerrar la pestaña hay que volver a ingresar (equipos compartidos).
import { createClient } from '@supabase/supabase-js'
import { leerConfig } from './config'

export const config = leerConfig(import.meta.env)

export const cliente = config.ok
  ? createClient(config.url, config.clave, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: window.sessionStorage },
    })
  : null
