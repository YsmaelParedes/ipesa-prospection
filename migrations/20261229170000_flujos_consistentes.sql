-- La misma cotización tiene que contar lo mismo en Cotizaciones, en la ficha del
-- cliente, en Oportunidades y en Reportes, aunque se reabra, se corrija o se
-- borre lo registrado.
--
--  · Reabrir una rechazada regresa al cliente a Cotización, con seguimiento, y lo
--    que se perdió antes ya no la cierra (quotes.reopened_at).
--  · Aceptarla o rechazarla otra vez usa lo ya registrado sin dejarlo atrás: la
--    venta toma el total nuevo, el cliente vuelve a moverse y borrar ese registro
--    la reabre igual que la primera vez.
--  · «Ya no le interesa» puede cerrar también sus otras cotizaciones.
--  · Borrar una actividad no regresa al cliente con quien ya no está en el equipo
--    ni deshace un cambio de responsable hecho después.
--  · Enviarla a otro cliente la registra con él.
--  · Corregir el monto de una cotización no la deja distinta en Cotizaciones.

alter table public.quotes add column reopened_at timestamptz;
comment on column public.quotes.reopened_at is 'Cuándo se reabrió después de rechazarla: lo que la cerró antes ya no cuenta (lib/openQuote.ts)';

-- Las que ya se habían reabierto: deja de contar lo que se registró al rechazarlas, nada posterior
update public.quotes q set reopened_at = a.created_at + interval '1 second'
  from public.commercial_activities a
 where a.id = q.lost_activity_id and q.status in ('sent', 'accepted');

alter table public.commercial_events drop constraint commercial_events_kind_check;
alter table public.commercial_events add constraint commercial_events_kind_check check (kind = any (array['fecha', 'monto', 'borrado', 'reabierta']));

create or replace function public.decide_quote(p_store uuid, p_actor uuid, p_quote uuid, p_status text, p_sale boolean, p_kind text, p_today date,
  p_lost text default 'no_interesado', p_others uuid[] default '{}', p_creator uuid default null) returns public.quotes
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  q          public.quotes%rowtype;
  c          public.contacts%rowtype;
  v_name     text;
  v_status   text;
  v_action   text;
  v_at       date;
  v_last     uuid;
  v_before   text;
  v_closing  uuid;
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
  if q.contact_id is not null then
    select * into c from public.contacts where id = q.contact_id and store_id = p_store for update;
  end if;

  if p_status = 'accepted' then
    if coalesce(p_sale, false) and c.id is not null then
      if q.sale_activity_id is null then
        v_activity := public.log_commercial_activity(
          p_store, p_actor, c.id, p_kind, 'venta', v_name || ' aceptada', null, q.total,
          'Ofrecer recompra', p_today + 30, 'cliente', true);
        q.sale_activity_id := v_activity.id;
      else
        -- Ya se había registrado (se reabrió y se vuelve a aceptar): es la misma venta, con el total de ahora
        update public.commercial_activities set sale_amount = q.total where id = q.sale_activity_id and store_id = p_store;
        update public.contacts set
          commercial_status = 'cliente', next_action = 'Ofrecer recompra', next_action_at = p_today + 30, updated_at = now()
        where id = c.id;
        q.reopened_at := null;
      end if;
    end if;
    v_closing := q.sale_activity_id;
    if c.id is not null then
      perform public.reject_open_quotes(p_store, c.id, array_remove(p_others, q.id), v_closing, p_creator);
    end if;
  end if;

  if p_status = 'rejected' and coalesce(p_sale, false) and c.id is not null then
    if p_lost = 'cotizacion_perdida' then
      -- El cliente sigue: de Cotización regresa a Contactado y un Cliente sigue siendo Cliente (statusAfter en lib/followup.ts)
      v_status := case when c.commercial_status in ('contactado', 'interes', 'cliente') then null else 'contactado' end;
      v_action := 'Dar seguimiento';
      v_at := p_today + 3;
    else
      v_status := 'no_interesado';
      v_action := 'Volver a ofrecer';
      v_at := p_today + 90;
    end if;
    -- Rechazarla otra vez por lo mismo no lo registra dos veces, si no ha pasado nada más con el cliente
    select id into v_last from public.commercial_activities
     where store_id = p_store and contact_id = c.id order by created_at desc, id desc limit 1;
    if v_last = q.lost_activity_id
       and exists (select 1 from public.commercial_activities a where a.id = q.lost_activity_id and a.result = p_lost) then
      if q.status <> 'rejected' then
        update public.commercial_activities set next_action = v_action, next_action_at = v_at where id = q.lost_activity_id;
        update public.contacts set
          commercial_status = coalesce(v_status, commercial_status), next_action = v_action, next_action_at = v_at, updated_at = now()
        where id = c.id;
      end if;
      q.reopened_at := null;
    else
      v_activity := public.log_commercial_activity(
        p_store, p_actor, c.id, p_kind, p_lost, v_name || ' rechazada', null, null, v_action, v_at, v_status, true);
      q.lost_activity_id := v_activity.id;
    end if;
    v_closing := q.lost_activity_id;
    -- Si ya no le interesa, tampoco las otras que se le mandaron
    if p_lost = 'no_interesado' then
      perform public.reject_open_quotes(p_store, c.id, array_remove(p_others, q.id), v_closing, p_creator);
    end if;
  end if;

  if p_status = 'sent' and q.status = 'rejected' then
    q.reopened_at := now();
    -- Al rechazarla salió de Cotización: vuelve, o a Cliente si ya lo era
    if c.commercial_status in ('nuevo', 'contactado', 'interes', 'no_interesado') then
      select a.prev_state->>'commercial_status' into v_before from public.commercial_activities a where a.id = q.lost_activity_id;
      update public.contacts set
        commercial_status = case when v_before = 'cliente' or exists (
          select 1 from public.commercial_activities a where a.store_id = p_store and a.contact_id = c.id and a.result = 'venta'
        ) then 'cliente' else 'cotizacion' end,
        next_action = 'Confirmar la cotización', next_action_at = p_today + 2, updated_at = now()
      where id = c.id;
      insert into public.commercial_events (store_id, contact_id, user_id, kind, detail)
      values (p_store, c.id, p_actor, 'reabierta', 'Reabrió la ' || lower(left(v_name, 1)) || substr(v_name, 2));
    end if;
  end if;

  update public.quotes set
    status             = p_status,
    decided_at         = case when p_status = 'sent' then null else now() end,
    sale_activity_id   = q.sale_activity_id,
    lost_activity_id   = q.lost_activity_id,
    closed_activity_id = v_closing,
    reopened_at        = q.reopened_at,
    updated_at         = now()
  where id = p_quote
  returning * into q;
  return q;
end $$;

-- Igual que antes, pero el responsable solo se restaura si nadie lo cambió
-- después de esa actividad y si el de antes sigue en el equipo.
create or replace function public.commercial_delete_last_activity(p_store uuid, p_actor uuid, p_activity uuid, p_restore jsonb, p_detail text) returns public.contacts
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  a       public.commercial_activities%rowtype;
  c       public.contacts%rowtype;
  v_last  uuid;
  v_owner uuid;
  s       jsonb;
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

  -- Quien registró se quedó con el cliente: vuelve con quien lo tenía. Si después lo pasaron a otra persona, se respeta
  v_owner := c.owner_id;
  if s ? 'owner_id' and c.owner_id is not distinct from a.user_id then
    select user_id into v_owner from public.store_members
     where store_id = p_store and user_id = (s->>'owner_id')::uuid and status = 'active';
  end if;

  update public.quotes set status = 'sent', decided_at = null, updated_at = now()
   where store_id = p_store and closed_activity_id = a.id and status in ('accepted', 'rejected');
  delete from public.commercial_activities where id = a.id;

  update public.contacts set
    owner_id          = v_owner,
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

-- Igual que antes, pero lo registrado cuenta solo si es de este cliente.
create or replace function public.send_quote(p_store uuid, p_actor uuid, p_quote uuid, p_via text, p_kind text, p_today date) returns public.quotes
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  q          public.quotes%rowtype;
  v_status   text;
  v_activity public.commercial_activities%rowtype;
begin
  if p_kind not in ('whatsapp', 'correo', 'visita') then
    raise exception 'Tipo de actividad inválido' using errcode = 'P0001';
  end if;
  select * into q from public.quotes where id = p_quote and store_id = p_store for update;
  if not found then raise exception 'Cotización no encontrada' using errcode = 'PT404'; end if;
  if q.status not in ('draft', 'sent') then
    raise exception 'Esta cotización ya se marcó como aceptada o rechazada' using errcode = 'P0001';
  end if;

  if q.status = 'draft' then
    q.valid_until := q.valid_until + (p_today - q.issued_on);
    q.issued_on := p_today;
  end if;

  if q.contact_id is not null then
    update public.commercial_activities set quote_amount = q.total
     where id = q.activity_id and store_id = p_store and contact_id = q.contact_id;
    if not found then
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

-- Igual que antes, pero el monto de una cotización es uno solo: el de la hecha
-- en Matices se cambia en ella (sus renglones lo calculan) y el de la subida
-- cambia en los dos lados.
create or replace function public.commercial_fix_amount(p_store uuid, p_actor uuid, p_activity uuid, p_amount numeric, p_detail text) returns public.commercial_activities
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  a public.commercial_activities%rowtype;
  q public.quotes%rowtype;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Escribe un monto mayor que cero' using errcode = 'P0001'; end if;
  select * into a from public.commercial_activities where id = p_activity and store_id = p_store for update;
  if not found then raise exception 'Actividad no encontrada' using errcode = 'PT404'; end if;
  if a.contact_id is null then raise exception 'El cliente de esta actividad ya no existe' using errcode = 'P0001'; end if;
  if a.quote_amount is null and a.sale_amount is null then
    raise exception 'Esta actividad no tiene monto' using errcode = 'P0001';
  end if;
  if a.quote_amount is not null then
    select * into q from public.quotes where store_id = p_store and activity_id = a.id order by created_at limit 1 for update;
    if q.folio is not null then
      raise exception 'Ese monto es el total de la cotización #%. Cámbialo en ella y aquí se actualiza solo', q.folio using errcode = 'P0001';
    end if;
    update public.quotes set subtotal = p_amount, total = p_amount, updated_at = now() where id = q.id;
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
