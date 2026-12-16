-- «No encontrado» con el código PT404 en lugar de P0002.
--
-- La API de datos responde P0002 como error 500, y en Amplify un 500 con
-- acentos en el mensaje ("Cotización no encontrada") llega vacío: se perdían el
-- código y el texto. PT404 sale como 404 con su mensaje completo. La app
-- entiende los dos (isNotFound en lib/validation.ts): Supabase sigue con P0002.
--
-- Vuelve a crear cada función igual, solo con el código cambiado. Una función
-- nueva en migrations/ usa PT404 desde el principio.
do $$
declare
  f record;
begin
  for f in
    select pg_get_functiondef(oid) as def from pg_proc
     where pronamespace = 'public'::regnamespace and prokind = 'f' and prosrc like '%errcode = ''P0002''%'
  loop
    execute replace(f.def, 'errcode = ''P0002''', 'errcode = ''PT404''');
  end loop;
end $$;
