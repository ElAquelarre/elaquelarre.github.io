-- Comentarios de las notas y avisos de la campanita.
-- Las tablas quedan cerradas: la web solo usa las funciones de abajo, así nadie firma por otra ni ve el identificador de una cuenta.
create table public.comentarios (
  id uuid primary key default gen_random_uuid(),
  nota text not null check (nota ~ '^[a-z0-9%_-]{1,200}$'),
  autora uuid not null references auth.users (id) on delete cascade,
  raiz uuid references public.comentarios (id) on delete cascade,
  para uuid references auth.users (id) on delete set null,
  texto text not null check (char_length(texto) <= 1000),
  borrado boolean not null default false,
  creado timestamptz not null default now(),
  check (borrado or char_length(btrim(texto)) > 0)
);
create index on public.comentarios (nota, creado);
create index on public.comentarios (raiz);
create index on public.comentarios (para, creado);
create index on public.comentarios (autora, creado);

create table public.avisos_vistos (
  id uuid primary key references auth.users (id) on delete cascade,
  visto timestamptz not null default now()
);
alter table public.comentarios enable row level security;
alter table public.avisos_vistos enable row level security;
revoke all on public.comentarios, public.avisos_vistos from anon, authenticated;

-- Bruja o maestra. Vale un día, igual que es_maestra().
create function public.es_bruja() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.niveles where id = (select auth.uid()) and nivel in ('bruja', 'maestra') and revisado > now() - interval '1 day');
$$;

-- Con qué nombre y foto sale cada quien. La foto de Discord solo si la eligió en su perfil.
create function public.firma(quien uuid) returns table (nick text, foto text, maestra boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.nick, left(nullif(btrim(coalesce(u.raw_user_meta_data #>> '{custom_claims,global_name}', u.raw_user_meta_data ->> 'full_name')), ''), 32), 'Bruja'),
    case when p.imagen = 'discord' and u.raw_user_meta_data ->> 'avatar_url' like 'https://cdn.discordapp.com/%' then u.raw_user_meta_data ->> 'avatar_url' end,
    coalesce(n.nivel = 'maestra', false)
  from auth.users u left join public.perfiles p on p.id = u.id left join public.niveles n on n.id = u.id
  where u.id = quien;
$$;

create function public.leer_comentarios(de_nota text)
returns table (id uuid, raiz uuid, nick text, foto text, maestra boolean, para text, texto text, borrado boolean, creado timestamptz, mio boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.raiz, case when c.borrado then '' else f.nick end, case when not c.borrado then f.foto end, f.maestra and not c.borrado,
    case when c.raiz is not null and not c.borrado then (select g.nick from public.firma(c.para) g) end,
    c.texto, c.borrado, c.creado, c.autora = (select auth.uid()) and not c.borrado
  from public.comentarios c cross join lateral public.firma(c.autora) f
  where c.nota = de_nota order by c.creado limit 500;
$$;

create function public.comentar(en_nota text, que text, responde_a uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare yo uuid := auth.uid(); padre public.comentarios; nuevo uuid;
begin
  if yo is null or not public.es_bruja() then raise exception 'solo_brujas'; end if;
  if (select count(*) from public.comentarios where autora = yo and creado > now() - interval '5 minutes') >= 6 then raise exception 'muy_rapido'; end if;
  if responde_a is not null then
    select * into padre from public.comentarios where id = responde_a and nota = en_nota and not borrado;
    if not found then raise exception 'ya_no_esta'; end if;
  end if;
  insert into public.comentarios (nota, autora, raiz, para, texto)
  values (en_nota, yo, coalesce(padre.raiz, padre.id), padre.autora, btrim(que)) returning id into nuevo;
  return nuevo;
end $$;

-- Cada quien borra lo suyo; las maestras, cualquiera. Si tiene respuestas, queda el hueco para no perder la charla.
create function public.borrar_comentario(cual uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.comentarios where id = cual and (autora = auth.uid() or public.es_maestra())) then raise exception 'no_puedes'; end if;
  if exists (select 1 from public.comentarios where raiz = cual) then update public.comentarios set texto = '', borrado = true where id = cual;
  else delete from public.comentarios where id = cual; end if;
end $$;

-- Avisos: respuestas para mí y, si soy maestra, todo comentario nuevo.
create function public.mis_avisos()
returns table (id uuid, tipo text, nota text, nick text, foto text, maestra boolean, texto text, creado timestamptz, nuevo boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, case when c.para = (select auth.uid()) then 'respuesta' else 'comentario' end, c.nota, f.nick, f.foto, f.maestra, c.texto, c.creado,
    c.creado > coalesce((select v.visto from public.avisos_vistos v where v.id = (select auth.uid())), '-infinity')
  from public.comentarios c cross join lateral public.firma(c.autora) f
  where c.autora <> (select auth.uid()) and not c.borrado and (c.para = (select auth.uid()) or (select public.es_maestra()))
  order by c.creado desc limit 40;
$$;

create function public.avisos_ya_vistos() returns void
language sql security definer set search_path = '' as $$
  insert into public.avisos_vistos (id) select auth.uid() where auth.uid() is not null on conflict (id) do update set visto = now();
$$;

revoke all on function public.es_bruja(), public.firma(uuid), public.leer_comentarios(text), public.comentar(text, text, uuid), public.borrar_comentario(uuid), public.mis_avisos(), public.avisos_ya_vistos() from public, anon, authenticated;
grant execute on function public.leer_comentarios(text) to anon, authenticated;
grant execute on function public.comentar(text, text, uuid), public.borrar_comentario(uuid), public.mis_avisos(), public.avisos_ya_vistos() to authenticated;
