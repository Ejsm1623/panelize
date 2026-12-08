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
  // El peso máximo lo define Digitize por sitio (el navegador ya la reduce antes de subirla).
  const { data: uso } = await supabase.rpc('uso', { sitio: sitio.id });
  const maxMb = Math.min(5, Number(uso?.max_peso_foto_mb ?? 4));
  if (archivo.size > maxMb * 1024 * 1024) return json({ error: `La foto pesa más de ${maxMb} MB. Prueba con una más liviana.` }, 400);
  const ruta = `${sitio.id}/${crypto.randomUUID()}.${TIPOS[archivo.type]}`;
  const { error } = await supabase.storage.from('medios').upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000' });
  if (error) {
    console.error('[foto]', error.message);
    const lleno = uso && uso.fotos >= uso.max_fotos;
    return json({ error: lleno ? `Tu sitio ya tiene ${uso.fotos} fotos, el máximo de tu plan. Escríbenos si necesitas más.` : 'No se pudo subir la foto. Si subiste muchas hoy, sigue mañana.' }, 403);
  }
  return json({ src: supabase.storage.from('medios').getPublicUrl(ruta).data.publicUrl });
};
