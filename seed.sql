-- Datos INVENTADOS para la base de la vista previa en Amplify (una tienda de
-- prueba con su equipo, contactos, productos, cotización y chats). Se puede
-- correr las veces que haga falta: borra la tienda de prueba y la vuelve a crear.
-- Nunca corre solo (deploy no lo usa) y se niega si hay otra tienda en la base.
begin;

do $$ begin
  if exists (select 1 from public.stores where id <> '11111111-1111-4111-8111-111111111111') then
    raise exception 'Esta base tiene otras tiendas: seed.sql es solo para una base de prueba';
  end if;
end $$;

delete from public.stores where id = '11111111-1111-4111-8111-111111111111';
delete from public.users where email like '%@prueba.example';

insert into public.users (id, email, display_name, email_confirmed_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin@prueba.example', 'Administrador de prueba', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'ana@prueba.example', 'Ana Vendedora', now()),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'luis@prueba.example', 'Luis Vendedor', now());

insert into public.stores (id, slug, name, city, state, plan, paid_until, created_by, onboarding_completed_at)
values ('11111111-1111-4111-8111-111111111111', 'pinturas-de-prueba', 'Pinturas de Prueba', 'Puebla', 'Puebla', 'cubeta',
        now() + interval '1 year', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', now());

insert into public.store_members (store_id, user_id, role, status) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'employee', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'employee', 'active');

insert into public.app_config (store_id, type, label)
select '11111111-1111-4111-8111-111111111111', t, l from (values
  ('zone', 'Centro'), ('zone', 'Norte'), ('zone', 'Sur'),
  ('segment', 'Pintor'), ('segment', 'Constructora'), ('segment', 'Hogar')) v(t, l);

-- 60 contactos con teléfonos que no existen (000 00 000 NN)
insert into public.contacts (id, store_id, name, phone, company, segment, zone, owner_id, line_type)
select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, '11111111-1111-4111-8111-111111111111',
       'Contacto ' || (array['Álvarez','Benítez','Cárdenas','Domínguez','Escobar','Fuentes','Gálvez','Herrera','Ibáñez','Juárez'])[1 + n % 10] || ' ' || n,
       '00000000' || lpad(n::text, 2, '0'),
       case when n % 3 = 0 then 'Obras ' || n || ' S.A.' end,
       (array['Pintor','Constructora','Hogar'])[1 + n % 3], (array['Centro','Norte','Sur'])[1 + n % 3],
       case n % 3 when 0 then 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid when 1 then 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid end,
       case when n % 7 = 0 then 'fijo' else 'whatsapp' end
from generate_series(1, 60) n;

-- Actividades por las mismas funciones que usa la app
select public.log_commercial_activity('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  ('00000000-0000-4000-8000-' || lpad((n * 3)::text, 12, '0'))::uuid, 'llamada', (array['contactado','interes','no_contesta'])[1 + n % 3],
  'Nota inventada ' || n, null, null, 'Volver a llamar', current_date + (n % 5 - 2), null, true)
from generate_series(1, 15) n;
select public.log_commercial_activity('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  '00000000-0000-4000-8000-000000000001', 'visita', 'venta', 'Venta inventada', null, 8400, null, null, 'cliente', true);

insert into public.products (store_id, name, sku, category, brand, unit, cost, stock, prices)
select '11111111-1111-4111-8111-111111111111', p.name || ' ' || s.size, p.sku || '-' || s.k, p.cat, 'Marca Inventada', s.size, round(p.base * s.f * 0.7, 2), 5 * s.k,
       jsonb_build_object((select id from public.price_lists where store_id = '11111111-1111-4111-8111-111111111111' and is_main), round(p.base * s.f, 2))
from (values ('Vinílica lavable blanca', 'VIN', 'Vinílicas', 120), ('Esmalte brillante rojo', 'ESM', 'Esmaltes', 210),
             ('Impermeabilizante 5 años', 'IMP', 'Impermeabilizantes', 160), ('Sellador acrílico', 'SEL', 'Selladores', 95)) p(name, sku, cat, base)
cross join (values ('Litro', 1, 1.0), ('Galón', 2, 3.6), ('Cubeta', 3, 16.5)) s(size, k, f);

insert into public.quotes (id, store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, subtotal, tax, total, share_token)
values ('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111',
        public.next_quote_folio('11111111-1111-4111-8111-111111111111'), 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        '00000000-0000-4000-8000-000000000003', 'Contacto Domínguez 3', '[{"description":"Vinílica lavable blanca Cubeta","quantity":2,"unit":"Cubeta","price":1980}]',
        current_date, current_date + 15, 3960, 633.60, 4593.60, 'cotizacion-de-prueba-000000001');
select public.send_quote('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '99999999-9999-4999-8999-999999999999', 'whatsapp', 'whatsapp', current_date);

insert into public.whatsapp_messages (store_id, contact_id, phone, direction, body, wa_message_id, status, created_at)
select '11111111-1111-4111-8111-111111111111', ('00000000-0000-4000-8000-' || lpad(c::text, 12, '0'))::uuid, '00000000' || lpad(c::text, 2, '0'),
       case when m % 2 = 1 then 'inbound' else 'outbound' end, 'Mensaje inventado ' || m, 'prueba-' || c || '-' || m,
       case when m % 2 = 1 then 'received' else 'delivered' end, now() - make_interval(hours => c, mins => 10 - m)
from generate_series(1, 12) c, generate_series(1, 5) m;

insert into public.reminders (store_id, user_id, contact_id, lead_name, nota, reminder_date)
select '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ('00000000-0000-4000-8000-' || lpad((n * 3)::text, 12, '0'))::uuid,
       'Contacto ' || n * 3, 'Recordatorio inventado ' || n, date_trunc('day', now()) + make_interval(days => n - 2, hours => 10)
from generate_series(1, 6) n;

commit;
