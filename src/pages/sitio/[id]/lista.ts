import type { APIRoute } from 'astro';
import { cargarSitio, htmlPublicado } from '../../../lib/sitios';
import { borradores, publicaciones, pendientes, conBorradores, camposPorClave, valorGuardable } from '../../../lib/contenido';
import { escanear } from '../../../lib/escaner/panelize-core.mjs';
import { json, mensajeError } from '../../../lib/publicar';
import { escritor, SOLO_LECTURA } from '../../../lib/escritura';

// Cambia la forma de una lista: { ruta, lista, accion: agregar|quitar|subir|bajar, indice }.
// Solo recibe posiciones: los valores salen de la página (publicada + borradores),
// nunca del navegador. El nuevo elemento copia al último; el cliente lo edita después.
export const POST: APIRoute = async ({ params, request, locals }) => {
  const supabase = locals.supabase!;
  const sitio = await cargarSitio(supabase, params.id!);
  if (!sitio) return json({ error: 'No encontrado' }, 404);
  let c: { ruta?: string; lista?: string; accion?: string; indice?: number };
  try { c = await request.json(); } catch { return json({ error: 'Datos inválidos' }, 400); }
  const ruta = String(c.ruta ?? '');
  if (!sitio.rutas.includes(ruta)) return json({ error: 'Datos inválidos' }, 400);

  const mios = (await borradores(supabase, sitio.id))[ruta] ?? {};
  let esquema;
  try { esquema = escanear(conBorradores(await htmlPublicado(sitio, ruta), mios)); }
  catch { return json({ error: 'No pudimos leer tu sitio ahora. Intenta de nuevo.' }, 502); }
  const lista = esquema.grupos.flatMap((g: any) => g.campos).find((f: any) => f.tipo === 'lista' && f.clave === c.lista);
  if (!lista) return json({ error: 'Esa lista ya no existe en la página. Recarga el panel.' }, 404);

  const n = lista.elementos.length;
  const i = Number(c.indice) - 1; // posiciones desde 1 en el panel
  const orden = lista.elementos.map((_: unknown, k: number) => k);
  const min = lista.repetible ? lista.min ?? 1 : n, max = lista.repetible ? lista.max ?? n : n;
  if (c.accion === 'agregar') {
    if (n >= max) return json({ error: `Esta lista admite hasta ${max} elementos.` }, 400);
    orden.push(n - 1);
  } else if (!(i >= 0 && i < n)) return json({ error: 'Datos inválidos' }, 400);
  else if (c.accion === 'quitar') {
    if (n <= min) return json({ error: `Esta lista necesita al menos ${min} elemento${min === 1 ? '' : 's'}.` }, 400);
    orden.splice(i, 1);
  } else if (c.accion === 'subir' || c.accion === 'bajar') {
    const j = c.accion === 'subir' ? i - 1 : i + 1;
    if (j < 0 || j >= n) return json({ error: 'Datos inválidos' }, 400);
    [orden[i], orden[j]] = [orden[j], orden[i]];
  } else return json({ error: 'Acción desconocida' }, 400);

  // Cada posición nueva toma los valores del elemento que le toca; las claves
  // cambian solo en el número: "<lista>[3]/h3-1" pasa a "<lista>[2]/h3-1".
  const prefijo = (k: number) => `${lista.clave}[${k + 1}]`;
  const yo = locals.usuario!.id;
  const filas: { sitio_id: string; ruta: string; clave: string; valor: unknown; actualizado_por: string }[] = [];
  orden.forEach((desde: number, hacia: number) => {
    for (const f of lista.elementos[desde]) {
      const clave = prefijo(hacia) + f.clave.slice(prefijo(desde).length);
      filas.push({ sitio_id: sitio.id, ruta, clave, valor: valorGuardable(f), actualizado_por: yo });
    }
  });
  if (lista.repetible) filas.push({ sitio_id: sitio.id, ruta, clave: `${lista.clave}#cantidad`, valor: orden.length as unknown, actualizado_por: yo });

  const db = await escritor(locals, sitio.id);
  if (!db) return json({ error: mensajeError(SOLO_LECTURA) }, 403);
  const { error } = await db.from('contenidos').upsert(filas, { onConflict: 'sitio_id,ruta,clave' });
  if (error) { console.error('[lista]', error.code, error.message); return json({ error: mensajeError(error) }, error.code === 'P0001' ? 429 : 403); }
  // Al quitar, el último elemento sobra: sus borradores se borran.
  if (orden.length < n) {
    const sobran = [...camposPorClave(esquema).keys()].filter((k) => k.startsWith(prefijo(n - 1) + '/'));
    if (sobran.length) await db.from('contenidos').delete().eq('sitio_id', sitio.id).eq('ruta', ruta).in('clave', sobran);
  }
  const [todo, [ultima]] = await Promise.all([borradores(supabase, sitio.id), publicaciones(supabase, sitio.id, 1)]);
  return json({ ok: true, cantidad: orden.length, pendientes: pendientes(todo, ultima?.contenido) });
};
