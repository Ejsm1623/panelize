import { PZ_DEPLOY_HOOKS } from 'astro:env/server';
import { clienteAdmin } from './admin';

/** Enlace de reconstrucción del sitio: guardado en el alta (sitios_privado) o, para el piloto, en PZ_DEPLOY_HOOKS. */
async function enlace(sitioId: string): Promise<string | undefined> {
  const admin = clienteAdmin();
  if (admin) {
    const { data } = await admin.from('sitios_privado').select('deploy_hook').eq('sitio_id', sitioId).maybeSingle();
    if (data?.deploy_hook) return data.deploy_hook;
  }
  try { return PZ_DEPLOY_HOOKS ? JSON.parse(PZ_DEPLOY_HOOKS)[sitioId] : undefined; } catch { return undefined; }
}

// Enlaces de reconstrucción aceptados: Vercel o Cloudflare Pages (el sitio puede vivir en cualquier cuenta).
export const HOOK = /^https:\/\/api\.(vercel|cloudflare)\.com\//;

/** Pide al hosting que reconstruya el sitio. Devuelve false si no hay enlace o falló. */
export async function reconstruir(sitioId: string): Promise<boolean> {
  const url = await enlace(sitioId);
  if (!url || !HOOK.test(url)) return false;
  try {
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(8000) });
    if (!r.ok) console.error('[publicar] deploy hook respondió', r.status);
    return r.ok;
  } catch (e) { console.error('[publicar] deploy hook falló', (e as Error).message); return false; }
}

export const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

/** Traduce un error de la base a un mensaje para el cliente (límites de uso incluidos). */
export function mensajeError(e: { code?: string; message?: string; details?: string } | null | undefined) {
  const m = e?.message ?? '';
  if (m.includes('limite_publicaciones')) return `Ya usaste las ${e?.details ?? ''} publicaciones de hoy. Tus cambios quedan guardados; podrás publicarlos mañana.`.replace('las  ', 'las ');
  if (m.includes('limite_guardados')) return 'Llegaste al máximo de cambios por hoy. Lo que ya guardaste está a salvo; sigue mañana.';
  if (m.includes('limite_tamano')) return 'Ese texto es demasiado largo para guardarlo.';
  if (e?.code === '42501') return 'Tu panel está en solo lectura. Renueva para seguir editando.';
  return 'No se pudo completar. Intenta de nuevo.';
}
