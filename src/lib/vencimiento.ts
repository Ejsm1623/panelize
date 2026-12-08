// Vencimiento del panel: cuánto falta y cómo avisar. Sin correos ni tareas
// programadas: el cliente lo ve al entrar y Digitize lo ve en Clientes.
export const AVISAR_DIAS = 30;
/** WhatsApp Business de Digitize (público, el mismo del sitio). */
export const WHATSAPP_DIGITIZE = '50764929166';

/** Días que faltan para que venza (negativo si ya venció); null si no vence. */
export function diasParaVencer(activoHasta: string | null | undefined, hoy = new Date()): number | null {
  if (!activoHasta) return null;
  const fin = Date.UTC(+activoHasta.slice(0, 4), +activoHasta.slice(5, 7) - 1, +activoHasta.slice(8, 10));
  const panama = new Date(hoy.getTime() - 5 * 3600e3);
  const inicio = Date.UTC(panama.getUTCFullYear(), panama.getUTCMonth(), panama.getUTCDate());
  return Math.round((fin - inicio) / 864e5);
}

export const porVencer = (dias: number | null) => dias !== null && dias >= 0 && dias <= AVISAR_DIAS;

export const fechaLarga = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-PA', { day: 'numeric', month: 'long', year: 'numeric' });

export const textoRenovar = (nombre: string, activoHasta: string) =>
  `Hola. El panel para editar el sitio ${nombre} vence el ${fechaLarga(activoHasta)}. ¿Lo renovamos para que sigas actualizándolo tú?`;
