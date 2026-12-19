// Comportamiento del editor en el navegador: elegir secciones, escribir con la
// vista en vivo, guardar solo, subir fotos, publicar y volver a versiones.

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];

export function iniciarEditor() {
  const ed = $('[data-editor]');
  if (!ed || ed.dataset.listo) return;
  ed.dataset.listo = '1';
  const sitio = ed.dataset.sitio!, ruta = ed.dataset.ruta!;
  const editable = ed.dataset.editable === 'true';
  const iframe = $<HTMLIFrameElement>('[data-vista]', ed)!;
  const marco = $('[data-marco]', ed)!, lienzo = $('[data-lienzo]', ed)!;
  const estado = $('[data-estado]', ed)!, aviso = $('[data-aviso]', ed)!;
  const publicarBtn = $<HTMLButtonElement>('[data-publicar]', ed);
  const cuenta = $('[data-pendientes]', ed);
  const enviar = (m: unknown) => iframe.contentWindow?.postMessage(m, '*');
  const escritorio = () => matchMedia('(min-width: 64rem)').matches;

  // ── avisos breves ──
  let tAviso = 0;
  const avisar = (texto: string, tipo: 'ok' | 'error' = 'ok') => {
    aviso.textContent = texto; aviso.dataset.tipo = tipo; aviso.hidden = false;
    clearTimeout(tAviso); tAviso = window.setTimeout(() => (aviso.hidden = true), 4500);
  };

  try { const a = sessionStorage.getItem('pz-aviso'); if (a) { sessionStorage.removeItem('pz-aviso'); avisar(a); } } catch {}
  const recargar = (texto: string) => { try { sessionStorage.setItem('pz-aviso', texto); } catch {} location.reload(); };

  // ── tamaño de la vista ──
  let dispositivo: 'escritorio' | 'celular' = 'escritorio';
  const ajustar = () => {
    const cs = getComputedStyle(lienzo);
    const w = lienzo.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = lienzo.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (dispositivo === 'celular') {
      // En celular o tablet la vista se ve tal cual en la pantalla; en escritorio, en un marco de teléfono.
      const e = escritorio() ? Math.min(1, h / 844, w / 390) : 1;
      const ancho = escritorio() ? 390 : w, alto = escritorio() ? 844 : h;
      Object.assign(iframe.style, { width: ancho + 'px', height: alto + 'px', transform: `scale(${e})` });
      Object.assign(marco.style, { width: ancho * e + 'px', height: alto * e + 'px' });
    } else {
      const e = Math.min(1, w / 1280);
      Object.assign(iframe.style, { width: '1280px', height: h / e + 'px', transform: `scale(${e})` });
      Object.assign(marco.style, { width: 1280 * e + 'px', height: h + 'px' });
    }
    marco.classList.toggle('es-celular', dispositivo === 'celular');
  };
  new ResizeObserver(ajustar).observe(lienzo);
  $$<HTMLButtonElement>('[data-dispositivo]', ed).forEach((b, _, todos) => b.addEventListener('click', () => {
    dispositivo = b.dataset.dispositivo as typeof dispositivo;
    todos.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    ajustar();
  }));
  // ── pantalla dividida: el divisor se arrastra (o se mueve con flechas) y se recuerda ──
  const divisor = $('[data-divisor]', ed);
  const MIN = 320, MAX = 640;
  const fijar = (px: number) => {
    const v = Math.round(Math.min(MAX, Math.max(MIN, px)));
    ed.style.setProperty('--lateral', v + 'px');
    divisor?.setAttribute('aria-valuenow', String(v));
    try { localStorage.setItem('pz-lateral', String(v)); } catch {}
  };
  try { const g = Number(localStorage.getItem('pz-lateral')); if (g) fijar(g); } catch {}
  divisor?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    divisor.setPointerCapture(e.pointerId);
    ed.classList.add('arrastrando');
    const mover = (m: PointerEvent) => fijar(m.clientX - ed.getBoundingClientRect().left);
    const soltar = () => { ed.classList.remove('arrastrando'); divisor.removeEventListener('pointermove', mover); divisor.removeEventListener('pointerup', soltar); };
    divisor.addEventListener('pointermove', mover);
    divisor.addEventListener('pointerup', soltar);
  });
  divisor?.addEventListener('keydown', (e) => {
    const actual = Number(divisor.getAttribute('aria-valuenow'));
    const paso = e.shiftKey ? 64 : 16;
    if (e.key === 'ArrowLeft') fijar(actual - paso);
    else if (e.key === 'ArrowRight') fijar(actual + paso);
    else if (e.key === 'Home') fijar(MIN);
    else if (e.key === 'End') fijar(MAX);
    else return;
    e.preventDefault();
  });
  divisor?.addEventListener('dblclick', () => fijar(400));

  // Celular: un modo a la vez (editar o ver la página).
  const modo = (m: 'editar' | 'ver') => {
    ed.dataset.modo = m;
    $$('[data-modo]', ed).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.modo === m)));
    requestAnimationFrame(m === 'ver' ? ajustar : () => crecer(ed));
  };
  $$('[data-modo]', ed).forEach((b) => b.addEventListener('click', () => modo(b.dataset.modo as 'editar' | 'ver')));
  modo('editar');
  if (!escritorio()) dispositivo = 'celular';
  $$('[data-dispositivo]', ed).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.dispositivo === dispositivo)));
  ajustar();

  // Los textos crecen con su contenido (se mide al mostrarse: oculto mide 0).
  const crecer = (raiz: ParentNode) => $$<HTMLTextAreaElement>('textarea', raiz).forEach((t) => {
    if (!t.offsetParent) return;
    t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px';
  });
  $$('details', ed).forEach((d) => d.addEventListener('toggle', () => crecer(d)));

  // ── navegación del lateral ──
  const indice = $('[data-indice]', ed)!;
  const abrir = (id: string | null, enfocar = true) => {
    indice.hidden = !!id;
    $$('[data-panel]', ed).forEach((p) => (p.hidden = p.dataset.panel !== id));
    const u = new URL(location.href);
    id ? u.searchParams.set('s', id) : u.searchParams.delete('s');
    history.replaceState(history.state, '', u);
    enviar({ pzSeccion: id ?? '' });
    if (enfocar) (id ? $(`[data-panel="${CSS.escape(id)}"] h1`, ed) : $('h1', indice))?.setAttribute('tabindex', '-1');
    if (enfocar) (id ? $(`[data-panel="${CSS.escape(id)}"] h1`, ed) : $('h1', indice))?.focus({ preventScroll: true });
    $('[data-lateral]', ed)!.scrollTop = 0;
    if (id) crecer($(`[data-panel="${CSS.escape(id)}"]`, ed)!);
  };
  $$('[data-ir]', ed).forEach((b) => b.addEventListener('click', () => abrir(b.dataset.ir!)));
  $$('[data-indice-volver]', ed).forEach((b) => b.addEventListener('click', () => abrir(null)));
  $<HTMLSelectElement>('[data-pagina]', ed)!.addEventListener('change', (e) => {
    location.href = `/sitio/${sitio}/editar?pagina=${encodeURIComponent((e.target as HTMLSelectElement).value)}`;
  });

  // Elegir un elemento tocándolo en la vista.
  const elegirCampo = (clave: string, seccion: string) => {
    const campo = $(`.ed-campo[data-clave="${CSS.escape(clave)}"]`, ed);
    const panel = campo?.closest<HTMLElement>('[data-panel]')?.dataset.panel ?? seccion;
    if (!panel) return;
    abrir(panel, false);
    if (!escritorio()) modo('editar');
    if (!campo) return;
    campo.closest('details')?.setAttribute('open', '');
    campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    campo.classList.add('destello');
    setTimeout(() => campo.classList.remove('destello'), 1200);
    $<HTMLElement>('textarea, input:not([type=hidden]):not([type=file])', campo)?.focus({ preventScroll: true });
  };
  addEventListener('message', (e) => {
    if (e.source !== iframe.contentWindow || !e.data) return;
    if (typeof e.data.pzElegir === 'string') elegirCampo(e.data.pzElegir, String(e.data.seccion ?? ''));
    if (e.data.pzListo) { const s = new URL(location.href).searchParams.get('s'); if (s) enviar({ pzSeccion: s }); }
  });
  const inicial = ed.dataset.elegida;
  if (inicial && $(`[data-panel="${CSS.escape(inicial)}"]`, ed)) abrir(inicial, false);

  // ── valores ──
  const valorDe = (c: HTMLElement): unknown => {
    const parte = (p: string) => $<HTMLInputElement>(`[data-parte="${p}"]`, c);
    switch (c.dataset.tipo) {
      case 'enlace': {
        const v: { texto: string; enlace?: string } = { texto: parte('texto')!.value };
        const w = parte('whatsapp'), m = parte('correo'), x = parte('externo');
        if (w) v.enlace = `https://wa.me/${w.value.replace(/\D/g, '')}${w.dataset.extra ?? ''}`;
        if (m) v.enlace = `mailto:${m.value.trim()}`;
        if (x) v.enlace = x.value.trim();
        return v;
      }
      case 'imagen': return { src: parte('src')!.value, alt: parte('alt')!.value };
      case 'numero': return { valor: Number(parte('valor')!.value) };
      default: return parte('texto')!.value;
    }
  };
  const textoVisible = (c: HTMLElement) => c.dataset.tipo === 'enlace' ? $<HTMLInputElement>('[data-parte="texto"]', c)!.value : (c.dataset.tipo === 'numero' ? null : $<HTMLTextAreaElement>('[data-parte="texto"]', c)?.value ?? null);
  const medir = (c: HTMLElement) => {
    const max = Number(c.dataset.max), t = $('textarea', c) as HTMLTextAreaElement | null;
    if (!max || !t) return;
    const largo = t.value.trim().length, uso = Math.min(100, Math.round((largo / max) * 100));
    const m = $('.ed-medidor', c)!;
    m.classList.toggle('casi', uso >= 90); m.classList.toggle('pasado', largo > max);
    ($('i', m) as HTMLElement).style.setProperty('--uso', uso + '%');
    $('[data-cuenta]', m)!.textContent = largo > max ? `${largo} de ${max} · sobran ${largo - max}` : `${largo} de ${max}`;
  };
  $$('.ed-campo', ed).forEach(medir);

  // ── guardado automático ──
  const pendienteGuardar = new Map<string, unknown>();
  let tGuardar = 0, guardando = false;
  const ponerEstado = (t: string, clase = '') => { estado.textContent = t; estado.className = 'ed-estado ' + clase; };
  const ponerPendientes = (n: number) => {
    if (!publicarBtn || !cuenta) return;
    publicarBtn.disabled = n === 0; cuenta.hidden = n === 0; cuenta.textContent = String(n);
    const sp = $('[data-sin-publicar]', ed); if (sp) sp.hidden = n === 0;
  };
  const guardar = async () => {
    if (guardando || !pendienteGuardar.size) return;
    guardando = true;
    const valores = Object.fromEntries(pendienteGuardar); pendienteGuardar.clear();
    ponerEstado('Guardando…', 'guardando');
    try {
      const r = await fetch(`/sitio/${sitio}/guardar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ruta, valores }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      for (const clave of Object.keys(valores)) {
        const c = $(`.ed-campo[data-clave="${CSS.escape(clave)}"]`, ed)!;
        const err = $('.ed-error', c)!, msg = d.errores?.[clave];
        err.hidden = !msg; err.textContent = msg ? msg.join(' ') : '';
        c.classList.toggle('con-error', !!msg);
      }
      const hayErrores = Object.keys(d.errores ?? {}).length > 0;
      ponerEstado(hayErrores ? 'Revisa los campos marcados' : 'Cambios guardados', hayErrores ? 'error' : 'ok');
      if (typeof d.pendientes === 'number') ponerPendientes(d.pendientes);
    } catch (e) {
      Object.entries(valores).forEach(([k, v]) => pendienteGuardar.has(k) || pendienteGuardar.set(k, v));
      ponerEstado('Sin guardar', 'error');
      avisar((e as Error).message || 'No se pudo guardar. Revisa tu conexión.', 'error');
    } finally {
      guardando = false;
      if (pendienteGuardar.size) tGuardar = window.setTimeout(guardar, 1500);
    }
  };
  const cambio = (c: HTMLElement) => {
    medir(c);
    const valor = valorDe(c);
    enviar({ pzValor: { clave: c.dataset.clave, tipo: c.dataset.tipo, texto: textoVisible(c), src: (valor as any)?.src } });
    pendienteGuardar.set(c.dataset.clave!, valor);
    ponerEstado('Escribiendo…', 'guardando');
    clearTimeout(tGuardar); tGuardar = window.setTimeout(guardar, 700);
    const nombre = c.closest('details')?.querySelector('.ed-elemento-nombre');
    if (nombre && c.dataset.tipo === 'titulo') nombre.textContent = textoVisible(c) || nombre.textContent;
  };
  if (editable) $$('.ed-campo', ed).forEach((c) => {
    c.addEventListener('input', (e) => {
      const t = e.target as HTMLElement;
      if (t.matches('textarea')) crecer(c);
      if (!t.matches('[data-subir]')) cambio(c);
    });
    c.addEventListener('focusin', () => enviar({ pzCampo: c.dataset.clave }));
    c.addEventListener('mouseenter', () => escritorio() && enviar({ pzCampo: c.dataset.clave }));
    $<HTMLInputElement>('[data-subir]', c)?.addEventListener('change', async (e) => {
      const archivo = (e.target as HTMLInputElement).files?.[0];
      if (archivo) await subirFoto(c, archivo);
      (e.target as HTMLInputElement).value = '';
    });
  });
  addEventListener('beforeunload', (e) => { if (pendienteGuardar.size || guardando) e.preventDefault(); });

  // ── fotos: se reducen en el navegador antes de subir ──
  const subirFoto = async (c: HTMLElement, archivo: File) => {
    const etiqueta = $('[data-subir-texto]', c)!;
    const minimo = Number(c.dataset.ancho) || 0;
    etiqueta.textContent = 'Preparando foto…';
    try {
      const bmp = await createImageBitmap(archivo);
      if (minimo && bmp.width < minimo) throw new Error(`Esta foto mide ${bmp.width} px de ancho y aquí se necesitan al menos ${minimo} px para que no se vea borrosa.`);
      const ancho = Math.min(bmp.width, Math.max(minimo * 2, 1600), 2400);
      const lienzoFoto = document.createElement('canvas');
      lienzoFoto.width = ancho; lienzoFoto.height = Math.round((bmp.height * ancho) / bmp.width);
      lienzoFoto.getContext('2d')!.drawImage(bmp, 0, 0, lienzoFoto.width, lienzoFoto.height);
      const blob = await new Promise<Blob | null>((ok) => lienzoFoto.toBlob(ok, 'image/webp', 0.85));
      if (!blob) throw new Error('No pudimos leer esa foto. Prueba con otra en JPG o PNG.');
      etiqueta.textContent = 'Subiendo…';
      const datos = new FormData(); datos.append('foto', new File([blob], 'foto.webp', { type: blob.type }));
      const r = await fetch(`/sitio/${sitio}/foto`, { method: 'POST', body: datos });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      $<HTMLInputElement>('[data-parte="src"]', c)!.value = d.src;
      $<HTMLImageElement>('[data-muestra]', c)!.src = d.src;
      cambio(c);
      avisar('Foto lista. Recuerda describirla.');
    } catch (e) {
      avisar((e as Error).message || 'No se pudo subir la foto.', 'error');
    } finally { etiqueta.textContent = 'Cambiar foto'; }
  };

  // ── guía de primer uso: se muestra una vez por navegador ──
  const guia = $<HTMLElement>('[data-guia]', ed);
  if (guia) {
    let vista = false;
    try { vista = localStorage.getItem('pz-guia') === '1'; } catch {}
    guia.hidden = vista;
    $('[data-guia-cerrar]', guia)?.addEventListener('click', () => {
      guia.hidden = true;
      try { localStorage.setItem('pz-guia', '1'); } catch {}
    });
  }

  // ── publicar, descartar, versiones ──
  const accion = async (cuerpo: object, ok: string, alTerminar?: () => Promise<void>) => {
    await guardar();
    const r = await fetch(`/sitio/${sitio}/publicar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { avisar(d.error || 'No se pudo completar.', 'error'); return null; }
    await alTerminar?.();
    recargar(d.reconstruido === false ? 'Guardado como publicado. Tu sitio se actualizará cuando Digitize termine de conectarlo.' : ok);
    return d;
  };
  publicarBtn?.addEventListener('click', async () => {
    // El botón se vuelve carga y luego check (botón → carga → listo).
    publicarBtn.disabled = true; publicarBtn.dataset.fase = 'cargando'; publicarBtn.setAttribute('aria-busy', 'true');
    ponerEstado('Publicando…', 'guardando');
    const d = await accion({ accion: 'publicar' }, 'Publicado. Tu sitio se actualiza en 1 a 2 minutos.', async () => {
      publicarBtn.dataset.fase = 'listo'; publicarBtn.removeAttribute('aria-busy'); ponerEstado('Publicado');
      try { localStorage.setItem('pz-guia', '1'); } catch {} // ya sabe publicar: no hace falta la guía
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await new Promise((ok) => setTimeout(ok, 900));
    });
    if (!d) { publicarBtn.disabled = false; delete publicarBtn.dataset.fase; publicarBtn.removeAttribute('aria-busy'); ponerEstado('Cambios guardados'); }
  });
  // ── listas: agregar, quitar y ordenar elementos ──
  $$<HTMLButtonElement>('[data-lista-accion]', ed).forEach((b) => b.addEventListener('click', async () => {
    const lista = b.closest<HTMLElement>('[data-lista]')!.dataset.lista!;
    const accionLista = b.dataset.listaAccion!;
    const indice = Number(b.closest<HTMLElement>('[data-indice]')?.dataset.indice ?? 0);
    if (accionLista === 'quitar' && b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.lastChild!.textContent = '¿Seguro? Quitar'; return; }
    await guardar();
    b.disabled = true; ponerEstado('Guardando…', 'guardando');
    const r = await fetch(`/sitio/${sitio}/lista`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ruta, lista, accion: accionLista, indice }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { b.disabled = false; ponerEstado('Cambios guardados'); avisar(d.error || 'No se pudo cambiar la lista.', 'error'); return; }
    // Abre el elemento que se movió o el nuevo al volver.
    const abrir = accionLista === 'agregar' ? d.cantidad : accionLista === 'subir' ? indice - 1 : accionLista === 'bajar' ? indice + 1 : 0;
    try { if (abrir) sessionStorage.setItem('pz-abrir', `${lista}[${abrir}]`); } catch {}
    recargar(accionLista === 'agregar' ? 'Elemento agregado. Cámbiale los textos y la foto.' : accionLista === 'quitar' ? 'Elemento quitado.' : 'Orden cambiado.');
  }));
  try {
    const abrir = sessionStorage.getItem('pz-abrir'); sessionStorage.removeItem('pz-abrir');
    const el = abrir ? $<HTMLDetailsElement>(`[data-elemento="${CSS.escape(abrir)}"]`, ed) : null;
    if (el) { el.open = true; el.scrollIntoView({ block: 'center' }); }
  } catch {}

  const dialogo = $<HTMLDialogElement>('[data-dialogo="historial"]', ed)!;
  $('[data-abrir="historial"]', ed)!.addEventListener('click', () => dialogo.showModal());
  $('[data-cerrar]', dialogo)!.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close(); });
  $('[data-descartar]', dialogo)?.addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = 'Sí, descartar'; b.classList.add('peligro'); return; }
    await accion({ accion: 'descartar' }, 'Listo. Volviste a lo que está publicado.');
  });
  $$<HTMLButtonElement>('[data-restaurar]', dialogo).forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = 'Sí, volver y publicar'; return; }
    b.disabled = true;
    if (!(await accion({ accion: 'restaurar', id: Number(b.dataset.restaurar) }, 'Listo. Tu sitio vuelve a esa versión en 1 a 2 minutos.'))) b.disabled = false;
  }));
}
