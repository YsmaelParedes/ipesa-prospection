// Observaciones de los clientes (20270102010000_observaciones.sql): lo que la
// base no deja guardar, los conteos de los filtros y qué pasa al irse una
// persona o una tienda.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')

const t = useTestDb({ seed: async t => {
  await t.addStore(IDS.STORE, { name: 'Pinturas La Luz' })
  await t.addStore(IDS.OTHER, { name: 'color Central' })
  await t.addMember(IDS.STORE, IDS.ANA, { name: 'Ana' })
  await t.addMember(IDS.OTHER, IDS.LUIS, { name: 'Luis', role: 'admin' })
} })

const add = (n, fields = {}) => {
  const row = { id: uuid(n), store_id: IDS.STORE, user_id: IDS.ANA, role: 'employee', kind: 'falla', body: 'Algo no me deja guardar', ...fields }
  const cols = Object.keys(row)
  return t.query(`insert into public.observations (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row))
}
const facets = (store = null, kind = null) => t.scalar('select public.observation_facets($1, $2)', [store, kind])

test('no guarda un texto vacío, un tipo o estado inventado ni más de tres fotos', async () => {
  await assert.rejects(add(90, { body: 'hey' }), /check/)
  await assert.rejects(add(90, { kind: 'queja' }), /check/)
  await assert.rejects(add(90, { status: 'cerrada' }), /check/)
  await assert.rejects(add(90, { photos: ['a', 'b', 'c', 'd'] }), /check/)
  await assert.rejects(add(90, { body: 'x'.repeat(4001) }), /check/)
  await add(90, { body: 'x'.repeat(4000), photos: ['a', 'b', 'c'] })
  await t.query('delete from public.observations')
})

test('la fecha de cierre va junto con Lista o Descartada', async () => {
  await assert.rejects(add(91, { status: 'lista' }), /check/)
  await assert.rejects(add(91, { closed_at: '2027-01-01' }), /check/)
  await add(91, { status: 'lista', closed_at: '2027-01-01' })
  await assert.rejects(t.query(`update public.observations set status = 'nueva'`), /check/)
  await t.query(`update public.observations set status = 'nueva', closed_at = null`)
  await t.query('delete from public.observations')
})

test('conteos por estado con los filtros, y las tiendas que han escrito', async () => {
  assert.deepEqual(await facets(), { counts: {}, stores: [] })
  await add(1); await add(2, { kind: 'idea' }); await add(3, { status: 'proceso' })
  await add(4, { store_id: IDS.OTHER, user_id: IDS.LUIS, role: 'admin', kind: 'idea' })
  const all = await facets()
  assert.deepEqual(all.counts, { nueva: 3, proceso: 1 })
  assert.deepEqual(all.stores.map(s => s.name), ['color Central', 'Pinturas La Luz'])
  assert.deepEqual((await facets(IDS.STORE)).counts, { nueva: 2, proceso: 1 })
  assert.deepEqual((await facets(IDS.STORE, 'idea')).counts, { nueva: 1 })
  // Los filtros no quitan tiendas de la lista
  assert.equal((await facets(IDS.STORE, 'idea')).stores.length, 2)
})

test('si se va la persona se conserva lo que contó; si se elimina la tienda, se van con ella', async () => {
  await t.query('delete from public.users where id = $1', [IDS.LUIS])
  assert.equal((await t.one('select user_id from public.observations where id = $1', [uuid(4)])).user_id, null)
  await t.query('delete from public.stores where id = $1', [IDS.STORE])
  assert.deepEqual((await t.all('select id from public.observations')).map(r => r.id), [uuid(4)])
})
