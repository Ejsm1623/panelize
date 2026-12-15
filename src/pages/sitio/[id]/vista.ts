import type { APIRoute } from 'astro';
import { anotar, aplicar, escanear } from '../../../lib/escaner/panelize-core.mjs';
import { cargarSitio, htmlPublicado } from '../../../lib/sitios';
import { borradores, camposPorClave } from '../../../lib/contenido';

// Vista previa de una página dentro del panel, con lo guardado y sin publicar.
// Seguridad: se sirve con CSP "sandbox" (y el iframe también lleva sandbox), así
// el código del sitio corre en un origen opaco y no puede leer la sesión del panel.
const ETIQUETA: Record<string, string> = { titulo: 'Título', texto: 'Texto', 'texto-enriquecido': 'Texto', enlace: 'Botón', imagen: 'Foto', numero: 'Precio', horario: 'Horario', fecha: 'Fecha', video: 'Video' };

export const GET: APIRoute = async ({ params, url, locals }) => {
  const sitio = await cargarSitio(locals.supabase!, params.id!);
  if (!sitio) return new Response('No encontrado', { status: 404 });
  const ruta = url.searchParams.get('pagina') ?? '/';
  const seccion = url.searchParams.get('s') ?? '';
  const miniatura = url.searchParams.get('mini') === '1';
  const editar = url.searchParams.get('editar') === '1';
  let html: string;
  try {
    const original = await htmlPublicado(sitio, ruta);
    const mios = (await borradores(locals.supabase!, sitio.id))[ruta];
    html = anotar(mios ? aplicar(original, mios) : original);
  } catch { return new Response('No se pudo leer la página', { status: 502 }); }

  // Nombre de cada campo para la etiqueta que aparece al pasar el cursor.
  const nombres: Record<string, string> = {};
  if (editar) for (const [k, c] of camposPorClave(escanear(html))) nombres[k] = ETIQUETA[c.tipo] ?? 'Campo';

  const base = new URL(ruta, sitio.dominio).href;
  const datos = JSON.stringify({ seccion, editar, nombres }).replace(/</g, '\\u003c');
  const extra = `<base href="${base.replace(/"/g, '&quot;')}">
<style>
  [data-pz-foco] { outline: 3px solid #d55a0b !important; outline-offset: -3px; }
  [data-pz-campo-foco] { outline: 2px solid #d55a0b !important; outline-offset: 4px; border-radius: 4px; }
  ${editar ? `[data-pz-clave]:not(ul):not(ol) { cursor: pointer; }
  #pz-capa { position: absolute; left: 0; top: 0; z-index: 2147483646; pointer-events: none; border: 2px dashed #d55a0b; border-radius: 4px; transition: transform .12s ease; display: none; }
  #pz-capa span { position: absolute; left: -2px; bottom: 100%; margin-bottom: 4px; padding: 2px 8px; border-radius: 6px; background: #d55a0b; color: #fff; font: 600 12px/18px Inter, system-ui, sans-serif; white-space: nowrap; }
  #pz-capa.abajo span { bottom: auto; top: 100%; margin: 4px 0 0; }
  @media (prefers-reduced-motion: reduce) { #pz-capa { transition: none; } }` : ''}
  ${miniatura ? 'html, body { overflow: hidden !important; }' : ''}
  [data-walkthrough] { display: none !important; }
</style>
<script>
(function () {
  var D = ${datos};
  // Sin la guía de bienvenida ni la entrada animada del sitio dentro del panel.
  try { localStorage.setItem('dz-walkthrough-seen', '1'); sessionStorage.setItem('dz-entered', '1'); } catch (e) {}
  var adorno = function (n) { return n.nodeType === 1 && (n.tagName.toLowerCase() === 'svg' || n.getAttribute('aria-hidden') === 'true'); };
  function ir(el, centro) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    scrollTo({ top: r.top + scrollY - (centro ? innerHeight / 2 - r.height / 2 : 0), behavior: centro ? 'smooth' : 'auto' });
  }
  function enfocarSeccion(id) {
    document.querySelectorAll('[data-pz-foco]').forEach(function (n) { n.removeAttribute('data-pz-foco'); });
    var el = id && document.getElementById(id);
    if (!el) return;
    ${miniatura ? '' : "el.setAttribute('data-pz-foco', '');"}
    ir(el, false);
  }
  addEventListener('load', function () { enfocarSeccion(D.seccion); if (D.editar) parent.postMessage({ pzListo: true }, '*'); });
  // Cambia solo el texto del elemento y conserva sus íconos.
  function ponerTexto(n, v) {
    var t = Array.prototype.find.call(n.childNodes, function (c) { return c.nodeType === 3 && c.nodeValue.trim(); });
    if (t) { t.nodeValue = v; return; }
    var hijo = Array.prototype.find.call(n.children, function (c) { return !adorno(c); });
    if (hijo && n.tagName.toLowerCase() === 'a') return ponerTexto(hijo, v);
    Array.prototype.slice.call(n.childNodes).forEach(function (c) { if (!adorno(c)) n.removeChild(c); });
    n.appendChild(document.createTextNode(v));
  }
  addEventListener('message', function (e) {
    var d = e.data;
    if (!d) return;
    if (typeof d.pzSeccion === 'string') enfocarSeccion(d.pzSeccion);
    if (typeof d.pzCampo === 'string') {
      document.querySelectorAll('[data-pz-campo-foco]').forEach(function (n) { n.removeAttribute('data-pz-campo-foco'); });
      var n = document.querySelector('[data-pz-clave="' + CSS.escape(d.pzCampo) + '"]');
      if (n) { n.setAttribute('data-pz-campo-foco', ''); ir(n, true); }
    }
    if (d.pzValor && typeof d.pzValor.clave === 'string') {
      var el = document.querySelector('[data-pz-clave="' + CSS.escape(d.pzValor.clave) + '"]');
      if (!el) return;
      if (d.pzValor.tipo === 'imagen' && d.pzValor.src) { el.removeAttribute('srcset'); el.src = d.pzValor.src; }
      else if (typeof d.pzValor.texto === 'string') ponerTexto(el, d.pzValor.texto);
    }
  });
  if (D.editar) {
    var capa;
    var campo = function (t) { var n = t && t.closest && t.closest('[data-pz-clave]'); return n && !/^(ul|ol)$/i.test(n.tagName) ? n : null; };
    document.addEventListener('mouseover', function (e) {
      var n = campo(e.target);
      if (!capa) { capa = document.createElement('div'); capa.id = 'pz-capa'; capa.appendChild(document.createElement('span')); document.body.appendChild(capa); }
      if (!n) { capa.style.display = 'none'; return; }
      var r = n.getBoundingClientRect();
      // Se mueve con transform (no con left/top) para animar solo lo que no recalcula el layout.
      capa.style.cssText = 'display:block;transform:translate(' + (r.left + scrollX - 4) + 'px,' + (r.top + scrollY - 4) + 'px);width:' + (r.width + 8) + 'px;height:' + (r.height + 8) + 'px';
      capa.className = r.top < 28 ? 'abajo' : '';
      capa.firstChild.textContent = (D.nombres[n.getAttribute('data-pz-clave')] || 'Campo') + ' · Editar';
    });
    // Tocar un elemento abre su campo en el panel. Nada navega dentro de la vista.
    document.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var n = campo(e.target);
      var s = e.target.closest && e.target.closest('section[id], header[id], footer[id], aside[id]');
      if (n || s) parent.postMessage({ pzElegir: n ? n.getAttribute('data-pz-clave') : '', seccion: s ? s.id : '' }, '*');
    }, true);
  } else {
    addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }, true);
  }
})();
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
