-- Panelize · publicar, fotos y lectura de lo publicado.
-- Pegar en Supabase → SQL Editor → Run. Se puede correr más de una vez.
--
-- 1) publicado(sitio): la última publicación de un sitio. La lee el build del
--    sitio del cliente (sin sesión) para escribir el contenido en su HTML. Es
--    contenido que ya es público en la web, y el id del sitio no se adivina.
-- 2) Bucket "medios" (público) para las fotos que sube el cliente, en una
--    carpeta por sitio: medios/<id del sitio>/<archivo>.
-- 3) Solo quien puede editar un sitio sube fotos a su carpeta.

create or replace function public.publicado(sitio uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select p.contenido from public.publicaciones p
  where p.sitio_id = sitio order by p.publicado_en desc, p.id desc limit 1;
$$;
revoke execute on function public.publicado(uuid) from public;
grant execute on function public.publicado(uuid) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medios', 'medios', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "subir fotos de mis sitios" on storage.objects;
create policy "subir fotos de mis sitios" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'medios'
    and coalesce((select public.puede_editar(
      case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then ((storage.foldername(name))[1])::uuid end
    )), false)
  );
