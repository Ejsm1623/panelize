-- Permisos explícitos de la API para usuarios con sesión.
-- Supabase está dejando de darlos por defecto a tablas nuevas; sin ellos la API
-- responde 42501. Las reglas RLS de 0001 siguen decidiendo qué filas ve cada quien.
grant select on public.sitios, public.miembros, public.contenidos, public.publicaciones to authenticated;
grant insert, update, delete on public.contenidos to authenticated;
grant insert on public.publicaciones to authenticated;
