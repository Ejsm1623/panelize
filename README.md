# Panelize

CMS propio de Digitize para webs exprés. Escanea el HTML publicado de un sitio
(hecho con la [plantilla semántica](docs/GUIA-PLANTILLA.md)) y arma solo el panel
del cliente: cambia contenido y media, nunca estructura ni diseño.

- **Panel**: Astro en servidor sobre Vercel (`panel.digitizepanama.com`).
- **Datos, login y archivos**: Supabase (Postgres con reglas por sitio, entrada con código de 6 dígitos por correo).
- **Sitios de clientes**: siguen estáticos; nunca consultan el panel ni la base.

## Estado (v0.1)

- Entrada con código, lista de sitios, escaneo en dos niveles (secciones → campos) del sitio publicado.
- Vista de lectura de cada sección. Edición, vista previa y publicación vienen después.

## Desarrollo

```bash
pnpm install
pnpm dev      # sin variables muestra el aviso de configuración
pnpm test     # escáner contra el HTML real de digitizepanama.com
pnpm build
```

Variables en `.env.example`. Pasos de puesta en marcha en [docs/puesta-en-marcha.md](docs/puesta-en-marcha.md).

## Estructura

- `src/lib/escaner/` núcleo del escáner (tipos de campo como clases, estándares de sección).
- `src/lib/sitios.ts` lectura del sitio publicado.
- `src/middleware.ts` sesión y protección de rutas.
- `supabase/migrations/` esquema y reglas (RLS).
