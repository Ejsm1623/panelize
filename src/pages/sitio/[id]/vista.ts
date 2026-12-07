import type { APIRoute } from 'astro';
import { anotar } from '../../../lib/escaner/panelize-core.mjs';
import { cargarSitio, htmlPublicado } from '../../../lib/sitios';

// Vista previa de una página publicada dentro del panel.
// Seguridad: se sirve con CSP "sandbox" (y el iframe también lleva sandbox), así
// el código del sitio corre en un origen opaco y no puede leer la sesión del panel.
export const GET: APIRoute = async ({ params, url, locals }) => {
  const sitio = await cargarSitio(locals.supabase!, params.id!);
  if (!sitio) return new Response('No encontrado', { status: 404 });
  const ruta = url.searchParams.get('pagina') ?? '/';
  const seccion = url.searchParams.get('s') ?? '';
  const miniatura = url.searchParams.get('mini') === '1';
  let html: string;
  try { html = anotar(await htmlPublicado(sitio, ruta)); }
  catch { return new Response('No se pudo leer la página', { status: 502 }); }

  const base = new URL(ruta, sitio.dominio).href;
  const objetivo = JSON.stringify(seccion);
  const extra = `<base href="${base.replace(/"/g, '&quot;')}">
<style>
  [data-pz-foco] { outline: 3px solid #d55a0b !important; outline-offset: -3px; }
  [data-pz-campo-foco] { outline: 2px dashed #d55a0b !important; outline-offset: 4px; border-radius: 4px; }
  ${miniatura ? 'html, body { overflow: hidden !important; } [data-walkthrough] { display: none !important; }' : ''}
</style>
<script>
  // Sin la guía de bienvenida ni la entrada animada del sitio dentro del panel.
  try { localStorage.setItem('dz-walkthrough-seen', '1'); sessionStorage.setItem('dz-entered', '1'); } catch (e) {}
  addEventListener('load', function () {
    var el = ${objetivo} && document.getElementById(${objetivo});
    if (!el) return;
    ${miniatura ? '' : "el.setAttribute('data-pz-foco', '');"}
    scrollTo(0, el.getBoundingClientRect().top + scrollY);
  });
  // El panel pide resaltar un campo: { pzCampo: 'clave' }.
  addEventListener('message', function (e) {
    if (!e.data || typeof e.data.pzCampo !== 'string') return;
    document.querySelectorAll('[data-pz-campo-foco]').forEach(function (n) { n.removeAttribute('data-pz-campo-foco'); });
    var n = document.querySelector('[data-pz-clave="' + CSS.escape(e.data.pzCampo) + '"]');
    if (n) { n.setAttribute('data-pz-campo-foco', ''); var r = n.getBoundingClientRect(); scrollTo({ top: r.top + scrollY - innerHeight / 2 + r.height / 2, behavior: 'smooth' }); }
  });
  // Los enlaces no navegan dentro de la vista previa.
  addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }, true);
</script>`;
  html = html.replace(/<head([^>]*)>/i, `<head$1>${extra}`);
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': 'sandbox allow-scripts',
      'Cache-Control': 'private, no-store',
    },
  });
};
