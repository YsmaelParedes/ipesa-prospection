-- Contactos ahora también trae lo que antes era la Cartera: cuántos no
-- contestan (3 «Sin contacto» seguidos, NO_ANSWER_LIMIT en lib/commercial.ts),
-- cuántos se quedaron sin seguimiento y cuántos lleva cada persona del equipo.
-- Lo demás sigue igual: el Inicio y Reportes usan esta misma función.
create or replace function public.contact_facets(p_store uuid)
returns jsonb
language sql stable
set search_path to ''
as $$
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
    'owner', coalesce((select jsonb_object_agg(k, n) from (
      select coalesce(owner_id::text, 'none') k, count(*) n
      from public.contacts where store_id = p_store group by 1) x), '{}'::jsonb),
    'line', jsonb_build_object(
      'whatsapp', count(*) filter (where phone is not null and line_type = 'whatsapp'),
      'fijo', count(*) filter (where phone is not null and line_type = 'fijo'),
      'sin_verificar', count(*) filter (where phone is not null and line_type is null),
      'sin_telefono', count(*) filter (where phone is null)),
    'no_contestan', count(*) filter (where no_answer_streak >= 3),
    'sin_seguimiento', count(*) filter (where last_activity_at is not null and next_action_at is null and commercial_status <> 'depurar')
  )
  from public.contacts where store_id = p_store
$$;
