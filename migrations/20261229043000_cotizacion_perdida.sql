-- Perder una cotización no es perder al cliente, y de varias cotizaciones se
-- queda con una.
--
--  · «Cotización perdida» es un resultado: cierra lo cotizado y el cliente sigue
--    en su camino (antes la única forma era dejarlo como No interesado).
--  · Al registrar una venta o una pérdida se cierran también sus cotizaciones:
--    con la que se quedó, aceptada; las demás, rechazadas.
--  · Borrar esa actividad las vuelve a abrir.

alter table public.commercial_activities drop constraint commercial_activities_result_check;
alter table public.commercial_activities add constraint commercial_activities_result_check check (result = any (array[
  'no_contesta', 'contactado', 'interes', 'cotizacion', 'venta', 'cotizacion_perdida', 'reprogramar', 'no_interesado', 'numero_equivocado',
  'enviado', 'respondio', 'correo_incorrecto']));

-- La actividad que se registró al cerrarla (venta, cotización perdida o no interesado)
alter table public.quotes add column closed_activity_id uuid
  constraint quotes_closed_activity_id_fkey references public.commercial_activities(id) on delete set null;
create index quotes_closed_activity_idx on public.quotes (closed_activity_id) where closed_activity_id is not null;

-- Cierra como rechazadas las cotizaciones enviadas de un cliente. Las que ya se
-- decidieron o no son suyas se quedan igual. p_creator: solo las de esa persona.
create function public.reject_open_quotes(p_store uuid, p_contact uuid, p_quotes uuid[], p_activity uuid, p_creator uuid) returns void
    language sql security definer
    set search_path to ''
    as $$
  update public.quotes set status = 'rejected', decided_at = now(), closed_activity_id = p_activity, updated_at = now()
  where store_id = p_store and contact_id = p_contact and id = any (p_quotes) and status = 'sent'
    and (p_creator is null or created_by = p_creator)
$$;

-- log_commercial_activity más las cotizaciones que cierra ese resultado, en la
-- misma transacción. p_won: con cuál se quedó; p_lost: las que ya no.
create function public.log_activity_closing_quotes(p_store uuid, p_actor uuid, p_contact uuid, p_kind text, p_result text, p_note text, p_quote numeric, p_sale numeric, p_next_action text, p_next_at date, p_status text, p_claim boolean, p_won uuid, p_lost uuid[], p_creator uuid) returns public.commercial_activities
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  v_activity public.commercial_activities%rowtype;
begin
  if p_result is null or p_result not in ('venta', 'cotizacion_perdida', 'no_interesado') or (p_won is not null and p_result <> 'venta') then
    raise exception 'Ese resultado no cierra cotizaciones' using errcode = 'P0001';
  end if;
  v_activity := public.log_commercial_activity(
    p_store, p_actor, p_contact, p_kind, p_result, p_note, p_quote, p_sale, p_next_action, p_next_at, p_status, p_claim);

  if p_won is not null then
    update public.quotes set
      status = 'accepted', decided_at = now(), sale_activity_id = v_activity.id, closed_activity_id = v_activity.id, updated_at = now()
    where id = p_won and store_id = p_store and contact_id = p_contact and status = 'sent'
      and (p_creator is null or created_by = p_creator);
    if not found then
      raise exception 'Esa cotización ya cambió. Actualiza la página e intenta de nuevo' using errcode = 'P0001';
    end if;
  end if;
  perform public.reject_open_quotes(p_store, p_contact, array_remove(p_lost, p_won), v_activity.id, p_creator);
  return v_activity;
end $$;

-- decide_quote, con dos cosas nuevas: al rechazarla se dice si se perdió solo la
-- cotización o al cliente (p_lost), y al aceptarla se cierran las otras que se
-- le mandaron (p_others). Sin esos datos hace lo de siempre.
drop function public.decide_quote(uuid, uuid, uuid, text, boolean, text, date);
create function public.decide_quote(p_store uuid, p_actor uuid, p_quote uuid, p_status text, p_sale boolean, p_kind text, p_today date,
  p_lost text default 'no_interesado', p_others uuid[] default '{}', p_creator uuid default null) returns public.quotes
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  q          public.quotes%rowtype;
  v_name     text;
  v_status   text;
  v_activity public.commercial_activities%rowtype;
begin
  if p_status not in ('accepted', 'rejected', 'sent') then
    raise exception 'Estado inválido' using errcode = 'P0001';
  end if;
  if p_kind not in ('whatsapp', 'correo', 'visita') then
    raise exception 'Tipo de actividad inválido' using errcode = 'P0001';
  end if;
  if p_lost not in ('cotizacion_perdida', 'no_interesado') then
    raise exception 'Resultado inválido' using errcode = 'P0001';
  end if;
  select * into q from public.quotes where id = p_quote and store_id = p_store for update;
  if not found then raise exception 'Cotización no encontrada' using errcode = 'PT404'; end if;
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

  -- Reabrirla y rechazarla por lo mismo no lo registra otra vez
  if p_status = 'rejected' and coalesce(p_sale, false) and q.contact_id is not null
     and not exists (select 1 from public.commercial_activities a where a.id = q.lost_activity_id and a.result = p_lost) then
    if p_lost = 'cotizacion_perdida' then
      -- El cliente sigue: de Cotización regresa a Contactado y un Cliente sigue siendo Cliente (statusAfter en lib/followup.ts)
      select commercial_status into v_status from public.contacts where id = q.contact_id and store_id = p_store;
      v_activity := public.log_commercial_activity(
        p_store, p_actor, q.contact_id, p_kind, 'cotizacion_perdida', v_name || ' rechazada', null, null,
        'Dar seguimiento', p_today + 3,
        case when v_status in ('contactado', 'interes', 'cliente') then null else 'contactado' end, true);
    else
      v_activity := public.log_commercial_activity(
        p_store, p_actor, q.contact_id, p_kind, 'no_interesado', v_name || ' rechazada', null, null,
        'Volver a ofrecer', p_today + 90, 'no_interesado', true);
    end if;
    q.lost_activity_id := v_activity.id;
  end if;

  if p_status = 'accepted' and q.contact_id is not null then
    perform public.reject_open_quotes(p_store, q.contact_id, array_remove(p_others, q.id), v_activity.id, p_creator);
  end if;

  update public.quotes set
    status             = p_status,
    decided_at         = case when p_status = 'sent' then null else now() end,
    sale_activity_id   = q.sale_activity_id,
    lost_activity_id   = q.lost_activity_id,
    closed_activity_id = v_activity.id,
    updated_at         = now()
  where id = p_quote
  returning * into q;
  return q;
end $$;

-- Igual que antes; además, las cotizaciones que esa actividad cerró vuelven a quedar enviadas.
create or replace function public.commercial_delete_last_activity(p_store uuid, p_actor uuid, p_activity uuid, p_restore jsonb, p_detail text) returns public.contacts
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  a      public.commercial_activities%rowtype;
  c      public.contacts%rowtype;
  v_last uuid;
  s      jsonb;
begin
  select * into a from public.commercial_activities where id = p_activity and store_id = p_store;
  if not found then raise exception 'Actividad no encontrada' using errcode = 'PT404'; end if;
  if a.contact_id is null then raise exception 'El cliente de esta actividad ya no existe' using errcode = 'P0001'; end if;
  select * into c from public.contacts where id = a.contact_id and store_id = p_store for update;
  if not found then raise exception 'Contacto no encontrado' using errcode = 'PT404'; end if;

  -- Solo la más reciente: si no, el cliente quedaría en un estado que nunca tuvo
  select id into v_last from public.commercial_activities
   where store_id = p_store and contact_id = a.contact_id
   order by created_at desc, id desc limit 1;
  if v_last is distinct from a.id then
    raise exception 'Solo se puede borrar la actividad más reciente del cliente' using errcode = 'P0001';
  end if;

  s := coalesce(a.prev_state, p_restore);
  if s is null then raise exception 'No se sabe cómo estaba el cliente antes' using errcode = 'P0001'; end if;

  update public.quotes set status = 'sent', decided_at = null, updated_at = now()
   where store_id = p_store and closed_activity_id = a.id and status in ('accepted', 'rejected');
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
