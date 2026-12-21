-- Los números del Inicio, mes por mes: lo que hizo cada persona en un rango,
-- contado en la base. Sin esto habría que descargar un año de actividades cada
-- vez que alguien abre el Inicio. Las reglas de qué cuenta son las de
-- lib/commercial.ts (tests/monthly-activity-db.test.cjs revisa que no se separen).
-- El mes es el de la tienda: p_tz es su zona horaria. p_user: solo lo de esa persona.
create function public.monthly_activity(p_store uuid, p_from timestamptz, p_to timestamptz, p_tz text, p_user uuid default null)
returns jsonb
language sql stable
set search_path to ''
as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.month, m."user"), '[]'::jsonb)
  from (
    select
      to_char(a.created_at at time zone p_tz, 'YYYY-MM') as month,
      a.user_id as "user",
      coalesce(sum(a.sale_amount), 0) as sold,
      count(*) filter (where a.kind <> 'nota' and a.result = 'venta') as sales,
      coalesce(sum(a.quote_amount), 0) as quoted,
      count(*) filter (where a.kind <> 'nota' and a.result = 'cotizacion') as quotes,
      count(*) filter (where a.kind = 'llamada') as calls,
      count(*) filter (where a.kind = 'llamada' and a.result not in ('no_contesta', 'numero_equivocado', 'enviado', 'correo_incorrecto')) as "effectiveCalls",
      count(*) filter (where a.kind <> 'nota' and a.result not in ('no_contesta', 'numero_equivocado', 'enviado', 'correo_incorrecto')) as effective
    from public.commercial_activities a
    where a.store_id = p_store
      and a.created_at >= p_from and a.created_at < p_to
      and (p_user is null or a.user_id = p_user)
    group by 1, 2
  ) m
$$;
