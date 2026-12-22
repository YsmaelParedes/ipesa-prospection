require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { PLANS, DEFAULT_MODULES, TRIAL_DAYS, effectivePlan, effectiveModules, newStoreTrial, activeTrialEnd, normalizeModules, storeAccess, planOf, whatsappPendingTag } = require('../lib/stores.ts')
const { planFromLookupKey, lookupKeyFor, monthsSaved, monthlyEquivalent, subscriptionSnapshot, subscriptionGivesPlan, formatPlanPrice } = require('../lib/billing.ts')
const { parsePlanLimitError, remainingSlots, planLimitMessage } = require('../lib/planLimits.ts')

const DAY = 86_400_000
const NOW = Date.parse('2026-10-18T12:00:00Z')

test('the plans match what was agreed: Litro free, Cubeta paid, no Galón', () => {
  const { PUBLIC_PLANS, PAID_PLAN } = require('../lib/stores.ts')
  assert.deepEqual([...PUBLIC_PLANS], ['litro', 'cubeta'])
  assert.equal(PAID_PLAN, 'cubeta')
  assert.equal('galon' in PLANS, false)
  assert.deepEqual([PLANS.litro.maxUsers, PLANS.cubeta.maxUsers], [1, 10])
  assert.equal(PLANS.litro.maxContacts, 200)
  assert.equal(PLANS.litro.whatsapp, false)
  assert.equal(PLANS.cubeta.whatsapp, true)
  // Lo que conecta con el equipo es de Cubeta (Oportunidades viene en los dos y no depende del plan)
  assert.deepEqual([PLANS.litro.salesTeam, PLANS.cubeta.salesTeam, PLANS.interno.salesTeam], [false, true, true])
  assert.deepEqual([PLANS.litro.reports, PLANS.cubeta.reports, PLANS.interno.reports], [false, true, true])
  assert.deepEqual([PLANS.litro.sellerGoals, PLANS.cubeta.sellerGoals, PLANS.interno.sellerGoals], [false, true, true])
  assert.equal(planOf('profesional').label, 'Litro', 'unknown plans fall back to Litro')
  assert.equal(planOf('galon').label, 'Litro', 'the old Galón plan no longer exists')
})

test('a manual paid plan drops to Litro only after the grace days', () => {
  const at = days => new Date(NOW - days * DAY).toISOString()
  assert.equal(effectivePlan({ plan: 'cubeta', paid_until: at(2) }, NOW), 'cubeta')
  assert.equal(effectivePlan({ plan: 'cubeta', paid_until: at(4) }, NOW), 'litro')
  assert.equal(effectivePlan({ plan: 'cubeta', paid_until: null }, NOW), 'cubeta', 'Stripe and no-expiry courtesies never lapse')
  assert.equal(effectivePlan({ plan: 'galon', paid_until: null }, NOW), 'litro', 'an unknown plan counts as Litro')
  assert.equal(effectivePlan({ plan: 'interno', paid_until: at(400) }, NOW), 'interno')
})

test('new stores get neither campaigns nor formulas', () => {
  assert.deepEqual(DEFAULT_MODULES, { whatsapp: false, campaigns: false, formulas: false })
  assert.equal(normalizeModules({ whatsapp: true }).formulas, false)
  const ipesa = { whatsapp: true, campaigns: true, formulas: true }
  assert.deepEqual(effectiveModules({ plan: 'interno', paid_until: null, modules: ipesa }, NOW), ipesa)
  // Campañas solo encima de WhatsApp
  assert.equal(effectiveModules({ plan: 'litro', paid_until: null, modules: ipesa }, NOW).campaigns, false)
})

test('Cubeta brings Campaigns once WhatsApp is connected', () => {
  // Con WhatsApp conectado, Cubeta trae Campañas aunque la base no las tenga encendidas
  assert.deepEqual(effectiveModules({ plan: 'cubeta', paid_until: null, modules: { whatsapp: true } }, NOW),
    { whatsapp: true, campaigns: true, formulas: false })
  // Sin WhatsApp no hay Campañas, ni con el interruptor encendido
  assert.equal(effectiveModules({ plan: 'cubeta', paid_until: null, modules: { whatsapp: false, campaigns: true } }, NOW).campaigns, false)
  // La prueba de 14 días es Cubeta: también las trae
  assert.equal(effectiveModules({ plan: 'cubeta', paid_until: new Date(NOW + 5 * 86400000).toISOString(), modules: { whatsapp: true } }, NOW).campaigns, true)
  // Al vencer la cortesía baja a Litro y se apagan con WhatsApp
  assert.equal(effectiveModules({ plan: 'cubeta', paid_until: new Date(NOW - 30 * 86400000).toISOString(), modules: { whatsapp: true } }, NOW).campaigns, false)
  assert.equal(PLANS.litro.campaigns, false)
})

test('WhatsApp needs the Cubeta plan and the advisor switch', () => {
  const on = { whatsapp: true, campaigns: true, formulas: true }
  assert.equal(effectiveModules({ plan: 'cubeta', paid_until: null, modules: on }, NOW).whatsapp, true)
  assert.equal(effectiveModules({ plan: 'litro', paid_until: null, modules: on }, NOW).whatsapp, false)
  assert.equal(effectiveModules({ plan: 'cubeta', paid_until: null, modules: { ...on, whatsapp: false } }, NOW).whatsapp, false)
})

test('only suspended or cancelled stores are read-only', () => {
  for (const status of ['active', 'pending', 'trial']) assert.equal(storeAccess({ status }), 'full')
  for (const status of ['suspended', 'cancelled']) assert.equal(storeAccess({ status }), 'readonly')
})

test('Stripe prices and subscriptions map to plans', () => {
  assert.equal(planFromLookupKey('cubeta_mensual'), 'cubeta')
  assert.equal(planFromLookupKey('cubeta_anual'), 'cubeta')
  // Los precios de Galón quedaron archivados: ya no son de ningún plan
  assert.equal(planFromLookupKey('galon_mensual'), null)
  assert.equal(planFromLookupKey('galon_anual'), null)
  assert.equal(planFromLookupKey('otro'), null)
  assert.equal(lookupKeyFor('cubeta', 'year'), 'cubeta_anual')
  assert.equal(lookupKeyFor('cubeta', 'month'), 'cubeta_mensual')
  const snap = subscriptionSnapshot({
    id: 'sub_1', status: 'active', customer: { id: 'cus_1' }, cancel_at_period_end: true,
    metadata: { store_id: 'abc' },
    items: { data: [{ current_period_end: 1_800_000_000, price: { lookup_key: 'cubeta_mensual' } }] },
  })
  assert.deepEqual(snap, {
    subscriptionId: 'sub_1', customerId: 'cus_1', status: 'active', plan: 'cubeta',
    periodEnd: new Date(1_800_000_000 * 1000).toISOString(), cancelAtPeriodEnd: true, storeId: 'abc',
  })
  // Cancelar desde el portal (API actual): cancel_at con la fecha de término
  const ending = subscriptionSnapshot({
    id: 'sub_2', status: 'active', customer: 'cus_2', cancel_at_period_end: false, cancel_at: 1_790_000_000,
    items: { data: [{ current_period_end: 1_790_000_000, price: { lookup_key: 'cubeta_anual' } }] },
  })
  assert.equal(ending.cancelAtPeriodEnd, true)
  assert.equal(ending.periodEnd, new Date(1_790_000_000 * 1000).toISOString())
  for (const s of ['active', 'trialing', 'past_due']) assert.equal(subscriptionGivesPlan(s), true)
  for (const s of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', null]) assert.equal(subscriptionGivesPlan(s), false)
  assert.equal(formatPlanPrice({ amount: 499, currency: 'mxn', interval: 'month' }), '$499')
})

test('the database limit error becomes a clear message', () => {
  assert.deepEqual(parsePlanLimitError({ code: 'P0001', message: 'PLAN_LIMIT:contacts:50' }), { kind: 'contacts', limit: 50 })
  assert.equal(parsePlanLimitError({ code: '23505', message: 'duplicate key' }), null)
  assert.match(planLimitMessage('contacts', 50), /50 contactos del plan Litro/)
  assert.match(planLimitMessage('contacts', 200), /Cambia a Cubeta/)
  assert.equal(remainingSlots(50, 48), 2)
  assert.equal(remainingSlots(50, 60), 0)
  assert.equal(remainingSlots(null, 999), null)
})

test('avisos push: en Litro solo el administrador principal; con plan de equipo, todos', () => {
  const { audienceUsers, mainAdminOf } = require('../lib/stores.ts')
  const members = [
    { user_id: 'a-old', role: 'admin' },
    { user_id: 'creator', role: 'admin' },
    { user_id: 'seller', role: 'employee' },
  ]
  const litro = { plan: 'litro', paid_until: null, created_by: 'creator' }
  assert.deepEqual(audienceUsers(litro, members, NOW), ['creator'])
  // Si quien abrió la tienda ya no es administrador activo, el más antiguo
  assert.deepEqual(audienceUsers({ ...litro, created_by: 'gone' }, members, NOW), ['a-old'])
  assert.deepEqual(audienceUsers(litro, [{ user_id: 'seller', role: 'employee' }], NOW), [])
  assert.deepEqual(audienceUsers({ plan: 'cubeta', paid_until: null, created_by: 'creator' }, members, NOW), ['a-old', 'creator', 'seller'])
  // Cortesía vencida cuenta como Litro: el equipo deja de recibir avisos
  const expired = { plan: 'cubeta', paid_until: new Date(NOW - 10 * DAY).toISOString(), created_by: 'creator' }
  assert.deepEqual(audienceUsers(expired, members, NOW), ['creator'])
  assert.equal(mainAdminOf(null, []), null)
})

test('the Desempeño report has one row per seller, the store total and the comparison', () => {
  const { performanceIndicators, performanceSheets } = require('../lib/exportSheets.ts')
  const { tableRows } = require('./read-workbook.cjs')
  const counts = (calls, sold) => ({ calls, effective: 1, quotes: 2, followups: 3, sales: 4, quoted: 100, sold })
  const goals = { calls: 30, effective: 15, quotes: 6, followups: 10, sales: 2 }
  const data = {
    period: 'week', from: '2026-11-02', end: '2026-11-04',
    totals: counts(12, 500), prev: counts(8, 200), goals, compliance: 0.5, prevCompliance: 0.256,
    prevFrom: '2026-10-26', prevEnd: '2026-10-28',
    people: [{ name: 'Ana', counts: counts(10, 300), goals, compliance: 0.64 }],
    series: { axis: [], sold: [], prevSold: [], activity: [] }, byZone: [], bySegment: [],
  }
  const sheet = performanceSheets(data, { quoted: [], sold: [] }, { store: {} }).find(s => s.name === 'Por vendedor')
  const rows = tableRows(sheet)
  assert.equal(rows.length, 1)
  assert.equal(rows[0]['Vendedor'], 'Ana')
  assert.equal(rows[0]['Llamadas'], 10)
  assert.equal(rows[0]['Vendido'], 300)
  assert.equal(rows[0]['Meta cumplida'], 0.64)
  // El total es el de la tienda, no la suma de quienes siguen en el equipo
  const total = sheet.rows[3].cells
  assert.equal(total[0].v, 'Total de la tienda')
  assert.equal(total[sheet.table.headers.indexOf('Vendido')].v, 500)
  const all = performanceIndicators(data)
  assert.deepEqual(all[0], { label: 'Meta cumplida', kind: 'percent', now: 0.5, prev: 0.256, goal: 1 })
  assert.deepEqual(all[1], { label: 'Llamadas', kind: 'int', now: 12, prev: 8, goal: 30 })
})

test('WhatsApp pendiente: «Por activar» si el plan lo incluye; si no, no hay etiqueta', () => {
  assert.equal(whatsappPendingTag({ planIncludesWhatsApp: true }), 'Por activar')
  assert.equal(whatsappPendingTag({ planIncludesWhatsApp: false }), null)
})

test('anual: 2 meses gratis y lo que equivale al mes', () => {
  const m = { amount: 899, currency: 'mxn', interval: 'month' }
  const a = { amount: 8990, currency: 'mxn', interval: 'year' }
  assert.equal(monthsSaved(m, a), 2)
  assert.equal(monthsSaved({ ...m, amount: 1799 }, { ...a, amount: 17990 }), 2)
  assert.equal(monthsSaved(m, undefined), 0)
  assert.deepEqual(monthlyEquivalent(a), { amount: 749, currency: 'mxn', interval: 'month' })
})

test('prueba de Cubeta: 14 días y después Litro, sin cobro', () => {
  const t = newStoreTrial(NOW)
  assert.equal(TRIAL_DAYS, 14)
  assert.equal(t.plan, 'cubeta')
  assert.equal(Date.parse(t.trial_ends_at) - NOW, 14 * DAY)
  const store = { ...t, stripe_subscription_id: null }
  // Durante la prueba es Cubeta; al llegar trial_ends_at, Litro (los días de gracia ya están descontados)
  assert.equal(effectivePlan(store, NOW + 13 * DAY), 'cubeta')
  assert.equal(effectivePlan(store, NOW + 14 * DAY - 1000), 'cubeta')
  assert.equal(effectivePlan(store, NOW + 14 * DAY), 'litro')
  assert.equal(activeTrialEnd(store, NOW + DAY), t.trial_ends_at)
  assert.equal(activeTrialEnd(store, NOW + 15 * DAY), null)
  // Si ya paga con Stripe, no hay prueba que mostrar
  assert.equal(activeTrialEnd({ ...store, stripe_subscription_id: 'sub_1' }, NOW + DAY), null)
  // Una tienda que nunca tuvo prueba
  assert.equal(activeTrialEnd({ plan: 'litro', paid_until: null, trial_ends_at: null }, NOW), null)
})
