// Un solo set (Lucide). Cada tipo de sección y de campo tiene su ícono.
const SECCION: Record<string, string> = {
  encabezado: 'panel-top', portada: 'sparkles', beneficios: 'circle-check', servicios: 'briefcase-business',
  proceso: 'list-ordered', galeria: 'images', testimonios: 'quote', precios: 'tag', faq: 'circle-help',
  llamado: 'megaphone', contacto: 'message-circle', pie: 'panel-bottom', proyectos: 'layout-grid', nosotros: 'users',
};
export const iconoSeccion = (tipo: string | null) => `lucide:${(tipo && SECCION[tipo]) || 'square'}`;

const PAGINA: Record<string, string> = { '/': 'house', servicios: 'briefcase-business', proyectos: 'layout-grid', nosotros: 'users', contacto: 'message-circle' };
export const iconoPagina = (ruta: string) => `lucide:${PAGINA[ruta === '/' ? '/' : ruta.replace(/\//g, '')] || 'file-text'}`;

const CAMPO: Record<string, string> = {
  titulo: 'type', texto: 'text-align-start', 'texto-enriquecido': 'text-align-start', enlace: 'mouse-pointer-click',
  imagen: 'image', numero: 'hash', horario: 'clock', fecha: 'clock', video: 'video', lista: 'list',
};
export const iconoCampo = (tipo: string) => `lucide:${CAMPO[tipo] || 'square'}`;

const DESTINO: Record<string, { icono: string; texto: string }> = {
  whatsapp: { icono: 'message-circle', texto: 'Abre WhatsApp' },
  correo: { icono: 'mail', texto: 'Abre el correo' },
  telefono: { icono: 'phone', texto: 'Llama por teléfono' },
  interno: { icono: 'arrow-right', texto: 'Lleva a otra parte de tu sitio' },
  externo: { icono: 'external-link', texto: 'Abre otro sitio' },
};
export const destino = (d: string) => DESTINO[d] ?? { icono: 'link', texto: 'Enlace' };
