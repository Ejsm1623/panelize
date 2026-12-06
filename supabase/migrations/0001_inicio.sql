-- Panelize · esquema inicial.
-- Pegar en Supabase → SQL Editor → Run. Se puede correr una sola vez.
--
-- sitios        un sitio de cliente (dominio publicado + páginas que se escanean)
-- miembros      quién puede editar cada sitio
-- contenidos    borrador: lo que el cliente cambió, por página y clave de campo
-- publicaciones historial de lo publicado (para deshacer)
--
-- Reglas: cada persona solo ve y cambia los sitios donde es miembro. Las altas
-- de sitios y miembros las hace Digitize desde el SQL Editor (no desde el panel).

create table public.sitios (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  dominio text not null check (dominio ~ '^https://[^/]+$'),
  rutas text[] not null default '{/}',
  -- Fin del año de panel incluido o de la última renovación. Vencido = solo lectura.
  activo_hasta date,
  creado_en timestamptz not null default now()
);

create table public.miembros (
  sitio_id uuid not null references public.sitios on delete cascade,
  usuario_id uuid not null references auth.users on delete cascade,
  rol text not null default 'editor' check (rol in ('dueno', 'editor')),
  primary key (sitio_id, usuario_id)
);
create index miembros_usuario_idx on public.miembros (usuario_id);

create table public.contenidos (
  sitio_id uuid not null references public.sitios on delete cascade,
  ruta text not null,
  clave text not null,
  valor jsonb not null,
  actualizado_por uuid references auth.users on delete set null default auth.uid(),
  actualizado_en timestamptz not null default now(),
  primary key (sitio_id, ruta, clave)
);

create table public.publicaciones (
  id bigint generated always as identity primary key,
  sitio_id uuid not null references public.sitios on delete cascade,
  contenido jsonb not null,
  publicado_por uuid references auth.users on delete set null default auth.uid(),
  publicado_en timestamptz not null default now()
);
create index publicaciones_sitio_idx on public.publicaciones (sitio_id, publicado_en desc);

-- Ayudantes. security definer evita que las reglas se consulten a sí mismas en bucle.
create function public.es_miembro(sitio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros m where m.sitio_id = sitio and m.usuario_id = (select auth.uid()));
$$;

create function public.puede_editar(sitio uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_miembro(sitio) and exists (
    select 1 from public.sitios s where s.id = sitio and (s.activo_hasta is null or s.activo_hasta >= current_date)
  );
$$;

revoke execute on function public.es_miembro(uuid), public.puede_editar(uuid) from public, anon;
grant execute on function public.es_miembro(uuid), public.puede_editar(uuid) to authenticated;

alter table public.sitios enable row level security;
alter table public.miembros enable row level security;
alter table public.contenidos enable row level security;
alter table public.publicaciones enable row level security;

create policy "ver mis sitios" on public.sitios for select to authenticated
  using ((select public.es_miembro(id)));

create policy "ver mis membresías" on public.miembros for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy "ver contenido" on public.contenidos for select to authenticated
  using ((select public.es_miembro(sitio_id)));
create policy "crear contenido" on public.contenidos for insert to authenticated
  with check ((select public.puede_editar(sitio_id)));
create policy "cambiar contenido" on public.contenidos for update to authenticated
  using ((select public.puede_editar(sitio_id))) with check ((select public.puede_editar(sitio_id)));
create policy "borrar contenido" on public.contenidos for delete to authenticated
  using ((select public.puede_editar(sitio_id)));

create policy "ver publicaciones" on public.publicaciones for select to authenticated
  using ((select public.es_miembro(sitio_id)));
create policy "publicar" on public.publicaciones for insert to authenticated
  with check ((select public.puede_editar(sitio_id)));
