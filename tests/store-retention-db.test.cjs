const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb } = require('./test-db.cjs')

// Eliminación de tiendas inactivas, con las funciones vigentes
// (store_retention_status y delete_inactive_store de 20261023205956,
// store_retention_protected de dos planes).
const STORE = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SHARED = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const IDLE = 183
const t = useTestDb()
const db = { query: (sql, args) => t.query(sql, args), exec: sql => t.exec(sql) }
const row = (sql, args) => t.one(sql, args)
const scalar = (sql, args) => t.scalar(sql, args)
const status = id => row('select * from public.store_retention_status($1) where id = $2', [IDLE, id])
const del = id => scalar('select public.delete_inactive_store($1, $2)', [id, IDLE])
const due = id => db.query("update public.stores set deletion_notices = 2, deletion_scheduled_for = now() - interval '1 day' where id = $1", [id])

beforeEach(async () => {
  await t.ready()
  await db.exec(`reset role;
    truncate public.stores cascade; truncate ${t.usersTable} cascade; truncate public.store_deletions, public.platform_admins;
    insert into public.stores (id, slug, name, plan, created_at) values
      ('${STORE}', 'vieja', 'Tienda vieja', 'litro', now() - interval '1 year'),
      ('${OTHER}', 'otra', 'Otra tienda', 'litro', now() - interval '1 year');
    insert into ${t.usersTable} (id, email, last_sign_in_at) values
      ('${OWNER}', 'dueno@x.mx', now() - interval '1 year'), ('${SHARED}', 'socio@x.mx', null), ('${ADMIN}', 'yo@x.mx', null);
    insert into public.platform_admins (user_id) values ('${ADMIN}');
    insert into public.store_members (store_id, user_id, role, status) values
      ('${STORE}', '${OWNER}', 'admin', 'active'), ('${STORE}', '${SHARED}', 'employee', 'active'),
      ('${OTHER}', '${SHARED}', 'admin', 'active'), ('${STORE}', '${ADMIN}', 'employee', 'active');
    set role service_role;`)
})

test('a free store unused for six months is a candidate and lists its admins', async () => {
  const s = await status(STORE)
  assert.equal(s.idle, true)
  assert.equal(s.protected, false)
  assert.deepEqual(s.admin_emails, ['dueno@x.mx'])
})

test('any recent use keeps it: sign-in, contact, activity, WhatsApp or opening the CRM', async () => {
  const uses = [
    `update ${t.usersTable} set last_sign_in_at = now() where id = '${OWNER}'`,
    `insert into public.contacts (store_id, name, updated_at) values ('${STORE}', 'Nuevo', now())`,
    `insert into public.commercial_activities (store_id, kind, created_at) values ('${STORE}', 'nota', now())`,
    `insert into public.whatsapp_messages (store_id, phone, direction, created_at) values ('${STORE}', '5212220000001', 'inbound', now())`,
    `select public.touch_store_seen('${STORE}')`,
  ]
  for (const sql of uses) {
    await db.exec(`reset role; ${sql}; set role service_role;`)
    assert.equal((await status(STORE)).idle, false, sql)
    await db.exec(`reset role;
      update ${t.usersTable} set last_sign_in_at = now() - interval '1 year';
      truncate public.contacts, public.commercial_activities, public.whatsapp_messages cascade;
      update public.stores set last_seen_at = null; set role service_role;`)
  }
})

test('paying, courtesy, internal and excluded stores are never deleted', async () => {
  const cases = [
    "subscription_status = 'active'", "subscription_status = 'past_due'", "subscription_status = 'trialing'",
    "plan = 'cubeta'", "plan = 'cubeta', paid_until = now() + interval '1 month'", "plan = 'interno'", 'retention_hold = true',
  ]
  for (const set of cases) {
    await db.query("update public.stores set plan = 'litro', paid_until = null, subscription_status = null, retention_hold = false where id = $1", [STORE])
    await db.query(`update public.stores set ${set} where id = $1`, [STORE])
    await due(STORE)
    assert.equal((await status(STORE)).protected, true, set)
    assert.equal((await del(STORE)).reason, 'protected', set)
  }
  // Cubeta a mano vencida (más los 3 días de gracia) ya es Litro: sí se puede eliminar
  await db.query("update public.stores set retention_hold = false, plan = 'cubeta', paid_until = now() - interval '10 days' where id = $1", [STORE])
  assert.equal((await status(STORE)).protected, false)
})

test('nothing is deleted before both notices and the scheduled date', async () => {
  assert.equal((await del(STORE)).reason, 'not_due')
  await db.query("update public.stores set deletion_notices = 1, deletion_scheduled_for = now() - interval '1 day' where id = $1", [STORE])
  assert.equal((await del(STORE)).reason, 'not_due')
  await db.query("update public.stores set deletion_notices = 2, deletion_scheduled_for = now() + interval '1 day' where id = $1", [STORE])
  assert.equal((await del(STORE)).reason, 'not_due')
  assert.equal(await scalar('select count(*)::int from public.stores'), 2)
})

test('opening the store cancels the countdown and blocks the deletion', async () => {
  await due(STORE)
  await db.query('select public.touch_store_seen($1)', [STORE])
  const s = await row('select deletion_notices, deletion_scheduled_for from public.stores where id = $1', [STORE])
  assert.equal(s.deletion_notices, 0)
  assert.equal(s.deletion_scheduled_for, null)
  await due(STORE)
  assert.equal((await del(STORE)).reason, 'active')
})

test('a due store is deleted with its data and only its now-orphan non-admin accounts are returned', async () => {
  await db.exec(`reset role; insert into public.contacts (store_id, name, created_at, updated_at) values ('${STORE}', 'Viejo', now() - interval '1 year', now() - interval '1 year'); set role service_role;`)
  await due(STORE)
  const r = await del(STORE)
  assert.equal(r.deleted, true)
  assert.deepEqual(r.orphans, [OWNER])  // el socio sigue en otra tienda y el administrador se conserva
  assert.equal(await scalar('select count(*)::int from public.stores where id = $1', [STORE]), 0)
  assert.equal(await scalar('select count(*)::int from public.contacts'), 0)
  assert.equal(await scalar('select count(*)::int from public.stores where id = $1', [OTHER]), 1)
  const log = await row('select store_name, store_slug, reason, users_deleted from public.store_deletions')
  assert.deepEqual(log, { store_name: 'Tienda vieja', store_slug: 'vieja', reason: 'inactive', users_deleted: 1 })
})

test('anon and authenticated cannot call the functions', async () => {
  await db.exec('reset role; set role authenticated;')
  await assert.rejects(db.query('select * from public.store_retention_status(1)'), /permission denied/)
  await assert.rejects(db.query('select public.delete_inactive_store($1, 1)', [STORE]), /permission denied/)
  await assert.rejects(db.query('select public.touch_store_seen($1)', [STORE]), /permission denied/)
})
