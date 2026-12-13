require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')
const { PLANS: PLAN_DEFS } = require('../lib/stores.ts')

// Fase 1: borrar un contacto conserva sus actividades (con su nombre) y quitar
// o desactivar a alguien del equipo nunca deja clientes a nombre de quien ya no está.
const { STORE, OTHER: OTHER_STORE, ADMIN, ANA, LUIS } = IDS
const PLANS = JSON.stringify(PLAN_DEFS)

const t = useTestDb()
const db = { query: (sql, params) => t.query(sql, params) }
const one = (sql, params) => t.one(sql, params)
const all = (sql, params) => t.all(sql, params)

async function reset() {
  await t.truncate('public.stores')
  await t.addStore(STORE)
  await t.addStore(OTHER_STORE)
  for (const [store, user, role] of [[STORE, ADMIN, 'admin'], [STORE, ANA, 'employee'], [STORE, LUIS, 'employee'], [OTHER_STORE, ANA, 'employee']]) {
    await t.addMember(store, user, { role })
  }
  // Ana tiene 3 clientes en la tienda y 1 en otra; Luis tiene 1
  const contacts = [[1, STORE, ANA], [2, STORE, ANA], [3, STORE, ANA], [4, STORE, LUIS], [5, OTHER_STORE, ANA]]
  for (const [n, store, owner] of contacts) {
    await t.query(`insert into public.contacts (id, store_id, name, company, owner_id) values ($1, $2, $3, $4, $5)`,
      [uuid(n), store, `Cliente ${n}`, n === 1 ? 'Pinturas Juárez' : null, owner])
  }
}
const ownerOf = async n => (await one(`select owner_id from public.contacts where id = $1`, [uuid(n)])).owner_id
const manage = (target, { status = null, remove = false, ownerTo } = {}) => ownerTo === undefined
  ? db.query(`select public.manage_store_member($1, $2, $3, null, $4, $5, $6::jsonb)`, [STORE, ADMIN, target, status, remove, PLANS])
  : db.query(`select public.manage_store_member($1, $2, $3, null, $4, $5, $6::jsonb, $7)`, [STORE, ADMIN, target, status, remove, PLANS, ownerTo])

test('borrar un contacto conserva sus actividades con su nombre', async () => {
  await reset()
  await db.query(`insert into public.commercial_activities (store_id, contact_id, user_id, kind, result, sale_amount)
    values ($1, $2, $3, 'llamada', 'venta', 1500), ($1, $2, $3, 'llamada', 'contactado', null), ($1, $4, $3, 'visita', 'venta', 800)`,
  [STORE, uuid(1), ANA, uuid(2)])

  await db.query(`delete from public.contacts where id = $1`, [uuid(1)])

  const kept = await all(`select contact_id, contact_name, sale_amount from public.commercial_activities where contact_name is not null`)
  assert.equal(kept.length, 2, 'las dos actividades del contacto borrado siguen')
  assert.ok(kept.every(a => a.contact_id === null && a.contact_name === 'Pinturas Juárez'), 'sin contacto y con el nombre de la empresa')
  const total = await one(`select sum(sale_amount)::int as sold from public.commercial_activities where store_id = $1`, [STORE])
  assert.equal(total.sold, 2300, 'lo vendido no cambia')
  const other = await one(`select contact_id, contact_name from public.commercial_activities where sale_amount = 800`)
  assert.deepEqual(other, { contact_id: uuid(2), contact_name: null }, 'las de otros contactos no se tocan')
})

test('sin empresa guarda el nombre de la persona', async () => {
  await reset()
  await db.query(`insert into public.commercial_activities (store_id, contact_id, kind) values ($1, $2, 'nota')`, [STORE, uuid(3)])
  await db.query(`delete from public.contacts where id = $1`, [uuid(3)])
  assert.equal((await one(`select contact_name from public.commercial_activities`)).contact_name, 'Cliente 3')
})

test('quitar del equipo sin elegir a nadie deja sus clientes sin asignar', async () => {
  await reset()
  await manage(ANA, { remove: true })
  for (const n of [1, 2, 3]) assert.equal(await ownerOf(n), null)
  assert.equal(await ownerOf(4), LUIS, 'los de otros no cambian')
  assert.equal(await ownerOf(5), ANA, 'en otra tienda sigue siendo suya')
})

test('quitar del equipo pasando sus clientes a otra persona', async () => {
  await reset()
  await manage(ANA, { remove: true, ownerTo: LUIS })
  for (const n of [1, 2, 3, 4]) assert.equal(await ownerOf(n), LUIS)
  assert.equal(await one(`select 1 from public.store_members where store_id = $1 and user_id = $2`, [STORE, ANA]), undefined)
})

test('desactivar: a otra persona o, sin elegir, sin asignar', async () => {
  await reset()
  await manage(ANA, { status: 'disabled', ownerTo: ADMIN })
  for (const n of [1, 2, 3]) assert.equal(await ownerOf(n), ADMIN)

  await reset()
  await manage(ANA, { status: 'disabled' })
  for (const n of [1, 2, 3]) assert.equal(await ownerOf(n), null)
})

test('no se pasan a sí mismo, a alguien inactivo ni sin quitar o desactivar', async () => {
  await reset()
  await db.query(`update public.store_members set status = 'disabled' where store_id = $1 and user_id = $2`, [STORE, LUIS])
  await assert.rejects(manage(ANA, { remove: true, ownerTo: ANA }), /Elige a alguien activo/)
  await assert.rejects(manage(ANA, { remove: true, ownerTo: LUIS }), /Elige a alguien activo/)
  await assert.rejects(manage(ANA, { status: 'active', ownerTo: ADMIN }), /solo se pasan/)
  for (const n of [1, 2, 3]) assert.equal(await ownerOf(n), ANA, 'un error no mueve nada')
  assert.ok(await one(`select 1 from public.store_members where store_id = $1 and user_id = $2`, [STORE, ANA]), 'sigue en el equipo')
})

test('store_owner_counts cuenta los clientes de cada quien en la tienda', async () => {
  await reset()
  const rows = await all(`select owner_id, contacts::int as n from public.store_owner_counts($1) order by n desc`, [STORE])
  assert.deepEqual(rows, [{ owner_id: ANA, n: 3 }, { owner_id: LUIS, n: 1 }])
})
