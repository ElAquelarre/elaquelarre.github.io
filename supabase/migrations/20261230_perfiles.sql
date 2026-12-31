-- Perfiles de la web: una fila por cuenta. Cada quien solo puede leer y cambiar el suyo.
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nick text not null check (char_length(btrim(nick)) between 1 and 16),
  frase text not null default '' check (char_length(frase) <= 60),
  tipo text not null default '' check (tipo in ('', 'fuego', 'luna', 'caldero', 'grimorio')),
  imagen text not null default 'gato' check (imagen in ('gato', 'discord')),
  color text not null default '' check (color in ('', 'morada', 'mist', 'luna')),
  pais text not null default '' check (pais ~ '^([A-Z]{2})?$'),
  ciudad text not null default '' check (char_length(ciudad) <= 120),
  mostrar_ciudad boolean not null default true,
  juegos text[] not null default '{}' check (cardinality(juegos) <= 3 and char_length(array_to_string(juegos, '')) <= 84),
  busca_grupo boolean not null default false,
  twitch text not null default '' check (twitch ~ '^[A-Za-z0-9_.]{0,30}$'),
  tiktok text not null default '' check (tiktok ~ '^[A-Za-z0-9_.]{0,30}$'),
  instagram text not null default '' check (instagram ~ '^[A-Za-z0-9_.]{0,30}$'),
  creado timestamptz not null default now()
);

alter table public.perfiles enable row level security;

create policy "ver mi perfil" on public.perfiles for select to authenticated using ((select auth.uid()) = id);
create policy "crear mi perfil" on public.perfiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "cambiar mi perfil" on public.perfiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

revoke all on public.perfiles from anon, authenticated;
grant select, insert, update on public.perfiles to authenticated;
