// Ordena las cuentas de Supabase en cada build de producción, con la clave secreta:
// - app_metadata.pz_admin = true solo para los correos de PZ_ADMINS con el correo
//   confirmado (y false para el resto). /admin se decide con esa marca, que la
//   persona no puede escribir desde su sesión, en vez de confiar en el correo.
// - app_metadata.pz_panel = true en las cuentas que ya tienen un sitio. El alta
//   solo reutiliza cuentas con esa marca (las que creó el panel).
// Si algo falla no detiene el despliegue: lo anota en el log del build.
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
const clave = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (process.env.VERCEL_ENV !== 'production' || !url || !clave) {
  console.log('[cuentas] Sin base de producción: no se tocan cuentas.');
  process.exit(0);
}

const admin = createClient(url, clave, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
const lista = process.env.PZ_ADMINS === undefined ? null
  : process.env.PZ_ADMINS.split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);

try {
  const { data: miembros, error } = await admin.from('miembros').select('usuario_id');
  if (error) throw new Error(error.message);
  const conSitio = new Set((miembros ?? []).map((m) => m.usuario_id));
  let admins = 0, marcadas = 0;
  for (let page = 1; page <= 50; page++) {
    const { data, error: e } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (e) throw new Error(e.message);
    for (const u of data.users) {
      const am = u.app_metadata ?? {};
      const cambios = {};
      if (lista) {
        const debe = !!u.email && !!u.email_confirmed_at && lista.includes(u.email.toLowerCase());
        if (debe) admins++;
        if ((am.pz_admin === true) !== debe) cambios.pz_admin = debe;
      }
      if (conSitio.has(u.id) && am.pz_panel !== true) { cambios.pz_panel = true; marcadas++; }
      if (Object.keys(cambios).length) {
        const { error: e2 } = await admin.auth.admin.updateUserById(u.id, { app_metadata: { ...am, ...cambios } });
        if (e2) throw new Error(e2.message);
      }
    }
    if (data.users.length < 1000) break;
  }
  console.log(lista ? `[cuentas] Administradores: ${admins}.` : '[cuentas] PZ_ADMINS no está en el build: administradores sin cambios.',
    `Cuentas del panel marcadas ahora: ${marcadas}.`);
} catch (e) {
  console.warn('[cuentas] No se pudieron ordenar las cuentas:', e.message);
}
