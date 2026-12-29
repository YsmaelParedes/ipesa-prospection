const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, day, IDS } = require('./test-db.cjs')

// Observaciones de una tienda (entrega 1): cambiar la fecha del seguimiento sin
// registrar actividad, corregir montos, borrar la última actividad dejando al
// cliente como estaba y «Rechazada» que registra «No interesado».
const { STORE, ANA, LUIS } = IDS

const t = useTestDb({
  seed: async base => {
    await base.addStore(STORE, { name: 'Pinturas' })
    await base.addMember(STORE, ANA)
    await base.addMember(STORE, LUIS)
  },
})
const db = { query: (sql, params) => t.query(sql, params) }
const one = (sql, params) => t.one(sql, params)
const all = (sql, params) => t.all(sql, params)

let n = 0
async function newContact(fields = {}) {
  const id = uuid(++n)
  await db.query(`insert into public.contacts (id, store_id, name, owner_id, commercial_status, next_action, next_action_at)
    values ($1, $2, $3, $4, $5, $6, $7)`,
  [id, STORE, `Cliente ${n}`, fields.owner ?? null, fields.status ?? 'nuevo', fields.action ?? null, fields.at ?? null])
  return id
}
const log = (contact, { kind = 'llamada', result = 'contactado', quote = null, sale = null, action = 'Dar seguimiento', at = '2026-11-25', status = 'contactado', actor = ANA } = {}) =>
  one(`select * from public.log_commercial_activity($1, $2, $3, $4, $5, null, $6, $7, $8, $9, $10, false)`,
    [STORE, actor, contact, kind, result, quote, sale, action, at, status])
const contact = id => one(`select * from public.contacts where id = $1`, [id])
const events = id => all(`select kind, detail, user_id from public.commercial_events where contact_id = $1 order by created_at`, [id])

test('cada actividad guarda cómo estaba el cliente antes', async () => {
  const c = await newContact({ status: 'nuevo', action: 'Llamar', at: '2026-11-21' })
  const a = await log(c, { result: 'cotizacion', quote: 32500, status: 'cotizacion', action: 'Confirmar la cotización' })
  assert.equal(a.prev_state.commercial_status, 'nuevo')
  assert.equal(a.prev_state.next_action, 'Llamar')
  assert.equal(a.prev_state.next_action_at, '2026-11-21')
  assert.equal(a.prev_state.owner_id, null)
  assert.equal((await contact(c)).commercial_status, 'cotizacion')
})

test('cambiar la fecha no registra actividad y deja rastro', async () => {
  const c = await newContact({ owner: ANA, status: 'cotizacion', action: 'Confirmar la cotización', at: '2026-11-22' })
  const after = await one(`select * from public.commercial_set_followup($1, $2, $3, $4, $5, $6)`,
    [STORE, LUIS, c, '2026-11-29', null, 'Fecha cambiada del 22 al 29 nov'])
  assert.equal(day(after.next_action_at), '2026-11-29')
  assert.equal(after.next_action, 'Confirmar la cotización')
  assert.equal(after.commercial_status, 'cotizacion')
  assert.equal(after.owner_id, ANA)
  assert.equal(after.last_activity_at, null)
  assert.equal((await one(`select count(*)::int as n from public.commercial_activities where contact_id = $1`, [c])).n, 0)
  assert.deepEqual(await events(c), [{ kind: 'fecha', detail: 'Fecha cambiada del 22 al 29 nov', user_id: LUIS }])

  // Con texto nuevo; sin fecha no se puede
  const visit = await one(`select * from public.commercial_set_followup($1, $2, $3, $4, $5, $6)`, [STORE, ANA, c, '2026-12-01', '  Visitar  ', 'x'])
  assert.equal(visit.next_action, 'Visitar')
  await assert.rejects(db.query(`select public.commercial_set_followup($1, $2, $3, null, null, 'x')`, [STORE, ANA, c]), /Elige la fecha/)
})

test('poner fecha a un cliente sin seguimiento usa «Dar seguimiento»', async () => {
  const c = await newContact()
  const after = await one(`select * from public.commercial_set_followup($1, $2, $3, $4, null, 'Fecha puesta')`, [STORE, ANA, c, '2026-11-30'])
  assert.equal(after.next_action, 'Dar seguimiento')
})

test('corregir un monto cambia la cotización o la venta y deja rastro', async () => {
  const c = await newContact()
  const q = await log(c, { result: 'cotizacion', quote: 701249.77, status: 'cotizacion' })
  const fixed = await one(`select * from public.commercial_fix_amount($1, $2, $3, $4, $5)`, [STORE, LUIS, q.id, 7012.5, 'Monto corregido'])
  assert.equal(Number(fixed.quote_amount), 7012.5)
  assert.equal(fixed.sale_amount, null)
  const s = await log(c, { result: 'venta', sale: 100, status: 'cliente' })
  const fixedSale = await one(`select * from public.commercial_fix_amount($1, $2, $3, $4, $5)`, [STORE, LUIS, s.id, 120, 'Venta corregida'])
  assert.equal(Number(fixedSale.sale_amount), 120)
  assert.equal(fixedSale.quote_amount, null)
  assert.equal((await events(c)).length, 2)

  const plain = await log(c, { result: 'contactado' })
  await assert.rejects(db.query(`select public.commercial_fix_amount($1, $2, $3, 10, 'x')`, [STORE, LUIS, plain.id]), /no tiene monto/)
  await assert.rejects(db.query(`select public.commercial_fix_amount($1, $2, $3, 0, 'x')`, [STORE, LUIS, q.id]), /mayor que cero/)
})

test('borrar la última actividad deja al cliente como estaba', async () => {
  const c = await newContact({ status: 'nuevo' })
  await log(c, { result: 'contactado', status: 'contactado', action: 'Dar seguimiento', at: '2026-11-23' })
  const before = await contact(c)
  const q = await log(c, { kind: 'whatsapp', result: 'cotizacion', quote: 32500, status: 'cotizacion', action: 'Confirmar la cotización', at: '2026-11-25' })
  assert.equal((await contact(c)).commercial_status, 'cotizacion')

  const restored = await one(`select * from public.commercial_delete_last_activity($1, $2, $3, null, $4)`, [STORE, LUIS, q.id, 'Borró Cotización enviada'])
  assert.equal(restored.commercial_status, 'contactado')
  assert.equal(restored.next_action, 'Dar seguimiento')
  assert.equal(day(restored.next_action_at), '2026-11-23')
  assert.equal(restored.owner_id, before.owner_id)
  assert.equal(new Date(restored.last_activity_at).getTime(), new Date(before.last_activity_at).getTime())
  assert.equal((await one(`select count(*)::int as n from public.commercial_activities where id = $1`, [q.id])).n, 0)
  assert.equal((await events(c)).at(-1).kind, 'borrado')
})

test('solo se puede borrar la más reciente', async () => {
  const c = await newContact()
  const first = await log(c, { result: 'contactado' })
  await log(c, { result: 'no_contesta', status: null })
  await assert.rejects(db.query(`select public.commercial_delete_last_activity($1, $2, $3, null, 'x')`, [STORE, LUIS, first.id]), /más reciente/)
})

test('una actividad anterior a la migración usa el estado que calcula la API', async () => {
  const c = await newContact({ status: 'nuevo' })
  const old = await log(c, { result: 'cotizacion', quote: 32500, status: 'cotizacion' })
  await db.query(`update public.commercial_activities set prev_state = null where id = $1`, [old.id])
  await assert.rejects(db.query(`select public.commercial_delete_last_activity($1, $2, $3, null, 'x')`, [STORE, LUIS, old.id]), /cómo estaba/)
  const restore = { commercial_status: 'nuevo', next_action: null, next_action_at: null, last_activity_at: null, last_result: null, last_note: null, no_answer_streak: 0 }
  const after = await one(`select * from public.commercial_delete_last_activity($1, $2, $3, $4::jsonb, 'x')`, [STORE, LUIS, old.id, JSON.stringify(restore)])
  assert.equal(after.commercial_status, 'nuevo')
  assert.equal(after.next_action_at, null)
  // Sin owner_id en lo que manda la API, el responsable se conserva
  assert.equal(after.owner_id, ANA)
})

test('borrar el contacto borra su historial de cambios', async () => {
  const c = await newContact()
  await db.query(`select public.commercial_set_followup($1, $2, $3, '2026-11-30', null, 'x')`, [STORE, ANA, c])
  await db.query(`delete from public.contacts where id = $1`, [c])
  assert.equal((await events(c)).length, 0)
})

test('Rechazada puede registrar «No interesado» una sola vez', async () => {
  const c = await newContact()
  const { folio } = await one(`select public.next_quote_folio($1) as folio`, [STORE])
  const q = await one(`insert into public.quotes (store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, total, share_token)
    values ($1, $2, $3, $4, 'Cliente', '[]'::jsonb, '2026-11-10', '2026-11-25', 1500, 'token-observaciones-0001') returning *`, [STORE, folio, ANA, c])
  await one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', '2026-11-17')`, [STORE, ANA, q.id])
  const decide = (status, register) => one(`select * from public.decide_quote($1, $2, $3, $4, $5, 'whatsapp', '2026-11-20')`, [STORE, ANA, q.id, status, register])

  const rejected = await decide('rejected', true)
  assert.ok(rejected.lost_activity_id)
  const lost = await one(`select * from public.commercial_activities where id = $1`, [rejected.lost_activity_id])
  assert.equal(lost.result, 'no_interesado')
  assert.equal(lost.note, `Cotización #${folio} rechazada`)
  assert.equal((await contact(c)).commercial_status, 'no_interesado')
  assert.equal(day((await contact(c)).next_action_at), '2027-02-18')

  // Reabrir y volver a rechazar no la registra otra vez
  await decide('sent', false)
  const again = await decide('rejected', true)
  assert.equal(again.lost_activity_id, rejected.lost_activity_id)
  assert.equal((await one(`select count(*)::int as n from public.commercial_activities where contact_id = $1 and result = 'no_interesado'`, [c])).n, 1)
})

test('Rechazada sin marcar la casilla no toca Comercial', async () => {
  const c = await newContact()
  const { folio } = await one(`select public.next_quote_folio($1) as folio`, [STORE])
  const q = await one(`insert into public.quotes (store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, total, share_token)
    values ($1, $2, $3, $4, 'Cliente', '[]'::jsonb, '2026-11-10', '2026-11-25', 900, 'token-observaciones-0002') returning *`, [STORE, folio, ANA, c])
  await one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', '2026-11-17')`, [STORE, ANA, q.id])
  const r = await one(`select * from public.decide_quote($1, $2, $3, 'rejected', false, 'whatsapp', '2026-11-20')`, [STORE, ANA, q.id])
  assert.equal(r.lost_activity_id, null)
  assert.equal((await contact(c)).commercial_status, 'cotizacion')
})

// ─── Varias cotizaciones: se queda con una, o se pierden y el cliente sigue ───
let q = 0
/** Una cotización enviada de ese cliente. */
async function sentQuote(c, total, by = ANA) {
  const { folio } = await one(`select public.next_quote_folio($1) as folio`, [STORE])
  const row = await one(`insert into public.quotes (store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, total, share_token)
    values ($1, $2, $3, $4, 'Cliente', '[]'::jsonb, '2026-11-10', '2026-11-25', $5, $6) returning id`, [STORE, folio, by, c, total, `token-observaciones-varias-${String(++q).padStart(4, '0')}`])
  await one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', '2026-11-17')`, [STORE, by, row.id])
  return row.id
}
const quoteRow = id => one(`select * from public.quotes where id = $1`, [id])
const statuses = async ids => Promise.all(ids.map(async id => (await quoteRow(id)).status))
/** Como la ruta: registra el resultado y cierra las cotizaciones que le tocan. */
const logClosing = (c, result, { won = null, lost = [], sale = null, status = null, creator = null, at = '2026-11-25' } = {}) =>
  one(`select * from public.log_activity_closing_quotes($1, $2, $3, 'llamada', $4, null, null, $5, 'Dar seguimiento', $6, $7, true, $8, $9, $10)`,
    [STORE, ANA, c, result, sale, at, status, won, lost, creator])
const undo = a => one(`select * from public.commercial_delete_last_activity($1, $2, $3, null, 'Borró')`, [STORE, LUIS, a.id])

test('vender: se quedó con una de sus cotizaciones y las otras quedan rechazadas; borrarla lo deshace', async () => {
  const c = await newContact()
  const [big, small, kept] = [await sentQuote(c, 10739.74), await sentQuote(c, 2100.18), await sentQuote(c, 4263.51)]
  const sale = await logClosing(c, 'venta', { won: small, lost: [big, small], sale: 2100.18, status: 'cliente' })
  assert.deepEqual(await statuses([big, small, kept]), ['rejected', 'accepted', 'sent'], 'la que no se mandó cerrar sigue enviada')
  assert.equal((await quoteRow(small)).sale_activity_id, sale.id)
  assert.equal((await contact(c)).commercial_status, 'cliente')
  assert.equal((await one(`select count(*)::int as n from public.commercial_activities where contact_id = $1 and result = 'venta'`, [c])).n, 1)

  await undo(sale)
  assert.deepEqual(await statuses([big, small, kept]), ['sent', 'sent', 'sent'])
  const reopened = await quoteRow(small)
  assert.deepEqual([reopened.sale_activity_id, reopened.closed_activity_id, reopened.decided_at], [null, null, null])
  assert.equal((await contact(c)).commercial_status, 'cotizacion')
})

test('cotización perdida: se rechazan y el cliente sigue, aunque sea sin fecha', async () => {
  const c = await newContact()
  const ids = [await sentQuote(c, 100), await sentQuote(c, 200)]
  await logClosing(c, 'cotizacion_perdida', { lost: ids, status: 'contactado', at: null })
  assert.deepEqual(await statuses(ids), ['rejected', 'rejected'])
  const after = await contact(c)
  assert.deepEqual([after.commercial_status, after.next_action_at, after.last_result], ['contactado', null, 'cotizacion_perdida'])
})

test('solo cierra las enviadas de ese cliente y, a un vendedor, solo las suyas', async () => {
  const c = await newContact(), other = await newContact()
  const mine = await sentQuote(c, 100), luis = await sentQuote(c, 200, LUIS), foreign = await sentQuote(other, 300)
  await logClosing(c, 'cotizacion_perdida', { lost: [mine, luis, foreign], status: 'contactado', creator: ANA })
  assert.deepEqual(await statuses([mine, luis, foreign]), ['rejected', 'sent', 'sent'])

  // La que eligió ya no está abierta, es de otro cliente o de otra persona: no se guarda nada
  for (const [won, creator] of [[mine, null], [foreign, null], [luis, ANA]]) {
    await assert.rejects(logClosing(c, 'venta', { won, sale: 10, status: 'cliente', creator }), /ya cambió/)
  }
  assert.equal((await one(`select count(*)::int as n from public.commercial_activities where contact_id = $1 and result = 'venta'`, [c])).n, 0)
  await assert.rejects(logClosing(c, 'contactado', { lost: [luis] }), /no cierra cotizaciones/)
  await assert.rejects(logClosing(c, 'no_interesado', { won: luis }), /no cierra cotizaciones/)
})

test('desde Cotizaciones: aceptar una rechaza las otras; borrar la venta las reabre, menos las que se decidieron después', async () => {
  const c = await newContact()
  const [won, a, b] = [await sentQuote(c, 100), await sentQuote(c, 200), await sentQuote(c, 300)]
  const decide = (id, status, { register = true, lost = 'no_interesado', others = [] } = {}) =>
    one(`select * from public.decide_quote($1, $2, $3, $4, $5, 'whatsapp', '2026-11-20', $6, $7, null)`, [STORE, ANA, id, status, register, lost, others])
  const accepted = await decide(won, 'accepted', { others: [won, a, b] })
  assert.deepEqual(await statuses([won, a, b]), ['accepted', 'rejected', 'rejected'])

  // b se reabre y se rechaza a mano, sin registrar nada: ya no depende de esa venta
  await decide(b, 'sent')
  await decide(b, 'rejected', { register: false })
  await undo({ id: accepted.sale_activity_id })
  assert.deepEqual(await statuses([won, a, b]), ['sent', 'sent', 'rejected'])
})

test('Rechazada con el cliente interesado: se le da seguimiento, y si después ya no le interesa también queda', async () => {
  const c = await newContact()
  const id = await sentQuote(c, 100)
  const decide = (status, lost) => one(`select * from public.decide_quote($1, $2, $3, $4, true, 'whatsapp', '2026-11-20', $5)`, [STORE, ANA, id, status, lost])
  await decide('rejected', 'cotizacion_perdida')
  let now = await contact(c)
  assert.deepEqual([now.commercial_status, now.next_action, day(now.next_action_at)], ['contactado', 'Dar seguimiento', '2026-11-23'])
  await decide('sent', 'cotizacion_perdida')
  await decide('rejected', 'no_interesado')
  now = await contact(c)
  assert.deepEqual([now.commercial_status, day(now.next_action_at)], ['no_interesado', '2027-02-18'])
  await assert.rejects(decide('rejected', 'venta'), /Resultado inválido/)
})
