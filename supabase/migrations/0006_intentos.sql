-- Panelize · intentos de entrada (anti fuerza bruta del código de 6 dígitos).
-- Supabase limita por IP, pero todas las llamadas salen del servidor del panel,
-- así que el panel lleva su propia cuenta por correo y por IP del visitante.
-- Sin políticas ni permisos: solo el servidor la usa, con la clave secreta.
-- El correo se guarda como hash (sha-256), nunca en claro.
create table if not exists public.intentos (
  id bigint generated always as identity primary key,
  clave text not null,
  tipo text not null check (tipo in ('enviar', 'fallo')),
  en timestamptz not null default now()
);
create index if not exists intentos_clave_idx on public.intentos (clave, tipo, en);
alter table public.intentos enable row level security;
revoke all on public.intentos from anon, authenticated;
