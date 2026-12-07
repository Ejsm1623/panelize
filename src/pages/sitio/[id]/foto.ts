import type { APIRoute } from 'astro';
import { cargarSitio } from '../../../lib/sitios';
import { json } from '../../../lib/publicar';

// Sube una foto (ya reducida en el navegador) a medios/<sitio>/<archivo>.
const TIPOS: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const POST: APIRoute = async ({ params, request, locals }) => {
  const supabase = locals.supabase!;
  const sitio = await cargarSitio(supabase, params.id!);
  if (!sitio) return json({ error: 'No encontrado' }, 404);
  const datos = await request.formData().catch(() => null);
  const archivo = datos?.get('foto');
  if (!(archivo instanceof File) || !TIPOS[archivo.type]) return json({ error: 'Sube una foto en JPG, PNG o WebP.' }, 400);
  if (archivo.size > 4 * 1024 * 1024) return json({ error: 'La foto pesa más de 4 MB. Prueba con una más liviana.' }, 400);
  const ruta = `${sitio.id}/${crypto.randomUUID()}.${TIPOS[archivo.type]}`;
  const { error } = await supabase.storage.from('medios').upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000' });
  if (error) { console.error('[foto]', error.message); return json({ error: 'No se pudo subir la foto. Intenta de nuevo.' }, 403); }
  return json({ src: supabase.storage.from('medios').getPublicUrl(ruta).data.publicUrl });
};
