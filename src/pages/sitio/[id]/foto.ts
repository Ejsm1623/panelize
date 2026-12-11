import type { APIRoute } from 'astro';
import { cargarSitio } from '../../../lib/sitios';
import { json, mensajeError } from '../../../lib/publicar';
import { escritor, SOLO_LECTURA } from '../../../lib/escritura';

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
  if (uso && Number(uso.almacenamiento_mb) + archivo.size / 1048576 > Number(uso.max_almacenamiento_mb)) return json({ error: 'Ya no queda espacio para fotos en tu plan. Escríbenos si necesitas más.' }, 403);
  const db = await escritor(locals, sitio.id);
  if (!db) return json({ error: mensajeError(SOLO_LECTURA) }, 403);
  // Cupo del plan (fotos totales, del día y espacio), con la sesión del cliente.
  const { data: cupo } = await supabase.rpc('puede_subir_foto', { sitio: sitio.id });
  const ruta = `${sitio.id}/${crypto.randomUUID()}.${TIPOS[archivo.type]}`;
  const { error } = cupo !== true ? { error: { message: 'sin cupo' } } : await db.storage.from('medios').upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000' });
  if (error) {
    console.error('[foto]', error.message);
    const lleno = uso && uso.fotos >= uso.max_fotos;
    return json({ error: lleno ? `Tu sitio ya tiene ${uso.fotos} fotos, el máximo de tu plan. Escríbenos si necesitas más.` : 'No se pudo subir la foto. Si subiste muchas hoy, sigue mañana.' }, 403);
  }
  return json({ src: supabase.storage.from('medios').getPublicUrl(ruta).data.publicUrl });
};
