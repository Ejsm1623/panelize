// Escritura en la base: solo desde el servidor, con la clave secreta, y solo si
// la sesión del cliente puede editar ese sitio (miembro y panel vigente).
// Las reglas de la base ya no dejan que el cliente escriba directo (0007).
import { clienteAdmin } from './admin';

export async function escritor(locals: App.Locals, sitioId: string) {
  if (!locals.supabase || !locals.usuario) return null;
  const { data, error } = await locals.supabase.rpc('puede_editar', { sitio: sitioId });
  if (error || data !== true) return null;
  return clienteAdmin();
}

/** Mismo error que daba la base cuando el panel estaba vencido o sin permiso. */
export const SOLO_LECTURA = { code: '42501', message: 'solo lectura' };
