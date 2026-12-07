-- Alta del primer sitio (piloto): digitizepanama.com.
-- 1) En Supabase → Authentication → Users → "Add user" → "Send invitation"
--    (o "Create new user") con tu correo.
-- 2) Cambia el correo de abajo y corre esto en el SQL Editor.
with s as (
  insert into public.sitios (nombre, dominio, rutas)
  values ('Digitize Panamá', 'https://digitizepanama.com', '{/,/servicios/,/proyectos/,/nosotros/,/contacto/}')
  returning id
)
insert into public.miembros (sitio_id, usuario_id, rol)
select s.id, u.id, 'dueno' from s, auth.users u where lower(u.email) = lower('TU_CORREO@ejemplo.com')
on conflict (sitio_id, usuario_id) do nothing;
