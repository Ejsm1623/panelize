// Panelize · prototipo v0.2
// El escáner no conoce los tipos de campo: recorre el HTML y le pregunta a cada
// clase registrada si el elemento es suyo. Sumar una opción = sumar una clase.
// Los datos (esquema y contenido) siguen siendo JSON plano.
import { parse, serialize } from 'parse5';
import { SECCIONES } from './secciones.mjs';

// ── utilidades de DOM ───────────────────────────────────────────────
export const attr = (n, k) => n.attrs?.find((a) => a.name === k)?.value;
export const setAttr = (n, k, v) => {
  const a = n.attrs.find((x) => x.name === k);
  if (a) a.value = String(v); else n.attrs.push({ name: k, value: String(v) });
};
// Destinos que el núcleo acepta al escribir en el HTML, venga el valor de donde
// venga (panel, base o build del sitio): nunca javascript:, data: ni similares.
export const ENLACE_SEGURO = /^(https:\/\/|mailto:|tel:|#|\/(?!\/))/;
export const MEDIO_SEGURO = /^(https:\/\/|\/(?!\/)|http:\/\/localhost(:\d+)?\/)/;
export const elementos = (n) => (n.childNodes || []).filter((c) => c.tagName);
// Texto que lee una persona: sin íconos ni adornos ocultos (aria-hidden).
export const texto = (n) => (n.nodeName === '#text' ? n.value : (n.childNodes || []).filter((c) => !c.tagName || !esAdorno(c)).map(texto).join(''));
export const limpio = (s = '') => s.replace(/\s+/g, ' ').trim();
// Cambia el texto y conserva los adornos (íconos svg, marcas con aria-hidden).
const esAdorno = (c) => c.tagName === 'svg' || attr(c, 'aria-hidden') === 'true';
const ponerTexto = (n, v) => {
  const hijos = n.childNodes || [];
  const i = hijos.findIndex((c) => c.nodeName === '#text' && c.value.trim());
  const nuevo = { nodeName: '#text', value: String(v), parentNode: n };
  const quedan = hijos.filter((c) => c.tagName && esAdorno(c));
  if (i < 0) { n.childNodes = [...quedan, nuevo]; return; }
  const antes = hijos.slice(0, i).filter((c) => c.tagName && esAdorno(c));
  n.childNodes = [...antes, nuevo, ...quedan.filter((c) => !antes.includes(c))];
};
// Texto con formato: solo negrita, cursiva y salto de línea, sin atributos.
// Todo lo demás se escapa, así un valor nunca inyecta código en el sitio.
export const limpiarHtml = (v = '') => String(v)
  .replace(/&(?![a-z]+;|#\d+;)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/&lt;(\/?)(strong|em|b|i)&gt;/gi, (_, c, t) => `<${c}${t.toLowerCase()}>`)
  .replace(/&lt;br\s*\/?&gt;/gi, '<br>');
const ponerHtml = (n, v) => {
  const body = parse(`<body>${limpiarHtml(v)}</body>`).childNodes[1].childNodes[1];
  n.childNodes = body.childNodes.map((c) => ((c.parentNode = n), c));
};
// Largo máximo por tipo de texto (estándar de Panelize, ver docs/GUIA-PLANTILLA.md):
// títulos que caben en 1 o 2 líneas, párrafos de 2 a 4 líneas de 50–75 caracteres
// (largo de línea legible) y botones de 2 a 4 palabras. Una sección puede fijar
// otro largo con `limites`. Si lo publicado ya es más largo, ese largo manda:
// el cliente nunca queda sin poder guardar lo que ya tenía.
export const ESTANDAR = { h1: 70, h2: 60, h3: 50, h4: 50, h5: 50, h6: 50, p: 200, figcaption: 120, dd: 200, dt: 60, enlace: 25, horario: 60, antetitulo: 30 };
const limite = (tipo, s, ctx) => Math.max(ctx?.limites?.[tipo] ?? ESTANDAR[tipo] ?? 200, limpio(s).length);
const EN_LINEA = new Set(['strong', 'em', 'b', 'i', 'br', 'span', 'small', 'a']);
const soloEnLinea = (n) => elementos(n).every((c) => esAdorno(c) || (EN_LINEA.has(c.tagName) && soloEnLinea(c)));
const tieneTipados = (n) => elementos(n).some((c) => c.tagName === 'data' || c.tagName === 'time');

// ── tipos de campo ──────────────────────────────────────────────────
// Todas las clases tienen la misma forma:
//   static detecta(nodo, ctx)  ¿este elemento es mío?
//   leer(nodo, ctx)            campo en JSON plano (clave, tipo, etiqueta, valor, límites, ayuda)
//   validar(valor, campo)      [] o mensajes claros para el cliente
//   aplicar(nodo, valor)       escribe el valor en el HTML
class TipoCampo {
  static tipo = 'campo';
  static prefijo = 'campo';
  validar() { return []; }
}

class Titulo extends TipoCampo {
  static tipo = 'titulo';
  static detecta = (n) => /^h[1-6]$/.test(n.tagName);
  leer(n, ctx) {
    const valor = limpio(texto(n));
    const max = limite(n.tagName, valor, ctx);
    return { tipo: 'titulo', prefijo: n.tagName, etiqueta: n.tagName === 'h1' ? 'Título principal' : n.tagName === 'h2' ? 'Título' : 'Subtítulo', valor, max };
  }
  validar(v, c) {
    const e = [];
    if (!limpio(v)) e.push(`${c.etiqueta}: no puede quedar vacío; es lo primero que se lee.`);
    if (v.length > c.max) e.push(`${c.etiqueta}: tiene ${v.length} caracteres y caben ${c.max}. Prueba una frase más corta para que no se parta en el celular.`);
    return e;
  }
  aplicar(n, v) { ponerTexto(n, v); }
}

class Texto extends TipoCampo {
  static tipo = 'texto';
  static detecta = (n) => ['p', 'figcaption', 'dd', 'dt'].includes(n.tagName) && !tieneTipados(n) && soloEnLinea(n) && !!limpio(texto(n));
  leer(n, ctx) {
    const valor = limpio(texto(n));
    const enriquecido = elementos(n).some((c) => !esAdorno(c));
    const cita = ctx.padre?.tagName === 'blockquote';
    // Un texto corto justo antes de un título es la etiqueta que va sobre él ("Proyectos").
    const hermanos = elementos(n.parentNode || {}).filter((c) => !esAdorno(c));
    const siguiente = hermanos[hermanos.indexOf(n) + 1];
    const sobreTitulo = n.tagName === 'p' && !cita && valor.length <= ESTANDAR.antetitulo && /^h[1-3]$/.test(siguiente?.tagName ?? '');
    return {
      tipo: enriquecido ? 'texto-enriquecido' : 'texto',
      prefijo: cita ? 'cita' : n.tagName,
      etiqueta: cita ? 'Cita' : n.tagName === 'figcaption' ? 'Autor o pie' : sobreTitulo ? 'Etiqueta sobre el título' : 'Texto',
      valor: enriquecido ? serialize(n).trim() : valor,
      max: Math.max(sobreTitulo ? ESTANDAR.antetitulo : ctx.limites?.p ?? ESTANDAR[n.tagName] ?? ESTANDAR.p, valor.length),
    };
  }
  validar(v, c) {
    const largo = limpio(String(v).replace(/<[^>]+>/g, '')).length;
    return largo > c.max ? [`${c.etiqueta}: tiene ${largo} caracteres y caben ${c.max}. Si necesitas decir más, pídenos otra sección.`] : [];
  }
  // Solo un texto que ya tenía formato acepta formato; el resto se escribe como texto.
  aplicar(n, v) { elementos(n).some((c) => !esAdorno(c)) && /<[a-z]/i.test(v) ? ponerHtml(n, v) : ponerTexto(n, v); }
}

class Enlace extends TipoCampo {
  static tipo = 'enlace';
  static detecta = (n) => n.tagName === 'a' && attr(n, 'href') !== undefined;
  static destino(href = '') {
    if (href.startsWith('https://wa.me/')) return 'whatsapp';
    if (href.startsWith('mailto:')) return 'correo';
    if (href.startsWith('tel:')) return 'telefono';
    if (href.startsWith('#') || href.startsWith('/')) return 'interno';
    return 'externo';
  }
  leer(n) {
    const valor = limpio(texto(n));
    return { tipo: 'enlace', prefijo: 'a', etiqueta: 'Botón o enlace', valor, enlace: attr(n, 'href'), destino: Enlace.destino(attr(n, 'href')), max: limite('enlace', valor) };
  }
  validar(v, c) {
    const e = [];
    if (v.texto !== undefined && !limpio(v.texto)) e.push('El botón necesita un texto, por ejemplo "Reserva por WhatsApp".');
    if (v.texto && v.texto.length > c.max) e.push(`El texto del botón tiene ${v.texto.length} caracteres y caben ${c.max}.`);
    if (v.enlace && c.destino === 'whatsapp' && !/^https:\/\/wa\.me\/\d{8,15}(\?.*)?$/.test(v.enlace)) e.push('El número de WhatsApp debe ir con código de país y sin espacios, por ejemplo 50760000000.');
    if (v.enlace && c.destino === 'correo' && !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.enlace)) e.push('Ese correo no parece válido. Revisa que tenga @ y dominio.');
    if (v.enlace && c.destino === 'externo' && !/^https:\/\//.test(v.enlace)) e.push('Los enlaces externos deben empezar con https://');
    else if (v.enlace && !ENLACE_SEGURO.test(v.enlace)) e.push('Ese enlace no es válido. Usa una dirección que empiece con https://');
    return e;
  }
  aplicar(n, v) { if (v.texto) ponerTexto(n, v.texto); if (v.enlace && ENLACE_SEGURO.test(v.enlace)) setAttr(n, 'href', v.enlace); }
}

class Imagen extends TipoCampo {
  static tipo = 'imagen';
  static detecta = (n) => n.tagName === 'img';
  leer(n, ctx) {
    const w = Number(attr(n, 'width')), h = Number(attr(n, 'height'));
    if (!w || !h) ctx.aviso('imagen sin width/height: no se puede fijar el recorte.');
    // Una imagen dentro de un bloque decorativo (aria-hidden) puede llevar alt vacío.
    if (!attr(n, 'alt') && !ctx.decorativo) ctx.aviso('imagen sin alt.');
    return { tipo: 'imagen', prefijo: 'img', etiqueta: 'Imagen', valor: attr(n, 'src'), alt: attr(n, 'alt'), proporcion: w && h ? `${w}:${h}` : null, anchoMinimo: w || null };
  }
  validar(v, c) {
    const e = [];
    if (v.alt !== undefined && !limpio(v.alt)) e.push('Describe la imagen en pocas palabras. Ayuda a Google y a personas con lectores de pantalla.');
    if (v.ancho && c.anchoMinimo && v.ancho < c.anchoMinimo) e.push(`La imagen mide ${v.ancho} px de ancho y aquí se necesitan al menos ${c.anchoMinimo} px para que no se vea borrosa.`);
    if (v.peso && v.peso > 8 * 1024 * 1024) e.push('La imagen pesa más de 8 MB. Súbela en menor tamaño o como JPG.');
    return e;
  }
  aplicar(n, v) { if (v.src && MEDIO_SEGURO.test(v.src)) setAttr(n, 'src', v.src); if (v.alt) setAttr(n, 'alt', v.alt); }
}

class Valor extends TipoCampo {
  static tipo = 'numero';
  static detecta = (n) => n.tagName === 'data';
  leer(n) { return { tipo: 'numero', prefijo: 'valor', etiqueta: 'Valor o precio', valor: Number(attr(n, 'value')), muestra: limpio(texto(n)) }; }
  validar(v) { return Number.isFinite(Number(v.valor)) && Number(v.valor) >= 0 ? [] : ['Escribe solo el número, sin símbolos. Ejemplo: 45']; }
  aplicar(n, v) { setAttr(n, 'value', v.valor); ponerTexto(n, v.muestra ?? `$${v.valor}`); }
}

class Horario extends TipoCampo {
  static tipo = 'horario';
  static detecta = (n) => n.tagName === 'time';
  leer(n) {
    const fecha = attr(n, 'datetime');
    return { tipo: fecha ? 'fecha' : 'texto', prefijo: 'horario', etiqueta: 'Horario o fecha', valor: fecha || limpio(texto(n)), max: limite('horario', texto(n)) };
  }
  aplicar(n, v) { attr(n, 'datetime') !== undefined ? setAttr(n, 'datetime', v) : ponerTexto(n, v); }
}

class Video extends TipoCampo {
  static tipo = 'video';
  static detecta = (n) => n.tagName === 'video';
  leer(n) { return { tipo: 'video', prefijo: 'video', etiqueta: 'Video', valor: attr(n, 'src') }; }
  aplicar(n, v) { if (typeof v === 'string' && MEDIO_SEGURO.test(v)) setAttr(n, 'src', v); }
}

// Orden = prioridad. Para sumar un tipo: escribir la clase y agregarla aquí.
export const TIPOS = [Titulo, Texto, Enlace, Imagen, Valor, Horario, Video];

// ── listas ──────────────────────────────────────────────────────────
// Los adornos (íconos, aria-hidden) no cuentan: cada ítem puede llevar un ícono distinto.
const firma = (n) => elementos(n).filter((c) => !esAdorno(c)).map((c) => c.tagName + '(' + firma(c) + ')').join(',');
function esLista(n) {
  if (n.tagName !== 'ul' && n.tagName !== 'ol') return false;
  const items = elementos(n).filter((c) => c.tagName === 'li');
  // data-pz-repetible declara la lista aunque algún elemento tenga partes opcionales.
  if (attr(n, 'data-pz-repetible') !== undefined) return items.length > 0;
  return items.length > 0 && new Set(items.map(firma)).size === 1;
}

// ── opciones de estilo cerradas ─────────────────────────────────────
// La plantilla declara qué puede cambiar el cliente en cada sección:
//   data-pz-estilos="titulo:normal|grande; fondo:claro|oscuro"
// Cada opción sale de los tokens del diseño (CSS de la plantilla), nunca de
// valores libres. El valor elegido se guarda como data-pz-estilo-<nombre>.
const NOMBRES_ESTILO = { titulo: 'Tamaño del título', fondo: 'Fondo', enfasis: 'Énfasis del texto', imagen: 'Posición de la imagen' };
const ETIQUETAS_OPCION = { normal: 'Normal', grande: 'Grande', claro: 'Claro', oscuro: 'Oscuro', destacado: 'Destacado', izquierda: 'Izquierda', derecha: 'Derecha' };
function leerEstilos(n) {
  const decl = attr(n, 'data-pz-estilos');
  if (!decl) return [];
  return decl.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [nombre, ops] = s.split(':').map((x) => x.trim());
    const opciones = ops.split('|').map((v) => ({ valor: v, etiqueta: ETIQUETAS_OPCION[v] || v }));
    return { nombre, etiqueta: NOMBRES_ESTILO[nombre] || nombre, opciones, valor: attr(n, `data-pz-estilo-${nombre}`) || opciones[0].valor };
  });
}

// ── recorrido ───────────────────────────────────────────────────────
const GRUPOS = new Set(['section', 'header', 'footer', 'aside']);
const buscarId = (n, id) => (attr(n, 'id') === id ? n : (n.childNodes || []).reduce((r, c) => r || buscarId(c, id), null));

export function recorrer(doc, alCampo = () => {}) {
  const avisos = [];
  const grupos = [];
  const seo = [];
  const html = doc.childNodes.find((c) => c.tagName === 'html');
  const head = elementos(html).find((c) => c.tagName === 'head');
  const body = elementos(html).find((c) => c.tagName === 'body');

  for (const c of elementos(head)) {
    if (c.tagName === 'title') {
      const f = { clave: 'seo/titulo', tipo: 'texto', etiqueta: 'Título en Google', valor: limpio(texto(c)), max: 60, ayuda: 'Lo que aparece en azul en Google. Incluye tu servicio y tu ciudad.' };
      seo.push(f); alCampo(f, c, Titulo);
    }
    if (c.tagName === 'meta' && attr(c, 'name') === 'description') {
      const f = { clave: 'seo/descripcion', tipo: 'texto', etiqueta: 'Descripción en Google', valor: attr(c, 'content'), max: 160, ayuda: 'El texto gris bajo el título en Google. Cuenta en una frase por qué elegirte.' };
      seo.push(f); alCampo(f, c, Texto);
    }
  }

  function campos(n, ambito, contador, salida, ctx) {
    for (const c of elementos(n)) {
      if (attr(c, 'data-pz') === 'bloqueado') continue;

      if (GRUPOS.has(c.tagName) && !ctx.grupo) {
        const id = attr(c, 'id');
        if (!id) { avisos.push(`<${c.tagName}> sin id: no se puede editar. Agrega un id estable.`); continue; }
        const tipoSeccion = attr(c, 'data-pz-seccion');
        const estandar = tipoSeccion ? SECCIONES[tipoSeccion] : null;
        if (tipoSeccion && !estandar) avisos.push(`${id}: data-pz-seccion="${tipoSeccion}" no es un estándar conocido.`);
        const ref = attr(c, 'aria-labelledby');
        const nombre = attr(c, 'aria-label') || (ref && limpio(texto(buscarId(doc, ref) || { childNodes: [] }))) || estandar?.nombre || id;
        const g = { id, nombre, seccion: tipoSeccion || null, ayuda: estandar?.ayuda || null, estilos: leerEstilos(c), campos: [] };
        grupos.push(g);
        campos(c, id, {}, g.campos, { grupo: g, limites: estandar?.limites, aviso: (m) => avisos.push(`${id}: ${m}`) });
        if (estandar) for (const falta of estandar.revisar(g.campos)) avisos.push(`${id} (${estandar.nombre}): ${falta}`);
        continue;
      }
      if (!ctx.grupo) { campos(c, ambito, contador, salida, ctx); continue; }

      if (esLista(c)) {
        const clave = `${ambito}/lista${(contador.lista = (contador.lista || 0) + 1)}`;
        const rango = attr(c, 'data-pz-repetible');
        const [min, max] = rango ? rango.split('-').map(Number) : [null, null];
        const lista = { clave, tipo: 'lista', etiqueta: 'Lista', repetible: !!rango, min, max, elementos: [] };
        elementos(c).filter((x) => x.tagName === 'li').forEach((li, i) => {
          const sub = [];
          campos(li, `${clave}[${i + 1}]`, {}, sub, { ...ctx, padre: li });
          if (!sub.length && limpio(texto(li))) {
            const f = { clave: `${clave}[${i + 1}]/texto`, ...new Texto().leer({ ...li, tagName: 'p' }, ctx) };
            sub.push(f); alCampo(f, li, Texto);
          }
          lista.elementos.push(sub);
        });
        lista.etiqueta = lista.elementos[0]?.some((f) => f.tipo === 'titulo') ? 'Lista de elementos' : lista.elementos[0]?.every((f) => f.tipo === 'enlace') ? 'Lista de enlaces' : 'Lista';
        salida.push(lista); alCampo(lista, c, null);
        continue;
      }

      const Tipo = TIPOS.find((T) => T.detecta(c, ctx));
      if (Tipo) {
        const instancia = new Tipo();
        const leido = instancia.leer(c, { ...ctx, padre: n });
        const k = leido.prefijo;
        contador[k] = (contador[k] || 0) + 1;
        const { prefijo, ...resto } = leido;
        const f = { clave: `${ambito}/${k}${contador[k] > 1 || !/^h[1-6]$/.test(k) ? (/\d$/.test(k) ? '-' : '') + contador[k] : ''}`, ...resto, ayuda: SECCIONES[ctx.grupo.seccion]?.ayudas?.[leido.tipo] || null };
        salida.push(f); alCampo(f, c, Tipo);
        continue;
      }
      // Contenedor sin significado propio: se atraviesa.
      campos(c, ambito, contador, salida, { ...ctx, padre: c, decorativo: ctx.decorativo || attr(c, 'aria-hidden') === 'true' });
    }
  }

  campos(body, '', {}, [], {});
  const vistos = new Set();
  for (const g of grupos) { if (vistos.has(g.id)) avisos.push(`id repetido: ${g.id}`); vistos.add(g.id); }
  return { version: 1, seo, grupos, avisos };
}

export const escanear = (html) => recorrer(parse(html));

/** Copia de la plantilla para la vista previa: cada campo lleva data-pz-clave,
 *  así el panel lo actualiza en vivo sin volver a escanear. */
export function anotar(html) {
  const doc = parse(html);
  recorrer(doc, (campo, nodo) => { if (nodo.attrs && nodo.tagName !== 'meta' && nodo.tagName !== 'title') setAttr(nodo, 'data-pz-clave', campo.clave); });
  return serialize(doc);
}

// ── escaneo en dos niveles ──────────────────────────────────────────
// Nivel 1 (rápido): solo secciones. Si una sección es estándar, ya se sabe su
// nombre, ayuda, tutorial y forma esperada; el panel puede prepararse sin leer
// el detalle. Nivel 2 (bajo demanda): los campos de una sola sección, cuando el
// cliente la abre o antes de publicar.
export function escanearSecciones(html) {
  const doc = parse(html);
  const secciones = [];
  const buscar = (n) => {
    for (const c of elementos(n)) {
      if (GRUPOS.has(c.tagName) && attr(c, 'id') && attr(c, 'data-pz') !== 'bloqueado') {
        const tipo = attr(c, 'data-pz-seccion') || null;
        const e = tipo ? SECCIONES[tipo] : null;
        const ref = attr(c, 'aria-labelledby');
        secciones.push({
          id: attr(c, 'id'),
          seccion: tipo,
          estandar: !!e,
          etiqueta: e?.nombre ?? null,
          nombre: attr(c, 'aria-label') || (ref && limpio(texto(buscarId(doc, ref) || { childNodes: [] }))) || e?.nombre || attr(c, 'id'),
          ayuda: e?.ayuda ?? null,
          consejo: e?.consejo ?? null,
          forma: e?.forma ?? null,
          detalle: 'pendiente',
        });
        continue;
      }
      buscar(c);
    }
  };
  buscar(doc);
  return secciones;
}

export function escanearSeccion(html, id) {
  const r = recorrer(parse(html));
  const g = r.grupos.find((x) => x.id === id);
  return g ? { ...g, etiqueta: SECCIONES[g.seccion]?.nombre ?? null, avisos: r.avisos.filter((a) => a.startsWith(id)) } : null;
}

/** Valida valores { clave: valor } contra el esquema. Devuelve { clave: [mensajes] }. */
export function validar(esquema, valores) {
  const errores = {};
  const visitar = (f) => {
    if (f.tipo === 'lista') return f.elementos.flat().forEach(visitar);
    if (!(f.clave in valores)) return;
    const T = TIPOS.find((X) => X.tipo === f.tipo) || (f.tipo === 'texto-enriquecido' ? Texto : f.tipo === 'fecha' ? Horario : f.tipo === 'texto' ? Texto : null);
    const m = T ? new T().validar(valores[f.clave], f) : [];
    if (m.length) errores[f.clave] = m;
  };
  [...esquema.seo, ...esquema.grupos.flatMap((g) => g.campos)].forEach(visitar);
  return errores;
}

/** Aplica valores { clave: valor } sobre la plantilla y devuelve el HTML final. */
export function aplicar(html, valores) {
  const doc = parse(html);
  // Opciones de estilo: claves "<seccion>#estilo:<nombre>".
  const porId = (n, id) => buscarId(n, id);
  for (const [k, v] of Object.entries(valores)) {
    const m = k.match(/^([^/#]+)#estilo:(\w+)$/);
    const sec = m && porId(doc, m[1]);
    if (sec) setAttr(sec, `data-pz-estilo-${m[2]}`, v);
  }
  recorrer(doc, (campo, nodo) => {
    if (campo.tipo !== 'lista' || !campo.repetible) return;
    const quiero = valores[`${campo.clave}#cantidad`];
    if (!quiero) return;
    const n = Math.min(Math.max(quiero, campo.min), campo.max);
    const items = elementos(nodo).filter((x) => x.tagName === 'li');
    while (items.length > n) nodo.childNodes.splice(nodo.childNodes.indexOf(items.pop()), 1);
    while (items.length < n) {
      const frag = parse(`<ul>${serialize({ nodeName: '#document-fragment', childNodes: [items.at(-1)] })}</ul>`).childNodes[0].childNodes[1].childNodes[0];
      const copia = elementos(frag)[0];
      copia.parentNode = nodo; nodo.childNodes.push(copia); items.push(copia);
    }
  });
  recorrer(doc, (campo, nodo, Tipo) => {
    const v = valores[campo.clave];
    if (v === undefined || !Tipo) return;
    if (nodo.tagName === 'meta') return setAttr(nodo, 'content', v);
    new Tipo().aplicar(nodo, v);
  });
  return serialize(doc);
}
