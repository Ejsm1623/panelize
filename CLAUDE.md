# Panelize

- Gestor: **pnpm** (versión en `packageManager`). Nunca npm/npx.
- Antes de usar cualquier API de Astro, Vercel, Supabase o Resend, consulta Context7 (`/withastro/docs`, `/websites/vercel`, `/supabase/supabase`, `/websites/resend`). No escribas de memoria.
- Textos de la interfaz, commits y documentación en español. Nada técnico ante el cliente (ids, URLs, etiquetas, proporciones).
- Todo cambio va por PR con `pnpm test` y `pnpm build` en verde (workflow "Pruebas").
- Seguridad: solo la clave *publishable* de Supabase en el panel; la protección real son las reglas RLS de `supabase/migrations`. Toda tabla nueva lleva RLS y políticas con `(select auth.uid())`. Nunca claves en el repo.
- Las reglas de construcción de sitios escaneables están en `docs/GUIA-PLANTILLA.md`; si cambias el escáner, actualízala y suma pruebas en `test/`.
