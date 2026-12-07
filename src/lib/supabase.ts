import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { AstroCookies } from 'astro';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from 'astro:env/server';

// Acepta los nombres propios o los de la integración de Supabase en Vercel.
export const URL_SUPABASE = PUBLIC_SUPABASE_URL || SUPABASE_URL;
const CLAVE = PUBLIC_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY;
export const configurado = Boolean(URL_SUPABASE && CLAVE);

// Cliente por petición, con la sesión en cookies (patrón de @supabase/ssr para Astro).
export function crearCliente(request: Request, cookies: AstroCookies, headers: Headers) {
  if (!configurado) return null;
  return createServerClient(URL_SUPABASE!, CLAVE!, {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get('Cookie') ?? '').map(({ name, value }) => ({ name, value: value ?? '' }));
      },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesToSet.forEach(({ name, value, options }) => cookies.set(name, value, options));
        // Evita que un CDN guarde una respuesta con la sesión de otra persona.
        Object.entries(cacheHeaders ?? {}).forEach(([k, v]) => headers.set(k, String(v)));
      },
    },
  });
}
