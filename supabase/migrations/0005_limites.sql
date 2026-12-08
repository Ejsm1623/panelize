-- Panelize · límites de uso por sitio (anti-spam). Se aplica solo al desplegar.
-- Todo se controla en la base: aunque alguien llame la API directo, no puede pasarlos.
--   max_publicaciones_dia  publicaciones (y vueltas a versiones) por día, hora de Panamá
--   max_guardados_dia      cambios de campos guardados por día
--   max_fotos / max_fotos_dia   fotos en total y nuevas por día
--   max_peso_foto_mb            peso de cada foto (el bucket corta en 5 MB)
--   max_almacenamiento_mb       espacio total de fotos del sitio
-- Digitize ajusta cada valor por sitio desde el panel (Clientes).
--   cada valor guardado pesa como mucho 8 KB

alter table public.sitios
  add column if not exists max_publicaciones_dia int not null default 1 check (max_publicaciones_dia between 0 and 100),
  add column if not exists max_guardados_dia int not null default 1500 check (max_guardados_dia between 0 and 20000),
  add column if not exists max_fotos int not null default 150 check (max_fotos between 0 and 2000),
  add column if not exists max_fotos_dia int not null default 30 check (max_fotos_dia between 0 and 500),
  add column if not exists max_peso_foto_mb numeric(4,1) not null default 4 check (max_peso_foto_mb between 0.5 and 5),
  add column if not exists max_almacenamiento_mb int not null default 300 check (max_almacenamiento_mb between 0 and 10000);

-- El sitio de Digitize (piloto) no queda limitado a una publicación mientras se prueba.
update public.sitios set max_publicaciones_dia = 20 where dominio = 'https://digitizepanama.com' and max_publicaciones_dia = 1;

create table if not exists public.registro (
  id bigint generated always as identity primary key,
  sitio_id uuid not null references public.sitios on delete cascade,
  tipo text not null,
  en timestamptz not null default now()
);
create index if not exists registro_sitio_idx on public.registro (sitio_id, tipo, en);
alter table public.registro enable row level security; -- sin políticas: nadie la lee por la API
revoke all on public.registro from anon, authenticated;

create or replace function public.inicio_del_dia() returns timestamptz
language sql stable set search_path = '' as $$
  select (date_trunc('day', now() at time zone 'America/Panama')) at time zone 'America/Panama';
$$;

create or replace function public.limitar_publicaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
declare maximo int; hechas int;
begin
  select s.max_publicaciones_dia into maximo from public.sitios s where s.id = new.sitio_id;
  select count(*) into hechas from public.publicaciones p where p.sitio_id = new.sitio_id and p.publicado_en >= public.inicio_del_dia();
  if hechas >= maximo then
    raise exception 'limite_publicaciones' using detail = maximo::text;
  end if;
  return new;
end;
$$;
drop trigger if exists limitar_publicaciones on public.publicaciones;
create trigger limitar_publicaciones before insert on public.publicaciones
  for each row execute function public.limitar_publicaciones();

create or replace function public.limitar_guardados() returns trigger
language plpgsql security definer set search_path = '' as $$
declare maximo int; hechos int;
begin
  if pg_column_size(new.valor) > 8192 then
    raise exception 'limite_tamano';
  end if;
  select s.max_guardados_dia into maximo from public.sitios s where s.id = new.sitio_id;
  select count(*) into hechos from public.registro r where r.sitio_id = new.sitio_id and r.tipo = 'guardado' and r.en >= public.inicio_del_dia();
  if hechos >= maximo then
    raise exception 'limite_guardados' using detail = maximo::text;
  end if;
  insert into public.registro (sitio_id, tipo) values (new.sitio_id, 'guardado');
  -- Limpieza: el registro solo necesita el día en curso.
  delete from public.registro r where r.sitio_id = new.sitio_id and r.en < now() - interval '2 days';
  return new;
end;
$$;
drop trigger if exists limitar_guardados on public.contenidos;
create trigger limitar_guardados before insert or update on public.contenidos
  for each row execute function public.limitar_guardados();

-- Fotos: además de poder editar, el sitio debe tener cupo.
create or replace function public.puede_subir_foto(sitio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.puede_editar(sitio)
    and (select count(*) from storage.objects o where o.bucket_id = 'medios' and o.name like sitio::text || '/%')
        < (select s.max_fotos from public.sitios s where s.id = sitio)
    and (select count(*) from storage.objects o where o.bucket_id = 'medios' and o.name like sitio::text || '/%' and o.created_at >= public.inicio_del_dia())
        < (select s.max_fotos_dia from public.sitios s where s.id = sitio)
    and (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o where o.bucket_id = 'medios' and o.name like sitio::text || '/%')
        < (select s.max_almacenamiento_mb::bigint * 1048576 from public.sitios s where s.id = sitio);
$$;
revoke execute on function public.puede_subir_foto(uuid) from public, anon;
grant execute on function public.puede_subir_foto(uuid) to authenticated;

drop policy if exists "subir fotos de mis sitios" on storage.objects;
create policy "subir fotos de mis sitios" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'medios'
    and coalesce((select public.puede_subir_foto(
      case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then ((storage.foldername(name))[1])::uuid end
    )), false)
  );

-- Lo que el panel muestra: cuánto queda hoy.
create or replace function public.uso(sitio uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not public.es_miembro(sitio) then null else jsonb_build_object(
    'publicaciones_hoy', (select count(*) from public.publicaciones p where p.sitio_id = sitio and p.publicado_en >= public.inicio_del_dia()),
    'max_publicaciones', s.max_publicaciones_dia,
    'fotos', (select count(*) from storage.objects o where o.bucket_id = 'medios' and o.name like sitio::text || '/%'),
    'max_fotos', s.max_fotos,
    'max_peso_foto_mb', s.max_peso_foto_mb,
    'almacenamiento_mb', round((select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o where o.bucket_id = 'medios' and o.name like sitio::text || '/%') / 1048576.0, 1),
    'max_almacenamiento_mb', s.max_almacenamiento_mb
  ) end
  from public.sitios s where s.id = sitio;
$$;
revoke execute on function public.uso(uuid) from public, anon;
grant execute on function public.uso(uuid) to authenticated;

-- Datos privados de cada sitio (enlace de reconstrucción). Sin políticas: solo
-- el servidor del panel los lee, con la clave secreta.
create table if not exists public.sitios_privado (
  sitio_id uuid primary key references public.sitios on delete cascade,
  deploy_hook text check (deploy_hook ~ '^https://api\.(vercel|cloudflare)\.com/')
);
alter table public.sitios_privado enable row level security;
revoke all on public.sitios_privado from anon, authenticated;

-- El build del sitio del cliente pide lo publicado por su dominio (sin variables en su proyecto).
create or replace function public.publicado_por_dominio(dominio text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select p.contenido from public.publicaciones p join public.sitios s on s.id = p.sitio_id
  where s.dominio = rtrim(publicado_por_dominio.dominio, '/')
  order by p.publicado_en desc, p.id desc limit 1;
$$;
revoke execute on function public.publicado_por_dominio(text) from public;
grant execute on function public.publicado_por_dominio(text) to anon, authenticated;
