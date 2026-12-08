import type { APIRoute } from 'astro';
import { cargarSitio } from '../../../lib/sitios';
import { borradores, publicaciones, type Contenido } from '../../../lib/contenido';
import { json, reconstruir, mensajeError } from '../../../lib/publicar';

// accion: "publicar" (lo guardado pasa al sitio), "descartar" (vuelve a lo
// último publicado) o "restaurar" (vuelve a una publicación anterior y la publica).
export const POST: APIRoute = async ({ params, request, locals }) => {
  const supabase = locals.supabase!;
  const sitio = await cargarSitio(supabase, params.id!);
  if (!sitio) return json({ error: 'No encontrado' }, 404);
  let cuerpo: { accion?: string; id?: number };
  try { cuerpo = await request.json(); } catch { return json({ error: 'Datos inválidos' }, 400); }

  const reemplazarBorradores = async (c: Contenido) => {
    const { error: e1 } = await supabase.from('contenidos').delete().eq('sitio_id', sitio.id);
    if (e1) return e1;
    const filas = Object.entries(c).flatMap(([ruta, vals]) => Object.entries(vals).map(([clave, valor]) => ({ sitio_id: sitio.id, ruta, clave, valor })));
    if (!filas.length) return null;
    const { error } = await supabase.from('contenidos').insert(filas);
    return error;
  };
  const publicar = async (c: Contenido) => {
    const { error } = await supabase.from('publicaciones').insert({ sitio_id: sitio.id, contenido: c });
    if (error) return { error };
    return { reconstruido: await reconstruir(sitio.id) };
  };
  const fallo = (e: { code?: string; message?: string; details?: string }) => {
    console.error('[publicar]', e.code, e.message);
    return json({ error: mensajeError(e) }, e.code === 'P0001' ? 429 : 403);
  };

  if (cuerpo.accion === 'publicar') {
    const r = await publicar(await borradores(supabase, sitio.id));
    return r.error ? fallo(r.error) : json({ ok: true, reconstruido: r.reconstruido });
  }
  if (cuerpo.accion === 'descartar') {
    const [ultima] = await publicaciones(supabase, sitio.id, 1);
    const e = await reemplazarBorradores(ultima?.contenido ?? {});
    return e ? fallo(e) : json({ ok: true });
  }
  if (cuerpo.accion === 'restaurar') {
    const lista = await publicaciones(supabase, sitio.id, 20);
    const elegida = lista.find((p) => p.id === Number(cuerpo.id));
    if (!elegida) return json({ error: 'Esa versión ya no está disponible.' }, 404);
    // Primero publicar (puede chocar con el límite del día) y luego alinear los borradores.
    const r = await publicar(elegida.contenido);
    if (r.error) return fallo(r.error);
    const e = await reemplazarBorradores(elegida.contenido);
    return e ? fallo(e) : json({ ok: true, reconstruido: r.reconstruido });
  }
  return json({ error: 'Acción desconocida' }, 400);
};
