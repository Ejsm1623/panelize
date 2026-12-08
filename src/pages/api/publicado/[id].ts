import type { APIRoute } from 'astro';

// Lo último publicado de un sitio, por id o por dominio (?dominio=https://…).
// Lo lee el build del sitio del cliente (sin sesión). Ya es contenido público.
const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

export const GET: APIRoute = async ({ params, url, locals }) => {
  const id = params.id ?? '';
  const dominio = url.searchParams.get('dominio');
  if (!locals.supabase) return respuesta({}, 404);
  let consulta;
  if (id === 'dominio' && dominio && /^https:\/\/[^/]+\/?$/.test(dominio)) consulta = locals.supabase.rpc('publicado_por_dominio', { dominio });
  else if (/^[0-9a-f-]{36}$/.test(id)) consulta = locals.supabase.rpc('publicado', { sitio: id });
  else return respuesta({}, 404);
  const { data, error } = await consulta;
  if (error) { console.error('[publicado]', error.code, error.message); return respuesta({ error: 'no disponible' }, 503); }
  return respuesta({ contenido: data ?? {} });
};
