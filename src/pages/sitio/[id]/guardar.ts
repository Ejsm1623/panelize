import type { APIRoute } from 'astro';
import { cargarSitio, htmlPublicado } from '../../../lib/sitios';
import { revisar, borradores, publicaciones, pendientes, conBorradores } from '../../../lib/contenido';
import { json, mensajeError } from '../../../lib/publicar';
import { escritor, SOLO_LECTURA } from '../../../lib/escritura';

// Guarda borradores { ruta, valores: { clave: valor } }. No publica.
export const POST: APIRoute = async ({ params, request, locals }) => {
  const sitio = await cargarSitio(locals.supabase!, params.id!);
  if (!sitio) return json({ error: 'No encontrado' }, 404);
  let cuerpo: { ruta?: string; valores?: Record<string, unknown> };
  try { cuerpo = await request.json(); } catch { return json({ error: 'Datos inválidos' }, 400); }
  const ruta = String(cuerpo.ruta ?? '');
  if (!sitio.rutas.includes(ruta) || typeof cuerpo.valores !== 'object' || !cuerpo.valores) return json({ error: 'Datos inválidos' }, 400);
  let html: string;
  try { html = await htmlPublicado(sitio, ruta); } catch { return json({ error: 'No pudimos leer tu sitio ahora. Intenta de nuevo.' }, 502); }
  // También contra la página con borradores: así existen los elementos agregados a una lista.
  const conBorr = conBorradores(html, (await borradores(locals.supabase!, sitio.id))[ruta]);

  const { limpios, errores } = revisar(sitio, html, cuerpo.valores, conBorr);
  const filas = Object.entries(limpios).map(([clave, valor]) => ({ sitio_id: sitio.id, ruta, clave, valor, actualizado_por: locals.usuario!.id }));
  if (filas.length) {
    const db = await escritor(locals, sitio.id);
    if (!db) return json({ error: mensajeError(SOLO_LECTURA) }, 403);
    const { error } = await db.from('contenidos').upsert(filas, { onConflict: 'sitio_id,ruta,clave' });
    if (error) {
      console.error('[guardar]', error.code, error.message);
      return json({ error: mensajeError(error) }, error.code === 'P0001' ? 429 : 403);
    }
  }
  const [todo, [ultima]] = await Promise.all([borradores(locals.supabase!, sitio.id), publicaciones(locals.supabase!, sitio.id, 1)]);
  return json({ guardados: Object.keys(limpios), errores, pendientes: pendientes(todo, ultima?.contenido) });
};
