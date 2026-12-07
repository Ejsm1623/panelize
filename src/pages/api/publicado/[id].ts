import type { APIRoute } from 'astro';

// Lo último publicado de un sitio. Lo lee el build del sitio del cliente (sin
// sesión) para escribir el contenido en su HTML. Ya es contenido público.
export const GET: APIRoute = async ({ params, locals }) => {
  const id = params.id ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id) || !locals.supabase) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  const { data, error } = await locals.supabase.rpc('publicado', { sitio: id });
  if (error) { console.error('[publicado]', error.code, error.message); return new Response('{"error":"no disponible"}', { status: 503, headers: { 'Content-Type': 'application/json' } }); }
  return new Response(JSON.stringify({ contenido: data ?? {} }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
