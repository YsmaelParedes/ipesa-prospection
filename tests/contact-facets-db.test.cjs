const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')

// Conteos de los filtros de Contactos (contact_facets), con el avance.
const { STORE } = IDS
const OTHER = uuid(900)

const t = useTestDb({
  seed: async base => {
    await base.addStore(STORE, { name: 'Pinturas' })
    await base.addStore(OTHER, { name: 'Otra' })
    const rows = [
      [STORE, 'nuevo', '2221110001', 'whatsapp', 'Ferretería', 'Puebla'],
      [STORE, 'nuevo', '2221110002', 'fijo', 'Ferretería', 'Atlixco'],
      [STORE, 'contactado', '2221110003', null, 'Herrero', 'Puebla'],
      [STORE, 'interes', '2221110004', null, null, null],
      [STORE, 'cliente', null, null, 'Herrero', 'Puebla'],
      [OTHER, 'cotizacion', '2221110009', 'whatsapp', 'Hotel', 'Cholula'],
    ]
    let n = 0
    for (const [store, status, phone, line, segment, zone] of rows) {
      await base.query(`insert into public.contacts (id, store_id, name, commercial_status, phone, line_type, segment, zone)
        values ($1, $2, $3, $4, $5, $6, $7, $8)`, [uuid(++n), store, `Cliente ${n}`, status, phone, line, segment, zone])
    }
  },
})
const facets = async store => (await t.one(`select public.contact_facets($1) as f`, [store])).f

test('cuenta por avance, con «interes» dentro de Contactado, solo de su tienda', async () => {
  const f = await facets(STORE)
  assert.equal(f.total, 5)
  assert.deepEqual(f.status, { nuevo: 2, contactado: 2, cliente: 1 })
  assert.deepEqual((await facets(OTHER)).status, { cotizacion: 1 })
})

test('lo de antes sigue igual: teléfono, segmento y zona', async () => {
  const f = await facets(STORE)
  assert.equal(f.line.sin_telefono, 1)
  assert.equal(f.line.whatsapp + f.line.fijo + f.line.sin_verificar, 4)
  assert.deepEqual(f.segment, { 'Ferretería': 2, Herrero: 2 })
  assert.deepEqual(f.zone, { Puebla: 3, Atlixco: 1 })
})

test('lo que era la Cartera: no contestan, sin seguimiento y por responsable', async () => {
  const [ana, beto] = [await t.addMember(STORE, IDS.ANA), await t.addMember(STORE, IDS.LUIS)]
  const set = (n, sql) => t.query(`update public.contacts set ${sql} where id = $1`, [uuid(n)])
  await set(1, `owner_id = '${ana}', no_answer_streak = 3, last_activity_at = now(), next_action_at = current_date`)
  await set(2, `owner_id = '${ana}', no_answer_streak = 2, last_activity_at = now()`)
  await set(3, `owner_id = '${beto}', commercial_status = 'depurar', last_activity_at = now()`)
  const f = await facets(STORE)
  assert.equal(f.no_contestan, 1)
  // El 2 se trabajó y no tiene fecha; el 3 es «Número incorrecto» (va aparte) y al 4 nadie lo ha trabajado
  assert.equal(f.sin_seguimiento, 1)
  assert.deepEqual(f.owner, { [ana]: 2, [beto]: 1, none: 2 })
})

test('una tienda sin contactos da ceros, no error', async () => {
  const f = await facets(uuid(901))
  assert.equal(f.total, 0)
  assert.deepEqual(f.status, {})
})
