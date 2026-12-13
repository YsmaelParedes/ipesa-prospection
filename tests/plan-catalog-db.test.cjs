require('./register-typescript.cjs')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { PLANS, PAYMENT_GRACE_DAYS, PAID_PLAN, DEFAULT_PLAN } = require('../lib/planCatalog.ts')
const { effectivePlan } = require('../lib/stores.ts')

// Las gemelas en la base de lib/planCatalog.ts: plan_quota() y
// store_effective_plan(), tal como las dejó la última migración que las define.
const DIR = path.join(__dirname, '../supabase/migrations')
const MIGRATIONS = fs.readdirSync(DIR).filter(f => f.endsWith('.sql')).sort()

function latestDefinition(name) {
  const re = new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`, 'gi')
  for (const file of [...MIGRATIONS].reverse()) {
    const found = fs.readFileSync(path.join(DIR, file), 'utf8').match(re)
    if (found) return found.at(-1)
  }
  throw new Error(`Ninguna migración define ${name}`)
}

let db
before(async () => {
  db = await PGlite.create()
  await db.exec(latestDefinition('plan_quota'))
  await db.exec(latestDefinition('store_effective_plan'))
})
after(async () => { await db?.close() })

const scalar = async (sql, params) => Object.values((await db.query(sql, params)).rows[0])[0]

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
