-- Esquema de Matices en AWS (Amplify Gen 3): todo lo que había en Supabase al
-- 2026-12-15 (supabase/schema.sql + supabase/migrations), en un solo archivo.
-- tests/amplify-db.test.cjs comprueba que siga igual al de Supabase mientras
-- conviven los dos: una migración nueva en supabase/ lleva su par aquí.
--
-- Lo que cambia respecto a Supabase:
--  · public.users ocupa el lugar de auth.users. En Amplify el id de una cuenta
--    es texto y su tabla no se puede tocar; así cada persona conserva su uuid de
--    siempre (historial, responsables, actividades) y auth_id la une a la cuenta
--    con la que entra.
--  · Sin políticas por fila: RLS encendido y ningún permiso para anon ni
--    authenticated. Solo entra el servidor (service_role), que aplica tienda y
--    rol en requireStore(). La excepción es reminders_due, que pide su llave.

set local check_function_bodies = off;

create table public.users (
  id                 uuid primary key default gen_random_uuid(),
  -- null: persona traída de Supabase que aún no estrena su cuenta en Amplify
  auth_id            text unique references auth."user"(id) on delete cascade,
  email              text not null,
  display_name       text,
  email_confirmed_at timestamptz,
  last_sign_in_at    timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create unique index users_email_idx on public.users (lower(email));
alter table public.users enable row level security;

CREATE FUNCTION public.accept_store_invitation(p_invitation uuid, p_user uuid, p_plans jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  inv   public.store_invitations%rowtype;
  s     public.stores%rowtype;
  v_plan jsonb;
  v_max  integer;
  v_seats integer;
  v_existing public.store_members%rowtype;
begin
  select * into inv from public.store_invitations where id = p_invitation;
  if not found then raise exception 'Esta invitación no existe' using errcode = 'P0002'; end if;
  select * into s from public.stores where id = inv.store_id for update;
  if not found then raise exception 'Esta invitación no existe' using errcode = 'P0002'; end if;
  select * into inv from public.store_invitations where id = p_invitation for update;
  if inv.revoked_at is not null then raise exception 'La invitación fue cancelada.' using errcode = 'P0001'; end if;
  if inv.accepted_at is not null then raise exception 'Esta invitación ya se usó.' using errcode = 'P0001'; end if;
  if inv.expires_at <= now() then raise exception 'La invitación venció. Pide una nueva.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.users where id = p_user and lower(email) = lower(inv.email)
                  and email_confirmed_at is not null) then
    raise exception 'Confirma el correo invitado antes de aceptar.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.store_members where store_id = inv.store_id
      and user_id = inv.invited_by and status = 'active' and role = 'admin') then
    raise exception 'La invitación ya no tiene un emisor autorizado.' using errcode = 'P0001';
  end if;
  v_plan := coalesce(p_plans -> public.store_effective_plan(s.plan, s.paid_until), p_plans -> 'litro');
  v_max  := coalesce((v_plan ->> 'maxUsers')::integer, 1);
  if inv.role = 'admin' and not coalesce((v_plan ->> 'allowAdmins')::boolean, false) then
    raise exception 'El plan de la tienda ya no permite más administradores. Pide una invitación como vendedor.' using errcode = 'P0001';
  end if;
  select * into v_existing from public.store_members where store_id = s.id and user_id = p_user;
  if found and v_existing.status <> 'active' then
    raise exception 'Tu acceso está desactivado. Pide a un administrador que lo reactive.' using errcode = 'P0001';
  end if;
  if v_existing.user_id is null then
    select count(*) into v_seats from public.store_members where store_id = s.id and status = 'active';
    if v_seats >= v_max then
      raise exception 'El equipo de esta tienda ya está completo. Pide a un administrador que libere un lugar o cambie de plan.' using errcode = 'P0001';
    end if;
    insert into public.store_members (store_id, user_id, role, status) values (s.id, p_user, inv.role, 'active');
  end if;
  update public.store_invitations set accepted_at = now(), accepted_by = p_user where id = inv.id;
  return jsonb_build_object('store_id', s.id, 'already_member', v_existing.user_id is not null);
end $$;

CREATE FUNCTION public.add_whatsapp_history_imported(p_store_id uuid, p_count integer, p_done boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.store_whatsapp
     set history_imported = history_imported + greatest(p_count, 0),
         history_status = case
           when p_done then 'done'
           when history_status in ('requested', 'importing') then 'importing'
           else history_status
         end,
         updated_at = now()
   where store_id = p_store_id;
$$;

CREATE FUNCTION public.apply_stripe_subscription(p_store uuid, p_customer text, p_subscription text, p_status text, p_plan text, p_period_end timestamp with time zone, p_cancel_at_period_end boolean, p_plans jsonb, p_lock uuid) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  s public.stores%rowtype;
  v_paid boolean := p_status in ('active', 'trialing', 'past_due');
  v_ended boolean := p_status in ('canceled', 'unpaid', 'incomplete_expired', 'paused');
  v_plan text;
  v_prev text;
  v_limits jsonb;
  v_max integer;
  v_disabled integer := 0;
  v_demoted integer := 0;
  v_first uuid;
begin
  perform public.assert_stripe_store_lock(p_store, p_lock);
  if p_customer is null or p_subscription is null or p_status is null then
    raise exception 'Datos de suscripción incompletos' using errcode = 'P0001';
  end if;
  if v_paid and (p_plan is null or p_plan <> 'cubeta') then
    raise exception 'Plan de Stripe desconocido' using errcode = 'P0001';
  end if;
  select * into s from public.stores where id = p_store for update;
  if not found then raise exception 'Tienda no encontrada' using errcode = 'P0002'; end if;
  if s.stripe_customer_id is not null and s.stripe_customer_id <> p_customer then
    raise exception 'El cliente de Stripe no corresponde a la tienda' using errcode = 'P0001';
  end if;
  if s.stripe_subscription_id is not null and s.stripe_subscription_id <> p_subscription
     and coalesce(s.subscription_status, '') in ('active', 'trialing', 'past_due') and not v_paid then
    return jsonb_build_object('ignored', true);
  end if;
  v_prev := public.store_effective_plan(s.plan, s.paid_until);
  v_plan := case
    when v_paid then p_plan
    when v_ended and s.plan = 'interno' then 'interno'
    when v_ended then 'litro'
    else s.plan
  end;
  update public.stores set
    stripe_customer_id = p_customer, stripe_subscription_id = p_subscription,
    subscription_status = left(p_status, 40), current_period_end = p_period_end,
    cancel_at_period_end = coalesce(p_cancel_at_period_end, false), plan = v_plan,
    -- Use the existing 3-day grace calculation in both SQL and TypeScript.
    -- Repeated failures MUST NOT restart the grace period.
    paid_until = case
      when p_status = 'past_due' then case
        when s.subscription_status = 'past_due' then coalesce(s.paid_until, now()) else now() end
      when v_paid then null else paid_until end,
    status = case when status in ('pending', 'trial') then 'active' else status end,
    updated_at = now()
    where id = p_store;
  if v_plan <> 'litro' then
    v_limits := coalesce(p_plans -> v_plan, p_plans -> 'litro');
    v_max := coalesce((v_limits ->> 'maxUsers')::integer, 1);
    select user_id into v_first from public.store_members
      where store_id = p_store and status = 'active' and role = 'admin'
      order by created_at asc, user_id limit 1;
    if not coalesce((v_limits ->> 'allowAdmins')::boolean, false) then
      update public.store_members set role = 'employee'
        where store_id = p_store and role = 'admin' and user_id is distinct from v_first;
      get diagnostics v_demoted = row_count;
    end if;
    with ranked as (
      select user_id, row_number() over (order by (user_id = v_first) desc nulls last, created_at asc, user_id) as rn
      from public.store_members where store_id = p_store and status = 'active'
    )
    update public.store_members m set status = 'disabled'
      from ranked r where m.store_id = p_store and m.user_id = r.user_id and r.rn > v_max
        and m.user_id is distinct from v_first;
    get diagnostics v_disabled = row_count;
  end if;
  if v_plan is distinct from v_prev
     and (select count(*) from public.store_members where store_id = p_store and status = 'active')
       + (select count(*) from public.store_invitations where store_id = p_store and accepted_at is null
          and revoked_at is null and expires_at > now())
       > coalesce((coalesce(p_plans -> v_plan, p_plans -> 'litro') ->> 'maxUsers')::integer, 1) then
    update public.store_invitations set revoked_at = now()
      where store_id = p_store and accepted_at is null and revoked_at is null;
  end if;
  insert into public.platform_events(store_id, actor_id, action, detail)
    values (p_store, null, 'stripe_subscription', jsonb_build_object(
      'status', p_status, 'plan', v_plan, 'prev_plan', v_prev, 'subscription', p_subscription,
      'disabled_members', v_disabled, 'demoted_admins', v_demoted));
  return jsonb_build_object('plan', v_plan, 'prev_plan', v_prev,
    'disabled_members', v_disabled, 'demoted_admins', v_demoted);
end $$;

CREATE FUNCTION public.assert_stripe_store_lock(p_store uuid, p_token uuid) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare s public.stripe_billing_state%rowtype;
begin
  select * into s from public.stripe_billing_state where store_id = p_store for update;
  if not found or p_token is null or s.lock_token is distinct from p_token
     or s.lock_until is null or s.lock_until <= clock_timestamp() then
    raise exception 'Stripe store lease expired' using errcode = '40001';
  end if;
end $$;

CREATE FUNCTION public.bind_stripe_customer(p_store uuid, p_token uuid, p_customer text) RETURNS text
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare customer text;
begin
  perform public.assert_stripe_store_lock(p_store, p_token);
  if p_customer is null or char_length(p_customer) not between 1 and 255 then
    raise exception 'Cliente de Stripe inválido' using errcode = 'P0001';
  end if;
  select stripe_customer_id into customer from public.stores where id = p_store for update;
  if customer is null then
    update public.stores set stripe_customer_id = p_customer where id = p_store;
    customer := p_customer;
  end if;
  return customer;
end $$;

CREATE FUNCTION public.claim_stripe_event(p_id text, p_type text) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare e public.stripe_events%rowtype; t uuid;
begin
  insert into public.stripe_events(id, type) values (p_id, p_type) on conflict do nothing;
  select * into e from public.stripe_events where id = p_id for update;
  if e.processed_at is not null then return jsonb_build_object('status', 'processed'); end if;
  if e.processing_until > clock_timestamp() then return jsonb_build_object('status', 'busy'); end if;
  t := gen_random_uuid();
  update public.stripe_events set processing_token = t, processing_until = clock_timestamp() + interval '5 minutes'
    where id = p_id;
  return jsonb_build_object('status', 'claimed', 'token', t);
end $$;

CREATE FUNCTION public.claim_stripe_store(p_store uuid) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare s public.stripe_billing_state%rowtype; t uuid;
begin
  insert into public.stripe_billing_state(store_id) values (p_store) on conflict do nothing;
  select * into s from public.stripe_billing_state where store_id = p_store for update;
  if s.lock_until > clock_timestamp() then return null; end if;
  t := gen_random_uuid();
  update public.stripe_billing_state set lock_token = t, lock_until = clock_timestamp() + interval '2 minutes'
    where store_id = p_store;
  return t;
end $$;

CREATE TABLE public.contacts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(255) NOT NULL,
    phone character varying(20),
    company character varying(255),
    address text,
    postal_code text,
    segment character varying(100),
    acquisition_channel text DEFAULT ''::text,
    email text DEFAULT ''::text,
    prospect_status character varying(50) DEFAULT 'nuevo'::character varying,
    wa_opt_out boolean DEFAULT false NOT NULL,
    wa_opt_out_at timestamp with time zone,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    store_id uuid NOT NULL,
    owner_id uuid,
    commercial_status text DEFAULT 'nuevo'::text NOT NULL,
    next_action text,
    next_action_at date,
    last_activity_at timestamp with time zone,
    last_result text,
    last_note text,
    no_answer_streak smallint DEFAULT 0 NOT NULL,
    colonia text,
    priority text DEFAULT 'media'::text NOT NULL,
    potential_monthly numeric(12,2),
    origin text,
    zone text,
    line_type text,
    search_text text GENERATED ALWAYS AS (translate(lower((((((((((((COALESCE(name, ''::character varying))::text || ' '::text) || (COALESCE(company, ''::character varying))::text) || ' '::text) || COALESCE(email, ''::text)) || ' '::text) || (COALESCE(segment, ''::character varying))::text) || ' '::text) || COALESCE(acquisition_channel, ''::text)) || ' '::text) || COALESCE(zone, ''::text))), 'áéíóúüñàèìòù'::text, 'aeiouunaeiou'::text)) STORED,
    CONSTRAINT contacts_colonia_check CHECK ((char_length(colonia) <= 120)),
    CONSTRAINT contacts_commercial_status_check CHECK ((commercial_status = ANY (ARRAY['nuevo'::text, 'contactado'::text, 'interes'::text, 'cotizacion'::text, 'cliente'::text, 'no_interesado'::text, 'depurar'::text]))),
    CONSTRAINT contacts_last_note_check CHECK ((char_length(last_note) <= 2000)),
    CONSTRAINT contacts_line_type_check CHECK ((line_type = ANY (ARRAY['whatsapp'::text, 'fijo'::text]))),
    CONSTRAINT contacts_next_action_check CHECK ((char_length(next_action) <= 200)),
    CONSTRAINT contacts_no_answer_streak_check CHECK ((no_answer_streak >= 0)),
    CONSTRAINT contacts_origin_check CHECK ((char_length(origin) <= 60)),
    CONSTRAINT contacts_potential_monthly_check CHECK ((potential_monthly >= (0)::numeric)),
    CONSTRAINT contacts_priority_check CHECK ((priority = ANY (ARRAY['alta'::text, 'media'::text, 'baja'::text]))),
    CONSTRAINT contacts_zone_check CHECK ((char_length(zone) <= 60))
);

CREATE FUNCTION public.commercial_delete_last_activity(p_store uuid, p_actor uuid, p_activity uuid, p_restore jsonb, p_detail text) RETURNS public.contacts
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a      public.commercial_activities%rowtype;
  c      public.contacts%rowtype;
  v_last uuid;
  s      jsonb;
begin
  select * into a from public.commercial_activities where id = p_activity and store_id = p_store;
  if not found then raise exception 'Actividad no encontrada' using errcode = 'P0002'; end if;
  if a.contact_id is null then raise exception 'El cliente de esta actividad ya no existe' using errcode = 'P0001'; end if;
  select * into c from public.contacts where id = a.contact_id and store_id = p_store for update;
  if not found then raise exception 'Contacto no encontrado' using errcode = 'P0002'; end if;

  -- Solo la más reciente: si no, el cliente quedaría en un estado que nunca tuvo
  select id into v_last from public.commercial_activities
   where store_id = p_store and contact_id = a.contact_id
   order by created_at desc, id desc limit 1;
  if v_last is distinct from a.id then
    raise exception 'Solo se puede borrar la actividad más reciente del cliente' using errcode = 'P0001';
  end if;

  s := coalesce(a.prev_state, p_restore);
  if s is null then raise exception 'No se sabe cómo estaba el cliente antes' using errcode = 'P0001'; end if;

  delete from public.commercial_activities where id = a.id;

  update public.contacts set
    owner_id          = case when s ? 'owner_id' then (s->>'owner_id')::uuid else c.owner_id end,
    commercial_status = coalesce(s->>'commercial_status', c.commercial_status),
    next_action       = s->>'next_action',
    next_action_at    = (s->>'next_action_at')::date,
    last_activity_at  = (s->>'last_activity_at')::timestamptz,
    last_result       = s->>'last_result',
    last_note         = s->>'last_note',
    no_answer_streak  = coalesce((s->>'no_answer_streak')::int, 0),
    updated_at        = now()
  where id = c.id
  returning * into c;

  insert into public.commercial_events (store_id, contact_id, user_id, kind, detail)
  values (p_store, c.id, p_actor, 'borrado', p_detail);
  return c;
end $$;

CREATE TABLE public.commercial_activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    contact_id uuid,
    user_id uuid,
    kind text NOT NULL,
    result text,
    note text,
    quote_amount numeric(12,2),
    sale_amount numeric(12,2),
    next_action text,
    next_action_at date,
    is_followup boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    contact_name text,
    prev_state jsonb,
    CONSTRAINT commercial_activities_kind_check CHECK ((kind = ANY (ARRAY['llamada'::text, 'whatsapp'::text, 'visita'::text, 'correo'::text, 'nota'::text]))),
    CONSTRAINT commercial_activities_needs_result CHECK (((kind = 'nota'::text) OR (result IS NOT NULL))),
    CONSTRAINT commercial_activities_next_action_check CHECK ((char_length(next_action) <= 200)),
    CONSTRAINT commercial_activities_note_check CHECK ((char_length(note) <= 2000)),
    CONSTRAINT commercial_activities_quote_amount_check CHECK ((quote_amount >= (0)::numeric)),
    CONSTRAINT commercial_activities_result_check CHECK ((result = ANY (ARRAY['no_contesta'::text, 'contactado'::text, 'interes'::text, 'cotizacion'::text, 'venta'::text, 'reprogramar'::text, 'no_interesado'::text, 'numero_equivocado'::text, 'enviado'::text, 'respondio'::text, 'correo_incorrecto'::text]))),
    CONSTRAINT commercial_activities_sale_amount_check CHECK ((sale_amount >= (0)::numeric))
);

CREATE FUNCTION public.commercial_fix_amount(p_store uuid, p_actor uuid, p_activity uuid, p_amount numeric, p_detail text) RETURNS public.commercial_activities
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  a public.commercial_activities%rowtype;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Escribe un monto mayor que cero' using errcode = 'P0001'; end if;
  select * into a from public.commercial_activities where id = p_activity and store_id = p_store for update;
  if not found then raise exception 'Actividad no encontrada' using errcode = 'P0002'; end if;
  if a.contact_id is null then raise exception 'El cliente de esta actividad ya no existe' using errcode = 'P0001'; end if;
  if a.quote_amount is null and a.sale_amount is null then
    raise exception 'Esta actividad no tiene monto' using errcode = 'P0001';
  end if;
  update public.commercial_activities set
    quote_amount = case when a.quote_amount is not null then p_amount end,
    sale_amount  = case when a.sale_amount is not null then p_amount end
  where id = p_activity
  returning * into a;
  insert into public.commercial_events (store_id, contact_id, user_id, kind, detail)
  values (p_store, a.contact_id, p_actor, 'monto', p_detail);
  return a;
end $$;

CREATE FUNCTION public.commercial_set_followup(p_store uuid, p_actor uuid, p_contact uuid, p_next_at date, p_next_action text, p_detail text) RETURNS public.contacts
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.contacts%rowtype;
begin
  if p_next_at is null then raise exception 'Elige la fecha' using errcode = 'P0001'; end if;
  update public.contacts set
    next_action    = coalesce(nullif(btrim(p_next_action), ''), next_action, 'Dar seguimiento'),
    next_action_at = p_next_at,
    updated_at     = now()
  where id = p_contact and store_id = p_store
  returning * into c;
  if not found then raise exception 'Contacto no encontrado' using errcode = 'P0002'; end if;
  insert into public.commercial_events (store_id, contact_id, user_id, kind, detail)
  values (p_store, p_contact, p_actor, 'fecha', p_detail);
  return c;
end $$;

CREATE FUNCTION public.contact_facets(p_store uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'total', count(*),
    'segment', coalesce((select jsonb_object_agg(k, n) from (select segment k, count(*) n from public.contacts
      where store_id = p_store and segment is not null and segment <> '' group by 1) x), '{}'::jsonb),
    'channel', coalesce((select jsonb_object_agg(k, n) from (select acquisition_channel k, count(*) n from public.contacts
      where store_id = p_store and acquisition_channel is not null and acquisition_channel <> '' group by 1) x), '{}'::jsonb),
    'zone', coalesce((select jsonb_object_agg(k, n) from (select zone k, count(*) n from public.contacts
      where store_id = p_store and zone is not null and zone <> '' group by 1) x), '{}'::jsonb),
    'status', coalesce((select jsonb_object_agg(k, n) from (
      select case commercial_status when 'interes' then 'contactado' else commercial_status end k, count(*) n
      from public.contacts where store_id = p_store group by 1) x), '{}'::jsonb),
    'line', jsonb_build_object(
      'whatsapp', count(*) filter (where phone is not null and line_type = 'whatsapp'),
      'fijo', count(*) filter (where phone is not null and line_type = 'fijo'),
      'sin_verificar', count(*) filter (where phone is not null and line_type is null),
      'sin_telefono', count(*) filter (where phone is null))
  )
  from public.contacts where store_id = p_store
$$;

CREATE FUNCTION public.contacts_line_type_from_message() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.direction = 'inbound' or new.status in ('delivered', 'read') then
    update public.contacts set line_type = 'whatsapp'
      where store_id = new.store_id and phone = new.phone and line_type is distinct from 'whatsapp';
  elsif new.error_code = 131026 then
    update public.contacts set line_type = 'fijo'
      where store_id = new.store_id and phone = new.phone and line_type is null;
  end if;
  return null;
end $$;

CREATE FUNCTION public.contacts_line_type_on_phone() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.phone is null or new.line_type is not null then return new; end if;
  if public.phone_has_whatsapp(new.store_id, new.phone) then
    new.line_type := 'whatsapp';
  elsif public.ift_kind(new.phone) = 'fijo' then
    new.line_type := 'fijo';
  end if;
  return new;
end $$;

CREATE FUNCTION public.dashboard_queue(p_store uuid, p_uid uuid, p_unowned boolean, p_today date, p_no_answer_limit integer DEFAULT 3, p_top integer DEFAULT 5, p_upcoming integer DEFAULT 6) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  with base as (
    select id, name, company, commercial_status, next_action, next_action_at, last_activity_at,
           owner_id, phone, no_answer_streak, created_at
    from public.contacts
    where store_id = p_store
      and commercial_status <> 'depurar'
      and (owner_id = p_uid or (p_unowned and owner_id is null))
  ),
  due as (
    select * from base where next_action_at <= p_today
  ),
  fresh as (
    select * from base
    where last_activity_at is null and next_action_at is null and commercial_status = 'nuevo' and phone is not null
  ),
  candidates as (
    select d.*, 0 as grp, row_number() over (order by d.next_action_at, d.id) as pos from due d
    union all
    select f.*, 1 as grp, row_number() over (
      order by (f.owner_id is null),
               case when f.owner_id is not null then f.created_at end desc nulls last,
               f.no_answer_streak, f.created_at, f.id) as pos
    from fresh f
  ),
  top as (
    select * from candidates order by grp, pos limit p_top
  ),
  upcoming as (
    select * from base
    where owner_id = p_uid and next_action_at > p_today
    order by next_action_at, created_at, id
    limit p_upcoming
  )
  select jsonb_build_object(
    'count', (select count(*) from due),
    'overdue', (select count(*) from due where next_action_at < p_today),
    'fresh', (select count(*) from fresh),
    'top', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'company', company, 'commercial_status', commercial_status,
        'next_action', next_action, 'next_action_at', next_action_at, 'last_activity_at', last_activity_at)
      order by grp, pos) from top), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'company', company, 'commercial_status', commercial_status,
        'next_action', next_action, 'next_action_at', next_action_at)
      order by next_action_at, created_at, id) from upcoming), '[]'::jsonb)
  )
$$;

CREATE TABLE public.quotes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    folio integer,
    created_by uuid,
    contact_id uuid,
    client_name text DEFAULT ''::text NOT NULL,
    client_phone text DEFAULT ''::text NOT NULL,
    client_email text DEFAULT ''::text NOT NULL,
    items jsonb DEFAULT '[]'::jsonb NOT NULL,
    discount_kind text DEFAULT 'percent'::text NOT NULL,
    discount_value numeric(14,2) DEFAULT 0 NOT NULL,
    tax_rate numeric(5,2) DEFAULT 16 NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    issued_on date NOT NULL,
    valid_until date NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    subtotal numeric(14,2) DEFAULT 0 NOT NULL,
    discount numeric(14,2) DEFAULT 0 NOT NULL,
    tax numeric(14,2) DEFAULT 0 NOT NULL,
    total numeric(12,2) DEFAULT 0 NOT NULL,
    share_token text NOT NULL,
    sent_at timestamp with time zone,
    sent_via text,
    viewed_at timestamp with time zone,
    decided_at timestamp with time zone,
    activity_id uuid,
    sale_activity_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    lost_activity_id uuid,
    file_path text,
    file_name text,
    file_mime text,
    file_size integer,
    price_list_id uuid,
    CONSTRAINT quotes_client_email_check CHECK ((char_length(client_email) <= 254)),
    CONSTRAINT quotes_client_name_check CHECK ((char_length(client_name) <= 200)),
    CONSTRAINT quotes_client_phone_check CHECK ((char_length(client_phone) <= 30)),
    CONSTRAINT quotes_discount_check CHECK ((discount >= (0)::numeric)),
    CONSTRAINT quotes_discount_kind_check CHECK ((discount_kind = ANY (ARRAY['percent'::text, 'amount'::text]))),
    CONSTRAINT quotes_discount_value_check CHECK ((discount_value >= (0)::numeric)),
    CONSTRAINT quotes_file_mime_check CHECK ((file_mime = ANY (ARRAY['application/pdf'::text, 'image/jpeg'::text, 'image/png'::text]))),
    CONSTRAINT quotes_file_name_check CHECK (((char_length(file_name) >= 1) AND (char_length(file_name) <= 200))),
    CONSTRAINT quotes_file_path_check CHECK ((file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$'::text)),
    CONSTRAINT quotes_file_size_check CHECK (((file_size >= 1) AND (file_size <= 10485760))),
    CONSTRAINT quotes_folio_check CHECK ((folio > 0)),
    CONSTRAINT quotes_folio_or_file CHECK ((((folio IS NULL) = (file_path IS NOT NULL)) AND ((file_path IS NULL) = (file_name IS NULL)) AND ((file_path IS NULL) = (file_mime IS NULL)) AND ((file_path IS NULL) = (file_size IS NULL)))),
    CONSTRAINT quotes_items_check CHECK ((jsonb_typeof(items) = 'array'::text)),
    CONSTRAINT quotes_notes_check CHECK ((char_length(notes) <= 2000)),
    CONSTRAINT quotes_sent_via_check CHECK ((sent_via = ANY (ARRAY['whatsapp'::text, 'correo'::text, 'chat'::text, 'compartir'::text, 'enlace'::text, 'en_persona'::text]))),
    CONSTRAINT quotes_share_token_check CHECK (((char_length(share_token) >= 20) AND (char_length(share_token) <= 64))),
    CONSTRAINT quotes_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'sent'::text, 'accepted'::text, 'rejected'::text]))),
    CONSTRAINT quotes_subtotal_check CHECK ((subtotal >= (0)::numeric)),
    CONSTRAINT quotes_tax_check CHECK ((tax >= (0)::numeric)),
    CONSTRAINT quotes_tax_rate_check CHECK ((tax_rate = ANY (ARRAY[(0)::numeric, (8)::numeric, (16)::numeric]))),
    CONSTRAINT quotes_total_check CHECK ((total >= (0)::numeric))
);

CREATE FUNCTION public.decide_quote(p_store uuid, p_actor uuid, p_quote uuid, p_status text, p_sale boolean, p_kind text, p_today date) RETURNS public.quotes
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  q          public.quotes%rowtype;
  v_name     text;
  v_activity public.commercial_activities%rowtype;
begin
  if p_status not in ('accepted', 'rejected', 'sent') then
    raise exception 'Estado inválido' using errcode = 'P0001';
  end if;
  if p_kind not in ('whatsapp', 'correo', 'visita') then
    raise exception 'Tipo de actividad inválido' using errcode = 'P0001';
  end if;
  select * into q from public.quotes where id = p_quote and store_id = p_store for update;
  if not found then raise exception 'Cotización no encontrada' using errcode = 'P0002'; end if;
  if q.status = 'draft' then
    raise exception 'Primero envía la cotización' using errcode = 'P0001';
  end if;
  v_name := case when q.folio is null then 'Cotización subida' else 'Cotización #' || q.folio end;

  if p_status = 'accepted' and coalesce(p_sale, false) and q.contact_id is not null and q.sale_activity_id is null then
    v_activity := public.log_commercial_activity(
      p_store, p_actor, q.contact_id, p_kind, 'venta', v_name || ' aceptada', null, q.total,
      'Ofrecer recompra', p_today + 30, 'cliente', true);
    q.sale_activity_id := v_activity.id;
  end if;

  if p_status = 'rejected' and coalesce(p_sale, false) and q.contact_id is not null and q.lost_activity_id is null then
    v_activity := public.log_commercial_activity(
      p_store, p_actor, q.contact_id, p_kind, 'no_interesado', v_name || ' rechazada', null, null,
      'Volver a ofrecer', p_today + 90, 'no_interesado', true);
    q.lost_activity_id := v_activity.id;
  end if;

  update public.quotes set
    status           = p_status,
    decided_at       = case when p_status = 'sent' then null else now() end,
    sale_activity_id = q.sale_activity_id,
    lost_activity_id = q.lost_activity_id,
    updated_at       = now()
  where id = p_quote
  returning * into q;
  return q;
end $$;

CREATE FUNCTION public.delete_inactive_store(p_store uuid, p_idle_days integer) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s public.stores;
  used timestamptz;
  members uuid[];
  orphans uuid[];
begin
  select * into s from public.stores where id = p_store for update;
  if not found then return jsonb_build_object('deleted', false, 'reason', 'not_found'); end if;
  used := public.store_last_used_at(p_store);
  if public.store_retention_protected(s) then return jsonb_build_object('deleted', false, 'reason', 'protected'); end if;
  if used >= now() - make_interval(days => p_idle_days) then return jsonb_build_object('deleted', false, 'reason', 'active'); end if;
  if s.deletion_notices < 2 or s.deletion_scheduled_for is null or s.deletion_scheduled_for > now() then
    return jsonb_build_object('deleted', false, 'reason', 'not_due');
  end if;

  select coalesce(array_agg(user_id), '{}') into members from public.store_members where store_id = p_store;
  delete from public.stores where id = p_store;

  select coalesce(array_agg(u), '{}') into orphans from unnest(members) u
   where not exists (select 1 from public.store_members m where m.user_id = u)
     and not exists (select 1 from public.platform_admins a where a.user_id = u);

  insert into public.store_deletions (store_id, store_name, store_slug, reason, last_used_at, users_deleted)
  values (s.id, s.name, s.slug, 'inactive', used, coalesce(array_length(orphans, 1), 0));

  return jsonb_build_object('deleted', true, 'orphans', to_jsonb(orphans));
end
$$;

CREATE FUNCTION public.delete_price_list(p_store uuid, p_list uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_main boolean;
begin
  select is_main into v_main from public.price_lists where id = p_list and store_id = p_store for update;
  if not found then raise exception 'Lista de precios no encontrada' using errcode = 'P0002'; end if;
  if v_main then raise exception 'La lista principal no se puede borrar' using errcode = 'P0001'; end if;
  update public.products set prices = prices - p_list::text, updated_at = now()
    where store_id = p_store and prices ? p_list::text;
  delete from public.price_lists where id = p_list and store_id = p_store;
end $$;

CREATE FUNCTION public.enforce_plan_quota() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_kind  text := tg_argv[0];
  v_plan  text;
  v_limit integer;
  v_count integer;
begin
  select public.store_effective_plan(plan, paid_until) into v_plan
    from public.stores where id = new.store_id;
  v_limit := public.plan_quota(v_plan, v_kind);
  if v_limit is null then return new; end if;

  perform pg_advisory_xact_lock(hashtextextended('plan_quota:' || v_kind || ':' || new.store_id::text, 0));
  if v_kind = 'contacts' then
    select count(*) into v_count from public.contacts where store_id = new.store_id;
  elsif v_kind = 'products' then
    select count(*) into v_count from public.products where store_id = new.store_id;
  else
    select count(*) into v_count from public.leads where store_id = new.store_id;
  end if;
  if v_count >= v_limit then
    raise exception 'PLAN_LIMIT:%:%', v_kind, v_limit using errcode = 'P0001';
  end if;
  return new;
end $$;

CREATE FUNCTION public.ensure_price_lists(p_store uuid, p_names text[]) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_name text;
  v_id   uuid;
  v_out  uuid[] := '{}';
begin
  perform pg_advisory_xact_lock(hashtextextended('price_lists:' || p_store::text, 0));
  foreach v_name in array coalesce(p_names, '{}') loop
    v_name := left(btrim(coalesce(v_name, '')), 80);
    if v_name = '' then raise exception 'Cada lista de precios necesita un nombre' using errcode = 'P0001'; end if;
    select id into v_id from public.price_lists where store_id = p_store and lower(btrim(name)) = lower(v_name);
    if v_id is null then
      if (select count(*) from public.price_lists where store_id = p_store) >= 20 then
        raise exception 'Una tienda puede tener hasta 20 listas de precios' using errcode = 'P0001';
      end if;
      insert into public.price_lists (store_id, name, is_main)
        values (p_store, v_name, not exists (select 1 from public.price_lists where store_id = p_store and is_main))
        returning id into v_id;
    end if;
    v_out := v_out || v_id;
  end loop;
  return v_out;
end $$;

CREATE FUNCTION public.finish_stripe_event(p_id text, p_token uuid, p_success boolean) RETURNS boolean
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  update public.stripe_events set
    processed_at = case when p_success then clock_timestamp() else null end,
    processing_token = null, processing_until = null
    where id = p_id and processing_token = p_token and processed_at is null
      and (not p_success or processing_until > clock_timestamp());
  return found;
end $$;

CREATE FUNCTION public.ift_kind(p_phone text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  select i.kind
  from (select case when d ~ '^[1-9][0-9]{9}$' then d::bigint end as v
        from (select right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) as d) x) n
  cross join lateral (
    select r.range_end, r.kind from public.ift_numbering r
    where r.range_start <= n.v
    order by r.range_start desc
    limit 1
  ) i
  where i.range_end >= n.v
$_$;

CREATE FUNCTION public.import_products(p_store uuid, p_items jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  it        jsonb;
  v_plan    text;
  v_limit   integer;
  v_count   integer;
  v_key     text;
  v_sku     text;
  v_name    text;
  v_prices  jsonb;
  v_found   public.products%rowtype;
  v_created integer := 0;
  v_updated integer := 0;
  v_over    integer := 0;
  v_invalid integer := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Productos inválidos' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 1000 then
    raise exception 'Se importan hasta 1,000 productos por vez' using errcode = 'P0001';
  end if;

  select public.store_effective_plan(plan, paid_until) into v_plan from public.stores where id = p_store;
  if not found then raise exception 'Tienda no encontrada' using errcode = 'P0002'; end if;
  v_limit := public.plan_quota(v_plan, 'products');
  -- El mismo candado que el trigger del límite: dos importaciones a la vez no se pasan
  perform pg_advisory_xact_lock(hashtextextended('plan_quota:products:' || p_store::text, 0));
  select count(*) into v_count from public.products where store_id = p_store;

  for it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object' then v_invalid := v_invalid + 1; continue; end if;
    v_key  := nullif(left(btrim(coalesce(it->>'key', '')), 200), '');
    v_sku  := nullif(left(btrim(coalesce(it->>'sku', '')), 80), '');
    v_name := nullif(left(btrim(coalesce(it->>'name', '')), 300), '');

    -- Solo precios de listas de esta tienda, números de 0 en adelante
    select coalesce(jsonb_object_agg(e.key, round(n.v, 2)), '{}'::jsonb) into v_prices
      from jsonb_each(case when jsonb_typeof(it->'prices') = 'object' then it->'prices' else '{}'::jsonb end) e
      join public.price_lists l on l.store_id = p_store and l.id::text = e.key
      cross join lateral (select public.jsonb_number_between(e.value, 0, 100000000) as v) n
      where n.v is not null;

    v_found := null;
    if v_key is not null then
      select * into v_found from public.products
        where store_id = p_store and (ext_key = v_key or id::text = v_key)
        order by (ext_key = v_key) desc nulls last, created_at limit 1;
    end if;
    if v_found.id is null and v_sku is not null then
      select * into v_found from public.products where store_id = p_store and sku = v_sku order by created_at limit 1;
    end if;

    if v_found.id is not null then
      update public.products p set
        name        = coalesce(v_name, p.name),
        kind        = case when it->>'kind' in ('product', 'service') then it->>'kind' else p.kind end,
        -- La clave se guarda si aún no tenía una (y no es su propio id)
        ext_key     = coalesce(p.ext_key, case when v_key is not null and v_key <> p.id::text
                        and not exists (select 1 from public.products o where o.store_id = p_store and o.ext_key = v_key)
                        then v_key end),
        sku         = coalesce(v_sku, p.sku),
        barcode     = coalesce(nullif(left(btrim(coalesce(it->>'barcode', '')), 80), ''), p.barcode),
        category    = coalesce(nullif(left(btrim(coalesce(it->>'category', '')), 100), ''), p.category),
        brand       = coalesce(nullif(left(btrim(coalesce(it->>'brand', '')), 100), ''), p.brand),
        unit        = coalesce(nullif(left(btrim(coalesce(it->>'unit', '')), 40), ''), p.unit),
        description = coalesce(nullif(left(btrim(coalesce(it->>'description', '')), 2000), ''), p.description),
        cost        = coalesce(round(public.jsonb_number_between(it->'cost', 0, 100000000), 2), p.cost),
        tax_rate    = case when it->>'tax_rate' in ('0', '8', '16') then (it->>'tax_rate')::numeric else p.tax_rate end,
        stock       = coalesce(round(public.jsonb_number_between(it->'stock', -99999999999, 99999999999), 3), p.stock),
        prices      = p.prices || v_prices,
        updated_at  = now()
      where p.id = v_found.id;
      v_updated := v_updated + 1;
    elsif v_name is null then
      v_invalid := v_invalid + 1;
    elsif v_limit is not null and v_count >= v_limit then
      v_over := v_over + 1;
    else
      insert into public.products (store_id, kind, name, ext_key, sku, barcode, category, brand, unit, description, cost, tax_rate, stock, prices)
      values (
        p_store,
        case when it->>'kind' = 'service' then 'service' else 'product' end,
        v_name,
        case when v_key is not null and not exists (select 1 from public.products o where o.store_id = p_store and o.ext_key = v_key) then v_key end,
        v_sku,
        nullif(left(btrim(coalesce(it->>'barcode', '')), 80), ''),
        nullif(left(btrim(coalesce(it->>'category', '')), 100), ''),
        nullif(left(btrim(coalesce(it->>'brand', '')), 100), ''),
        nullif(left(btrim(coalesce(it->>'unit', '')), 40), ''),
        nullif(left(btrim(coalesce(it->>'description', '')), 2000), ''),
        round(public.jsonb_number_between(it->'cost', 0, 100000000), 2),
        case when it->>'tax_rate' in ('0', '8') then (it->>'tax_rate')::numeric else 16 end,
        round(public.jsonb_number_between(it->'stock', -99999999999, 99999999999), 3),
        v_prices);
      v_created := v_created + 1;
      v_count := v_count + 1;
    end if;
  end loop;

  return jsonb_build_object('created', v_created, 'updated', v_updated, 'overLimit', v_over, 'invalid', v_invalid, 'limit', v_limit);
end $$;

CREATE FUNCTION public.jsonb_number_between(v jsonb, lo numeric, hi numeric) RETURNS numeric
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
declare n numeric;
begin
  if v is null or jsonb_typeof(v) <> 'number' then return null; end if;
  n := (v #>> '{}')::numeric;
  return case when n between lo and hi then n end;
end $$;

CREATE FUNCTION public.keep_activities_of_deleted_contact() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.commercial_activities
     set contact_name = coalesce(nullif(btrim(old.company), ''), old.name)
   where store_id = old.store_id and contact_id = old.id;
  return old;
end $$;

CREATE FUNCTION public.log_commercial_activity(p_store uuid, p_actor uuid, p_contact uuid, p_kind text, p_result text, p_note text, p_quote numeric, p_sale numeric, p_next_action text, p_next_at date, p_status text, p_claim boolean) RETURNS public.commercial_activities
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c     public.contacts%rowtype;
  v_row public.commercial_activities%rowtype;
begin
  select * into c from public.contacts where id = p_contact and store_id = p_store for update;
  if not found then raise exception 'Contacto no encontrado' using errcode = 'P0002'; end if;
  -- Sin p_claim solo registra su responsable (o cualquiera si no tiene)
  if not coalesce(p_claim, false) and c.owner_id is not null and c.owner_id is distinct from p_actor then
    raise exception 'Este contacto lo trabaja otra persona del equipo' using errcode = 'P0001';
  end if;

  insert into public.commercial_activities (
    store_id, contact_id, user_id, kind, result, note, quote_amount, sale_amount,
    next_action, next_action_at, is_followup, prev_state
  ) values (
    p_store, p_contact, p_actor, p_kind, p_result, nullif(btrim(p_note), ''), p_quote, p_sale,
    case when p_kind = 'nota' then c.next_action else p_next_action end,
    case when p_kind = 'nota' then c.next_action_at else p_next_at end,
    p_kind <> 'nota' and c.last_activity_at is not null,
    jsonb_build_object(
      'owner_id', c.owner_id, 'commercial_status', c.commercial_status,
      'next_action', c.next_action, 'next_action_at', c.next_action_at,
      'last_activity_at', c.last_activity_at, 'last_result', c.last_result,
      'last_note', c.last_note, 'no_answer_streak', c.no_answer_streak)
  ) returning * into v_row;

  update public.contacts set
    owner_id          = case when coalesce(p_claim, false) and p_kind <> 'nota' then p_actor else coalesce(c.owner_id, p_actor) end,
    commercial_status = coalesce(p_status, c.commercial_status),
    next_action       = v_row.next_action,
    next_action_at    = v_row.next_action_at,
    last_activity_at  = case when p_kind = 'nota' then c.last_activity_at else v_row.created_at end,
    last_result       = coalesce(p_result, c.last_result),
    last_note         = coalesce(v_row.note, c.last_note),
    no_answer_streak  = case when p_result = 'no_contesta' then c.no_answer_streak + 1
                             when p_result is null or p_result in ('enviado', 'correo_incorrecto') then c.no_answer_streak
                             else 0 end,
    updated_at        = now()
  where id = p_contact and store_id = p_store;

  return v_row;
end $$;

CREATE FUNCTION public.manage_store_member(p_store uuid, p_actor uuid, p_target uuid, p_role text, p_status text, p_remove boolean, p_plans jsonb, p_owner_to uuid DEFAULT NULL::uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s public.stores%rowtype;
  actor public.store_members%rowtype;
  target public.store_members%rowtype;
  limits jsonb;
  seats integer;
begin
  select * into s from public.stores where id = p_store for update;
  if not found then raise exception 'Tienda no encontrada' using errcode = 'P0002'; end if;
  select * into actor from public.store_members where store_id = p_store and user_id = p_actor and status = 'active';
  if not found or actor.role <> 'admin' then
    raise exception 'Sin permisos para administrar el equipo' using errcode = 'P0001';
  end if;
  select * into target from public.store_members where store_id = p_store and user_id = p_target for update;
  if not found then raise exception 'Usuario no encontrado' using errcode = 'P0002'; end if;
  if p_target = p_actor then
    raise exception 'No puedes cambiar tu propio acceso' using errcode = 'P0001';
  end if;
  if p_role is not null and p_role not in ('admin', 'employee') then
    raise exception 'Rol inválido' using errcode = 'P0001';
  end if;
  if p_status is not null and p_status not in ('active', 'disabled') then
    raise exception 'Estado inválido' using errcode = 'P0001';
  end if;

  -- Sus clientes pasan a otra persona activa antes de quitarlo o desactivarlo
  -- (sin p_owner_to, los triggers los dejan «sin asignar»)
  if p_owner_to is not null then
    if not (coalesce(p_remove, false) or p_status = 'disabled') then
      raise exception 'Los clientes solo se pasan al quitar o desactivar a alguien' using errcode = 'P0001';
    end if;
    if p_owner_to = p_target or not exists (
      select 1 from public.store_members where store_id = p_store and user_id = p_owner_to and status = 'active'
    ) then
      raise exception 'Elige a alguien activo del equipo para pasarle los clientes' using errcode = 'P0001';
    end if;
    update public.contacts set owner_id = p_owner_to, updated_at = now()
      where store_id = p_store and owner_id = p_target;
  end if;

  if coalesce(p_remove, false) then
    delete from public.store_members where store_id = p_store and user_id = p_target;
  else
    limits := coalesce(p_plans -> public.store_effective_plan(s.plan, s.paid_until), p_plans -> 'litro');
    if p_role = 'admin' and target.role <> 'admin' and not coalesce((limits ->> 'allowAdmins')::boolean, false) then
      raise exception 'Tu plan incluye un solo administrador' using errcode = 'P0001';
    end if;
    if p_status = 'active' and target.status <> 'active' then
      if coalesce(p_role, target.role) = 'admin' and not coalesce((limits ->> 'allowAdmins')::boolean, false) then
        raise exception 'Tu plan incluye un solo administrador' using errcode = 'P0001';
      end if;
      select (select count(*) from public.store_members where store_id = p_store and status = 'active')
        + (select count(*) from public.store_invitations where store_id = p_store and accepted_at is null
           and revoked_at is null and expires_at > now()) into seats;
      if seats >= coalesce((limits ->> 'maxUsers')::integer, 1) then
        raise exception 'El equipo está completo para tu plan, contando invitaciones pendientes. Libera un lugar o cambia de plan.' using errcode = 'P0001';
      end if;
    end if;
    update public.store_members set role = coalesce(p_role, role), status = coalesce(p_status, status)
      where store_id = p_store and user_id = p_target;
  end if;
  if coalesce(p_remove, false) or p_status = 'disabled' or (target.role = 'admin' and p_role = 'employee') then
    update public.store_invitations set revoked_at = now()
      where store_id = p_store and invited_by = p_target and accepted_at is null and revoked_at is null;
  end if;
end $$;

CREATE FUNCTION public.next_quote_folio(p_store uuid) RETURNS integer
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.quote_counters as c (store_id, last_folio) values (p_store, 1)
  on conflict (store_id) do update set last_folio = c.last_folio + 1
  returning last_folio;
$$;

CREATE FUNCTION public.phone_has_whatsapp(p_store uuid, p_phone text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.whatsapp_messages m
    where m.store_id = p_store and m.phone in (p_phone, right(p_phone, 10))
      and (m.direction = 'inbound' or m.status in ('delivered', 'read')))
$$;

CREATE FUNCTION public.plan_quota(p_plan text, p_kind text) RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case
    when p_plan = 'litro' and p_kind = 'contacts' then 200
    when p_plan = 'litro' and p_kind = 'products' then 200
    when p_plan = 'litro' and p_kind = 'leads' then 10
    else null
  end
$$;

CREATE FUNCTION public.price_list_counts(p_store uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'total', (select count(*) from public.products where store_id = p_store),
    'lists', coalesce((
      select jsonb_object_agg(k, n) from (
        select k, count(*) as n from public.products, jsonb_object_keys(prices) k
        where store_id = p_store group by k
      ) x), '{}'::jsonb)
  )
$$;

CREATE FUNCTION public.product_facets(p_store uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(c order by lower(c)) from (select distinct category c from public.products where store_id = p_store and category is not null) x), '[]'::jsonb),
    'brands',     coalesce((select jsonb_agg(b order by lower(b)) from (select distinct brand b from public.products where store_id = p_store and brand is not null) x), '[]'::jsonb),
    'units',      coalesce((select jsonb_agg(u order by lower(u)) from (select distinct unit u from public.products where store_id = p_store and unit is not null) x), '[]'::jsonb)
  )
$$;

CREATE FUNCTION public.quote_item_suggestions(p_store uuid, p_query text, p_limit integer) RETURNS TABLE(description text, unit text, price numeric)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  select s.description, s.unit, s.price from (
    select distinct on (lower(btrim(i->>'description')))
      btrim(i->>'description') as description,
      coalesce(i->>'unit', '') as unit,
      case when (i->>'price') ~ '^\d+(\.\d+)?$' then (i->>'price')::numeric else 0 end as price,
      q.updated_at
    from public.quotes q, jsonb_array_elements(q.items) i
    where q.store_id = p_store
      and btrim(coalesce(i->>'description', '')) <> ''
      and (coalesce(p_query, '') = ''
           or lower(i->>'description') like '%' || replace(replace(replace(lower(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%')
    order by lower(btrim(i->>'description')), q.updated_at desc
  ) s
  order by s.updated_at desc
  limit least(greatest(coalesce(p_limit, 8), 1), 20);
$_$;

CREATE FUNCTION public.rate_limit_take(p_key text, p_max integer, p_window_seconds integer) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end,
    hits         = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end
  returning hits into v_hits;

  -- Limpieza ocasional de ventanas viejas (la más larga que se usa es de un día)
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;

  return v_hits <= p_max;
end $$;

CREATE TABLE public.store_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    amount numeric(10,2) NOT NULL,
    currency text DEFAULT 'MXN'::text NOT NULL,
    method text NOT NULL,
    paid_on date NOT NULL,
    months smallint NOT NULL,
    period_start timestamp with time zone NOT NULL,
    period_end timestamp with time zone NOT NULL,
    prev_status text NOT NULL,
    prev_paid_until timestamp with time zone,
    invoice_requested boolean DEFAULT false NOT NULL,
    invoice_number text,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    voided_at timestamp with time zone,
    voided_by uuid,
    void_reason text,
    CONSTRAINT store_payments_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT store_payments_currency_check CHECK ((currency = 'MXN'::text)),
    CONSTRAINT store_payments_invoice_number_check CHECK ((char_length(invoice_number) <= 60)),
    CONSTRAINT store_payments_method_check CHECK ((method = ANY (ARRAY['transferencia'::text, 'efectivo'::text, 'tarjeta'::text, 'deposito'::text, 'cortesia'::text, 'otro'::text]))),
    CONSTRAINT store_payments_months_check CHECK (((months >= 1) AND (months <= 36))),
    CONSTRAINT store_payments_notes_check CHECK ((char_length(notes) <= 500)),
    CONSTRAINT store_payments_period_check CHECK ((period_end > period_start)),
    CONSTRAINT store_payments_void_reason_check CHECK ((char_length(void_reason) <= 300))
);

CREATE FUNCTION public.record_store_payment(p_store uuid, p_amount numeric, p_method text, p_paid_on date, p_months integer, p_invoice_requested boolean, p_invoice_number text, p_notes text, p_actor uuid) RETURNS public.store_payments
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  s     public.stores%rowtype;
  v_start timestamptz;
  v_end   timestamptz;
  v_row   public.store_payments%rowtype;
begin
  select * into s from public.stores where id = p_store for update;
  if not found then raise exception 'Tienda no encontrada' using errcode = 'P0002'; end if;

  -- Se suma a lo ya pagado si sigue vigente; si no, cuenta desde hoy
  v_start := case when s.paid_until is not null and s.paid_until > now() then s.paid_until else now() end;
  v_end   := v_start + make_interval(months => p_months);

  update public.stores set status = 'active', paid_until = v_end, updated_at = now() where id = p_store;

  insert into public.store_payments (
    store_id, amount, method, paid_on, months, period_start, period_end, prev_status, prev_paid_until,
    invoice_requested, invoice_number, notes, created_by
  ) values (
    p_store, p_amount, p_method, p_paid_on, p_months, v_start, v_end, s.status, s.paid_until,
    coalesce(p_invoice_requested, false), nullif(trim(p_invoice_number), ''), nullif(trim(p_notes), ''), p_actor
  ) returning * into v_row;

  insert into public.platform_events (store_id, actor_id, action, detail)
  values (p_store, p_actor, 'payment', jsonb_build_object(
    'payment_id', v_row.id, 'amount', p_amount, 'method', p_method, 'months', p_months,
    'paid_until', v_end, 'prev_paid_until', s.paid_until, 'prev_status', s.status));

  return v_row;
end $$;

CREATE FUNCTION public.refresh_whatsapp_threads(p_store uuid[], p_phone text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
declare
  k record;
begin
  for k in
    select distinct s, p from unnest(p_store, p_phone) as x(s, p) where s is not null and p is not null order by s, p
  loop
    perform pg_advisory_xact_lock(hashtextextended(k.s::text || ':' || k.p, 0));
  end loop;

  delete from public.whatsapp_thread_state t
  using unnest(p_store, p_phone) as x(s, p)
  where t.store_id = x.s and t.phone = x.p
    and not exists (select 1 from public.whatsapp_messages m
                    where m.store_id = x.s and m.phone = x.p and m.archived_number is null);

  insert into public.whatsapp_thread_state as t (
    store_id, phone, last_body, last_direction, last_status, last_media_type, last_template,
    last_at, unread, last_inbound_at, profile_name, contact_id, no_whatsapp)
  select x.s, x.p, l.body, l.direction, l.status, l.media_type, l.template_name, l.created_at,
    (select count(*)::integer from public.whatsapp_messages u
      where u.store_id = x.s and u.phone = x.p and u.archived_number is null
        and u.direction = 'inbound' and u.read_at is null),
    (select max(i.created_at) from public.whatsapp_messages i
      where i.store_id = x.s and i.phone = x.p and i.archived_number is null and i.direction = 'inbound'),
    (select pn.profile_name from public.whatsapp_messages pn
      where pn.store_id = x.s and pn.phone = x.p and pn.archived_number is null and pn.profile_name is not null
      order by pn.created_at desc, pn.id desc limit 1),
    (select c.contact_id from public.whatsapp_messages c
      where c.store_id = x.s and c.phone = x.p and c.archived_number is null and c.contact_id is not null
      order by c.created_at desc, c.id desc limit 1),
    -- Sin WhatsApp: Meta lo rechazó (131026) y nunca hubo respuesta ni entrega
    (not exists (select 1 from public.whatsapp_messages e
       where e.store_id = x.s and e.phone = x.p and e.archived_number is null
         and (e.direction = 'inbound' or e.status in ('delivered', 'read')))
     and exists (select 1 from public.whatsapp_messages f
       where f.store_id = x.s and f.phone = x.p and f.archived_number is null and f.error_code = 131026))
  from (select distinct s, p from unnest(p_store, p_phone) as y(s, p) where s is not null and p is not null) x
  cross join lateral (
    select m.body, m.direction, m.status, m.media_type, m.template_name, m.created_at
    from public.whatsapp_messages m
    where m.store_id = x.s and m.phone = x.p and m.archived_number is null
    order by m.created_at desc, m.id desc
    limit 1
  ) l
  on conflict (store_id, phone) do update set
    last_body = excluded.last_body, last_direction = excluded.last_direction,
    last_status = excluded.last_status, last_media_type = excluded.last_media_type,
    last_template = excluded.last_template, last_at = excluded.last_at, unread = excluded.unread,
    last_inbound_at = excluded.last_inbound_at, profile_name = excluded.profile_name,
    contact_id = excluded.contact_id, no_whatsapp = excluded.no_whatsapp;
end;
$$;

CREATE FUNCTION public.release_contacts_of_inactive_member() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.status <> 'active' then
    update public.contacts set owner_id = null
      where store_id = new.store_id and owner_id = new.user_id;
  end if;
  return new;
end $$;

CREATE FUNCTION public.release_contacts_of_removed_member() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.contacts set owner_id = null
    where store_id = old.store_id and owner_id = old.user_id;
  return old;
end $$;

CREATE FUNCTION public.release_stripe_store(p_store uuid, p_token uuid) RETURNS void
    LANGUAGE sql
    SET search_path TO ''
    AS $$
  update public.stripe_billing_state set lock_token = null, lock_until = null
    where store_id = p_store and lock_token = p_token;
$$;

CREATE FUNCTION public.reminders_due(p_key text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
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
$_$;

CREATE FUNCTION public.rename_catalog_item(p_store uuid, p_id uuid, p_label text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  item public.app_config%rowtype;
  v_label text := btrim(coalesce(p_label, ''));
  v_max integer;
  n integer := 0;
begin
  select * into item from public.app_config where id = p_id and store_id = p_store for update;
  if not found then raise exception 'Opción no encontrada' using errcode = 'P0002'; end if;

  -- Los mismos largos que acepta la ficha del contacto (zona 60, los demás 100)
  v_max := case when item.type = 'zone' then 60 else 100 end;
  if v_label = '' or length(v_label) > v_max then
    raise exception 'Escribe un nombre de 1 a % caracteres', v_max using errcode = 'P0001';
  end if;
  if item.label = v_label then
    return jsonb_build_object('label', v_label, 'contacts', 0);
  end if;
  if exists (
    select 1 from public.app_config
    where store_id = p_store and type = item.type and id <> p_id and lower(label) = lower(v_label)
  ) then
    raise exception 'Ya existe «%»', v_label using errcode = 'P0001';
  end if;

  update public.app_config set label = v_label where id = p_id;
  if item.type = 'segment' then
    update public.contacts set segment = v_label where store_id = p_store and segment = item.label;
  elsif item.type = 'canal' then
    update public.contacts set acquisition_channel = v_label where store_id = p_store and acquisition_channel = item.label;
  elsif item.type = 'zone' then
    update public.contacts set zone = v_label where store_id = p_store and zone = item.label;
  end if;
  get diagnostics n = row_count;
  return jsonb_build_object('label', v_label, 'contacts', n);
end $$;

CREATE FUNCTION public.replace_ift_numbering(p_ranges jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_ranges integer;
  v_fixed  integer;
begin
  if jsonb_typeof(p_ranges) is distinct from 'array' or jsonb_array_length(p_ranges) < 1000 then
    raise exception 'El plan llegó vacío o incompleto' using errcode = 'P0001';
  end if;
  delete from public.ift_numbering where true;
  insert into public.ift_numbering (range_start, range_end, kind)
  select (r->>0)::bigint, (r->>1)::bigint, case r->>2 when 'f' then 'fijo' else 'movil' end
  from jsonb_array_elements(p_ranges) r;
  get diagnostics v_ranges = row_count;

  update public.contacts c set line_type = 'fijo'
  where c.line_type is null and c.phone is not null
    and public.ift_kind(c.phone) = 'fijo'
    and not public.phone_has_whatsapp(c.store_id, c.phone);
  get diagnostics v_fixed = row_count;
  return jsonb_build_object('rangos', v_ranges, 'contactos_fijos', v_fixed);
end $$;

CREATE FUNCTION public.report_platform_error(p_fingerprint text, p_source text, p_context text, p_message text, p_store uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.platform_errors%rowtype;
  do_notify boolean := false;
  new_client integer;
  recent_notified integer;
begin
  if p_fingerprint is null or length(p_fingerprint) < 8 or length(p_fingerprint) > 80 then
    raise exception 'Huella inválida' using errcode = 'P0001';
  end if;
  -- Una tienda que no existe (p. ej. una cookie alterada) se ignora, no hace fallar el reporte
  if p_store is not null and not exists (select 1 from public.stores where id = p_store) then
    p_store := null;
  end if;
  -- Dos reportes simultáneos del mismo error no avisan dos veces
  perform pg_advisory_xact_lock(hashtextextended(p_fingerprint, 0));
  delete from public.platform_errors where last_seen_at < now() - interval '30 days';

  select * into e from public.platform_errors where fingerprint = p_fingerprint;
  if not found then
    if p_source = 'client' then
      select count(*) into new_client from public.platform_errors
        where source = 'client' and first_seen_at > now() - interval '1 hour';
      if new_client >= 50 then return jsonb_build_object('stored', false, 'notify', false); end if;
    end if;
    insert into public.platform_errors (fingerprint, source, context, message, store_id)
      values (p_fingerprint, p_source, left(p_context, 200), left(p_message, 300), p_store)
      returning * into e;
    do_notify := true;
  else
    do_notify := e.resolved_at is not null or e.last_notified_at is null
                 or e.last_notified_at < now() - interval '1 hour';
    update public.platform_errors
      set count = count + 1, last_seen_at = now(), resolved_at = null,
          store_id = coalesce(store_id, p_store)
      where id = e.id;
  end if;

  if do_notify then
    select count(*) into recent_notified from public.platform_errors
      where last_notified_at > now() - interval '10 minutes' and id <> e.id;
    if recent_notified >= 5 then do_notify := false; end if;
  end if;
  if do_notify then
    update public.platform_errors set last_notified_at = now() where id = e.id;
  end if;
  return jsonb_build_object('stored', true, 'notify', do_notify, 'id', e.id);
end $$;

CREATE FUNCTION public.reserve_whatsapp_template(p_store uuid, p_actor uuid, p_phone text, p_template text, p_body text, p_contact uuid, p_limit integer, p_marketing boolean) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  s public.stores%rowtype;
  message_id uuid;
  used_count integer;
  is_outside boolean;
begin
  select * into s from public.stores where id = p_store for update;
  if not found then raise exception 'Tienda no encontrada' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.store_members where store_id = p_store and user_id = p_actor
                 and status = 'active' and role = 'admin') then
    raise exception 'Sin permisos para enviar plantillas' using errcode = 'P0001';
  end if;
  if not coalesce((s.modules ->> 'whatsapp')::boolean, false) then
    raise exception 'WhatsApp desactivado' using errcode = 'P0001';
  end if;
  if s.status in ('suspended', 'cancelled') then
    raise exception 'La tienda está en modo solo lectura' using errcode = 'P0001';
  end if;
  if public.store_effective_plan(s.plan, s.paid_until) not in ('cubeta', 'interno') then
    raise exception 'WhatsApp está incluido solo en el plan Cubeta' using errcode = 'P0001';
  end if;
  if p_phone is null or p_phone !~ '^[0-9]{10,15}$' or p_template is null or length(p_template) > 512 or p_template !~ '^[a-z0-9_]+$'
     or (p_limit is not null and (p_limit < 1 or p_limit > 1000000)) then
    raise exception 'Datos de envío inválidos' using errcode = 'P0001';
  end if;
  if p_contact is not null and not exists (select 1 from public.contacts where id = p_contact and store_id = p_store
      and (phone = p_phone or right(regexp_replace(phone, '\D', '', 'g'), 10) = right(p_phone, 10))) then
    raise exception 'Contacto no encontrado' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.contacts where store_id = p_store and wa_opt_out
             and (id = p_contact or phone = p_phone)) then
    return jsonb_build_object('allowed', false, 'reason', 'opt_out');
  end if;
  if coalesce(p_marketing, true) and exists (select 1 from public.whatsapp_messages
      where store_id = p_store and phone = p_phone and direction = 'outbound' and error_code = 131049
        and updated_at >= now() - interval '24 hours') then
    return jsonb_build_object('allowed', false, 'reason', 'marketing_limit');
  end if;
  is_outside := not exists (select 1 from public.whatsapp_messages
    where store_id = p_store and phone = p_phone and direction = 'inbound'
      and created_at >= now() - interval '24 hours');
  if is_outside and p_limit is not null and not exists (select 1 from public.whatsapp_messages
      where store_id = p_store and phone = p_phone and direction = 'outbound' and template_name is not null
        and status <> 'failed' and coalesce(outside_window, true) and created_at >= now() - interval '24 hours') then
    select count(distinct phone) into used_count from public.whatsapp_messages
      where store_id = p_store and direction = 'outbound' and template_name is not null
        and status <> 'failed' and coalesce(outside_window, true) and created_at >= now() - interval '24 hours';
    if used_count >= p_limit then return jsonb_build_object('allowed', false, 'reason', 'quota'); end if;
  end if;
  insert into public.whatsapp_messages (store_id, user_id, contact_id, phone, direction, template_name, body, status, outside_window)
    values (p_store, p_actor, p_contact, p_phone, 'outbound', p_template, left(p_body, 4096), 'pending', is_outside)
    returning id into message_id;
  return jsonb_build_object('allowed', true, 'id', message_id);
end $_$;

CREATE FUNCTION public.save_stripe_checkout(p_store uuid, p_token uuid, p_attempt uuid, p_params jsonb, p_session text DEFAULT NULL::text, p_clear boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare s public.stripe_billing_state%rowtype;
begin
  perform public.assert_stripe_store_lock(p_store, p_token);
  select * into s from public.stripe_billing_state where store_id = p_store;
  if p_attempt is null or (s.checkout_attempt is not null and s.checkout_attempt <> p_attempt) then
    raise exception 'Stripe checkout attempt changed' using errcode = '40001';
  end if;
  if p_clear then
    update public.stripe_billing_state set checkout_attempt = null, checkout_params = null, checkout_session = null
      where store_id = p_store;
  else
    if p_params is null or (s.checkout_params is not null and s.checkout_params <> p_params)
       or (s.checkout_session is not null and s.checkout_session is distinct from p_session) then
      raise exception 'Stripe checkout request changed' using errcode = '40001';
    end if;
    update public.stripe_billing_state set checkout_attempt = p_attempt, checkout_params = p_params,
      checkout_session = p_session where store_id = p_store;
  end if;
end $$;

CREATE FUNCTION public.search_products(p_store uuid, p_query text, p_category text, p_brand text, p_order text, p_limit integer, p_offset integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with words as (
    select '%' || replace(replace(replace(translate(lower(w), 'áéíóúüñ', 'aeiouun'), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat
    from unnest(regexp_split_to_array(btrim(coalesce(p_query, '')), '\s+')) w
    where w <> ''
  ),
  hits as (
    select p.* from public.products p
    where p.store_id = p_store
      and (coalesce(p_category, '') = '' or p.category = p_category)
      and (coalesce(p_brand, '') = '' or p.brand = p_brand)
      and not exists (
        select 1 from words
        where translate(lower(concat_ws(' ', p.name, p.sku, p.barcode, p.brand, p.category, p.unit, p.ext_key)), 'áéíóúüñ', 'aeiouun') not like words.pat
      )
  ),
  page as (
    select * from hits
    order by
      case when p_order = 'recent' then created_at end desc,
      case when p_order = 'name_desc' then lower(name) end desc,
      case when coalesce(p_order, 'name') not in ('recent', 'name_desc') then lower(name) end asc,
      id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'rows', coalesce((select jsonb_agg(to_jsonb(page) - 'store_id') from page), '[]'::jsonb)
  )
$$;

CREATE FUNCTION public.send_quote(p_store uuid, p_actor uuid, p_quote uuid, p_via text, p_kind text, p_today date) RETURNS public.quotes
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  q          public.quotes%rowtype;
  v_status   text;
  v_activity public.commercial_activities%rowtype;
begin
  if p_kind not in ('whatsapp', 'correo', 'visita') then
    raise exception 'Tipo de actividad inválido' using errcode = 'P0001';
  end if;
  select * into q from public.quotes where id = p_quote and store_id = p_store for update;
  if not found then raise exception 'Cotización no encontrada' using errcode = 'P0002'; end if;
  if q.status not in ('draft', 'sent') then
    raise exception 'Esta cotización ya se marcó como aceptada o rechazada' using errcode = 'P0001';
  end if;

  if q.status = 'draft' then
    q.valid_until := q.valid_until + (p_today - q.issued_on);
    q.issued_on := p_today;
  end if;

  if q.contact_id is not null then
    if q.activity_id is not null then
      update public.commercial_activities set quote_amount = q.total
       where id = q.activity_id and store_id = p_store;
    else
      select commercial_status into v_status from public.contacts where id = q.contact_id and store_id = p_store;
      v_activity := public.log_commercial_activity(
        p_store, p_actor, q.contact_id, p_kind, 'cotizacion',
        case when q.folio is null then 'Cotización subida' else 'Cotización #' || q.folio end,
        q.total, null, 'Confirmar la cotización', p_today + 2,
        case when v_status = 'cliente' then null else 'cotizacion' end, true);
      q.activity_id := v_activity.id;
    end if;
  end if;

  update public.quotes set
    status      = 'sent',
    issued_on   = q.issued_on,
    valid_until = q.valid_until,
    sent_at     = coalesce(sent_at, now()),
    sent_via    = p_via,
    activity_id = q.activity_id,
    updated_at  = now()
  where id = p_quote
  returning * into q;
  return q;
end $$;

CREATE FUNCTION public.set_main_price_list(p_store uuid, p_list uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (select 1 from public.price_lists where id = p_list and store_id = p_store) then
    raise exception 'Lista de precios no encontrada' using errcode = 'P0002';
  end if;
  update public.price_lists set is_main = false where store_id = p_store and is_main and id <> p_list;
  update public.price_lists set is_main = true where id = p_list and store_id = p_store;
end $$;

CREATE FUNCTION public.store_default_price_list() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  insert into public.price_lists (store_id, name, is_main) values (new.id, 'Público', true)
    on conflict do nothing;
  return new;
end $$;

CREATE FUNCTION public.store_effective_plan(p_plan text, p_paid_until timestamp with time zone) RETURNS text
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select case
    when p_plan = 'cubeta'
         and p_paid_until is not null and p_paid_until + interval '3 days' <= now() then 'litro'
    when p_plan in ('litro', 'cubeta', 'interno') then p_plan
    else 'litro'
  end
$$;

CREATE FUNCTION public.store_last_used_at(p_store uuid) RETURNS timestamp with time zone
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select greatest(
    s.created_at,
    s.last_seen_at,
    (select max(c.updated_at) from public.contacts c where c.store_id = s.id),
    (select max(a.created_at) from public.commercial_activities a where a.store_id = s.id),
    (select max(w.created_at) from public.whatsapp_messages w where w.store_id = s.id),
    (select max(u.last_sign_in_at) from public.store_members m join public.users u on u.id = m.user_id where m.store_id = s.id)
  )
  from public.stores s where s.id = p_store
$$;

CREATE FUNCTION public.store_member_directory(p_store uuid) RETURNS TABLE(user_id uuid, email text, display_name text, role text, status text, joined_at timestamp with time zone, last_sign_in_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select m.user_id,
         u.email::text,
         coalesce(nullif(trim(u.display_name), ''), split_part(u.email::text, '@', 1)),
         m.role, m.status, m.created_at, u.last_sign_in_at
  from public.store_members m
  join public.users u on u.id = m.user_id
  where m.store_id = p_store
  order by m.created_at;
$$;

CREATE FUNCTION public.store_owner_counts(p_store uuid) RETURNS TABLE(owner_id uuid, contacts bigint)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select c.owner_id, count(*) from public.contacts c
  where c.store_id = p_store and c.owner_id is not null
  group by c.owner_id
$$;

CREATE TABLE public.stores (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    phone text,
    email text,
    address text,
    city text,
    state text,
    logo_path text,
    timezone text DEFAULT 'America/Mexico_City'::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    plan text DEFAULT 'litro'::text NOT NULL,
    trial_ends_at timestamp with time zone,
    paid_until timestamp with time zone,
    modules jsonb DEFAULT '{"formulas": true, "whatsapp": true, "campaigns": true}'::jsonb NOT NULL,
    platform_notes text,
    onboarding_completed_at timestamp with time zone,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    monthly_price numeric(10,2),
    whatsapp_requested_at timestamp with time zone,
    stripe_customer_id text,
    stripe_subscription_id text,
    subscription_status text,
    current_period_end timestamp with time zone,
    cancel_at_period_end boolean DEFAULT false NOT NULL,
    commercial_goals jsonb DEFAULT '{"calls": 25, "sales": 2, "quotes": 5, "effective": 12, "followups": 10}'::jsonb NOT NULL,
    last_seen_at timestamp with time zone,
    deletion_scheduled_for timestamp with time zone,
    deletion_notices smallint DEFAULT 0 NOT NULL,
    retention_hold boolean DEFAULT false NOT NULL,
    quote_settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    trial_notices smallint DEFAULT 0 NOT NULL,
    mail_pilot boolean DEFAULT false NOT NULL,
    CONSTRAINT stores_address_check CHECK ((char_length(address) <= 300)),
    CONSTRAINT stores_city_check CHECK ((char_length(city) <= 80)),
    CONSTRAINT stores_deletion_notices_check CHECK (((deletion_notices >= 0) AND (deletion_notices <= 2))),
    CONSTRAINT stores_email_check CHECK ((char_length(email) <= 254)),
    CONSTRAINT stores_monthly_price_check CHECK ((monthly_price >= (0)::numeric)),
    CONSTRAINT stores_name_check CHECK (((char_length(name) >= 2) AND (char_length(name) <= 80))),
    CONSTRAINT stores_phone_check CHECK ((char_length(phone) <= 20)),
    CONSTRAINT stores_plan_check CHECK ((plan = ANY (ARRAY['litro'::text, 'cubeta'::text, 'interno'::text]))),
    CONSTRAINT stores_slug_check CHECK (((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND ((char_length(slug) >= 3) AND (char_length(slug) <= 60)))),
    CONSTRAINT stores_state_check CHECK ((char_length(state) <= 80)),
    CONSTRAINT stores_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'trial'::text, 'active'::text, 'suspended'::text, 'cancelled'::text]))),
    CONSTRAINT stores_subscription_status_check CHECK ((char_length(subscription_status) <= 40)),
    CONSTRAINT stores_trial_notices_check CHECK (((trial_notices >= 0) AND (trial_notices <= 2)))
);

CREATE FUNCTION public.store_retention_protected(s public.stores) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select s.retention_hold
      or coalesce(s.subscription_status, '') in ('active', 'trialing', 'past_due')
      or s.plan = 'interno'
      or (s.plan = 'cubeta' and (s.paid_until is null or s.paid_until + interval '3 days' > now()))
$$;

CREATE FUNCTION public.store_retention_status(p_idle_days integer) RETURNS TABLE(id uuid, name text, slug text, last_used_at timestamp with time zone, idle boolean, protected boolean, deletion_scheduled_for timestamp with time zone, deletion_notices smallint, admin_emails text[])
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select s.id, s.name, s.slug, l.at,
         l.at < now() - make_interval(days => p_idle_days),
         public.store_retention_protected(s),
         s.deletion_scheduled_for, s.deletion_notices,
         array(select u.email::text from public.store_members m join public.users u on u.id = m.user_id
               where m.store_id = s.id and m.role = 'admin' and m.status = 'active' and u.email is not null)
  from public.stores s
  cross join lateral (select public.store_last_used_at(s.id) as at) l
$$;

CREATE FUNCTION public.touch_store_seen(p_store uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  update public.stores
     set last_seen_at = now(), deletion_scheduled_for = null, deletion_notices = 0
   where id = p_store
     and (last_seen_at is null or last_seen_at < now() - interval '12 hours' or deletion_scheduled_for is not null)
$$;

CREATE FUNCTION public.void_store_payment(p_payment uuid, p_actor uuid, p_reason text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  p public.store_payments%rowtype;
  s public.stores%rowtype;
  v_restored boolean := false;
begin
  select * into p from public.store_payments where id = p_payment;
  if not found then raise exception 'Pago no encontrado' using errcode = 'P0002'; end if;
  select * into s from public.stores where id = p.store_id for update;
  select * into p from public.store_payments where id = p_payment for update;

  if p.voided_at is not null then raise exception 'Este pago ya estaba anulado' using errcode = 'P0001'; end if;
  if exists (select 1 from public.store_payments
              where store_id = p.store_id and voided_at is null and id <> p.id and created_at > p.created_at) then
    raise exception 'Primero anula los pagos más recientes de esta tienda' using errcode = 'P0001';
  end if;

  update public.store_payments
     set voided_at = now(), voided_by = p_actor, void_reason = nullif(trim(p_reason), '')
   where id = p.id
  returning * into p;

  -- Solo si la tienda sigue como la dejó el pago (record_store_payment la pone
  -- 'active'); una suspensión o cancelación posterior se respeta.
  if s.status = 'active' and s.paid_until is not distinct from p.period_end then
    update public.stores set status = p.prev_status, paid_until = p.prev_paid_until, updated_at = now() where id = s.id;
    v_restored := true;
  end if;

  insert into public.platform_events (store_id, actor_id, action, detail)
  values (s.id, p_actor, 'payment_void', jsonb_build_object(
    'payment_id', p.id, 'amount', p.amount, 'reason', p.void_reason, 'restored', v_restored,
    'paid_until', case when v_restored then p.prev_paid_until else s.paid_until end));

  return jsonb_build_object('payment', to_jsonb(p), 'restored', v_restored);
end $$;

CREATE TABLE public.whatsapp_thread_state (
    store_id uuid NOT NULL,
    phone text NOT NULL,
    last_body text,
    last_direction text,
    last_status text,
    last_media_type text,
    last_template text,
    last_at timestamp with time zone NOT NULL,
    unread integer DEFAULT 0 NOT NULL,
    last_inbound_at timestamp with time zone,
    profile_name text,
    contact_id uuid,
    no_whatsapp boolean DEFAULT false NOT NULL
);

CREATE VIEW public.whatsapp_threads AS
 SELECT phone,
    last_body,
    last_direction,
    last_status,
    last_media_type,
    last_template,
    last_at,
    unread,
    last_inbound_at,
    profile_name,
    contact_id,
    store_id,
    no_whatsapp
   FROM public.whatsapp_thread_state;

CREATE FUNCTION public.whatsapp_thread_list(p_store uuid, p_unread boolean DEFAULT false, p_unknown boolean DEFAULT false, p_words text[] DEFAULT '{}'::text[], p_digits text DEFAULT NULL::text, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 101) RETURNS SETOF public.whatsapp_threads
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select t.*
  from public.whatsapp_threads t
  left join lateral (
    select c.id, c.search_text
    from public.contacts c
    where c.store_id = t.store_id
      and (c.id = t.contact_id or c.phone in (t.phone, '52' || t.phone, '521' || t.phone))
    order by (c.id = t.contact_id) desc nulls last
    limit 1
  ) c on true
  where t.store_id = p_store
    and (not t.no_whatsapp or p_digits is not null or cardinality(coalesce(p_words, '{}'::text[])) > 0)
    and (not coalesce(p_unread, false) or t.unread > 0)
    and (not coalesce(p_unknown, false) or c.id is null)
    and (p_before is null or t.last_at < p_before)
    and (p_digits is null or t.phone like '%' || p_digits || '%')
    and not exists (
      select 1 from unnest(coalesce(p_words, '{}'::text[])) w
      where (coalesce(c.search_text, '') || ' '
             || translate(lower(coalesce(t.profile_name, '')), 'áéíóúüñàèìòù', 'aeiouunaeiou') || ' '
             || t.phone) not like '%' || w || '%'
    )
  order by t.last_at desc
  limit greatest(1, least(coalesce(p_limit, 101), 1001))
$$;

CREATE FUNCTION public.whatsapp_threads_after_delete() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  perform public.refresh_whatsapp_threads(
    (select array_agg(store_id) from (select distinct store_id, phone from old_rows) d),
    (select array_agg(phone)    from (select distinct store_id, phone from old_rows) d));
  return null;
end; $$;

CREATE FUNCTION public.whatsapp_threads_after_insert() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  perform public.refresh_whatsapp_threads(
    (select array_agg(store_id) from (select distinct store_id, phone from new_rows) d),
    (select array_agg(phone)    from (select distinct store_id, phone from new_rows) d));
  return null;
end; $$;

CREATE FUNCTION public.whatsapp_threads_after_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
begin
  perform public.refresh_whatsapp_threads(
    (select array_agg(store_id) from (select store_id, phone from new_rows union select store_id, phone from old_rows) d),
    (select array_agg(phone)    from (select store_id, phone from new_rows union select store_id, phone from old_rows) d));
  return null;
end; $$;

CREATE TABLE public.app_config (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    type text NOT NULL,
    label text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    store_id uuid NOT NULL,
    CONSTRAINT app_config_type_check CHECK ((type = ANY (ARRAY['segment'::text, 'canal'::text, 'zone'::text])))
);

CREATE TABLE public.campaign_pending (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    campaign_id uuid NOT NULL,
    label text,
    template text NOT NULL,
    language text NOT NULL,
    category text,
    header_image_url text,
    body_preview text DEFAULT ''::text NOT NULL,
    personalize boolean DEFAULT false NOT NULL,
    body_params text[] DEFAULT '{}'::text[] NOT NULL,
    contact_ids uuid[] NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT campaign_pending_body_params_check CHECK ((cardinality(body_params) <= 20)),
    CONSTRAINT campaign_pending_body_preview_check CHECK ((char_length(body_preview) <= 2000)),
    CONSTRAINT campaign_pending_category_check CHECK ((char_length(category) <= 40)),
    CONSTRAINT campaign_pending_contact_ids_check CHECK (((cardinality(contact_ids) >= 1) AND (cardinality(contact_ids) <= 5000))),
    CONSTRAINT campaign_pending_header_image_url_check CHECK ((char_length(header_image_url) <= 2000)),
    CONSTRAINT campaign_pending_label_check CHECK ((char_length(label) <= 120)),
    CONSTRAINT campaign_pending_language_check CHECK ((language ~ '^[a-zA-Z_]{2,10}$'::text)),
    CONSTRAINT campaign_pending_template_check CHECK ((((char_length(template) >= 1) AND (char_length(template) <= 512)) AND (template ~ '^[a-z0-9_]+$'::text)))
);

CREATE TABLE public.commercial_daily_notes (
    store_id uuid NOT NULL,
    user_id uuid NOT NULL,
    day date NOT NULL,
    note text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT commercial_daily_notes_note_check CHECK ((char_length(note) <= 2000))
);

CREATE TABLE public.commercial_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    contact_id uuid NOT NULL,
    user_id uuid,
    kind text NOT NULL,
    detail text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT commercial_events_detail_check CHECK (((char_length(detail) >= 1) AND (char_length(detail) <= 500))),
    CONSTRAINT commercial_events_kind_check CHECK ((kind = ANY (ARRAY['fecha'::text, 'monto'::text, 'borrado'::text])))
);

CREATE TABLE public.cron_keys (
    name text NOT NULL,
    key_hash text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT cron_keys_key_hash_check CHECK ((key_hash ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT cron_keys_name_check CHECK ((char_length(name) <= 60))
);

CREATE TABLE public.ift_numbering (
    range_start bigint NOT NULL,
    range_end bigint NOT NULL,
    kind text NOT NULL,
    CONSTRAINT ift_numbering_check CHECK (((range_end >= range_start) AND (range_end <= '9999999999'::bigint))),
    CONSTRAINT ift_numbering_kind_check CHECK ((kind = ANY (ARRAY['fijo'::text, 'movil'::text]))),
    CONSTRAINT ift_numbering_range_start_check CHECK (((range_start >= 1000000000) AND (range_start <= '9999999999'::bigint)))
);

CREATE TABLE public.lead_activities (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    lead_id uuid,
    user_id uuid,
    type text DEFAULT 'note'::text NOT NULL,
    description text,
    amount numeric,
    activity_date timestamp with time zone DEFAULT now(),
    created_at timestamp with time zone DEFAULT now(),
    store_id uuid NOT NULL
);

CREATE TABLE public.leads (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    phone text DEFAULT ''::text NOT NULL,
    email text DEFAULT ''::text NOT NULL,
    canal text DEFAULT 'Otro'::text NOT NULL,
    segmento text DEFAULT 'Residencial'::text NOT NULL,
    estado text DEFAULT 'Nuevo'::text NOT NULL,
    monto numeric,
    notas text,
    contact_id uuid,
    fecha date DEFAULT CURRENT_DATE NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    user_id uuid,
    store_id uuid NOT NULL
);

CREATE TABLE public.mail_accounts (
    user_id uuid NOT NULL,
    provider text NOT NULL,
    email text NOT NULL,
    name text DEFAULT ''::text NOT NULL,
    refresh_token_enc text NOT NULL,
    access_token_enc text,
    access_expires_at timestamp with time zone,
    scopes text DEFAULT ''::text NOT NULL,
    signature text DEFAULT ''::text NOT NULL,
    undo_seconds smallint DEFAULT 5 NOT NULL,
    connected_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    tabs text DEFAULT 'promotions,social,updates,other'::text NOT NULL,
    shortcuts boolean DEFAULT true NOT NULL,
    notify boolean DEFAULT true NOT NULL,
    notify_cursor text,
    notify_check_at timestamp with time zone,
    CONSTRAINT mail_accounts_email_check CHECK ((char_length(email) <= 320)),
    CONSTRAINT mail_accounts_name_check CHECK ((char_length(name) <= 200)),
    CONSTRAINT mail_accounts_notify_cursor_check CHECK ((char_length(notify_cursor) <= 100)),
    CONSTRAINT mail_accounts_provider_check CHECK ((provider = ANY (ARRAY['google'::text, 'microsoft'::text]))),
    CONSTRAINT mail_accounts_signature_check CHECK ((char_length(signature) <= 2000)),
    CONSTRAINT mail_accounts_tabs_check CHECK ((char_length(tabs) <= 100)),
    CONSTRAINT mail_accounts_undo_seconds_check CHECK ((undo_seconds = ANY (ARRAY[5, 10, 20, 30])))
);

CREATE TABLE public.mail_scheduled (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    draft_id text NOT NULL,
    send_at timestamp with time zone NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mail_scheduled_draft_id_check CHECK ((char_length(draft_id) <= 400)),
    CONSTRAINT mail_scheduled_error_check CHECK ((char_length(error) <= 200)),
    CONSTRAINT mail_scheduled_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sending'::text, 'failed'::text])))
);

CREATE TABLE public.mail_snoozed (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    item_id text NOT NULL,
    until timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT mail_snoozed_item_id_check CHECK ((char_length(item_id) <= 400))
);

CREATE TABLE public.platform_admins (
    user_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.platform_errors (
    id bigint NOT NULL,
    fingerprint text NOT NULL,
    source text NOT NULL,
    context text NOT NULL,
    message text NOT NULL,
    store_id uuid,
    count integer DEFAULT 1 NOT NULL,
    first_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    last_notified_at timestamp with time zone,
    resolved_at timestamp with time zone,
    CONSTRAINT platform_errors_context_check CHECK ((char_length(context) <= 200)),
    CONSTRAINT platform_errors_message_check CHECK ((char_length(message) <= 300)),
    CONSTRAINT platform_errors_source_check CHECK ((source = ANY (ARRAY['server'::text, 'client'::text, 'cron'::text, 'webhook'::text, 'render'::text, 'whatsapp'::text, 'test'::text])))
);

ALTER TABLE public.platform_errors ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.platform_errors_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.platform_events (
    id bigint NOT NULL,
    store_id uuid,
    actor_id uuid,
    action text NOT NULL,
    detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT platform_events_action_check CHECK ((char_length(action) <= 40))
);

ALTER TABLE public.platform_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.platform_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.price_lists (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    name text NOT NULL,
    is_main boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT price_lists_name_check CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 80)))
);

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    kind text DEFAULT 'product'::text NOT NULL,
    name text NOT NULL,
    ext_key text,
    sku text,
    barcode text,
    category text,
    brand text,
    unit text,
    description text,
    cost numeric(14,2),
    tax_rate numeric(5,2) DEFAULT 16 NOT NULL,
    stock numeric(14,3),
    prices jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT products_barcode_check CHECK (((char_length(barcode) >= 1) AND (char_length(barcode) <= 80))),
    CONSTRAINT products_brand_check CHECK (((char_length(brand) >= 1) AND (char_length(brand) <= 100))),
    CONSTRAINT products_category_check CHECK (((char_length(category) >= 1) AND (char_length(category) <= 100))),
    CONSTRAINT products_cost_check CHECK ((cost >= (0)::numeric)),
    CONSTRAINT products_description_check CHECK ((char_length(description) <= 2000)),
    CONSTRAINT products_ext_key_check CHECK (((char_length(ext_key) >= 1) AND (char_length(ext_key) <= 200))),
    CONSTRAINT products_kind_check CHECK ((kind = ANY (ARRAY['product'::text, 'service'::text]))),
    CONSTRAINT products_name_check CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 300))),
    CONSTRAINT products_prices_check CHECK ((jsonb_typeof(prices) = 'object'::text)),
    CONSTRAINT products_sku_check CHECK (((char_length(sku) >= 1) AND (char_length(sku) <= 80))),
    CONSTRAINT products_tax_rate_check CHECK ((tax_rate = ANY (ARRAY[(0)::numeric, (8)::numeric, (16)::numeric]))),
    CONSTRAINT products_unit_check CHECK (((char_length(unit) >= 1) AND (char_length(unit) <= 40)))
);

CREATE TABLE public.push_subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    user_id uuid,
    notify_whatsapp boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.quote_counters (
    store_id uuid NOT NULL,
    last_folio integer DEFAULT 0 NOT NULL,
    CONSTRAINT quote_counters_last_folio_check CHECK ((last_folio >= 0))
);

CREATE UNLOGGED TABLE public.rate_limits (
    key text NOT NULL,
    window_start timestamp with time zone DEFAULT now() NOT NULL,
    hits integer DEFAULT 0 NOT NULL,
    CONSTRAINT rate_limits_key_check CHECK ((char_length(key) <= 200))
);

CREATE TABLE public.reminders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    reminder_date timestamp without time zone NOT NULL,
    lead_id uuid,
    lead_name text DEFAULT ''::text NOT NULL,
    nota text DEFAULT ''::text NOT NULL,
    completado boolean DEFAULT false NOT NULL,
    completado_at timestamp with time zone,
    user_id uuid,
    type text DEFAULT 'task'::text,
    priority text DEFAULT 'medium'::text,
    push_sent boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now(),
    store_id uuid NOT NULL,
    contact_id uuid
);

CREATE TABLE public.store_deletions (
    id bigint NOT NULL,
    store_id uuid NOT NULL,
    store_name text NOT NULL,
    store_slug text NOT NULL,
    reason text NOT NULL,
    last_used_at timestamp with time zone,
    users_deleted integer DEFAULT 0 NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_deletions_reason_check CHECK ((reason = 'inactive'::text))
);

ALTER TABLE public.store_deletions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.store_deletions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.store_invitations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    store_id uuid NOT NULL,
    email text NOT NULL,
    role text DEFAULT 'employee'::text NOT NULL,
    token_hash text NOT NULL,
    invited_by uuid,
    expires_at timestamp with time zone NOT NULL,
    accepted_at timestamp with time zone,
    accepted_by uuid,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_invitations_email_check CHECK (((char_length(email) >= 3) AND (char_length(email) <= 254))),
    CONSTRAINT store_invitations_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'employee'::text])))
);

CREATE TABLE public.store_members (
    store_id uuid NOT NULL,
    user_id uuid NOT NULL,
    role text DEFAULT 'employee'::text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    is_test boolean DEFAULT false NOT NULL,
    CONSTRAINT store_members_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'employee'::text]))),
    CONSTRAINT store_members_status_check CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text])))
);

COMMENT ON COLUMN public.store_members.is_test IS 'Cuenta de prueba: su actividad no cuenta en los números del equipo.';

CREATE TABLE public.store_whatsapp (
    store_id uuid NOT NULL,
    credentials_source text DEFAULT 'store'::text NOT NULL,
    phone_number_id text,
    waba_id text,
    display_phone text,
    access_token_enc text,
    app_secret_enc text,
    verify_token text NOT NULL,
    webhook_key text NOT NULL,
    connected_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    connection_method text DEFAULT 'manual'::text NOT NULL,
    business_id text,
    coexistence boolean DEFAULT false NOT NULL,
    pin_enc text,
    history_status text,
    history_requested_at timestamp with time zone,
    history_imported integer DEFAULT 0 NOT NULL,
    setup_error text,
    previous_phone_number_id text,
    previous_display_phone text,
    CONSTRAINT store_whatsapp_connection_method_check CHECK ((connection_method = ANY (ARRAY['manual'::text, 'embedded'::text]))),
    CONSTRAINT store_whatsapp_credentials_source_check CHECK ((credentials_source = ANY (ARRAY['store'::text, 'env'::text]))),
    CONSTRAINT store_whatsapp_history_status_check CHECK ((history_status = ANY (ARRAY['requested'::text, 'importing'::text, 'done'::text, 'declined'::text, 'failed'::text])))
);

CREATE TABLE public.stripe_billing_state (
    store_id uuid NOT NULL,
    lock_token uuid,
    lock_until timestamp with time zone,
    checkout_attempt uuid,
    checkout_params jsonb,
    checkout_session text,
    CONSTRAINT stripe_billing_state_check CHECK (((checkout_attempt IS NULL) = (checkout_params IS NULL)))
);

CREATE TABLE public.stripe_events (
    id text NOT NULL,
    type text NOT NULL,
    received_at timestamp with time zone DEFAULT now() NOT NULL,
    processed_at timestamp with time zone,
    processing_token uuid,
    processing_until timestamp with time zone,
    CONSTRAINT stripe_events_id_check CHECK ((char_length(id) <= 255)),
    CONSTRAINT stripe_events_type_check CHECK ((char_length(type) <= 100))
);

CREATE TABLE public.stripe_price_plans (
    price_id text NOT NULL,
    plan text NOT NULL,
    CONSTRAINT stripe_price_plans_plan_check CHECK ((plan = 'cubeta'::text)),
    CONSTRAINT stripe_price_plans_price_id_check CHECK (((char_length(price_id) >= 1) AND (char_length(price_id) <= 255)))
);

CREATE TABLE public.whatsapp_messages (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contact_id uuid,
    phone text NOT NULL,
    direction text NOT NULL,
    body text,
    wa_message_id text,
    status text DEFAULT 'received'::text NOT NULL,
    template_name text,
    error_message text,
    user_id uuid,
    media_id text,
    media_type text,
    media_mime text,
    profile_name text,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    store_id uuid NOT NULL,
    error_code integer,
    outside_window boolean,
    origin text,
    campaign_id uuid,
    campaign_label text,
    archived_number text,
    CONSTRAINT whatsapp_messages_campaign_label_check CHECK ((char_length(campaign_label) <= 120)),
    CONSTRAINT whatsapp_messages_direction_check CHECK ((direction = ANY (ARRAY['inbound'::text, 'outbound'::text]))),
    CONSTRAINT whatsapp_messages_origin_check CHECK ((origin = ANY (ARRAY['phone'::text, 'history'::text])))
);

CREATE TABLE public.whatsapp_quick_replies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    store_id uuid NOT NULL,
    CONSTRAINT whatsapp_quick_replies_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 1000))),
    CONSTRAINT whatsapp_quick_replies_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 60)))
);

CREATE TABLE public.whatsapp_template_meta (
    store_id uuid NOT NULL,
    name text NOT NULL,
    language text NOT NULL,
    client_name boolean DEFAULT false NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT whatsapp_template_meta_language_check CHECK ((language ~ '^[a-zA-Z_]{2,10}$'::text)),
    CONSTRAINT whatsapp_template_meta_name_check CHECK ((((char_length(name) >= 1) AND (char_length(name) <= 512)) AND (name ~ '^[a-z0-9_]+$'::text)))
);

ALTER TABLE ONLY public.app_config
    ADD CONSTRAINT app_config_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.app_config
    ADD CONSTRAINT app_config_store_type_label_key UNIQUE (store_id, type, label);

ALTER TABLE ONLY public.campaign_pending
    ADD CONSTRAINT campaign_pending_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.campaign_pending
    ADD CONSTRAINT campaign_pending_store_id_campaign_id_key UNIQUE (store_id, campaign_id);

ALTER TABLE ONLY public.commercial_activities
    ADD CONSTRAINT commercial_activities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.commercial_daily_notes
    ADD CONSTRAINT commercial_daily_notes_pkey PRIMARY KEY (store_id, user_id, day);

ALTER TABLE ONLY public.commercial_events
    ADD CONSTRAINT commercial_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_store_id_id_key UNIQUE (store_id, id);

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_store_phone_key UNIQUE (store_id, phone);

ALTER TABLE ONLY public.cron_keys
    ADD CONSTRAINT cron_keys_pkey PRIMARY KEY (name);

ALTER TABLE ONLY public.ift_numbering
    ADD CONSTRAINT ift_numbering_pkey PRIMARY KEY (range_start);

ALTER TABLE ONLY public.lead_activities
    ADD CONSTRAINT lead_activities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_store_id_id_key UNIQUE (store_id, id);

ALTER TABLE ONLY public.mail_accounts
    ADD CONSTRAINT mail_accounts_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY public.mail_scheduled
    ADD CONSTRAINT mail_scheduled_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.mail_scheduled
    ADD CONSTRAINT mail_scheduled_user_id_draft_id_key UNIQUE (user_id, draft_id);

ALTER TABLE ONLY public.mail_snoozed
    ADD CONSTRAINT mail_snoozed_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.mail_snoozed
    ADD CONSTRAINT mail_snoozed_user_id_item_id_key UNIQUE (user_id, item_id);

ALTER TABLE ONLY public.platform_admins
    ADD CONSTRAINT platform_admins_pkey PRIMARY KEY (user_id);

ALTER TABLE ONLY public.platform_errors
    ADD CONSTRAINT platform_errors_fingerprint_key UNIQUE (fingerprint);

ALTER TABLE ONLY public.platform_errors
    ADD CONSTRAINT platform_errors_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.platform_events
    ADD CONSTRAINT platform_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.price_lists
    ADD CONSTRAINT price_lists_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.price_lists
    ADD CONSTRAINT price_lists_store_id_id_key UNIQUE (store_id, id);

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quote_counters
    ADD CONSTRAINT quote_counters_pkey PRIMARY KEY (store_id);

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_share_token_key UNIQUE (share_token);

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_store_id_folio_key UNIQUE (store_id, folio);

ALTER TABLE ONLY public.rate_limits
    ADD CONSTRAINT rate_limits_pkey PRIMARY KEY (key);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.store_deletions
    ADD CONSTRAINT store_deletions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.store_invitations
    ADD CONSTRAINT store_invitations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.store_invitations
    ADD CONSTRAINT store_invitations_token_hash_key UNIQUE (token_hash);

ALTER TABLE ONLY public.store_members
    ADD CONSTRAINT store_members_pkey PRIMARY KEY (store_id, user_id);

ALTER TABLE ONLY public.store_payments
    ADD CONSTRAINT store_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.store_whatsapp
    ADD CONSTRAINT store_whatsapp_phone_number_id_key UNIQUE (phone_number_id);

ALTER TABLE ONLY public.store_whatsapp
    ADD CONSTRAINT store_whatsapp_pkey PRIMARY KEY (store_id);

ALTER TABLE ONLY public.store_whatsapp
    ADD CONSTRAINT store_whatsapp_webhook_key_key UNIQUE (webhook_key);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_slug_key UNIQUE (slug);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_stripe_customer_id_key UNIQUE (stripe_customer_id);

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_stripe_subscription_id_key UNIQUE (stripe_subscription_id);

ALTER TABLE ONLY public.stripe_billing_state
    ADD CONSTRAINT stripe_billing_state_pkey PRIMARY KEY (store_id);

ALTER TABLE ONLY public.stripe_events
    ADD CONSTRAINT stripe_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.stripe_price_plans
    ADD CONSTRAINT stripe_price_plans_pkey PRIMARY KEY (price_id);

ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.whatsapp_quick_replies
    ADD CONSTRAINT whatsapp_quick_replies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.whatsapp_template_meta
    ADD CONSTRAINT whatsapp_template_meta_pkey PRIMARY KEY (store_id, name, language);

ALTER TABLE ONLY public.whatsapp_thread_state
    ADD CONSTRAINT whatsapp_thread_state_pkey PRIMARY KEY (store_id, phone);

CREATE INDEX campaign_pending_store_idx ON public.campaign_pending USING btree (store_id, updated_at DESC);

CREATE INDEX commercial_activities_contact_idx ON public.commercial_activities USING btree (store_id, contact_id, created_at DESC);

CREATE INDEX commercial_activities_day_idx ON public.commercial_activities USING btree (store_id, created_at DESC);

CREATE INDEX commercial_activities_user_fk_idx ON public.commercial_activities USING btree (user_id);

CREATE INDEX commercial_activities_user_idx ON public.commercial_activities USING btree (store_id, user_id, created_at DESC);

CREATE INDEX commercial_daily_notes_day_idx ON public.commercial_daily_notes USING btree (store_id, day);

CREATE INDEX commercial_daily_notes_user_fk_idx ON public.commercial_daily_notes USING btree (user_id);

CREATE INDEX commercial_events_contact_idx ON public.commercial_events USING btree (store_id, contact_id, created_at DESC);

CREATE INDEX commercial_events_user_id_idx ON public.commercial_events USING btree (user_id);

CREATE INDEX contacts_store_created_idx ON public.contacts USING btree (store_id, created_at DESC);

CREATE INDEX contacts_store_owner_next_idx ON public.contacts USING btree (store_id, owner_id, next_action_at);

CREATE INDEX contacts_store_zone_idx ON public.contacts USING btree (store_id, zone);

CREATE INDEX idx_contacts_segment ON public.contacts USING btree (segment);

CREATE INDEX idx_lead_activities_date ON public.lead_activities USING btree (activity_date DESC);

CREATE INDEX idx_lead_activities_lead_id ON public.lead_activities USING btree (lead_id);

CREATE INDEX idx_lead_activities_user_id ON public.lead_activities USING btree (user_id);

CREATE INDEX idx_leads_user_id ON public.leads USING btree (user_id);

CREATE INDEX idx_reminders_date ON public.reminders USING btree (reminder_date);

CREATE INDEX lead_activities_store_lead_idx ON public.lead_activities USING btree (store_id, lead_id);

CREATE INDEX leads_contact_id_idx ON public.leads USING btree (contact_id);

CREATE INDEX leads_created_at_idx ON public.leads USING btree (created_at DESC);

CREATE INDEX leads_store_contact_idx ON public.leads USING btree (store_id, contact_id);

CREATE INDEX leads_store_created_idx ON public.leads USING btree (store_id, created_at DESC);

CREATE INDEX mail_accounts_notify_idx ON public.mail_accounts USING btree (notify_check_at) WHERE notify;

CREATE INDEX mail_scheduled_due_idx ON public.mail_scheduled USING btree (send_at) WHERE (status = 'pending'::text);

CREATE INDEX mail_snoozed_due_idx ON public.mail_snoozed USING btree (until);

CREATE INDEX platform_errors_last_seen_idx ON public.platform_errors USING btree (last_seen_at DESC);

CREATE INDEX platform_errors_store_idx ON public.platform_errors USING btree (store_id) WHERE (store_id IS NOT NULL);

CREATE INDEX platform_events_actor_idx ON public.platform_events USING btree (actor_id);

CREATE INDEX platform_events_store_idx ON public.platform_events USING btree (store_id, created_at DESC);

CREATE UNIQUE INDEX price_lists_store_main_idx ON public.price_lists USING btree (store_id) WHERE is_main;

CREATE UNIQUE INDEX price_lists_store_name_idx ON public.price_lists USING btree (store_id, lower(btrim(name)));

CREATE INDEX products_store_created_idx ON public.products USING btree (store_id, created_at DESC);

CREATE UNIQUE INDEX products_store_key_idx ON public.products USING btree (store_id, ext_key) WHERE (ext_key IS NOT NULL);

CREATE INDEX products_store_name_idx ON public.products USING btree (store_id, lower(name), id);

CREATE INDEX products_store_sku_idx ON public.products USING btree (store_id, sku) WHERE (sku IS NOT NULL);

CREATE INDEX push_subscriptions_user_id_idx ON public.push_subscriptions USING btree (user_id);

CREATE INDEX quotes_activity_idx ON public.quotes USING btree (activity_id) WHERE (activity_id IS NOT NULL);

CREATE INDEX quotes_contact_idx ON public.quotes USING btree (store_id, contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX quotes_created_by_fk_idx ON public.quotes USING btree (created_by);

CREATE INDEX quotes_lost_activity_id_idx ON public.quotes USING btree (lost_activity_id);

CREATE INDEX quotes_price_list_idx ON public.quotes USING btree (price_list_id) WHERE (price_list_id IS NOT NULL);

CREATE INDEX quotes_sale_activity_idx ON public.quotes USING btree (sale_activity_id) WHERE (sale_activity_id IS NOT NULL);

CREATE INDEX quotes_store_created_idx ON public.quotes USING btree (store_id, created_at DESC);

CREATE INDEX quotes_store_creator_idx ON public.quotes USING btree (store_id, created_by, created_at DESC);

CREATE INDEX reminders_contact_idx ON public.reminders USING btree (store_id, contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX reminders_lead_id_idx ON public.reminders USING btree (lead_id);

CREATE INDEX reminders_pending_push_idx ON public.reminders USING btree (reminder_date) WHERE ((completado = false) AND (push_sent = false));

CREATE INDEX reminders_store_lead_idx ON public.reminders USING btree (store_id, lead_id);

CREATE INDEX reminders_store_user_idx ON public.reminders USING btree (store_id, user_id);

CREATE INDEX reminders_user_id_idx ON public.reminders USING btree (user_id);

CREATE INDEX store_invitations_accepted_by_idx ON public.store_invitations USING btree (accepted_by);

CREATE INDEX store_invitations_invited_by_idx ON public.store_invitations USING btree (invited_by);

CREATE INDEX store_invitations_store_idx ON public.store_invitations USING btree (store_id, created_at DESC);

CREATE INDEX store_members_user_idx ON public.store_members USING btree (user_id);

CREATE INDEX store_payments_created_by_idx ON public.store_payments USING btree (created_by);

CREATE INDEX store_payments_paid_on_idx ON public.store_payments USING btree (paid_on DESC);

CREATE INDEX store_payments_store_idx ON public.store_payments USING btree (store_id, created_at DESC);

CREATE INDEX store_payments_voided_by_idx ON public.store_payments USING btree (voided_by);

CREATE UNIQUE INDEX store_whatsapp_env_source_idx ON public.store_whatsapp USING btree (credentials_source) WHERE (credentials_source = 'env'::text);

CREATE INDEX store_whatsapp_waba_idx ON public.store_whatsapp USING btree (waba_id) WHERE (waba_id IS NOT NULL);

CREATE INDEX stores_created_by_idx ON public.stores USING btree (created_by);

CREATE INDEX whatsapp_messages_contact_idx ON public.whatsapp_messages USING btree (contact_id);

CREATE INDEX whatsapp_messages_store_campaign_idx ON public.whatsapp_messages USING btree (store_id, campaign_id) WHERE (campaign_id IS NOT NULL);

CREATE INDEX whatsapp_messages_store_contact_idx ON public.whatsapp_messages USING btree (store_id, contact_id);

CREATE INDEX whatsapp_messages_store_phone_idx ON public.whatsapp_messages USING btree (store_id, phone, created_at DESC);

CREATE INDEX whatsapp_messages_store_template_idx ON public.whatsapp_messages USING btree (store_id, created_at DESC) WHERE ((direction = 'outbound'::text) AND (template_name IS NOT NULL));

CREATE INDEX whatsapp_messages_store_unread_idx ON public.whatsapp_messages USING btree (store_id, phone) WHERE ((direction = 'inbound'::text) AND (read_at IS NULL));

CREATE UNIQUE INDEX whatsapp_messages_wa_id_idx ON public.whatsapp_messages USING btree (wa_message_id) WHERE (wa_message_id IS NOT NULL);

CREATE INDEX whatsapp_quick_replies_store_idx ON public.whatsapp_quick_replies USING btree (store_id);

CREATE INDEX whatsapp_thread_state_recent_idx ON public.whatsapp_thread_state USING btree (store_id, last_at DESC);

CREATE INDEX whatsapp_thread_state_unread_idx ON public.whatsapp_thread_state USING btree (store_id, last_at DESC) WHERE (unread > 0);

CREATE TRIGGER contacts_keep_activities BEFORE DELETE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.keep_activities_of_deleted_contact();

CREATE TRIGGER contacts_line_type_on_phone BEFORE INSERT OR UPDATE OF phone ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.contacts_line_type_on_phone();

CREATE TRIGGER contacts_plan_quota BEFORE INSERT ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_quota('contacts');

CREATE TRIGGER leads_plan_quota BEFORE INSERT ON public.leads FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_quota('leads');

CREATE TRIGGER products_plan_quota BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_quota('products');

CREATE TRIGGER store_members_release_contacts AFTER UPDATE OF status ON public.store_members FOR EACH ROW WHEN ((old.status IS DISTINCT FROM new.status)) EXECUTE FUNCTION public.release_contacts_of_inactive_member();

CREATE TRIGGER store_members_release_contacts_on_delete AFTER DELETE ON public.store_members FOR EACH ROW EXECUTE FUNCTION public.release_contacts_of_removed_member();

CREATE TRIGGER stores_default_price_list AFTER INSERT ON public.stores FOR EACH ROW EXECUTE FUNCTION public.store_default_price_list();

CREATE TRIGGER whatsapp_messages_line_type AFTER INSERT OR UPDATE OF status, error_code ON public.whatsapp_messages FOR EACH ROW WHEN (((new.direction = 'inbound'::text) OR (new.status = ANY (ARRAY['delivered'::text, 'read'::text])) OR (new.error_code = 131026))) EXECUTE FUNCTION public.contacts_line_type_from_message();

CREATE TRIGGER whatsapp_threads_refresh_delete AFTER DELETE ON public.whatsapp_messages REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.whatsapp_threads_after_delete();

CREATE TRIGGER whatsapp_threads_refresh_insert AFTER INSERT ON public.whatsapp_messages REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.whatsapp_threads_after_insert();

CREATE TRIGGER whatsapp_threads_refresh_update AFTER UPDATE ON public.whatsapp_messages REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.whatsapp_threads_after_update();

ALTER TABLE ONLY public.app_config
    ADD CONSTRAINT app_config_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.campaign_pending
    ADD CONSTRAINT campaign_pending_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_activities
    ADD CONSTRAINT commercial_activities_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE SET NULL (contact_id);

ALTER TABLE ONLY public.commercial_activities
    ADD CONSTRAINT commercial_activities_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_activities
    ADD CONSTRAINT commercial_activities_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.commercial_daily_notes
    ADD CONSTRAINT commercial_daily_notes_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_daily_notes
    ADD CONSTRAINT commercial_daily_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_events
    ADD CONSTRAINT commercial_events_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_events
    ADD CONSTRAINT commercial_events_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.commercial_events
    ADD CONSTRAINT commercial_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_owner_member_fkey FOREIGN KEY (store_id, owner_id) REFERENCES public.store_members(store_id, user_id) ON DELETE SET NULL (owner_id);

ALTER TABLE ONLY public.contacts
    ADD CONSTRAINT contacts_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lead_activities
    ADD CONSTRAINT lead_activities_lead_same_store_fkey FOREIGN KEY (store_id, lead_id) REFERENCES public.leads(store_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY public.lead_activities
    ADD CONSTRAINT lead_activities_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE SET NULL (contact_id);

ALTER TABLE ONLY public.leads
    ADD CONSTRAINT leads_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.mail_accounts
    ADD CONSTRAINT mail_accounts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.mail_scheduled
    ADD CONSTRAINT mail_scheduled_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.mail_accounts(user_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.mail_snoozed
    ADD CONSTRAINT mail_snoozed_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.mail_accounts(user_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.platform_admins
    ADD CONSTRAINT platform_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.platform_errors
    ADD CONSTRAINT platform_errors_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.platform_events
    ADD CONSTRAINT platform_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.platform_events
    ADD CONSTRAINT platform_events_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.price_lists
    ADD CONSTRAINT price_lists_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.quote_counters
    ADD CONSTRAINT quote_counters_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_activity_id_fkey FOREIGN KEY (activity_id) REFERENCES public.commercial_activities(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE SET NULL (contact_id);

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_lost_activity_id_fkey FOREIGN KEY (lost_activity_id) REFERENCES public.commercial_activities(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_price_list_same_store_fkey FOREIGN KEY (store_id, price_list_id) REFERENCES public.price_lists(store_id, id) ON DELETE SET NULL (price_list_id);

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_sale_activity_id_fkey FOREIGN KEY (sale_activity_id) REFERENCES public.commercial_activities(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.quotes
    ADD CONSTRAINT quotes_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE SET NULL (contact_id);

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_lead_same_store_fkey FOREIGN KEY (store_id, lead_id) REFERENCES public.leads(store_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY public.reminders
    ADD CONSTRAINT reminders_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_invitations
    ADD CONSTRAINT store_invitations_accepted_by_fkey FOREIGN KEY (accepted_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.store_invitations
    ADD CONSTRAINT store_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.store_invitations
    ADD CONSTRAINT store_invitations_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_members
    ADD CONSTRAINT store_members_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_members
    ADD CONSTRAINT store_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_payments
    ADD CONSTRAINT store_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.store_payments
    ADD CONSTRAINT store_payments_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.store_payments
    ADD CONSTRAINT store_payments_voided_by_fkey FOREIGN KEY (voided_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.store_whatsapp
    ADD CONSTRAINT store_whatsapp_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.stores
    ADD CONSTRAINT stores_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.stripe_billing_state
    ADD CONSTRAINT stripe_billing_state_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_contact_same_store_fkey FOREIGN KEY (store_id, contact_id) REFERENCES public.contacts(store_id, id) ON DELETE SET NULL (contact_id);

ALTER TABLE ONLY public.whatsapp_messages
    ADD CONSTRAINT whatsapp_messages_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.whatsapp_quick_replies
    ADD CONSTRAINT whatsapp_quick_replies_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.whatsapp_template_meta
    ADD CONSTRAINT whatsapp_template_meta_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.whatsapp_thread_state
    ADD CONSTRAINT whatsapp_thread_state_store_id_fkey FOREIGN KEY (store_id) REFERENCES public.stores(id) ON DELETE CASCADE;

ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.campaign_pending ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commercial_activities ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commercial_daily_notes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.commercial_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.cron_keys ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ift_numbering ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.mail_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.mail_scheduled ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.mail_snoozed ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.platform_errors ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.platform_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.price_lists ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.quote_counters ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_deletions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_invitations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_members ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.store_whatsapp ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stripe_billing_state ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.stripe_price_plans ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_quick_replies ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_template_meta ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.whatsapp_thread_state ENABLE ROW LEVEL SECURITY;

-- ── Permisos: solo el servidor ───────────────────────────────────────────────
grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;
alter default privileges revoke execute on functions from public;

-- El estado de Stripe no se borra; los precios de cada plan, además, no se corrigen
revoke all on table public.stripe_billing_state from service_role;
grant select, insert, update on table public.stripe_billing_state to service_role;
revoke all on table public.stripe_price_plans from service_role;
grant select, insert on table public.stripe_price_plans to service_role;

-- El reloj de los avisos pregunta aquí (workers/avisos); la función pide su llave
grant execute on function public.reminders_due(text) to anon;
