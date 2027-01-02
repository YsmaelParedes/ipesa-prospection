-- Observaciones: lo que cada persona nos cuenta de Matices desde la app (algo
-- que falla o una idea), con hasta tres fotos. Las revisa el operador de la
-- plataforma (platform_admins); ninguna tienda las ve. Si la tienda se elimina,
-- se van con ella; si solo se va la persona, se conserva lo que contó.
create table public.observations (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores (id) on delete cascade,
  user_id     uuid references public.users (id) on delete set null,
  role        text not null check (role in ('admin', 'employee')),
  kind        text not null check (kind in ('falla', 'idea')),
  body        text not null check (char_length(body) between 5 and 4000),
  -- Desde dónde lo escribió: dirección sin parámetros, equipo y versión
  screen      text not null default '' check (char_length(screen) <= 200),
  device      text not null default '' check (char_length(device) <= 120),
  version     text not null default '' check (char_length(version) <= 20),
  -- Rutas dentro de observation-files; se vacía cuando se borran las fotos
  photos      text[] not null default '{}' check (cardinality(photos) <= 3),
  photos_deleted_at timestamptz,
  status      text not null default 'nueva' check (status in ('nueva', 'proceso', 'lista', 'descartada')),
  note        text not null default '' check (char_length(note) <= 2000),
  -- Cuándo quedó Lista o Descartada (desde ahí corren los 90 días de las fotos)
  closed_at   timestamptz,
  -- Cuándo se le avisó por correo que ya quedó (una sola vez)
  notified_at timestamptz,
  created_at  timestamptz not null default now(),
  check ((closed_at is not null) = (status in ('lista', 'descartada')))
);

create index observations_created_idx on public.observations (created_at desc, id desc);
create index observations_store_idx on public.observations (store_id);
create index observations_user_idx on public.observations (user_id);

alter table public.observations enable row level security;
revoke all on public.observations from public, anon, authenticated;
grant all on public.observations to service_role;

-- Cuántas hay en cada estado (con los filtros de tienda y tipo) y qué tiendas
-- han escrito, para los filtros de la pantalla.
create function public.observation_facets(p_store uuid default null, p_kind text default null)
returns jsonb
language sql stable security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(x.status, x.n) from (
      select o.status, count(*) n from public.observations o
       where (p_store is null or o.store_id = p_store) and (p_kind is null or o.kind = p_kind)
       group by o.status) x), '{}'::jsonb),
    'stores', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by lower(s.name), s.id)
      from public.stores s where exists (select 1 from public.observations o where o.store_id = s.id)), '[]'::jsonb)
  )
$$;
revoke all on function public.observation_facets(uuid, text) from public, anon, authenticated;
grant execute on function public.observation_facets(uuid, text) to service_role;
