const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')
require('./register-typescript.cjs')
const { ACTIVITY_KINDS, RESULTS, countActivities, isEffectiveCall } = require('../lib/commercial.ts')
const { dayInZone } = require('../lib/datetime.ts')

// Los números del Inicio (monthly_activity) deben contar con las MISMAS reglas
// que Reportes: countActivities de lib/commercial.ts, en los meses de la tienda.
const { STORE, OTHER, ANA, LUIS } = IDS
const TZ = 'America/Mexico_City'
const FROM = '2026-09-01T06:00:00Z', TO = '2026-12-22T06:00:00Z'
const rows = []

const t = useTestDb({
  seed: async db => {
    for (const store of [STORE, OTHER]) { await db.addStore(store); await db.addMember(store, ANA); await db.addMember(store, LUIS) }
    const add = r => rows.push({ store_id: STORE, user_id: ANA, kind: 'llamada', result: 'contactado', quote_amount: null, sale_amount: null, ...r })
    // Todas las combinaciones de tipo y resultado, repartidas en días y personas
    let n = 0
    for (const kind of ACTIVITY_KINDS) for (const result of [...RESULTS, ...(kind === 'nota' ? [null] : [])]) for (const user_id of [ANA, LUIS, null]) {
      n++
      add({
        kind, result, user_id, store_id: n % 13 ? STORE : OTHER,
        quote_amount: result === 'cotizacion' ? 1000.5 + n : null, sale_amount: result === 'venta' ? 250.25 * n : null,
        created_at: new Date(Date.UTC(2026, 7, 20 + n, (n * 5) % 24, 30)).toISOString(),
      })
    }
    // En la orilla del mes: 23:59 del 30 de noviembre y 00:00 del 1 de diciembre en México
    add({ created_at: '2026-12-01T05:59:59Z' }); add({ created_at: '2026-12-01T06:00:00Z' })
    // En la orilla del rango: el primero entra, el último ya no
    add({ created_at: FROM }); add({ created_at: TO })
    for (const [i, r] of rows.entries()) {
      await db.query(`insert into public.commercial_activities (id, store_id, user_id, kind, result, quote_amount, sale_amount, created_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8)`, [uuid(i + 1), r.store_id, r.user_id, r.kind, r.result, r.quote_amount, r.sale_amount, r.created_at])
    }
  },
})

const actual = (o = {}) => t.asRole(o.role ?? 'service_role', async () =>
  (await t.one('select public.monthly_activity($1, $2, $3, $4, $5) as m', [o.store ?? STORE, FROM, TO, o.tz ?? TZ, o.user ?? null])).m)

function expected({ tz = TZ, user = null } = {}) {
  const groups = new Map()
  for (const r of rows) {
    if (r.store_id !== STORE || (user && r.user_id !== user)) continue
    if (Date.parse(r.created_at) < Date.parse(FROM) || Date.parse(r.created_at) >= Date.parse(TO)) continue
    const key = `${dayInZone(r.created_at, tz).slice(0, 7)} ${r.user_id}`
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  return Object.fromEntries([...groups].map(([key, list]) => {
    const c = countActivities(list)
    return [key, { sold: c.sold, sales: c.sales, quoted: c.quoted, quotes: c.quotes, calls: c.calls, effectiveCalls: list.filter(isEffectiveCall).length, effective: c.effective }]
  }))
}
const keyed = list => Object.fromEntries(list.map(({ month, user, ...n }) => [`${month} ${user}`, n]))

test('cuenta igual que Reportes, por mes y por persona', async () => {
  const want = expected()
  assert.ok(Object.keys(want).length > 8, 'los datos de prueba cubren varios meses y personas')
  const got = await actual()
  assert.deepEqual(keyed(got), want)
  assert.deepEqual(got.map(r => r.month), got.map(r => r.month).toSorted(), 'del mes más viejo al más nuevo')
})

test('cada actividad cae en el mes de la tienda, no en el de UTC', async () => {
  assert.deepEqual(keyed(await actual({ tz: 'America/Tijuana' })), expected({ tz: 'America/Tijuana' }))
  const calls = async tz => Object.fromEntries((await actual({ tz, user: ANA })).map(r => [r.month, r.calls]))
  assert.equal((await calls('UTC'))['2026-12'], (await calls(TZ))['2026-12'] + 1)
})

test('un vendedor recibe solo lo suyo y otra tienda no se mezcla', async () => {
  assert.deepEqual(keyed(await actual({ user: LUIS })), expected({ user: LUIS }))
  assert.deepEqual(await actual({ store: uuid(999) }), [])
})

test('solo el servidor puede llamarla', async () => {
  for (const role of ['anon', 'authenticated']) await assert.rejects(actual({ role }), /permission denied/)
})
