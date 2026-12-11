-- Panelize · el cliente ya no escribe directo en la base.
-- Antes, una llamada directa a la API con la sesión del cliente podía guardar
-- cualquier ruta, campo o valor (incluidos campos bloqueados o enlaces
-- inseguros), fechar publicaciones para saltarse el límite diario, firmar como
-- otra persona o subir fotos más pesadas que su plan. Ahora solo el servidor del
-- panel escribe, con la clave secreta, después de validar todo y de comprobar
-- con la sesión del cliente que puede editar ese sitio (puede_editar).
-- La lectura sigue igual: cada quien ve solo sus sitios (RLS de 0001).

revoke insert, update, delete on public.contenidos from authenticated;
revoke insert on public.publicaciones from authenticated;
drop policy if exists "crear contenido" on public.contenidos;
drop policy if exists "cambiar contenido" on public.contenidos;
drop policy if exists "borrar contenido" on public.contenidos;
drop policy if exists "publicar" on public.publicaciones;
drop policy if exists "subir fotos de mis sitios" on storage.objects;

-- Publicaciones: la fecha la pone la base, el contenido tiene tope y las
-- publicaciones del mismo sitio se cuentan de a una (sin carreras).
create or replace function public.limitar_publicaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
declare maximo int; hechas int;
begin
  perform 1 from public.sitios s where s.id = new.sitio_id for update;
  new.publicado_en := now();
  if pg_column_size(new.contenido) > 1048576 then
    raise exception 'limite_tamano';
  end if;
  select s.max_publicaciones_dia into maximo from public.sitios s where s.id = new.sitio_id;
  select count(*) into hechas from public.publicaciones p where p.sitio_id = new.sitio_id and p.publicado_en >= public.inicio_del_dia();
  if hechas >= maximo then
    raise exception 'limite_publicaciones' using detail = maximo::text;
  end if;
  return new;
end;
$$;

-- Guardados: igual, con la fecha de la base y de a uno por sitio.
create or replace function public.limitar_guardados() returns trigger
language plpgsql security definer set search_path = '' as $$
declare maximo int; hechos int;
begin
  perform 1 from public.sitios s where s.id = new.sitio_id for update;
  new.actualizado_en := now();
  if pg_column_size(new.valor) > 8192 then
    raise exception 'limite_tamano';
  end if;
  select s.max_guardados_dia into maximo from public.sitios s where s.id = new.sitio_id;
  select count(*) into hechos from public.registro r where r.sitio_id = new.sitio_id and r.tipo = 'guardado' and r.en >= public.inicio_del_dia();
  if hechos >= maximo then
    raise exception 'limite_guardados' using detail = maximo::text;
  end if;
  insert into public.registro (sitio_id, tipo) values (new.sitio_id, 'guardado');
  delete from public.registro r where r.sitio_id = new.sitio_id and r.en < now() - interval '2 days';
  return new;
end;
$$;
