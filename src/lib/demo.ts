// Solo en desarrollo con PZ_DEMO=1: un usuario, un sitio y una base en memoria
// para revisar el panel sin Supabase. Nunca se activa en producción (import.meta.env.DEV).
const SITIO = {
  id: '00000000-0000-4000-8000-000000000001', nombre: 'Digitize Panamá', dominio: process.env.PZ_DEMO_DOMINIO || 'http://localhost:4500',
  rutas: ['/', '/servicios/', '/proyectos/', '/nosotros/', '/contacto/'], activo_hasta: '2027-12-06',
};
const g = globalThis as any;
const db = (g.__pzDemo ??= { contenidos: [] as any[], publicaciones: [] as any[], medios: new Map<string, { tipo: string; datos: Uint8Array }>(), id: 1 });
export const medioDemo = (ruta: string) => db.medios.get(ruta);
export const PREFIJO_DEMO = 'http://localhost:4400/demo-medios/';

function tabla(nombre: string) {
  const filtros: [string, unknown][] = [];
  let orden: [string, boolean] | null = null, limite = Infinity, accion: 'select' | 'delete' = 'select';
  const filas = () => {
    let f = nombre === 'sitios' ? (process.env.PZ_DEMO_SITIOS === '2' ? [SITIO, { ...SITIO, id: '00000000-0000-4000-8000-000000000002', nombre: 'Pacific Fast Car', activo_hasta: '2026-01-01' }] : [SITIO]) : db[nombre];
    f = f.filter((x: any) => filtros.every(([k, v]) => x[k] === v));
    if (orden) { const [k, asc] = orden; f = [...f].sort((a: any, b: any) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : b.id - a.id) * (asc ? 1 : -1)); }
    return f.slice(0, limite);
  };
  const q: any = {
    select: () => q, eq: (k: string, v: unknown) => (filtros.push([k, v]), q),
    order: (k: string, o?: { ascending?: boolean }) => ((orden = [k, o?.ascending !== false]), q), limit: (n: number) => ((limite = n), q),
    maybeSingle: async () => ({ data: filas()[0] ?? null, error: null }),
    delete: () => ((accion = 'delete'), q),
    then: (ok: any) => {
      if (accion === 'delete') { const quitar = new Set(filas()); db[nombre] = db[nombre].filter((x: any) => !quitar.has(x)); return ok({ error: null }); }
      return ok({ data: filas(), error: null });
    },
    upsert: async (nuevas: any[]) => {
      for (const n of nuevas) {
        const i = db.contenidos.findIndex((x: any) => x.sitio_id === n.sitio_id && x.ruta === n.ruta && x.clave === n.clave);
        i >= 0 ? (db.contenidos[i] = n) : db.contenidos.push(n);
      }
      return { error: null };
    },
    insert: async (n: any) => {
      for (const x of [n].flat()) db[nombre].push(nombre === 'publicaciones' ? { ...x, id: db.id++, publicado_en: new Date().toISOString() } : x);
      return { error: null };
    },
  };
  return q;
}

export const demoActivo = () => import.meta.env.DEV && process.env.PZ_DEMO === '1';
export const clienteDemo = () => ({
  from: tabla,
  rpc: async (_: string, a: { sitio: string }) => ({ data: db.publicaciones.filter((p: any) => p.sitio_id === a.sitio).at(-1)?.contenido ?? null, error: null }),
  storage: { from: () => ({
    upload: async (ruta: string, f: File) => { db.medios.set(ruta, { tipo: f.type, datos: new Uint8Array(await f.arrayBuffer()) }); return { error: null }; },
    getPublicUrl: (ruta: string) => ({ data: { publicUrl: PREFIJO_DEMO + ruta } }),
  }) },
  auth: { signOut: async () => ({}) },
}) as any;
