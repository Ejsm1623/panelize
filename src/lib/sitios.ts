import { escanearSecciones, escanearSeccion } from './escaner/panelize-core.mjs';

export interface Sitio { id: string; nombre: string; dominio: string; rutas: string[]; activo_hasta: string | null }

/** Nombre legible de una ruta para el cliente (nunca mostramos la URL). */
export const nombreRuta = (ruta: string) => (ruta === '/' ? 'Inicio' : ruta.replace(/^\/|\/$/g, '').split('/').pop()!.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()));

/** Descarga el HTML publicado de una página del sitio. */
export async function htmlPublicado(sitio: Sitio, ruta: string): Promise<string> {
  if (!sitio.rutas.includes(ruta)) throw new Error('Esa página no es parte del sitio.');
  const url = new URL(ruta, sitio.dominio);
  if (url.origin !== new URL(sitio.dominio).origin) throw new Error('Ruta fuera del sitio.');
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'text/html' } });
  if (!r.ok) throw new Error(`El sitio respondió ${r.status}.`);
  return r.text();
}

export async function seccionesDe(sitio: Sitio) {
  return Promise.all(sitio.rutas.map(async (ruta) => {
    try { return { ruta, nombre: nombreRuta(ruta), secciones: escanearSecciones(await htmlPublicado(sitio, ruta)), error: null }; }
    catch (e) { return { ruta, nombre: nombreRuta(ruta), secciones: [], error: (e as Error).message }; }
  }));
}

export async function camposDe(sitio: Sitio, ruta: string, id: string) {
  return escanearSeccion(await htmlPublicado(sitio, ruta), id);
}

/** Carga un sitio del que el usuario es miembro (las reglas de la base filtran el resto). */
export async function cargarSitio(supabase: NonNullable<App.Locals['supabase']>, id: string): Promise<Sitio | null> {
  const { data } = await supabase.from('sitios').select('id, nombre, dominio, rutas, activo_hasta').eq('id', id).maybeSingle();
  return data as Sitio | null;
}
