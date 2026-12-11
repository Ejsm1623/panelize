// Cliente con la clave secreta de Supabase. Solo en el servidor, solo para:
// el alta de clientes (crear usuario, sitio y miembro) y leer sitios_privado.
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY, PZ_ADMINS } from 'astro:env/server';
import { URL_SUPABASE } from './supabase';
import { demoActivo, clienteDemo } from './demo';

const CLAVE = SUPABASE_SECRET_KEY || SUPABASE_SERVICE_ROLE_KEY;
export const adminConfigurado = Boolean(URL_SUPABASE && CLAVE) || demoActivo();

export function clienteAdmin() {
  if (demoActivo()) return clienteDemo();
  if (!adminConfigurado) return null;
  return createClient(URL_SUPABASE!, CLAVE!, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}

/** ¿Esta sesión es de Digitize (puede dar de alta clientes)?
 *  Decide app_metadata.pz_admin, que solo se escribe con la clave secreta
 *  (scripts/cuentas.mjs lo sincroniza con PZ_ADMINS en cada build de producción).
 *  El correo solo no basta: la persona puede cambiarlo desde su sesión. */
export function esAdmin(claims?: { email?: unknown; app_metadata?: { pz_admin?: unknown } } | null) {
  if (demoActivo()) return !!claims;
  const correo = typeof claims?.email === 'string' ? claims.email.toLowerCase() : '';
  return claims?.app_metadata?.pz_admin === true && !!correo &&
    (PZ_ADMINS ?? '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean).includes(correo);
}
