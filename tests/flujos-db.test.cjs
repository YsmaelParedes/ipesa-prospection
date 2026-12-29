const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, day, IDS } = require('./test-db.cjs')

// Los flujos que cruzan pantallas: la misma cotización vista desde Cotizaciones,
// la ficha del cliente, Oportunidades y Reportes tiene que contar lo mismo
// aunque se reabra, se cambie, se corrija o se borre lo registrado.
const { STORE, ANA, LUIS, ADMIN } = IDS
const TODAY = '2026-12-29'

const t = useTestDb({
  seed: async base => {
    await base.addStore(STORE, { name: 'Pinturas' })
    await base.addMember(STORE, ADMIN, { role: 'admin' })
    await base.addMember(STORE, ANA)
    await base.addMember(STORE, LUIS)
  },
})
const one = (sql, params) => t.one(sql, params)
const all = (sql, params) => t.all(sql, params)

let n = 0
async function newContact({ owner = null, status = 'nuevo' } = {}) {
  const id = uuid(++n)
  await t.query(`insert into public.contacts (id, store_id, name, owner_id, commercial_status) values ($1, $2, $3, $4, $5)`, [id, STORE, `Cliente ${n}`, owner, status])
  return id
}
async function newQuote(contact, total = 1000, { uploaded = false, by = ANA } = {}) {
  const id = uuid(5000 + ++n)
  const folio = uploaded ? null : (await one(`select public.next_quote_folio($1) as folio`, [STORE])).folio
  await t.query(`insert into public.quotes (id, store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, subtotal, total, share_token, file_path, file_name, file_mime, file_size)
    values ($1, $2, $3, $4, $5, 'Cliente', '[]', $6, '2027-01-15', $7, $7, $8, $9, $10, $11, $12)`,
  [id, STORE, folio, by, contact, TODAY, total, `token-flujos-${id}`, ...(uploaded ? [`${STORE}/${uuid(9000 + n)}.pdf`, 'Cotizacion.pdf', 'application/pdf', 1234] : [null, null, null, null])])
  return id
}
const send = (id, by = ANA) => one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', $4)`, [STORE, by, id, TODAY])
const sent = async (contact, total, o) => { const id = await newQuote(contact, total, o); await send(id); return id }
const decide = (id, status, { register = true, lost = 'no_interesado', others = [], today = TODAY } = {}) =>
  one(`select * from public.decide_quote($1, $2, $3, $4, $5, 'whatsapp', $6, $7, $8, null)`, [STORE, ANA, id, status, register, today, lost, others])
const undo = id => one(`select * from public.commercial_delete_last_activity($1, $2, $3, null, 'Borró')`, [STORE, ADMIN, id])
const log = (contact, result, { status = null, at = '2027-01-02', by = ANA, quote = null, sale = null } = {}) =>
  one(`select * from public.log_commercial_activity($1, $2, $3, 'llamada', $4, null, $5, $6, 'Dar seguimiento', $7, $8, true)`, [STORE, by, contact, result, quote, sale, at, status])
const quote = id => one(`select * from public.quotes where id = $1`, [id])
const contact = async id => { const c = await one(`select * from public.contacts where id = $1`, [id]); return { ...c, next_action_at: day(c.next_action_at) } }
const activity = id => one(`select * from public.commercial_activities where id = $1`, [id])
const count = async (id, result) => (await one(`select count(*)::int as n from public.commercial_activities where contact_id = $1 and result = $2`, [id, result])).n

// ─── Aceptar, reabrir y volver a decidir ─────────────────────────────────────

test('aceptar otra vez con otro total deja la venta con el total nuevo, sin registrar otra', async () => {
  const c = await newContact()
  const q = await sent(c, 2000)
  const first = await decide(q, 'accepted')
  await decide(q, 'sent')
  await t.query(`update public.quotes set total = 2500 where id = $1`, [q])
  const again = await decide(q, 'accepted')
  assert.equal(again.sale_activity_id, first.sale_activity_id)
  assert.equal(Number((await activity(first.sale_activity_id)).sale_amount), 2500)
  assert.equal(await count(c, 'venta'), 1)
})

test('borrar la venta de una cotización aceptada otra vez la reabre, igual que la primera vez', async () => {
  const c = await newContact()
  const [q, other] = [await sent(c, 2000), await sent(c, 900)]
  await decide(q, 'accepted')
  await decide(q, 'sent')
  const again = await decide(q, 'accepted', { others: [other] })
  assert.equal((await quote(other)).status, 'rejected')
  await undo(again.sale_activity_id)
  assert.deepEqual([(await quote(q)).status, (await quote(other)).status], ['sent', 'sent'])
})

test('reabrir una rechazada regresa al cliente a Cotización, con seguimiento y rastro en su historial', async () => {
  for (const lost of ['cotizacion_perdida', 'no_interesado']) {
    const c = await newContact()
    const q = await sent(c, 1500)
    await decide(q, 'rejected', { lost })
    const reopened = await decide(q, 'sent')
    assert.equal(reopened.status, 'sent')
    assert.ok(reopened.reopened_at, 'lo que se perdió antes ya no la cierra')
    const now = await contact(c)
    assert.deepEqual([now.commercial_status, now.next_action, now.next_action_at], ['cotizacion', 'Confirmar la cotización', '2026-12-31'], lost)
    const events = await all(`select kind, detail from public.commercial_events where contact_id = $1`, [c])
    assert.deepEqual(events, [{ kind: 'reabierta', detail: `Reabrió la cotización #${reopened.folio}` }])
  }
})

test('reabrirla no le quita lo de Cliente, no toca un Número incorrecto ni a quien sigue en Cotización', async () => {
  // Ya había comprado y dijo que no: vuelve a Cliente
  const buyer = await newContact()
  await log(buyer, 'venta', { status: 'cliente', sale: 100 })
  const q1 = await sent(buyer, 500)
  await decide(q1, 'rejected')
  assert.equal((await contact(buyer)).commercial_status, 'no_interesado')
  await decide(q1, 'sent')
  assert.equal((await contact(buyer)).commercial_status, 'cliente')

  const wrong = await newContact()
  const q2 = await sent(wrong, 500)
  await decide(q2, 'rejected', { lost: 'cotizacion_perdida' })
  await log(wrong, 'numero_equivocado', { status: 'depurar', at: null })
  await decide(q2, 'sent')
  assert.equal((await contact(wrong)).commercial_status, 'depurar')

  // Solo se marcó la cotización: el cliente nunca salió de Cotización
  const same = await newContact()
  const q3 = await sent(same, 500)
  await decide(q3, 'rejected', { register: false })
  const before = await contact(same)
  await decide(q3, 'sent')
  const after = await contact(same)
  assert.deepEqual([after.commercial_status, after.next_action_at], [before.commercial_status, before.next_action_at])
  assert.equal((await all(`select 1 from public.commercial_events where contact_id = $1`, [same])).length, 0)
})

test('rechazarla otra vez por lo mismo no la registra dos veces, pero sí mueve al cliente', async () => {
  const c = await newContact()
  const q = await sent(c, 1500)
  const first = await decide(q, 'rejected')
  await decide(q, 'sent')
  const again = await decide(q, 'rejected')
  assert.equal(again.lost_activity_id, first.lost_activity_id)
  assert.equal(again.closed_activity_id, first.lost_activity_id, 'borrar ese registro la reabre')
  assert.equal(again.reopened_at, null, 'lo perdido vuelve a contar')
  assert.equal(await count(c, 'no_interesado'), 1)
  assert.deepEqual([(await contact(c)).commercial_status, (await contact(c)).next_action_at], ['no_interesado', '2027-03-29'])
  await undo(first.lost_activity_id)
  assert.equal((await quote(q)).status, 'sent')
  assert.equal((await contact(c)).commercial_status, 'cotizacion')
})

test('si se volvió a hablar con el cliente, rechazarla otra vez sí se registra', async () => {
  const c = await newContact()
  const q = await sent(c, 1500)
  const first = await decide(q, 'rejected')
  await log(c, 'contactado', { status: 'contactado' })
  await decide(q, 'sent')
  const again = await decide(q, 'rejected')
  assert.notEqual(again.lost_activity_id, first.lost_activity_id)
  assert.equal(await count(c, 'no_interesado'), 2)
  assert.equal((await contact(c)).commercial_status, 'no_interesado')
})

test('rechazada, reabierta y aceptada: el cliente termina como Cliente y lo perdido ya no cuenta', async () => {
  const c = await newContact()
  const q = await sent(c, 1500)
  // Vendida, reabierta, perdida, reabierta y aceptada otra vez: la venta es la misma
  const sale = (await decide(q, 'accepted')).sale_activity_id
  await decide(q, 'sent')
  await decide(q, 'rejected')
  assert.equal((await contact(c)).commercial_status, 'no_interesado')
  await decide(q, 'sent')
  const last = await decide(q, 'accepted')
  assert.deepEqual([last.sale_activity_id, last.closed_activity_id, last.reopened_at], [sale, sale, null], 'vuelve a valer la venta de antes')
  const now = await contact(c)
  assert.deepEqual([now.commercial_status, now.next_action], ['cliente', 'Ofrecer recompra'])
})

test('«Ya no le interesa» puede cerrar también sus otras cotizaciones, y borrarlo las reabre', async () => {
  const c = await newContact()
  const [a, b, other] = [await sent(c, 100), await sent(c, 200), await sent(await newContact(), 300)]
  const lost = await decide(a, 'rejected', { others: [b, other] })
  assert.deepEqual([(await quote(a)).status, (await quote(b)).status, (await quote(other)).status], ['rejected', 'rejected', 'sent'])
  await undo(lost.lost_activity_id)
  assert.deepEqual([(await quote(a)).status, (await quote(b)).status], ['sent', 'sent'])
  // Si solo se perdió esa cotización, las otras siguen
  await decide(a, 'rejected', { lost: 'cotizacion_perdida', others: [b] })
  assert.equal((await quote(b)).status, 'sent')
})

// ─── Borrar una actividad ────────────────────────────────────────────────────

test('borrar una actividad no regresa al cliente con quien ya no está en el equipo', async () => {
  const [GONE, OFF] = [uuid(801), uuid(802)]
  await t.addMember(STORE, GONE); await t.addMember(STORE, OFF)
  const [c1, c2] = [await newContact({ owner: GONE }), await newContact({ owner: OFF })]
  const [a1, a2] = [await log(c1, 'contactado', { status: 'contactado' }), await log(c2, 'contactado', { status: 'contactado' })]
  await t.query(`delete from public.store_members where store_id = $1 and user_id = $2`, [STORE, GONE])
  await t.query(`update public.store_members set status = 'disabled' where store_id = $1 and user_id = $2`, [STORE, OFF])
  assert.equal((await undo(a1.id)).owner_id, null)
  assert.equal((await undo(a2.id)).owner_id, null)
})

test('borrar una actividad respeta el responsable que se eligió después', async () => {
  const c = await newContact({ owner: LUIS })
  const a = await log(c, 'contactado', { status: 'contactado', by: ANA })
  assert.equal((await contact(c)).owner_id, ANA)
  await t.query(`update public.contacts set owner_id = $2 where id = $1`, [c, ADMIN])
  assert.equal((await undo(a.id)).owner_id, ADMIN)
  // Sin cambios después, vuelve con quien lo tenía
  const b = await log(c, 'contactado', { status: 'contactado', by: ANA })
  assert.equal((await undo(b.id)).owner_id, ADMIN)
})

// ─── El cliente y el monto de una cotización ya enviada ──────────────────────

test('enviarla otra vez a otro cliente la registra con él; el monto de la primera no cambia', async () => {
  const [a, b] = [await newContact(), await newContact()]
  const q = await sent(a, 700)
  const first = (await quote(q)).activity_id
  await t.query(`update public.quotes set contact_id = $2, total = 900 where id = $1`, [q, b])
  const again = await send(q)
  assert.notEqual(again.activity_id, first)
  assert.equal((await activity(again.activity_id)).contact_id, b)
  assert.equal(Number((await activity(first)).quote_amount), 700)
  assert.equal((await contact(b)).commercial_status, 'cotizacion')
  // Al mismo cliente solo actualiza el monto
  await t.query(`update public.quotes set total = 950 where id = $1`, [q])
  assert.equal((await send(q)).activity_id, again.activity_id)
  assert.equal(Number((await activity(again.activity_id)).quote_amount), 950)
})

test('corregir el monto de una cotización: la hecha en Matices se cambia en Cotizaciones; la subida cambia las dos', async () => {
  const fix = (id, amount) => one(`select * from public.commercial_fix_amount($1, $2, $3, $4, 'Corrigió')`, [STORE, ADMIN, id, amount])
  const c = await newContact()
  const made = await quote(await sent(c, 700))
  await assert.rejects(fix(made.activity_id, 800), new RegExp(`cotización #${made.folio}`))
  assert.equal(Number((await activity(made.activity_id)).quote_amount), 700)

  const uploaded = await quote(await sent(c, 700, { uploaded: true }))
  await fix(uploaded.activity_id, 820.5)
  const now = await quote(uploaded.id)
  assert.deepEqual([Number(now.total), Number(now.subtotal)], [820.5, 820.5])

  // La venta sí se corrige: pudo cobrarse otra cantidad
  const sale = (await decide(uploaded.id, 'accepted')).sale_activity_id
  assert.equal(Number((await fix(sale, 800)).sale_amount), 800)
  assert.equal(Number((await quote(uploaded.id)).total), 820.5)
})
