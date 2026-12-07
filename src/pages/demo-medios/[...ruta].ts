import type { APIRoute } from 'astro';
import { demoActivo, medioDemo } from '../../lib/demo';

// Solo modo demo (desarrollo): sirve las fotos guardadas en memoria.
export const GET: APIRoute = ({ params }) => {
  const m = demoActivo() ? medioDemo(params.ruta ?? '') : undefined;
  return m ? new Response(m.datos, { headers: { 'Content-Type': m.tipo } }) : new Response('No encontrado', { status: 404 });
};
