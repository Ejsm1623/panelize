// Límite de intentos en /entrar, por correo y por IP del visitante.
// Supabase solo ve la IP del servidor del panel, así que su límite no basta.
import { createHash } from 'node:crypto';
import { clienteAdmin } from './admin';
import { demoActivo } from './demo';

const VENTANA_MIN = 15;
const MAXIMOS = {
  enviar: { correo: 5, ip: 20 },  // códigos pedidos en la ventana
  fallo: { correo: 5, ip: 30 },   // códigos equivocados en la ventana
} as const;
type Tipo = keyof typeof MAXIMOS;

const claves = (correo: string, ip: string | null) => ({
  correo: 'c:' + createHash('sha256').update(correo).digest('hex'),
  ip: ip ? 'i:' + createHash('sha256').update(ip).digest('hex') : null,
});

/** ¿Se puede intentar? Si la base no responde, deja pasar (Supabase tiene su propio límite). */
export async function puedeIntentar(tipo: Tipo, correo: string, ip: string | null) {
  const admin = clienteAdmin();
  if (demoActivo() || !admin) return true;
  const k = claves(correo, ip);
  const desde = new Date(Date.now() - VENTANA_MIN * 60e3).toISOString();
  const contar = async (clave: string) => {
    const { count, error } = await admin.from('intentos').select('id', { count: 'exact', head: true }).eq('clave', clave).eq('tipo', tipo).gte('en', desde);
    return error ? 0 : count ?? 0;
  };
  const [c, i] = await Promise.all([contar(k.correo), k.ip ? contar(k.ip) : 0]);
  return c < MAXIMOS[tipo].correo && i < MAXIMOS[tipo].ip;
}

export async function anotar(tipo: Tipo, correo: string, ip: string | null) {
  const admin = clienteAdmin();
  if (demoActivo() || !admin) return;
  const k = claves(correo, ip);
  await admin.from('intentos').insert([{ clave: k.correo, tipo }, ...(k.ip ? [{ clave: k.ip, tipo }] : [])]);
  // Limpieza: solo hace falta la última ventana.
  await admin.from('intentos').delete().lt('en', new Date(Date.now() - 24 * 3600e3).toISOString());
}

/** IP del visitante (Vercel la entrega en clientAddress). */
export function ipDe(obtener: () => string) {
  try { return obtener() || null; } catch { return null; }
}
