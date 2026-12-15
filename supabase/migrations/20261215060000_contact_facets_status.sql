-- Contactos: cuántos hay en cada avance (Prospecto, Contactado, Cotización…),
-- para el filtro Avance. Lo demás de la función queda igual; quien ya la usaba
-- solo recibe una llave más. «interes» ya no se usa y cuenta como «contactado»
-- (lib/commercial.ts).
create or replace function public.contact_facets(p_store uuid)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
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
$function$;
revoke all on function public.contact_facets(uuid) from public, anon, authenticated;
grant execute on function public.contact_facets(uuid) to service_role;
