const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, IDS } = require('./test-db.cjs')

// Recordatorios ligados a su contacto: se llenan desde los leads viejos y, si
// el contacto se borra, el recordatorio se queda (sin contacto, con su nombre en texto).
const { STORE, OTHER } = IDS

// La base hasta antes de la migración, con datos como los que encontró
const t = useTestDb({
  until: '20261115040043',
  seed: async db => {
    await db.addStore(STORE)
    await db.addStore(OTHER)
    await db.query(`insert into public.contacts (id, store_id, name) values ($1, $2, 'Pinturas Juárez'), ($3, $2, 'Doña Lucía'), ($4, $5, 'De otra tienda')`,
      [uuid(1), STORE, uuid(2), uuid(3), OTHER])
    await db.query(`insert into public.leads (id, store_id, name, contact_id) values ($1, $2, 'Lead con contacto', $3), ($4, $2, 'Lead sin contacto', null), ($5, $6, 'Lead de otra tienda', $7)`,
      [uuid(11), STORE, uuid(1), uuid(12), uuid(13), OTHER, uuid(3)])
    await db.query(`insert into public.reminders (id, store_id, lead_id, lead_name, nota, reminder_date) values
      ($1, $2, $3, 'Pinturas Juárez', 'Llamar', now()), ($4, $2, $5, 'Lead sin contacto', 'Visitar', now()), ($6, $2, null, 'Texto libre', 'Tarea', now())`,
      [uuid(21), STORE, uuid(11), uuid(22), uuid(12), uuid(23)])
    await db.migrateRest()
  },
})
const db = { query: (sql, params) => t.query(sql, params) }

const contactOf = async n => (await db.query(`select contact_id from public.reminders where id = $1`, [uuid(n)])).rows[0].contact_id

test('se ligan los que venían de un lead con contacto; los demás no', async () => {
  assert.equal(await contactOf(21), uuid(1))
  assert.equal(await contactOf(22), null)
  assert.equal(await contactOf(23), null)
})

test('no se puede ligar a un contacto de otra tienda', async () => {
  await assert.rejects(db.query(`update public.reminders set contact_id = $1 where id = $2`, [uuid(3), uuid(23)]), /foreign key/)
})

test('al borrar el contacto, el recordatorio se queda con su texto', async () => {
  await db.query(`update public.reminders set contact_id = $1 where id = $2`, [uuid(2), uuid(23)])
  await db.query(`delete from public.contacts where id = $1`, [uuid(2)])
  const { rows: [r] } = await db.query(`select contact_id, lead_name, store_id from public.reminders where id = $1`, [uuid(23)])
  assert.deepEqual(r, { contact_id: null, lead_name: 'Texto libre', store_id: STORE })
})
