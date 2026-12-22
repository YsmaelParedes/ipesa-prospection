-- Productos muestra sus categorías como vistas, cada una con cuántos productos
-- tiene. Lo demás sigue igual: el formulario y los filtros usan esta misma función.
create or replace function public.product_facets(p_store uuid)
returns jsonb
language sql stable security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(c order by lower(c)) from (select distinct category c from public.products where store_id = p_store and category is not null) x), '[]'::jsonb),
    'brands',     coalesce((select jsonb_agg(b order by lower(b)) from (select distinct brand b from public.products where store_id = p_store and brand is not null) x), '[]'::jsonb),
    'units',      coalesce((select jsonb_agg(u order by lower(u)) from (select distinct unit u from public.products where store_id = p_store and unit is not null) x), '[]'::jsonb),
    'category_counts', coalesce((select jsonb_object_agg(k, n) from (select category k, count(*) n from public.products
      where store_id = p_store and category is not null group by 1) x), '{}'::jsonb)
  )
$$;
