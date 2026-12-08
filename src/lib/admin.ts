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

/** ¿Este correo es de Digitize (puede dar de alta clientes)? */
export const esAdmin = (correo?: string) => demoActivo() ? !!correo :
  !!correo && (PZ_ADMINS ?? '').split(',').map((c) => c.trim().toLowerCase()).filter(Boolean).includes(correo.toLowerCase());
