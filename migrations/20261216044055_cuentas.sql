-- La persona de Matices detrás de una cuenta de Amplify.
--
-- La app la llama en cada sesión que valida (lib/accounts/amplify.ts), siempre
-- con un correo ya confirmado:
--  · quien ya entró antes: la encuentra por su cuenta (auth_id);
--  · quien viene de Supabase: estrena su cuenta y se une por correo a su
--    persona de siempre, con su historial y sus tiendas;
--  · quien es nuevo: se crea.
create function public.account_person(p_account text, p_email text, p_name text, p_signed_in boolean default false) returns jsonb
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  u public.users%rowtype;
begin
  select * into u from public.users where auth_id = p_account;
  if not found then
    update public.users set auth_id = p_account, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
     where lower(email) = lower(p_email) and auth_id is null
    returning * into u;
  end if;
  if not found then
    insert into public.users (auth_id, email, display_name, email_confirmed_at)
    values (p_account, lower(p_email), nullif(btrim(p_name), ''), now())
    on conflict do nothing
    returning * into u;
    -- Dos peticiones a la vez: la otra ya la creó
    if not found then select * into strict u from public.users where auth_id = p_account; end if;
  end if;
  if p_signed_in then
    update public.users set last_sign_in_at = now() where id = u.id;
  end if;
  return jsonb_build_object('id', u.id, 'email', u.email, 'name', u.display_name);
end $$;

revoke all on function public.account_person(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.account_person(text, text, text, boolean) to service_role;
