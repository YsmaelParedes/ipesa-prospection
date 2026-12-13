// Plan de un envío de campaña: quién sale hoy, quién queda para otro día y
// qué queda pendiente al terminar. Primero las reglas puras; después, con la
// salida de WhatsApp simulada, que lo que la pantalla manda hoy es lo que el
// servidor deja salir y que lo que regresa queda pendiente.
const h = require('./whatsapp-outbox-harness.cjs')
const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')

const {
  planSend, afterSend, freesLimit, isMarketing, firstNameOf, templateVariableCount, holdEndsAt, holdSince,
} = require(h.resolveTs('lib/campaignPlan'))
const { loadAudience } = require(h.resolveTs('lib/campaignAudience'))
const campaigns = h.loadRoute('app/api/whatsapp/campaigns/send/route')

const ids = list => list.map(p => p.id)
const person = (id, over = {}) => ({ id, block: null, hold: false, free: false, ...over })

test('reparte: los que no cuentan en el límite salen hoy aunque ya no haya lugar', () => {
  const people = [person('a'), person('b', { free: true }), person('c'), person('d', { hold: true }), person('e', { block: 'opt_out' }), person('f')]
  const plan = planSend(people, { category: 'MARKETING', remaining: 1 })
  assert.deepEqual(ids(plan.now), ['a', 'b'])
  assert.deepEqual(ids(plan.later), ['c', 'f'])
  assert.deepEqual(ids(plan.held), ['d'])
  assert.deepEqual(ids(plan.blocked), ['e'])
  // Plantilla de servicio: la pausa de marketing no aplica
  assert.deepEqual(ids(planSend(people, { category: 'UTILITY', remaining: 2 }).now), ['a', 'b', 'c'])
  assert.deepEqual(ids(planSend(people, { category: 'UTILITY', remaining: 3 }).now), ['a', 'b', 'c', 'd'])
  // Sin límite (o aún sin saberlo): salen todos los que pueden
  assert.deepEqual(ids(planSend(people, { category: 'MARKETING', remaining: null }).now), ['a', 'b', 'c', 'f'])
  assert.deepEqual(ids(planSend(people, { category: null, remaining: 0 }).now), ['b'])
})

test('al terminar: lo que no cupo, la pausa, lo que regresó el servidor y lo no alcanzado quedan pendientes', () => {
  const plan = { now: [person('a'), person('b'), person('c'), person('d')], later: [person('x')], held: [person('y')] }
  const results = [
    { contactId: 'a', ok: true },
    { contactId: 'b', ok: false, skipped: true },            // se dio de baja mientras tanto
    { contactId: 'c', ok: false, requeue: true },            // el servidor llegó al límite
  ]
  assert.deepEqual(afterSend(plan, results, { stoppedByUser: false }), { pending: ['c', 'd', 'x', 'y'], sent: 1, failed: 0, skipped: 1 })
  // Fallido de verdad (Meta lo rechazó): no se vuelve a intentar solo
  assert.deepEqual(afterSend(plan, [...results, { contactId: 'd', ok: false }], { stoppedByUser: false }),
    { pending: ['c', 'x', 'y'], sent: 1, failed: 1, skipped: 1 })
  // Si lo detuviste tú, no queda nada pendiente
  assert.deepEqual(afterSend(plan, results, { stoppedByUser: true }).pending, [])
})

test('reglas que comparten navegador y servidor', () => {
  assert.equal(isMarketing('MARKETING'), true)
  assert.equal(isMarketing(undefined), true)
  assert.equal(isMarketing('UTILITY'), false)
  assert.equal(isMarketing('AUTHENTICATION'), false)
  assert.equal(firstNameOf('  María  López '), 'María')
  assert.equal(firstNameOf(null), 'cliente')
  assert.equal(templateVariableCount('Hola {{1}}, tu pedido {{ 2 }} llega el {{2}}'), 2)
  assert.equal(templateVariableCount('Sin datos'), 0)
  assert.equal(holdEndsAt('2026-12-01T10:00:00Z'), Date.parse('2026-12-02T10:00:00Z'))
  assert.equal(holdSince(Date.parse('2026-12-02T10:00:00Z')), '2026-12-01T10:00:00.000Z')
  // Igual que la base: escribió, o ya se le contó hoy una plantilla que no falló
  assert.equal(freesLimit({ direction: 'inbound' }), true)
  assert.equal(freesLimit({ direction: 'outbound', template_name: 'promo', status: 'sent', outside_window: null }), true)
  assert.equal(freesLimit({ direction: 'outbound', template_name: 'promo', status: 'failed', outside_window: true }), false)
  assert.equal(freesLimit({ direction: 'outbound', template_name: 'promo', status: 'sent', outside_window: false }), false)
  assert.equal(freesLimit({ direction: 'outbound', template_name: null, status: 'sent' }), false)
})

// ── Con la salida de WhatsApp simulada ──────────────────────────────────────
const recent = (phone, over) => h.db.tables.whatsapp_messages.push({
  id: `m-${Math.random()}`, store_id: h.STORE, phone, direction: 'outbound', template_name: 'x', status: 'sent',
  created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...over,
})
const send = async contactIds => {
  const res = await campaigns.POST(h.jsonRequest('/api/whatsapp/campaigns/send', {
    template: 'promo', bodyPreview: 'Hola {{1}}', personalize: true, recipients: contactIds.map(contactId => ({ contactId })),
  }))
  return res.json()
}

beforeEach(() => { h.reset() })

test('quien escribió hoy no cuenta: lo que la pantalla manda hoy, el servidor lo deja salir', async () => {
  h.meta.health.tier = 'TIER_50'
  await campaigns.GET()
  // 49 personas ya contadas hoy: queda lugar para 1
  for (let i = 0; i < 49; i++) recent(`55000000${String(i).padStart(2, '0')}`)
  const ana = h.addContact({ name: 'Ana', phone: '2220000001' })
  const beto = h.addContact({ name: 'Beto', phone: '2220000002' })
  const carla = h.addContact({ name: 'Carla', phone: '2220000003' })
  recent('2220000002', { direction: 'inbound', template_name: null })   // Beto escribió hoy
  const audience = await loadAudience(h.STORE)
  assert.deepEqual(audience.filter(c => c.free).map(c => c.name), ['Beto'])
  const order = [ana, beto, carla].map(c => audience.find(a => a.id === c.id))
  const plan = planSend(order, { category: 'MARKETING', remaining: 1 })
  assert.deepEqual(plan.now.map(c => c.name), ['Ana', 'Beto'])
  assert.deepEqual(plan.later.map(c => c.name), ['Carla'])
  const { results, stop } = await send(ids(plan.now))
  assert.equal(stop, undefined)
  assert.deepEqual(results.map(r => r.ok), [true, true])
})

test('lo que el servidor regresa por el límite o la pausa de Meta queda pendiente', async () => {
  h.meta.health.tier = 'TIER_50'
  await campaigns.GET()
  for (let i = 0; i < 50; i++) recent(`55000000${String(i).padStart(2, '0')}`)
  const ana = h.addContact({ name: 'Ana', phone: '2220000001' })
  const fer = h.addContact({ name: 'Fer', phone: '2220000006' })
  recent('2220000006', { status: 'failed', error_code: 131049 })       // Meta pidió esperar con Fer
  const held = await send([fer.id])
  assert.deepEqual([held.results[0].ok, held.results[0].requeue, held.results[0].skipped], [false, true, true])
  const full = await send([ana.id])
  assert.deepEqual([full.results[0].ok, full.results[0].requeue], [false, true])
  assert.match(full.stop, /límite de Meta/)
  const plan = { now: [person(fer.id), person(ana.id)], later: [], held: [] }
  const done = afterSend(plan, [...held.results, ...full.results], { stoppedByUser: false })
  assert.deepEqual(done, { pending: [fer.id, ana.id], sent: 0, failed: 0, skipped: 0 })
})
