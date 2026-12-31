-- El grimorio: objetivos, reuniones y equipo, y proyectos con estado y fechas. Todo solo para maestras.
-- Este repositorio es público: los correos y las metas del equipo se guardan solo en la base, nunca aquí.
create table public.objetivos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  indicador text not null default '' check (char_length(indicador) <= 400),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'curso', 'listo')),
  inicio date,
  fin date,
  meta numeric check (meta > 0),
  actual numeric check (actual >= 0),
  creado timestamptz not null default now()
);

create table public.reuniones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  fecha date not null,
  asistentes text[] not null default '{}' check (cardinality(asistentes) <= 20),
  hablado text not null default '' check (char_length(hablado) <= 6000),
  decisiones text not null default '' check (char_length(decisiones) <= 4000),
  creado timestamptz not null default now()
);

-- El id es el mismo de la maestra en la web (src/content/autoras).
create table public.equipo (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  rol text not null default '' check (char_length(rol) <= 80),
  correo text not null default '' check (correo = '' or correo ~ '^[^\s@,;?&<>]+@[^\s@,;?&<>]+\.[^\s@,;?&<>]+$'),
  responsabilidades text not null default '' check (char_length(responsabilidades) <= 400)
);

alter table public.proyectos
  add column estado text not null default 'curso' check (estado in ('idea', 'curso', 'pausa', 'listo')),
  add column descripcion text not null default '' check (char_length(descripcion) <= 1000),
  add column inicio date,
  add column fin date,
  add column objetivo uuid references public.objetivos (id) on delete set null;

-- «fecha»: cumpleaños y fechas especiales. Salen en el calendario, pero no son trabajo por hacer.
alter table public.tareas
  add column reunion uuid references public.reuniones (id) on delete set null,
  drop constraint tareas_tipo_check,
  add constraint tareas_tipo_check check (tipo in ('tarea', 'evento', 'publicacion', 'fecha'));
create index on public.tareas (reunion);
create index on public.proyectos (objetivo);

alter table public.objetivos enable row level security;
alter table public.reuniones enable row level security;
alter table public.equipo enable row level security;
create policy "solo maestras" on public.objetivos for all to authenticated using ((select public.es_maestra())) with check ((select public.es_maestra()));
create policy "solo maestras" on public.reuniones for all to authenticated using ((select public.es_maestra())) with check ((select public.es_maestra()));
create policy "solo maestras" on public.equipo for all to authenticated using ((select public.es_maestra())) with check ((select public.es_maestra()));
revoke all on public.objetivos, public.reuniones, public.equipo from anon, authenticated;
grant select, insert, update, delete on public.objetivos, public.reuniones, public.equipo to authenticated;
