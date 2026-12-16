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
  assert.deepEqual(after.locked, ['correo', 'conversaciones', 'campanas', 'plantillas', 'reportes'])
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

const contacts = [
  { id: 'c1', owner_id: 'admin', commercial_status: 'cotizacion', last_activity_at: '2026-12-10T10:00:00Z', next_action_at: '2026-12-20' },
  { id: 'c2', owner_id: 'vendedor', commercial_status: 'cotizacion', last_activity_at: '2026-12-11T10:00:00Z', next_action_at: '2026-12-20' },
]
function opportunities(ctx) {
  return loadIsolated('app/api/data/commercial/opportunities/route.ts', {
    mocks: {
      'next/server': { NextResponse },
      '@/lib/storeActivity': { storeDays: () => ({ today: '2026-12-17' }) },
      '@/lib/supabase-server': {
        requireStore: async () => ctx, getUserNameMap: async () => new Map([['admin', 'Ana'], ['vendedor', 'Luis']]),
        getTestUserIds: async () => new Set(), getServerSupabase: () => ({ from: () => ({}) }),
      },
      '@/lib/validation': { serverError: (_w, e) => { throw e } },
      // Cada quien trae lo suyo, o todo si no se pide un vendedor
      '@/lib/paged': { byList: (ids, query) => query(ids), fetchPaged: async () => contacts.filter(c => asked.includes(c.id)) },
      '@/lib/commercialServer': { COMMERCIAL_COLUMNS: '*', hasSalesTeam },
      '@/lib/openQuoteServer': {
        openQuoteContactIds: async (_c, uid) => (asked = contacts.filter(c => !uid || c.owner_id === uid).map(c => c.id)),
        openQuotesOf: async () => new Map(),
      },
      '@/lib/commercial': require('../lib/commercial.ts'),
    },
    globals,
  }).GET
}
let asked = []
const idsOf = async (ctx, path) => {
  const { body } = await opportunities({ storeId: 's', uid: 'admin', isAdmin: true, ...ctx })(request(path))
  return { ids: Array.from(body.opportunities, o => o.id).sort(), team: body.team }
}

test('Oportunidades en Litro: el administrador ve todas las de la tienda, sin vista de equipo', async () => {
  assert.deepEqual(await idsOf({ plan: 'litro' }, ''), { ids: ['c1', 'c2'], team: false })
  assert.deepEqual(await idsOf({ plan: 'litro' }, '?scope=team'), { ids: ['c1', 'c2'], team: false })
})
test('Oportunidades en Cubeta sigue igual: las suyas o las del equipo', async () => {
  assert.deepEqual(await idsOf({ plan: 'cubeta' }, ''), { ids: ['c1'], team: false })
  assert.deepEqual(await idsOf({ plan: 'cubeta' }, '?scope=team'), { ids: ['c1', 'c2'], team: true })
  assert.deepEqual(await idsOf({ plan: 'cubeta', isAdmin: false, uid: 'vendedor' }, '?scope=team'), { ids: ['c2'], team: false })
})

// ─── Inicio ──────────────────────────────────────────────────────────────────

async function dashboard(plan, whatsapp) {
  const now = Date.now()
  const asked = []
  const query = table => { asked.push(table); const q = { count: 7, data: [] }; for (const m of ['select', 'eq', 'gt', 'gte', 'lt', 'is', 'in']) q[m] = () => q; return q }
  const activity = (id, user_id) => ({ id, contact_id: null, contact_name: 'Cliente', user_id, kind: 'llamada', result: null, note: null, quote_amount: null, sale_amount: null, is_followup: false, created_at: new Date(now - DAY).toISOString() })
  const route = loadIsolated('app/api/data/dashboard/route.ts', {
    mocks: {
      'next/server': { NextResponse },
      '@/lib/dashboardWhatsApp': { getDashboardWhatsAppUsage: async () => ({ used: 3, limit: 250 }) },
      '@/lib/serverTiming': { withServerTiming: fn => fn },
      '@/lib/supabase-server': {
        requireStore: async () => ({ storeId: 's', uid: 'admin', isAdmin: true, plan, modules: { whatsapp } }),
        getUserNameMap: async () => new Map([['admin', 'Ana'], ['vendedor', 'Luis']]),
        getServerSupabase: () => ({ from: query, rpc: async name => ({ data: name === 'contact_facets' ? { total: 2, segment: {} } : { count: 0, overdue: 0, fresh: 0, top: [], upcoming: [] } }) }),
      },
      '@/lib/validation': { serverError: (_w, e) => { throw e } },
      '@/lib/storeActivity': {
        storeDays: () => ({ today: '2026-12-17', startOf: d => `${d}T06:00:00.000Z`, monthStart: () => '2026-12-01T06:00:00.000Z' }),
        teamActivities: async () => [activity('a1', 'admin'), activity('a2', 'vendedor')],
      },
      '@/lib/commercialServer': { activityClient: a => a.contact_name, liveContactIds: () => [], hasSalesTeam },
      '@/lib/todayList': require('../lib/todayList.ts'),
      '@/lib/commercial': require('../lib/commercial.ts'),
      '@/lib/scoreboard': require('../lib/scoreboard.ts'),
    },
    globals,
  })
  const { body } = await route.GET(request('/data/dashboard'))
  return { body, asked }
}

test('Inicio en Litro: sin actividades por persona y sin contar los chats guardados', async () => {
  const { body, asked } = await dashboard('litro', false)
  assert.equal(body.byOwner.length, 0)
  assert.equal(body.whatsapp, null)
  assert.ok(!asked.some(t => t.startsWith('whatsapp')), 'no consulta WhatsApp')
  assert.equal(body.metrics.totalContacts, 2)
  assert.equal(body.activity.length, 2, 'la actividad de la tienda se conserva')
})
test('Inicio en Cubeta sigue igual', async () => {
  const { body } = await dashboard('cubeta', true)
  assert.deepEqual(Array.from(body.byOwner, o => o.name).sort(), ['Ana', 'Luis'])
  assert.equal(body.whatsapp.unreadConversations, 7)
  assert.equal(body.whatsapp.people24h, 3)
})
