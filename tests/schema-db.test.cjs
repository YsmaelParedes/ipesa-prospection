// El esquema (migrations/): los permisos cerrados y las personas con su cuenta.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, IDS } = require('./test-db.cjs')

const t = useTestDb()

test('nadie entra sin el servidor: ni tablas ni funciones para anon o authenticated', async () => {
  for (const role of ['anon', 'authenticated']) {
    await t.asRole(role, async () => {
      await assert.rejects(t.query('select * from public.users'), /permission denied/)
      await assert.rejects(t.query('select * from public.contacts'), /permission denied/)
      await assert.rejects(t.query('select * from public.store_member_directory($1)', [IDS.STORE]), /permission denied/)
    })
  }
  const open = await t.all(`select f.oid::regprocedure::text as f from pg_proc f where f.pronamespace = 'public'::regnamespace
    and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute'))`)
  assert.deepEqual(open, [])
})

test('«no encontrado» usa PT404: ninguna función se queda con P0002', async () => {
  assert.deepEqual(await t.all(`select proname from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%P0002%'`), [])
  await assert.rejects(t.query(`select public.decide_quote($1, $2, $3, 'accepted', false, 'whatsapp', current_date)`, [IDS.STORE, IDS.ANA, IDS.OTHER]),
    { code: 'PT404', message: 'Cotización no encontrada' })
})

test('account_person: encuentra, une por correo o crea a la persona de una cuenta', async () => {
  const person = async (account, email, name = 'Nombre', signedIn = false) =>
    t.scalar('select public.account_person($1, $2, $3, $4)', [account, email, name, signedIn])
  const account = (id, email) => t.query(`insert into auth."user" (id, name, email) values ($1, 'X', $2)`, [id, email])
  await t.addUser(IDS.ANA, { email: 'Ana@prueba.mx', name: 'Ana' })
  await account('c-ana', 'ana@prueba.mx'); await account('c-nueva', 'nueva@prueba.mx'); await account('c-otra', 'ana2@prueba.mx')
  // Ya estaba: se une a su persona de siempre (aunque cambien mayúsculas) y conserva su nombre
  assert.deepEqual(await person('c-ana', 'ana@prueba.mx', 'Otro nombre'), { id: IDS.ANA, email: 'Ana@prueba.mx', name: 'Ana' })
  assert.equal((await t.one('select last_sign_in_at from public.users where id = $1', [IDS.ANA])).last_sign_in_at, null)
  assert.equal((await person('c-ana', 'ana@prueba.mx', '', true)).id, IDS.ANA)
  assert.ok((await t.one('select last_sign_in_at from public.users where id = $1', [IDS.ANA])).last_sign_in_at)
  // Nueva: se crea una vez
  const made = await person('c-nueva', 'Nueva@prueba.mx', '  Nueva  ')
  assert.deepEqual([made.email, made.name], ['nueva@prueba.mx', 'Nueva'])
  assert.equal((await person('c-nueva', 'nueva@prueba.mx')).id, made.id)
  // Nadie se queda con la persona de otra cuenta por traer su correo
  await assert.rejects(person('c-otra', 'ana@prueba.mx'))
  assert.equal((await t.one('select auth_id from public.users where id = $1', [IDS.ANA])).auth_id, 'c-ana')
  await t.query(`delete from auth."user"`)  // y con sus cuentas se van sus personas
  assert.equal(await t.scalar('select count(*)::int from public.users'), 0)
})

test('users: un correo por persona, y al borrar su cuenta se va de sus tiendas sin perder el historial', async () => {
  await t.addStore(IDS.STORE)
  await t.addMember(IDS.STORE, IDS.ANA, { email: 'ana@prueba.mx', name: 'Ana' })
  await assert.rejects(t.addUser(IDS.LUIS, { email: 'ANA@prueba.mx' }), /unique/)
  await t.query(`insert into auth."user" (id, name, email) values ('cuenta-1', 'Ana', 'ana@prueba.mx')`)
  await t.query(`update public.users set auth_id = 'cuenta-1' where id = $1`, [IDS.ANA])
  await t.query(`insert into public.commercial_activities (store_id, user_id, kind) values ($1, $2, 'nota')`, [IDS.STORE, IDS.ANA])
  assert.equal((await t.one('select display_name from public.store_member_directory($1)', [IDS.STORE])).display_name, 'Ana')
  await t.query(`delete from auth."user" where id = 'cuenta-1'`)
  assert.equal(await t.scalar('select count(*)::int from public.store_members'), 0)
  assert.equal((await t.one('select user_id from public.commercial_activities')).user_id, null)
})

test('toda tabla tiene RLS y solo el servidor puede tocarla', async () => {
  const open = await t.all(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity`)
  assert.deepEqual(open, [])
  const granted = await t.all(`select r || ' ' || c.relname as p from pg_class c, unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v') and has_table_privilege(r, c.oid, p)`)
  assert.deepEqual(granted, [])
})
