import { PZ_DEPLOY_HOOKS } from 'astro:env/server';

/** Pide a Vercel que reconstruya el sitio. Devuelve false si no hay hook configurado o falló. */
export async function reconstruir(sitioId: string): Promise<boolean> {
  let url: string | undefined;
  try { url = PZ_DEPLOY_HOOKS ? JSON.parse(PZ_DEPLOY_HOOKS)[sitioId] : undefined; } catch { url = undefined; }
  if (!url || !url.startsWith('https://api.vercel.com/')) return false;
  try {
    const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(8000) });
    if (!r.ok) console.error('[publicar] deploy hook respondió', r.status);
    return r.ok;
  } catch (e) { console.error('[publicar] deploy hook falló', (e as Error).message); return false; }
}

export const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
