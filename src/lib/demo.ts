// Solo en desarrollo con PZ_DEMO=1: un usuario, un sitio y una base en memoria
// para revisar el panel sin Supabase. Nunca se activa en producción (import.meta.env.DEV).
const SITIO = {
  id: '00000000-0000-4000-8000-000000000001', nombre: 'Digitize Panamá', dominio: process.env.PZ_DEMO_DOMINIO || 'http://localhost:4500',
  rutas: ['/', '/servicios/', '/proyectos/', '/nosotros/', '/contacto/'], activo_hasta: '2027-12-06',
};
const g = globalThis as any;
const LIMITES = { max_publicaciones_dia: 20, max_guardados_dia: 1500, max_fotos: 150, max_fotos_dia: 30, max_peso_foto_mb: 4, max_almacenamiento_mb: 300 };
const db = (g.__pzDemo ??= {
  sitios: [{ ...SITIO, ...LIMITES }, ...(process.env.PZ_DEMO_SITIOS === '2' ? [{ ...SITIO, ...LIMITES, max_publicaciones_dia: 1, id: '00000000-0000-4000-8000-000000000002', nombre: 'Pacific Fast Car', dominio: 'https://pacificfastcar.com', activo_hasta: '2026-01-01' }] : [])],
  sitios_privado: [{ sitio_id: SITIO.id, deploy_hook: 'https://api.vercel.com/v1/integrations/deploy/demo' }],
  miembros: [{ sitio_id: SITIO.id, usuario_id: 'demo', rol: 'dueno' }] as any[], contenidos: [] as any[], publicaciones: [] as any[], medios: new Map<string, { tipo: string; datos: Uint8Array }>(), id: 1,
});
export const medioDemo = (ruta: string) => db.medios.get(ruta);
export const PREFIJO_DEMO = 'http://localhost:4400/demo-medios/';
const CLAVES: Record<string, string[]> = { contenidos: ['sitio_id', 'ruta', 'clave'], sitios: ['dominio'], sitios_privado: ['sitio_id'], miembros: ['sitio_id', 'usuario_id'] };

function tabla(nombre: string) {
  const filtros: ((x: any) => boolean)[] = [];
  let orden: [string, boolean] | null = null, limite = Infinity, accion: 'select' | 'delete' | 'update' = 'select', cambios: any = null, contar = false, soloCuenta = false;
  const filas = () => {
    let f = (db[nombre] ?? []).filter((x: any) => filtros.every((ok) => ok(x)));
    if (orden) { const [k, asc] = orden; f = [...f].sort((a: any, b: any) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : b.id - a.id) * (asc ? 1 : -1)); }
    return f.slice(0, limite);
  };
  const resultado = () => {
    if (accion === 'delete') { const quitar = new Set(filas()); db[nombre] = db[nombre].filter((x: any) => !quitar.has(x)); return { error: null }; }
    if (accion === 'update') { filas().forEach((x: any) => Object.assign(x, cambios)); return { error: null }; }
    const f = filas();
    return { data: soloCuenta ? null : f, count: contar ? f.length : null, error: null };
  };
  const q: any = {
    select: (_?: string, o?: { count?: string; head?: boolean }) => ((contar = !!o?.count), (soloCuenta = !!o?.head), q),
    eq: (k: string, v: unknown) => (filtros.push((x) => x[k] === v), q),
    gte: (k: string, v: any) => (filtros.push((x) => x[k] >= v), q),
    in: (k: string, v: any[]) => (filtros.push((x) => v.includes(x[k])), q),
    order: (k: string, o?: { ascending?: boolean }) => ((orden = [k, o?.ascending !== false]), q), limit: (n: number) => ((limite = n), q),
    maybeSingle: async () => ({ data: filas()[0] ?? null, error: null }),
    single: async () => ({ data: filas()[0] ?? null, error: null }),
    delete: () => ((accion = 'delete'), q),
    update: (c: any) => ((accion = 'update'), (cambios = c), q),
    then: (ok: any) => ok(resultado()),
    upsert: (nuevas: any) => {
      const claves = CLAVES[nombre] ?? ['id'];
      const guardadas = [nuevas].flat().map((n: any) => {
        const t = (db[nombre] ??= []);
        const i = t.findIndex((x: any) => claves.every((k) => x[k] === n[k]));
        if (i >= 0) return Object.assign(t[i], n);
        const fila = nombre === 'sitios' ? { id: crypto.randomUUID(), ...LIMITES, ...n } : n;
        t.push(fila); return fila;
      });
      const r: any = Promise.resolve({ error: null });
      r.select = () => ({ single: async () => ({ data: guardadas[0], error: null }) });
      return r;
    },
    insert: async (n: any) => {
      for (const x of [n].flat()) db[nombre].push(nombre === 'publicaciones' ? { ...x, id: db.id++, publicado_en: new Date().toISOString() } : x);
      return { error: null };
    },
  };
  return q;
}

const fotosDe = (sitio: string) => [...db.medios.entries()].filter(([r]) => r.startsWith(sitio + '/'));
const hoyPanama = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
function rpc(f: string, a: { sitio?: string; dominio?: string }) {
  if (f === 'puede_editar' || f === 'puede_subir_foto') return { data: db.sitios.some((x: any) => x.id === a.sitio), error: null };
  if (f === 'uso') {
    const s = db.sitios.find((x: any) => x.id === a.sitio); const fotos = fotosDe(a.sitio!);
    return { data: s && {
      publicaciones_hoy: db.publicaciones.filter((p: any) => p.sitio_id === a.sitio && new Date(Date.parse(p.publicado_en) - 5 * 3600e3).toISOString().slice(0, 10) === hoyPanama()).length,
      max_publicaciones: s.max_publicaciones_dia, fotos: fotos.length, max_fotos: s.max_fotos, max_peso_foto_mb: s.max_peso_foto_mb,
      almacenamiento_mb: Math.round(fotos.reduce((t, [, m]) => t + m.datos.length, 0) / 104857.6) / 10, max_almacenamiento_mb: s.max_almacenamiento_mb,
    }, error: null };
  }
  const id = f === 'publicado_por_dominio' ? db.sitios.find((x: any) => x.dominio === a.dominio)?.id : a.sitio;
  return { data: db.publicaciones.filter((p: any) => p.sitio_id === id).at(-1)?.contenido ?? null, error: null };
}

export const demoActivo = () => import.meta.env.DEV && process.env.PZ_DEMO === '1';
export const clienteDemo = () => ({
  from: tabla,
  rpc: async (f: string, a: any) => rpc(f, a),
  storage: { from: () => ({
    upload: async (ruta: string, f: File) => { db.medios.set(ruta, { tipo: f.type, datos: new Uint8Array(await f.arrayBuffer()) }); return { error: null }; },
    getPublicUrl: (ruta: string) => ({ data: { publicUrl: PREFIJO_DEMO + ruta } }),
    list: async (sitio: string) => ({ data: fotosDe(sitio).map(([r, m]) => ({ name: r.split('/').pop(), metadata: { size: m.datos.length } })), error: null }),
  }) },
  auth: {
    signOut: async () => ({}),
    admin: {
      createUser: async ({ email }: { email: string }) => ({ data: { user: { id: 'u-' + email } }, error: null }),
      listUsers: async () => ({ data: { users: [] }, error: null }),
      getUserById: async (id: string) => ({ data: { user: { id, email: id === 'demo' ? 'demo@digitizepanama.com' : id.replace(/^u-/, '') } }, error: null }),
    },
  },
}) as any;
