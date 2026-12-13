require('./register-typescript.cjs')
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid } = require('./test-db.cjs')
const { PLANS } = require('../lib/stores.ts')

// Cobros con Stripe en PostgreSQL real en memoria (sin Supabase ni Stripe), con
// las funciones vigentes y los límites de los planes tal como los manda la app.
const STORE = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const t = useTestDb()
const db = { query: (sql, args) => t.query(sql, args), exec: sql => t.exec(sql) }
const scalar = (sql, args) => t.scalar(sql, args)
const claim = () => scalar('select public.claim_stripe_store($1)', [STORE])
const apply = (token, status = 'active', plan = 'cubeta', customer = 'cus_dummy') => scalar(
  'select public.apply_stripe_subscription($1,$2,$3,$4,$5,now()+interval \'1 month\',false,$6,$7)',
  [STORE, customer, 'sub_dummy', status, plan, JSON.stringify(PLANS), token],
)

beforeEach(async () => {
  await t.ready()
  await db.exec(`reset role;
    truncate public.stores cascade; truncate public.stripe_events, public.platform_events, public.stripe_price_plans;
    insert into public.stores (id, slug, name, plan) values ('${STORE}', 'tienda', 'Tienda', 'litro'), ('${OTHER}', 'otra', 'Otra', 'litro');
    set role service_role;`)
})

test('only one store worker wins; an expired token cannot write or release its successor', async () => {
  const old = await claim()
  assert.ok(old)
  assert.equal(await claim(), null)
  await db.query("update public.stripe_billing_state set lock_until = now()-interval '1 second' where store_id=$1", [STORE])
  const fresh = await claim()
  assert.notEqual(fresh, old)
  await apply(fresh, 'canceled')
  await assert.rejects(apply(old), /lease expired/)
  await db.query('select public.release_stripe_store($1,$2)', [STORE, old])
  assert.equal(await claim(), null)
  assert.equal(await scalar('select plan from public.stores where id=$1', [STORE]), 'litro')
  await db.query('select public.release_stripe_store($1,$2)', [STORE, fresh])
  assert.ok(await claim())
})

test('expired leases cannot commit, even before another worker acquires the store', async () => {
  const token = await claim()
  await db.query("update public.stripe_billing_state set lock_until=now()-interval '1 second'")
  await assert.rejects(apply(token), /lease expired/)
  await assert.rejects(apply(null), /lease expired/)
})

test('customer binding returns the saved customer and rejects expired workers', async () => {
  const token = await claim()
  const bind = id => scalar('select public.bind_stripe_customer($1,$2,$3)', [STORE, token, id])
  assert.equal(await bind('cus_first'), 'cus_first')
  assert.equal(await bind('cus_loser'), 'cus_first')
  await db.query("update public.stripe_billing_state set lock_until=now()-interval '1 second'")
  await assert.rejects(bind('cus_expired'), /lease expired/)
})

test('event claim, crash recovery, fencing and successful deduplication use real SQL', async () => {
  const first = await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")
  assert.equal(first.status, 'claimed')
  assert.equal((await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")).status, 'busy')
  await db.query("update public.stripe_events set processing_until=now()-interval '1 second'")
  assert.equal(await scalar("select public.finish_stripe_event('evt_dummy',$1,true)", [first.token]), false)
  const next = await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")
  assert.notEqual(first.token, next.token)
  assert.equal(await scalar("select public.finish_stripe_event('evt_dummy',$1,false)", [first.token]), false)
  assert.equal(await scalar("select public.finish_stripe_event('evt_dummy',$1,true)", [next.token]), true)
  assert.equal((await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")).status, 'processed')
})

test('a failed event can be retried immediately and is not acknowledged as processed', async () => {
  const first = await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")
  assert.equal(await scalar("select public.finish_stripe_event('evt_dummy',$1,false)", [first.token]), true)
  assert.equal(await scalar("select processed_at from public.stripe_events where id='evt_dummy'"), null)
  assert.equal((await scalar("select public.claim_stripe_event('evt_dummy','invoice.paid')")).status, 'claimed')
})

test('Checkout parameters and attempt IDs cannot change underneath an in-flight request', async () => {
  const token = await claim()
  const params = JSON.stringify({ customer: 'cus_dummy', expires_at: 1800000000 })
  const save = (id, payload = params, session = null) => db.query(
    'select public.save_stripe_checkout($1,$2,$3,$4,$5,false)', [STORE, token, id, payload, session])
  await save(STORE)
  await assert.rejects(save(OTHER), /attempt changed/)
  await assert.rejects(save(STORE, '{}'), /request changed/)
  await save(STORE, params, 'cs_dummy')
  await assert.rejects(save(STORE), /request changed/)
  await db.query('select public.save_stripe_checkout($1,$2,$3,$4,$5,true)', [STORE, token, STORE, params, 'cs_dummy'])
  await save(OTHER)
})

test('unknown plans and mismatched customers fail without modifying the store', async () => {
  const token = await claim()
  await assert.rejects(apply(token, 'active', null), /Plan de Stripe desconocido/)
  await apply(token)
  await assert.rejects(apply(token, 'active', 'galon'), /Plan de Stripe desconocido/, 'Galón ya no existe')
  await assert.rejects(apply(token, 'active', 'cubeta', 'cus_other'), /no corresponde/)
  assert.equal(await scalar('select plan from public.stores where id=$1', [STORE]), 'cubeta')
})

test('past_due grace expires, duplicate failures do not extend it, and payment restores access', async () => {
  const token = await claim()
  await apply(token)
  await apply(token, 'past_due')
  assert.ok(await scalar('select paid_until from public.stores where id=$1', [STORE]))
  await db.query("update public.stores set paid_until=now()-interval '4 days' where id=$1", [STORE])
  const start = await scalar('select paid_until::text from public.stores where id=$1', [STORE])
  await apply(token, 'past_due')
  assert.equal(await scalar('select paid_until::text from public.stores where id=$1', [STORE]), start)
  assert.equal(await scalar('select public.store_effective_plan(plan,paid_until) from public.stores where id=$1', [STORE]), 'litro')
  await apply(token)
  assert.equal(await scalar('select paid_until from public.stores where id=$1', [STORE]), null)
  assert.equal(await scalar('select plan from public.stores where id=$1', [STORE]), 'cubeta')
  await apply(token, 'paused')
  assert.equal(await scalar('select plan from public.stores where id=$1', [STORE]), 'litro')
})

test('billing functions and tables are inaccessible to browser roles', async () => {
  const { rows } = await db.query(`select p.oid::regprocedure::text as name,
    has_function_privilege('anon',p.oid,'execute') as anon,
    has_function_privilege('authenticated',p.oid,'execute') as authenticated
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and (p.proname like '%stripe%' or p.proname='save_stripe_checkout')`)
  assert.ok(rows.length >= 7)
  for (const row of rows) { assert.equal(row.anon, false, row.name); assert.equal(row.authenticated, false, row.name) }
  assert.equal(await scalar("select to_regprocedure('public.apply_stripe_subscription(uuid,text,text,text,text,timestamptz,boolean,jsonb)')"), null)
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`reset role; set role ${role};`)
    await assert.rejects(db.query('select * from public.stripe_billing_state'), /permission denied/)
    await assert.rejects(db.query('select public.claim_stripe_store($1)', [STORE]), /permission denied/)
    await assert.rejects(db.query("insert into public.stripe_price_plans values ('price_fake','cubeta')"), /permission denied/)
  }
})

test('historical price mappings are immutable to the service role', async () => {
  await db.query("insert into public.stripe_price_plans values ('price_old','cubeta') on conflict (price_id) do nothing")
  await db.query("insert into public.stripe_price_plans values ('price_old','cubeta') on conflict (price_id) do nothing")
  assert.equal(await scalar("select plan from public.stripe_price_plans where price_id='price_old'"), 'cubeta')
  await assert.rejects(db.query("update public.stripe_price_plans set plan='litro' where price_id='price_old'"), /permission denied/)
  // Solo Cubeta tiene precios en Stripe
  await assert.rejects(db.query("insert into public.stripe_price_plans values ('price_galon','galon')"), /check constraint/)
})

test('Cubeta tiene 10 lugares: al pagar con 11 personas activas se desactiva la más reciente y se anulan las invitaciones', async () => {
  assert.equal(PLANS.cubeta.maxUsers, 10)
  await db.exec('reset role')
  const admin = uuid(100)
  for (let i = 0; i < 11; i++) {
    const id = await t.addUser(uuid(100 + i))
    await db.query(`insert into public.store_members (store_id, user_id, role, status, created_at) values ($1, $2, $3, 'active', now() - ($4 || ' minutes')::interval)`,
      [STORE, id, i === 0 || i === 5 ? 'admin' : 'employee', 60 - i])
  }
  await db.query(`insert into public.store_invitations (store_id, email, role, token_hash, expires_at)
    values ($1, 'nuevo@prueba.mx', 'employee', 'hash-1', now() + interval '7 days')`, [STORE])
  await db.exec('set role service_role')

  const r = await apply(await claim())
  assert.deepEqual(r, { plan: 'cubeta', prev_plan: 'litro', disabled_members: 1, demoted_admins: 0 })
  await db.exec('reset role')
  const members = await t.all(`select user_id, role, status from public.store_members where store_id = $1 order by created_at`, [STORE])
  assert.equal(members.filter(m => m.status === 'active').length, 10)
  assert.equal(members[0].user_id, admin)
  assert.deepEqual(members.filter(m => m.status === 'disabled').map(m => m.user_id), [uuid(110)], 'la más reciente')
  assert.equal(members.filter(m => m.role === 'admin').length, 2, 'Cubeta permite varios administradores')
  assert.ok(await t.scalar(`select revoked_at from public.store_invitations where store_id = $1`, [STORE]), 'sin lugar: la invitación se anula')
  await db.exec('set role service_role')
})
