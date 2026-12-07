-- Un dominio, un sitio (evita altas duplicadas).
alter table public.sitios add constraint sitios_dominio_unico unique (dominio);
