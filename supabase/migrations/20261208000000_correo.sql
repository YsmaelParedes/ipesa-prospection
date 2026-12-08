-- Correo (1.88.0): cada persona conecta su Gmail u Outlook.
--
-- Los correos NO se guardan aquí: se leen en vivo de Google o Microsoft. Solo
-- se guarda el acceso (cifrado con AES-256-GCM en el servidor, lib/crypto.ts)
-- y las preferencias de la persona. La cuenta es de la persona, no de la
-- tienda: nadie más la ve, ni los administradores. Sin políticas de RLS: solo
-- el servidor (service role) la lee y la escribe.

create table if not exists public.mail_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  email text not null check (char_length(email) <= 320),
  name text not null default '' check (char_length(name) <= 200),
  refresh_token_enc text not null,
  access_token_enc text,
  access_expires_at timestamptz,
  scopes text not null default '',
  -- Firma que se agrega al final de cada correo nuevo, respuesta o reenvío
  signature text not null default '' check (char_length(signature) <= 2000),
  -- Segundos para deshacer el envío (como en Gmail)
  undo_seconds smallint not null default 5 check (undo_seconds in (5, 10, 20, 30)),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.mail_accounts enable row level security;
revoke all on public.mail_accounts from anon, authenticated;

-- Tiendas que prueban Correo antes de abrirlo a todas las de Cubeta, y las
-- únicas que pueden conectar Gmail mientras Google revisa el permiso de Gmail
-- (lib/mailAccess.ts).
alter table public.stores add column if not exists mail_pilot boolean not null default false;
update public.stores set mail_pilot = true where slug in ('ipesa-lomas-de-angelopolis', 'prueba');

-- Adjuntos que se van a enviar: el navegador los sube aquí (Vercel no deja
-- pasar más de 4.5 MB) y se borran al enviar. Los que quedan sueltos los borra
-- el cron diario (lib/mail/files.ts). Ruta: <user_id>/<uuid>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('mail-files', 'mail-files', false, 26214400)
on conflict (id) do nothing;

-- ── Organización y configuración (entregas 2 y 3) ──────────────────────────

alter table public.mail_accounts
  -- Pestañas de Recibidos que se ven (Gmail: promotions, social, updates; Outlook: other = «Otros»)
  add column if not exists tabs text not null default 'promotions,social,updates,other' check (char_length(tabs) <= 100),
  -- Atajos de teclado (c redactar, e archivar, r responder…)
  add column if not exists shortcuts boolean not null default true,
  -- Aviso push cuando llega un correo nuevo a Recibidos
  add column if not exists notify boolean not null default true,
  -- Hasta dónde se revisó el correo nuevo (Gmail: historyId; Outlook: fecha del último) y cuándo toca revisar otra vez
  add column if not exists notify_cursor text check (char_length(notify_cursor) <= 100),
  add column if not exists notify_check_at timestamptz;

create index if not exists mail_accounts_notify_idx on public.mail_accounts (notify_check_at) where notify;

-- Envíos programados: el correo queda como borrador en Gmail u Outlook (con
-- sus adjuntos) y aquí solo su id y la hora. El reloj de cada minuto
-- (workers/avisos → /api/cron/reminders) lo envía a su hora.
create table if not exists public.mail_scheduled (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.mail_accounts(user_id) on delete cascade,
  draft_id text not null check (char_length(draft_id) <= 400),
  send_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'failed')),
  error text check (char_length(error) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, draft_id)
);
create index if not exists mail_scheduled_due_idx on public.mail_scheduled (send_at) where status = 'pending';
alter table public.mail_scheduled enable row level security;
revoke all on public.mail_scheduled from anon, authenticated;

-- Correos pospuestos: se archivan en Gmail u Outlook y vuelven a Recibidos a
-- la hora elegida. Aquí solo el id de la conversación (o del mensaje) y la hora.
create table if not exists public.mail_snoozed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.mail_accounts(user_id) on delete cascade,
  item_id text not null check (char_length(item_id) <= 400),
  until timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_id)
);
create index if not exists mail_snoozed_due_idx on public.mail_snoozed (until);
alter table public.mail_snoozed enable row level security;
revoke all on public.mail_snoozed from anon, authenticated;

-- El reloj de cada minuto también despierta a la app cuando toca enviar un
-- correo programado, regresar uno pospuesto o revisar si llegó correo nuevo
-- (solo de quien tiene avisos en algún dispositivo). Mismo criterio que
-- lib/mail/jobs.ts.
create or replace function public.reminders_due(p_key text)
 returns boolean
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or not exists (
    select 1 from public.cron_keys
     where key_hash = encode(pg_catalog.sha256(pg_catalog.convert_to(p_key, 'UTF8')), 'hex')
  ) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  return exists (
    select 1
      from public.reminders r
      left join public.stores s on s.id = r.store_id
     where r.completado = false
       and r.push_sent = false
       and r.user_id is not null
       -- Cota amplia para el índice (la zona más adelantada es UTC+14)…
       and r.reminder_date <= (now() at time zone 'UTC') + interval '14 hours'
       -- …y luego la hora local de cada tienda
       and r.reminder_date <= (now() at time zone coalesce(nullif(s.timezone, ''), 'America/Mexico_City'))
  )
  or exists (select 1 from public.mail_scheduled where status = 'pending' and send_at <= now())
  or exists (select 1 from public.mail_snoozed where until <= now())
  or exists (
    select 1 from public.mail_accounts a
     where a.notify and (a.notify_check_at is null or a.notify_check_at <= now())
       and exists (select 1 from public.push_subscriptions p where p.user_id = a.user_id)
  );
end
$function$;

revoke all on function public.reminders_due(text) from public, anon, authenticated;
grant execute on function public.reminders_due(text) to anon, service_role;
