require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb } = require('./test-db.cjs')
const { PLANS, PAYMENT_GRACE_DAYS, PAID_PLAN, DEFAULT_PLAN } = require('../lib/planCatalog.ts')
const { effectivePlan } = require('../lib/stores.ts')

// Las gemelas en la base de lib/planCatalog.ts: plan_quota() y
// store_effective_plan(), con el esquema de hoy (todas las migraciones).
// plan_quota() también topa 'leads' en Litro, pero los leads son archivo (la app
// ya no los crea; los reemplazó Comercial), así que ese tope no tiene gemela.
const t = useTestDb()
const scalar = (sql, params) => t.scalar(sql, params)

test('plan_quota() de la base pone los mismos límites de contactos y productos que el catálogo', async () => {
  for (const [plan, def] of Object.entries(PLANS)) {
    assert.equal(await scalar('select public.plan_quota($1, $2) as n', [plan, 'contacts']), def.maxContacts, `${plan}: contactos`)
    assert.equal(await scalar('select public.plan_quota($1, $2) as n', [plan, 'products']), def.maxProducts, `${plan}: productos`)
  }
})

test('store_effective_plan() de la base da el mismo plan que effectivePlan(), con los mismos días de gracia', async () => {
  const DAY = 24 * 60 * 60 * 1000
  const now = Date.now()
  const cases = [
    ...Object.keys(PLANS).map(plan => ({ plan, paid_until: null })),
    // Cortesía de Cubeta que venció: sigue dentro de la gracia y luego baja
    { plan: PAID_PLAN, paid_until: new Date(now - PAYMENT_GRACE_DAYS * DAY + 60 * 60 * 1000).toISOString() },
    { plan: PAID_PLAN, paid_until: new Date(now - PAYMENT_GRACE_DAYS * DAY - 60 * 60 * 1000).toISOString() },
    { plan: PAID_PLAN, paid_until: new Date(now + 10 * DAY).toISOString() },
    // Un plan que ya no existe cuenta como el de omisión
    { plan: 'galon', paid_until: null },
  ]
  for (const c of cases) {
    const sql = await scalar('select public.store_effective_plan($1, $2::timestamptz) as plan', [c.plan, c.paid_until])
    assert.equal(sql, effectivePlan(c, now), JSON.stringify(c))
  }
  assert.equal(await scalar("select public.store_effective_plan('galon', null) as plan"), DEFAULT_PLAN)
})

test('store_retention_protected() protege las suscripciones pagadas y la Cubeta dentro de su gracia, como el catálogo', async () => {
  const { PAID_SUBSCRIPTION_STATUSES } = require('../lib/planCatalog.ts')
  const { uuid } = require('./test-db.cjs')
  const DAY = 24 * 60 * 60 * 1000
  const now = Date.now()
  let n = 900
  const isProtected = async fields => {
    const id = await t.addStore(uuid(++n), { plan: 'litro', slug: `retencion-${n}`, ...fields })
    return t.scalar('select public.store_retention_protected(s) as p from public.stores s where s.id = $1', [id])
  }
  for (const status of PAID_SUBSCRIPTION_STATUSES) assert.equal(await isProtected({ subscription_status: status }), true, status)
  for (const status of ['canceled', 'unpaid', 'incomplete_expired', 'paused']) assert.equal(await isProtected({ subscription_status: status }), false, status)
  const hour = 60 * 60 * 1000
  assert.equal(await isProtected({ plan: PAID_PLAN, paid_until: new Date(now - PAYMENT_GRACE_DAYS * DAY + hour).toISOString() }), true, 'dentro de la gracia')
  assert.equal(await isProtected({ plan: PAID_PLAN, paid_until: new Date(now - PAYMENT_GRACE_DAYS * DAY - hour).toISOString() }), false, 'gracia vencida')
  assert.equal(await isProtected({ plan: 'interno' }), true, 'Interno')
})
