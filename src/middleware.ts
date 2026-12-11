import { defineMiddleware } from 'astro:middleware';
import { crearCliente } from './lib/supabase';
import { demoActivo, clienteDemo } from './lib/demo';
import { esAdmin } from './lib/admin';

const PUBLICAS = ['/entrar', '/configurar', '/api/publicado'];

export const onRequest = defineMiddleware(async (ctx, next) => {
  if (demoActivo()) {
    ctx.locals.supabase = clienteDemo();
    ctx.locals.usuario = ctx.url.pathname === '/entrar' ? null : { id: 'demo', email: 'demo@digitizepanama.com', admin: true };
    return next();
  }
  const cabeceras = new Headers();
  const supabase = crearCliente(ctx.request, ctx.cookies, cabeceras);
  ctx.locals.supabase = supabase;
  ctx.locals.usuario = null;

  const publica = PUBLICAS.some((p) => ctx.url.pathname === p || ctx.url.pathname.startsWith(p + '/'));
  if (!supabase) {
    if (!publica) return ctx.redirect('/configurar');
  } else {
    // getClaims verifica el token (y lo renueva si está por vencer).
    const { data } = await supabase.auth.getClaims();
    const c = data?.claims;
    if (c?.sub) ctx.locals.usuario = { id: c.sub, email: typeof c.email === 'string' ? c.email : undefined, admin: esAdmin(c as any) };
    if (!ctx.locals.usuario && !publica) return ctx.redirect('/entrar');
    // Clientes y altas: solo cuentas marcadas como de Digitize (no basta el correo).
    if (ctx.url.pathname.startsWith('/admin') && !ctx.locals.usuario?.admin) return ctx.redirect('/');
  }

  const respuesta = await next();
  cabeceras.forEach((v, k) => respuesta.headers.set(k, v));
  // Nada del panel debe quedar en caché compartida.
  respuesta.headers.set('Cache-Control', 'private, no-store');
  return respuesta;
});
