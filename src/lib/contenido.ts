// Borradores, publicaciones y validación de lo que guarda el cliente.
// Modelo: "contenidos" guarda el estado deseado (todo lo que el cliente cambió).
// Publicar = copiar ese estado a "publicaciones" y pedir al sitio que se
// reconstruya. Deshacer = volver los contenidos a una publicación anterior.
import { escanear, validar, aplicar } from './escaner/panelize-core.mjs';
import { URL_SUPABASE } from './supabase';
import { demoActivo, PREFIJO_DEMO } from './demo';
import type { Sitio } from './sitios';

type Cliente = NonNullable<App.Locals['supabase']>;
export type Valores = Record<string, unknown>;
export type Contenido = Record<string, Valores>; // ruta → { clave: valor }
export interface Publicacion { id: number; contenido: Contenido; publicado_en: string }

export async function borradores(supabase: Cliente, sitioId: string): Promise<Contenido> {
  const { data } = await supabase.from('contenidos').select('ruta, clave, valor').eq('sitio_id', sitioId);
  const salida: Contenido = {};
  for (const f of (data ?? []) as { ruta: string; clave: string; valor: unknown }[]) (salida[f.ruta] ??= {})[f.clave] = f.valor;
  return salida;
}

export async function publicaciones(supabase: Cliente, sitioId: string, cuantas = 6): Promise<Publicacion[]> {
  const { data } = await supabase.from('publicaciones').select('id, contenido, publicado_en')
    .eq('sitio_id', sitioId).order('publicado_en', { ascending: false }).limit(cuantas);
  return (data ?? []) as Publicacion[];
}

/** Cambios guardados que aún no están publicados (comparando con la última publicación). */
export function pendientes(actual: Contenido, publicado: Contenido | undefined): number {
  let n = 0;
  const rutas = new Set([...Object.keys(actual), ...Object.keys(publicado ?? {})]);
  for (const r of rutas) {
    const a = actual[r] ?? {}, p = publicado?.[r] ?? {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(p)])) if (JSON.stringify(a[k]) !== JSON.stringify(p[k])) n++;
  }
  return n;
}

// ── validación ──────────────────────────────────────────────────────
const plano = (v: unknown) => String(v ?? '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const ENLACE_SEGURO = /^(https:\/\/|mailto:|tel:|#|\/(?!\/))/;

/** Todos los campos de una página por clave (incluye los de las listas y SEO). */
export function camposPorClave(esquema: ReturnType<typeof escanear>) {
  const mapa = new Map<string, any>();
  const visitar = (f: any) => (f.tipo === 'lista' ? f.elementos.flat().forEach(visitar) : mapa.set(f.clave, f));
  [...esquema.seo, ...esquema.grupos.flatMap((g: any) => g.campos)].forEach(visitar);
  return mapa;
}

/** Normaliza y valida valores contra el HTML publicado. Devuelve valores limpios o errores claros. */
export function revisar(sitio: Sitio, html: string, entrada: Valores, conBorr?: string) {
  const esquema = escanear(html);
  const campos = camposPorClave(esquema);
  // Los límites salen de lo publicado; la página con borradores solo aporta los
  // elementos nuevos de una lista (si no, cada guardado agrandaría el límite).
  const extra = conBorr ? escanear(conBorr) : null;
  if (extra) for (const [k, c] of camposPorClave(extra)) if (!campos.has(k)) campos.set(k, c);
  const limpios: Valores = {};
  const errores: Record<string, string[]> = {};
  const fotos = `${demoActivo() ? PREFIJO_DEMO.slice(0, -1) : `${URL_SUPABASE}/storage/v1/object/public/medios`}/${sitio.id}/`;
  for (const [clave, v] of Object.entries(entrada)) {
    const c = campos.get(clave);
    if (!c) { errores[clave] = ['Este campo ya no existe en la página. Recarga el panel.']; continue; }
    switch (c.tipo) {
      case 'titulo': case 'texto': case 'horario': case 'fecha':
        limpios[clave] = plano(v).replace(/\s+/g, ' ').trim(); break;
      case 'texto-enriquecido':
        limpios[clave] = String(v ?? '').trim(); break; // el núcleo solo deja negrita, cursiva y saltos
      case 'enlace': {
        const o = (v ?? {}) as { texto?: unknown; enlace?: unknown };
        const enlace = o.enlace === undefined ? undefined : String(o.enlace).trim();
        if (enlace !== undefined && !ENLACE_SEGURO.test(enlace)) { errores[clave] = ['Ese enlace no es válido. Usa una dirección que empiece con https://']; continue; }
        limpios[clave] = { texto: plano(o.texto).replace(/\s+/g, ' ').trim(), ...(enlace !== undefined && { enlace }) }; break;
      }
      case 'imagen': {
        const o = (v ?? {}) as { src?: unknown; alt?: unknown };
        const src = String(o.src ?? c.valor);
        if (src !== c.valor && !src.startsWith(fotos)) { errores[clave] = ['Esa foto no se subió desde el panel. Súbela de nuevo.']; continue; }
        // Una foto decorativa (sin descripción en la plantilla) puede seguir sin descripción.
        const alt = plano(o.alt ?? c.alt ?? '').trim();
        limpios[clave] = alt || c.alt ? { src, alt } : { src }; break;
      }
      case 'numero': {
        const o = (v ?? {}) as { valor?: unknown };
        limpios[clave] = { valor: Number(o.valor) }; break;
      }
      default: errores[clave] = ['Este tipo de campo aún no se puede editar desde el panel.'];
    }
  }
  Object.assign(errores, validar(esquema, limpios));
  if (extra) {
    const base = camposPorClave(esquema);
    const nuevos = Object.fromEntries(Object.entries(limpios).filter(([k]) => !base.has(k)));
    Object.assign(errores, validar(extra, nuevos));
  }
  for (const k of Object.keys(errores)) delete limpios[k];
  return { limpios, errores, campos };
}

/** La página como la ve el cliente en el panel: lo publicado más sus borradores
 *  (incluye cuántos elementos tiene cada lista, clave "<lista>#cantidad"). */
export const conBorradores = (html: string, mios: Valores | undefined) => (mios && Object.keys(mios).length ? aplicar(html, mios) : html);

/** Valor de un campo tal como se guarda, a partir de lo que leyó el escáner. */
export function valorGuardable(c: any): unknown {
  switch (c.tipo) {
    case 'enlace': return { texto: c.valor, ...(c.enlace !== undefined && { enlace: c.enlace }) };
    case 'imagen': return c.alt ? { src: c.valor, alt: c.alt } : { src: c.valor };
    case 'numero': return { valor: c.valor, ...(c.muestra && { muestra: c.muestra }) };
    default: return c.valor;
  }
}
