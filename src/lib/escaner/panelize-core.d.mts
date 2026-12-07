export function escanear(html: string): { seo: any[]; grupos: any[]; avisos: string[] };
export function escanearSecciones(html: string): Array<{ id: string; seccion: string | null; estandar: boolean; etiqueta: string | null; nombre: string; ayuda: string | null; consejo: string | null; forma: Record<string, number> | null; detalle: string }>;
export function escanearSeccion(html: string, id: string): { id: string; nombre: string; etiqueta: string | null; seccion: string | null; ayuda: string | null; estilos: any[]; campos: any[]; avisos: string[] } | null;
export function validar(esquema: any, valores: Record<string, unknown>): Record<string, string[]>;
export function aplicar(html: string, valores: Record<string, unknown>): string;
export function anotar(html: string): string;
export function limpiarHtml(v: string): string;
