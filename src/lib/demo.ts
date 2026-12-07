// Solo en desarrollo con PZ_DEMO=1: un usuario y un sitio de prueba para ver el
// panel sin Supabase. Nunca se activa en producción (import.meta.env.DEV).
const SITIO = {
  id: 'demo', nombre: 'Digitize Panamá', dominio: process.env.PZ_DEMO_DOMINIO || 'http://localhost:4500',
  rutas: ['/', '/servicios/', '/proyectos/', '/nosotros/', '/contacto/'], activo_hasta: '2027-12-06',
};
const consulta = (filas: any[]) => {
  const q: any = { select: () => q, order: () => q, eq: () => q,
    maybeSingle: async () => ({ data: filas[0] ?? null, error: null }),
    then: (ok: any) => ok({ data: filas, error: null }) };
  return q;
};
export const demoActivo = () => import.meta.env.DEV && process.env.PZ_DEMO === '1';
export const clienteDemo = () => ({
  from: () => consulta(process.env.PZ_DEMO_SITIOS === '2' ? [SITIO, { ...SITIO, id: 'demo2', nombre: 'Pacific Fast Car', activo_hasta: '2026-01-01' }] : [SITIO]),
  auth: { signOut: async () => ({}) },
}) as any;
