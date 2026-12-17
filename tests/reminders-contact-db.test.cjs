const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')

// Recordatorios ligados a su contacto: si el contacto se borra, el
// recordatorio se queda (sin contacto, con su nombre en texto).
const { STORE, OTHER } = IDS

const t = useTestDb({
  seed: async db => {
    await db.addStore(STORE)
    await db.addStore(OTHER)
    await db.query(`insert into public.contacts (id, store_id, name) values ($1, $2, 'Doña Lucía'), ($3, $4, 'De otra tienda')`, [uuid(1), STORE, uuid(2), OTHER])
    await db.query(`insert into public.reminders (id, store_id, lead_name, nota, reminder_date) values ($1, $2, 'Texto libre', 'Tarea', now())`, [uuid(21), STORE])
  },
})

test('no se puede ligar a un contacto de otra tienda', async () => {
  await assert.rejects(t.query(`update public.reminders set contact_id = $1 where id = $2`, [uuid(2), uuid(21)]), /foreign key/)
})

test('al borrar el contacto, el recordatorio se queda con su texto', async () => {
  await t.query(`update public.reminders set contact_id = $1 where id = $2`, [uuid(1), uuid(21)])
  await t.query(`delete from public.contacts where id = $1`, [uuid(1)])
  assert.deepEqual(await t.one(`select contact_id, lead_name, store_id from public.reminders where id = $1`, [uuid(21)]),
    { contact_id: null, lead_name: 'Texto libre', store_id: STORE })
})
