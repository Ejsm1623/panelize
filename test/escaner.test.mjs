import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escanear, escanearSecciones, escanearSeccion, aplicar, limpiarHtml } from '../src/lib/escaner/panelize-core.mjs';

const pagina = (n) => readFileSync(new URL(`./fixtures/digitize-${n}.html`, import.meta.url), 'utf8');
const esperado = { inicio: 'portada', servicios: 'servicios', proyectos: 'proyectos', nosotros: 'nosotros', contacto: 'contacto' };

for (const [n, tipo] of Object.entries(esperado)) {
  test(`${n}: una sección estándar y sin avisos`, () => {
    const s = escanearSecciones(pagina(n));
    assert.equal(s.length, 1);
    assert.equal(s[0].id, n);
    assert.equal(s[0].seccion, tipo);
    assert.deepEqual(escanear(pagina(n)).avisos, []);
  });
}

test('proyectos: 8 tarjetas con nombre; las capturas fijan su proporción', () => {
  const g = escanearSeccion(pagina('proyectos'), 'proyectos');
  const lista = g.campos.find((c) => c.tipo === 'lista');
  assert.equal(lista.elementos.length, 8);
  const imagenes = lista.elementos.flat().filter((c) => c.tipo === 'imagen');
  assert.ok(imagenes.length >= 4);
  for (const item of lista.elementos) assert.ok(item.some((c) => c.tipo === 'titulo'));
  for (const img of imagenes) assert.equal(img.proporcion, '800:538');
});

test('lo bloqueado no aparece (formulario, logos, menú)', () => {
  const todo = JSON.stringify(escanear(pagina('contacto'))) + JSON.stringify(escanear(pagina('inicio')));
  assert.ok(!todo.includes('Han confiado'));
  assert.ok(!todo.includes('¿Cómo prefieres hablar?'));
});

test('aplicar cambia el título sin tocar el resto', () => {
  const html = pagina('inicio');
  const nuevo = aplicar(html, { 'inicio/h1': 'Webs que trabajan por tu negocio.' });
  const r = escanearSeccion(nuevo, 'inicio');
  assert.equal(r.campos.find((c) => c.clave === 'inicio/h1').valor, 'Webs que trabajan por tu negocio.');
  assert.equal(r.campos.length, escanearSeccion(html, 'inicio').campos.length);
});

test('un texto con etiquetas se escribe como texto, nunca como código', () => {
  const html = pagina('inicio');
  const nuevo = aplicar(html, { 'inicio/p1': 'Hola <script>alert(1)</script> <img src=x onerror=alert(1)>' });
  assert.ok(!nuevo.includes('<script>alert(1)'));
  assert.ok(!nuevo.includes('<img src=x'));
  assert.ok(nuevo.includes('&lt;script&gt;'));
});

test('el formato permitido solo deja negrita, cursiva y saltos', () => {
  assert.equal(limpiarHtml('<strong>Hola</strong> <a href="javascript:x">y</a><br/>'), '<strong>Hola</strong> &lt;a href="javascript:x"&gt;y&lt;/a&gt;<br>');
  assert.equal(limpiarHtml('<b onclick="x">a</b>'), '&lt;b onclick="x"&gt;a</b>');
});

test('límites: estándar por tipo, la sección puede cambiarlo y lo publicado nunca queda bloqueado', () => {
  const html = (cuerpo) => `<!doctype html><html><head><title>x</title></head><body>${cuerpo}</body></html>`;
  const campos = (cuerpo) => escanear(html(cuerpo)).grupos[0].campos;
  const [h1, p, a] = campos(`<section id="portada" data-pz-seccion="portada"><h1>${'a'.repeat(66)}</h1><p>${'b'.repeat(153)}</p><a href="#contacto">Escríbenos</a></section>`);
  assert.equal(h1.max, 70); // estándar h1
  assert.equal(p.max, 160); // la portada fija p: 160
  assert.equal(a.max, 25); // botón
  const [largo] = campos(`<section id="extra"><p>${'c'.repeat(250)}</p></section>`);
  assert.equal(largo.max, 250); // ya publicado más largo: ese largo manda
  const [corto] = campos(`<section id="otra"><h2>Hola</h2></section>`);
  assert.equal(corto.max, 60);
});

test('texto corto antes de un título: etiqueta sobre el título, máximo 30', () => {
  const html = `<!doctype html><html><head><title>x</title></head><body><section id="s"><p>Proyectos</p><h2>Lo que hicimos</h2><p>Texto normal debajo.</p></section></body></html>`;
  const [eti, , normal] = escanear(html).grupos[0].campos;
  assert.equal(eti.etiqueta, 'Etiqueta sobre el título');
  assert.equal(eti.max, 30);
  assert.equal(eti.clave, 's/p1'); // la clave no cambia
  assert.equal(normal.etiqueta, 'Texto');
});

test('aplicar nunca escribe enlaces ni medios con esquemas inseguros', async () => {
  const { aplicar, escanear } = await import('../src/lib/escaner/panelize-core.mjs');
  const html = '<section id="s" data-pz-seccion="contacto"><h2>Hola</h2><a href="https://wa.me/50760000000">Escríbenos</a><img src="/a.webp" alt="Foto" width="10" height="10"></section>';
  const campos = escanear(html).grupos.flatMap((g) => g.campos);
  const enlace = campos.find((c) => c.tipo === 'enlace');
  const imagen = campos.find((c) => c.tipo === 'imagen');
  const salida = aplicar(html, { [enlace.clave]: { enlace: 'javascript:alert(1)' }, [imagen.clave]: { src: 'data:image/svg+xml,<svg onload=alert(1)>' } });
  assert.ok(!salida.includes('javascript:'));
  assert.ok(!salida.includes('data:image'));
  const bien = aplicar(html, { [enlace.clave]: { enlace: 'mailto:hola@ejemplo.com' } });
  assert.ok(bien.includes('mailto:hola@ejemplo.com'));
});
