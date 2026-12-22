const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { changelogFor, CHANGELOG } = require('../lib/changelog.ts')
const { planOf } = require('../lib/planCatalog.ts')
const { effectivePlan, effectiveModules, newStoreTrial } = require('../lib/stores.ts')
const { mailAccess } = require('../lib/mailAccess.ts')
const { menuFor, menuPages } = require('../lib/menu.ts')
const { viewerOf, settingsTabOpen } = require('../lib/screenAccess.ts')
const { planLocks } = require('../lib/upgrade.ts')

// Qué queda a la vista cuando la prueba de Cubeta termina y la tienda baja a Litro.

const DAY = 86_400_000
const NextResponse = { json: (body, init) => ({ status: init?.status ?? 200, body }) }
const globals = { Date, Math, Number, String, Array, Object, Error, JSON, Promise, Map, Set, URLSearchParams, Response }
const request = (path = '') => ({ nextUrl: new URL(`https://tienda.test/api${path}`) })
const hasSalesTeam = ctx => planOf(ctx.plan).salesTeam

// ─── Menú el día que termina la prueba ───────────────────────────────────────

test('al terminar los 14 días, la tienda con todo encendido conserva sus secciones, con candado las de Cubeta', () => {
  const start = Date.now()
  const store = { ...newStoreTrial(start), modules: { whatsapp: true, campaigns: true, formulas: false }, mail_pilot: true }
  const ends = Date.parse(store.trial_ends_at)
  const menuAt = now => {
    const plan = effectivePlan(store, now)
    const modules = effectiveModules(store, now)
    const mail = mailAccess({ plan, mail_pilot: store.mail_pilot })
    const view = { plan, modules, mail, reports: planOf(plan).reports, salesTeam: planOf(plan).salesTeam, planIncludesWhatsApp: planOf(plan).whatsapp, locks: planLocks({ plan, mail_pilot: store.mail_pilot }) }
    const pages = menuPages(menuFor({ isAdmin: true, modules, reports: view.reports, mail: !!mail?.section, locks: view.locks }))
    return { ...view, pages: pages.map(p => p.id), locked: pages.filter(p => p.locked).map(p => p.id) }
  }
  const during = menuAt(ends - 60_000)
  assert.equal(during.plan, 'cubeta')
  assert.deepEqual(during.locked, [], 'en la prueba nada lleva candado')

  const after = menuAt(ends)
  assert.equal(after.plan, 'litro')
  assert.equal(ends - start, 14 * DAY)
  assert.deepEqual({ ...after.modules }, { whatsapp: false, campaigns: false, formulas: false })
  // Las mismas secciones que en la prueba; las de Cubeta, con candado
  assert.deepEqual(after.pages, during.pages)
  assert.deepEqual(after.locked, ['conversaciones', 'correo', 'campanas', 'plantillas', 'reportes'])
  assert.equal(settingsTabOpen('plan', viewerOf({ isAdmin: true, store: after })), true)
})

// ─── Novedades ───────────────────────────────────────────────────────────────

test('Novedades en Litro no cuenta lo de Reportes, equipo ni WhatsApp; en Cubeta sí', () => {
  const litro = changelogFor({ whatsapp: false, campaigns: false, formulas: false, mail: false, cubeta: false })
  const cubeta = changelogFor({ whatsapp: true, campaigns: true, formulas: false, mail: true, cubeta: true })
  const exclusive = CHANGELOG.filter(e => e.module).map(e => e.version)
  assert.ok(exclusive.includes('1.79.0') && exclusive.includes('1.91.1'))
  for (const v of exclusive) assert.ok(!litro.some(e => e.version === v), `${v} no es de Litro`)
  for (const v of ['1.79.0', '1.91.1', '1.97.1']) assert.ok(cubeta.some(e => e.version === v), `${v} sí es de Cubeta`)
  const read = litro.flatMap(e => e.items).join('\n')
  assert.doesNotMatch(read, /Mi avance|Equipo hoy|meta de cada vendedor|Metas diarias por vendedor|Invita a tu equipo/)
})

// ─── Oportunidades ───────────────────────────────────────────────────────────

async function opportunities(ctx) {
  let asked
  const { GET } = loadIsolated('app/api/data/commercial/opportunities/route.ts', {
    mocks: {
      'next/server': { NextResponse },
      '@/lib/storeActivity': { storeDays: () => ({ today: '2026-12-17' }) },
      '@/lib/storeContext': { requireStore: async () => ({ storeId: 's', uid: 'admin', isAdmin: true, ...ctx }) },
      '@/lib/validation': { serverError: (_w, e) => { throw e } },
      '@/lib/commercialServer': { hasSalesTeam, hasReports: c => planOf(c.plan).reports },
      '@/lib/opportunitiesServer': { loadOpportunities: async (_c, o) => { asked = o; return [] } },
      '@/lib/opportunities': require('../lib/opportunities.ts'),
    },
    globals,
  })
  const { body } = await GET(request('?period=year'))
  return { owner: asked.owner, period: asked.period, team: body.team, salesTeam: body.salesTeam, reports: body.reports }
}

test('Oportunidades en Litro: el administrador ve todas las de la tienda, sin vista de equipo ni Excel', async () => {
  assert.deepEqual(await opportunities({ plan: 'litro' }), { owner: null, period: 'year', team: false, salesTeam: false, reports: false })
})
test('Oportunidades en Cubeta: el administrador, las del equipo; cada vendedor, solo las suyas', async () => {
  assert.deepEqual(await opportunities({ plan: 'cubeta' }), { owner: null, period: 'year', team: true, salesTeam: true, reports: true })
  assert.deepEqual(await opportunities({ plan: 'cubeta', isAdmin: false, uid: 'vendedor' }), { owner: 'vendedor', period: 'year', team: false, salesTeam: true, reports: true })
})

// ─── Inicio ──────────────────────────────────────────────────────────────────

const month = (user, calls) => ({ month: '2026-12', user, sold: 0, sales: 0, quoted: 0, quotes: 0, calls, effectiveCalls: 0, effective: 0 })
async function dashboard({ plan = 'cubeta', whatsapp = true, isAdmin = true } = {}) {
  const asked = [], scopes = []
  const query = table => {
    asked.push(table)
    const q = { count: 7, data: table === 'whatsapp_threads' ? [{ phone: '2221110001', contact_id: 'c1', profile_name: null, last_body: '📷 Imagen · hola\notra línea', last_direction: 'inbound', last_inbound_at: '2026-12-17T15:00:00Z', last_at: '2026-12-17T15:00:00Z' }] : [] }
    for (const m of ['select', 'eq', 'gt', 'gte', 'order', 'limit']) q[m] = () => q
    return q
  }
  const member = (user_id, display_name, role = 'employee', status = 'active') => ({ user_id, display_name, role, status })
  const route = loadIsolated('app/api/data/dashboard/route.ts', {
    mocks: {
      'next/server': { NextResponse },
      '@/lib/serverTiming': { withServerTiming: fn => fn },
      '@/lib/storeContext': {
        requireStore: async () => ({ storeId: 's', uid: isAdmin ? 'admin' : 'luis', isAdmin, plan, modules: { whatsapp } }),
        getStoreMembers: async () => [member('admin', 'Ana', 'admin'), member('luis', 'Luis'), member('beto', 'Beto', 'employee', 'inactive'), member('prueba', 'Prueba'), member('otro', 'Otro admin', 'admin')],
        getTestUserIds: async () => new Set(['prueba']),
        getDb: () => ({ from: query, rpc: async name => ({ data: name === 'contact_facets' ? { total: 5, segment: { Hogar: 1, Pintor: 3 } } : { count: 1, overdue: 1, fresh: 2, top: [{ id: 'c1', name: 'Juan', company: 'Pinturas Juan', next_action: null, next_action_at: '2026-12-16' }] } }) }),
      },
      '@/lib/validation': { serverError: (_w, e) => { throw e } },
      '@/lib/storeActivity': {
        storeDays: () => ({ today: '2026-12-17', timeZone: 'America/Mexico_City', days: (from, to) => ({ from, to }), monthStart: () => '2026-12-01T06:00:00.000Z' }),
        monthlyActivity: async (_ctx, o) => { scopes.push([o.scope, o.range.from, o.range.to]); return [month('admin', 2), month('beto', 3)] },
      },
      '@/lib/whatsappInbox': { contactsForPhones: async () => new Map([['2221110001', { name: 'Marisol' }]]) },
      '@/lib/commercialServer': { hasSalesTeam },
    },
    real: ['@/lib/todayList', '@/lib/commercial', '@/lib/monthlyNumbers', '@/lib/messagePrefix'],
    globals,
  })
  const { body } = await route.GET()
  return { body: structuredClone(body), asked, scopes }
}

test('Inicio en Litro: sin elegir vendedor y sin contar los chats guardados', async () => {
  const { body, asked } = await dashboard({ plan: 'litro', whatsapp: false })
  assert.deepEqual(body.sellers, [])
  assert.equal(body.chats, null)
  assert.ok(!asked.some(t => t.startsWith('whatsapp')), 'no consulta WhatsApp')
  assert.equal(body.numbers.rows.length, 2, 'los números de la tienda se conservan')
})
test('Inicio en Cubeta: el administrador ve a toda la tienda y puede elegir a quien vende', async () => {
  const { body, scopes } = await dashboard()
  // Vendedores activos y quien tenga algo registrado, aunque ya no esté; sin cuentas de prueba
  assert.deepEqual(body.sellers.map(s => s.name), ['Ana', 'Beto', 'Luis'])
  // Doce meses y uno más para comparar; aparte, los mismos días del mes pasado
  assert.deepEqual(scopes, [['store', '2025-12-01', '2026-12-17'], ['store', '2026-11-01', '2026-11-17']])
  assert.equal(body.numbers.months.length, 13)
  assert.deepEqual(body.base, { total: 5, newThisMonth: 7, segments: [{ name: 'Pintor', count: 3 }, { name: 'Hogar', count: 1 }] })
  assert.deepEqual(body.calls, { count: 1, overdue: 1, fresh: 2, next: [{ id: 'c1', name: 'Pinturas Juan', action: null, when: 'late' }] })
  assert.deepEqual(body.chats, { unread: 7, latest: [{ phone: '2221110001', name: 'Marisol', text: 'Imagen · hola', at: '2026-12-17T15:00:00Z' }] })
})
test('Inicio del vendedor: solo sus números, sin elegir a nadie más', async () => {
  const { body, scopes } = await dashboard({ isAdmin: false })
  assert.ok(scopes.every(([scope]) => scope === 'mine'))
  assert.deepEqual(body.sellers, [])
})
