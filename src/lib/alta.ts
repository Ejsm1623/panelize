// Alta de un cliente sin SQL ni pasos manuales: crea (o reutiliza) su usuario,
// detecta las páginas escaneables del sitio, crea el sitio y lo asigna.
import { escanearSecciones } from './escaner/panelize-core.mjs';
import { clienteAdmin } from './admin';
import { HOOK } from './publicar';

export interface DatosAlta { nombre: string; dominio: string; correo: string; deployHook: string; meses: number; maxPublicaciones: number }

const normalizar = (r: string) => (r.endsWith('/') ? r : r + '/').replace(/\/+/g, '/');

/** Recorre los enlaces internos de la portada y se queda con las páginas que Panelize puede leer. */
export async function detectarPaginas(dominio: string) {
  const traer = async (ruta: string) => {
    const r = await fetch(new URL(ruta, dominio), { signal: AbortSignal.timeout(8000), headers: { accept: 'text/html' }, redirect: 'manual' });
    return r.ok && (r.headers.get('content-type') ?? '').includes('text/html') ? r.text() : null;
  };
  const portada = await traer('/');
  if (!portada) throw new Error('No pudimos abrir la portada del sitio. Revisa el dominio.');
  const candidatas = new Set<string>(['/']);
  for (const [, href] of portada.matchAll(/<a\b[^>]*\shref="([^"#?]+)/gi)) {
    let ruta: string | null = null;
    if (href.startsWith('/') && !href.startsWith('//')) ruta = href;
    else { try { const u = new URL(href); if (u.origin === new URL(dominio).origin) ruta = u.pathname; } catch {} }
    if (ruta && !/\.[a-z0-9]{2,5}$/i.test(ruta) && !ruta.startsWith('/api/')) candidatas.add(normalizar(ruta));
    if (candidatas.size >= 20) break;
  }
  const paginas: { ruta: string; secciones: number }[] = [];
  for (const ruta of candidatas) {
    const html = ruta === '/' ? portada : await traer(ruta).catch(() => null);
    const secciones = html ? escanearSecciones(html).length : 0;
    if (secciones) paginas.push({ ruta, secciones });
  }
  return paginas;
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Usuario de ese correo: lo crea confirmado (marcado como cuenta del panel) o
 *  reutiliza uno que el panel ya creó. Entra con el código de 6 dígitos del correo.
 *  Por seguridad nunca hereda una cuenta hecha por fuera del panel: si no está
 *  confirmada se borra y se crea de nuevo; si está confirmada, se detiene. */
async function usuarioPorCorreo(admin: NonNullable<ReturnType<typeof clienteAdmin>>, crudo: string) {
  const correo = crudo.trim().toLowerCase();
  if (!CORREO.test(correo)) throw new Error('Escribe un correo válido.');
  const crear = () => admin.auth.admin.createUser({ email: correo, email_confirm: true, app_metadata: { pz_panel: true } });
  const creado = await crear();
  if (creado.data.user) return creado.data.user.id as string;
  let existente: any = null;
  for (let page = 1; page <= 20 && !existente; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    existente = data.users.find((u: any) => u.email?.toLowerCase() === correo) ?? null;
    if (data.users.length < 200) break;
  }
  if (!existente) throw new Error(`No se pudo crear el usuario: ${creado.error?.message ?? 'error desconocido'}`);
  if (existente.app_metadata?.pz_panel === true && existente.email_confirmed_at) return existente.id as string;
  if (!existente.email_confirmed_at) {
    // Alguien la registró por fuera y nunca la confirmó: no es del cliente.
    const { error } = await admin.auth.admin.deleteUser(existente.id);
    if (error) throw new Error(`No se pudo limpiar una cuenta previa de ese correo: ${error.message}`);
    const nuevo = await crear();
    if (nuevo.data.user) return nuevo.data.user.id as string;
    throw new Error(`No se pudo crear el usuario: ${nuevo.error?.message ?? 'error desconocido'}`);
  }
  throw new Error('Ese correo ya tiene una cuenta que no creó el panel. Por seguridad no la usamos: revísala en Supabase (Authentication → Users) antes de darle acceso.');
}

/** Quiénes entran a editar un sitio. */
export async function personas(id: string) {
  const admin = clienteAdmin();
  if (!admin) return [];
  const { data } = await admin.from('miembros').select('usuario_id, rol').eq('sitio_id', id);
  const lista = await Promise.all((data ?? []).map(async (m: any) => {
    const { data: u } = await admin.auth.admin.getUserById(m.usuario_id);
    return { id: m.usuario_id as string, correo: (u?.user?.email ?? 'sin correo') as string, rol: m.rol as string };
  }));
  return lista.sort((a, b) => (a.rol === 'dueno' ? -1 : b.rol === 'dueno' ? 1 : a.correo.localeCompare(b.correo)));
}

export async function agregarPersona(id: string, correo: string) {
  const admin = clienteAdmin();
  if (!admin) throw new Error('Falta la clave secreta de Supabase en el panel.');
  const usuarioId = await usuarioPorCorreo(admin, correo);
  const { error } = await admin.from('miembros').upsert({ sitio_id: id, usuario_id: usuarioId, rol: 'editor' }, { onConflict: 'sitio_id,usuario_id', ignoreDuplicates: true });
  if (error) throw new Error(`No se pudo dar acceso: ${error.message}`);
}

/** Quita el acceso a un sitio. El usuario sigue existiendo (puede tener otros sitios). */
export async function quitarPersona(id: string, usuarioId: string) {
  const admin = clienteAdmin();
  if (!admin) throw new Error('Falta la clave secreta de Supabase en el panel.');
  const { error } = await admin.from('miembros').delete().eq('sitio_id', id).eq('usuario_id', usuarioId);
  if (error) throw new Error(`No se pudo quitar el acceso: ${error.message}`);
}

export async function darDeAlta(d: DatosAlta) {
  const admin = clienteAdmin();
  if (!admin) throw new Error('Falta la clave secreta de Supabase en el panel.');
  const dominio = new URL(d.dominio).origin;
  if (!dominio.startsWith('https://')) throw new Error('El dominio debe empezar con https://');
  if (d.deployHook && !HOOK.test(d.deployHook)) throw new Error('El enlace de reconstrucción debe ser de Vercel o Cloudflare (https://api.vercel.com/… o https://api.cloudflare.com/…).');

  const paginas = await detectarPaginas(dominio);
  if (!paginas.length) throw new Error('El sitio no tiene secciones marcadas para Panelize (data-pz-seccion). Revisa la guía de plantilla.');

  const usuarioId = await usuarioPorCorreo(admin, d.correo);

  const hasta = new Date(); hasta.setMonth(hasta.getMonth() + d.meses);
  const { data: sitio, error } = await admin.from('sitios').upsert({
    nombre: d.nombre.trim(), dominio, rutas: paginas.map((p) => p.ruta),
    activo_hasta: hasta.toISOString().slice(0, 10), max_publicaciones_dia: d.maxPublicaciones,
  }, { onConflict: 'dominio' }).select('id').single();
  if (error || !sitio) throw new Error(`No se pudo guardar el sitio: ${error?.message}`);
  const { error: e2 } = await admin.from('miembros').upsert({ sitio_id: sitio.id, usuario_id: usuarioId, rol: 'dueno' }, { onConflict: 'sitio_id,usuario_id' });
  if (e2) throw new Error(`No se pudo asignar el sitio: ${e2.message}`);
  if (d.deployHook) {
    const { error: e3 } = await admin.from('sitios_privado').upsert({ sitio_id: sitio.id, deploy_hook: d.deployHook }, { onConflict: 'sitio_id' });
    if (e3) throw new Error(`No se pudo guardar el enlace de reconstrucción: ${e3.message}`);
  }
  return { id: sitio.id as string, paginas, hasta: hasta.toISOString().slice(0, 10) };
}

/** Consumo de todos los sitios, para el monitoreo de Digitize. */
export async function consumo() {
  const admin = clienteAdmin();
  if (!admin) return [];
  const { data: sitios } = await admin.from('sitios').select('id, nombre, dominio, activo_hasta, max_publicaciones_dia, max_fotos').order('nombre');
  const hoy = new Date(); const desde = new Date(hoy.getTime() - 30 * 864e5).toISOString();
  return Promise.all((sitios ?? []).map(async (s) => {
    const [pubs, campos, fotos, hook] = await Promise.all([
      admin.from('publicaciones').select('publicado_en', { count: 'exact', head: false }).eq('sitio_id', s.id).gte('publicado_en', desde),
      admin.from('contenidos').select('clave', { count: 'exact', head: true }).eq('sitio_id', s.id),
      admin.storage.from('medios').list(s.id, { limit: 1000 }),
      admin.from('sitios_privado').select('deploy_hook').eq('sitio_id', s.id).maybeSingle(),
    ]);
    const ultima = (pubs.data ?? []).map((p) => p.publicado_en).sort().at(-1) ?? null;
    return { ...s, publicaciones30: pubs.count ?? 0, ultima, campos: campos.count ?? 0, fotos: fotos.data?.length ?? 0, conectado: !!hook.data?.deploy_hook };
  }));
}

/** Límites que Digitize ajusta por sitio (mismos rangos que la base). */
export const LIMITES = [
  { campo: 'max_publicaciones_dia', nombre: 'Publicaciones por día', min: 0, max: 100, paso: 1, ayuda: 'Cada publicación reconstruye el sitio.' },
  { campo: 'max_guardados_dia', nombre: 'Cambios guardados por día', min: 0, max: 20000, paso: 50, ayuda: 'Frena el spam de guardados.' },
  { campo: 'max_fotos', nombre: 'Fotos en total', min: 0, max: 2000, paso: 10, ayuda: '' },
  { campo: 'max_fotos_dia', nombre: 'Fotos nuevas por día', min: 0, max: 500, paso: 1, ayuda: '' },
  { campo: 'max_peso_foto_mb', nombre: 'Peso por foto (MB)', min: 0.5, max: 5, paso: 0.5, ayuda: 'El panel ya las reduce antes de subirlas.' },
  { campo: 'max_almacenamiento_mb', nombre: 'Espacio para fotos (MB)', min: 0, max: 10000, paso: 50, ayuda: 'Base para un cobro por almacenamiento.' },
] as const;

export async function guardarAjustes(id: string, f: FormData) {
  const admin = clienteAdmin();
  if (!admin) throw new Error('Falta la clave secreta de Supabase en el panel.');
  const cambios: Record<string, unknown> = {};
  for (const l of LIMITES) {
    const v = Number(f.get(l.campo));
    if (!Number.isFinite(v) || v < l.min || v > l.max) throw new Error(`${l.nombre}: usa un valor entre ${l.min} y ${l.max}.`);
    cambios[l.campo] = v;
  }
  const hasta = String(f.get('activo_hasta') ?? '');
  cambios.activo_hasta = /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? hasta : null;
  const { error } = await admin.from('sitios').update(cambios).eq('id', id);
  if (error) throw new Error(`No se pudo guardar: ${error.message}`);
  const hook = String(f.get('deploy_hook') ?? '').trim();
  if (hook) {
    if (!HOOK.test(hook)) throw new Error('El enlace de reconstrucción debe ser de Vercel o Cloudflare.');
    const { error: e2 } = await admin.from('sitios_privado').upsert({ sitio_id: id, deploy_hook: hook }, { onConflict: 'sitio_id' });
    if (e2) throw new Error(`No se pudo guardar el enlace: ${e2.message}`);
  }
}

/** Detalle de un sitio para Digitize: límites y uso actual. */
export async function detalle(id: string) {
  const admin = clienteAdmin();
  if (!admin) return null;
  const { data: s } = await admin.from('sitios').select('*').eq('id', id).maybeSingle();
  if (!s) return null;
  const [fotos, hoy] = await Promise.all([
    admin.storage.from('medios').list(id, { limit: 2000 }),
    admin.from('publicaciones').select('id', { count: 'exact', head: true }).eq('sitio_id', id).gte('publicado_en', inicioDelDia()),
  ]);
  const bytes = (fotos.data ?? []).reduce((t, o: any) => t + Number(o.metadata?.size ?? 0), 0);
  return { sitio: s, fotos: fotos.data?.length ?? 0, mb: Math.round((bytes / 1048576) * 10) / 10, publicacionesHoy: hoy.count ?? 0 };
}

/** Medianoche de hoy en Panamá (UTC−5, sin horario de verano), como en la base. */
export function inicioDelDia() {
  const ahora = new Date(Date.now() - 5 * 3600e3);
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate(), 5)).toISOString();
}
