-- El caldero: gestión de proyectos, solo para las Bruja Maestra.
-- El nivel lo escribe la función «nivel» después de mirar el rol en Discord. Nadie lo puede cambiar desde la web.
create table public.niveles (
  id uuid primary key references auth.users (id) on delete cascade,
  nivel text not null check (nivel in ('polilla', 'bruja', 'maestra')),
  revisado timestamptz not null default now()
);
alter table public.niveles enable row level security;
revoke all on public.niveles from anon, authenticated;
grant select, insert, update on public.niveles to service_role;

-- Vale un día: si a alguien le quitan el rol en Discord, pierde el acceso.
create function public.es_maestra() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.niveles where id = (select auth.uid()) and nivel = 'maestra' and revisado > now() - interval '1 day');
$$;
revoke all on function public.es_maestra() from public, anon;
grant execute on function public.es_maestra() to authenticated;

create table public.proyectos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  archivado boolean not null default false,
  creado timestamptz not null default now()
);

create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  tipo text not null default 'tarea' check (tipo in ('tarea', 'evento', 'publicacion')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'curso', 'lista')),
  proyecto uuid references public.proyectos (id) on delete set null,
  responsable text not null default '' check (char_length(responsable) <= 40),
  fecha date,
  notas text not null default '' check (char_length(notas) <= 2000),
  creado timestamptz not null default now()
);
create index on public.tareas (proyecto);

alter table public.proyectos enable row level security;
alter table public.tareas enable row level security;
create policy "solo maestras" on public.proyectos for all to authenticated using ((select public.es_maestra())) with check ((select public.es_maestra()));
create policy "solo maestras" on public.tareas for all to authenticated using ((select public.es_maestra())) with check ((select public.es_maestra()));
revoke all on public.proyectos, public.tareas from anon, authenticated;
grant select, insert, update, delete on public.proyectos, public.tareas to authenticated;
