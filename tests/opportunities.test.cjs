// Oportunidades: quién va en cada etapa, sus vistas, sus filtros y sus números.
const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const O = require('../lib/opportunities.ts')
const { lostQuoteOf } = require('../lib/openQuote.ts')
const { storeDays } = require('../lib/storeActivity.ts')

const NOW = new Date('2026-12-21T18:00:00Z')   // 12:00 en la Ciudad de México

// ─── Una base mínima en memoria: solo los filtros que usa el módulo ─────────
function fakeDb(tables) {
  const values = s => s.replace(/^\(|\)$/g, '').split(',')
  const cmp = {
    eq: (a, b) => String(a) === String(b), gt: (a, b) => a !== null && Number(a) > Number(b),
    in: (a, b) => b.map(String).includes(String(a)), is: (a, b) => (b === null || b === 'null') && (a ?? null) === null,
  }
  const clause = c => { const [col, ...rest] = c.split('.'); const neg = rest[0] === 'not'; const [op, val] = neg ? rest.slice(1) : rest; return r => cmp[op](r[col], val) !== neg }
  return {
    from: table => {
      let rows = tables[table].map(r => ({ ...r }))
      const q = {
        select: () => q,
        eq: (c, v) => (rows = rows.filter(r => cmp.eq(r[c], v)), q),
        in: (c, v) => (rows = rows.filter(r => cmp.in(r[c], v)), q),
        not: (c, op, v) => (rows = rows.filter(r => !cmp[op](r[c], op === 'in' ? values(v) : v)), q),
        or: s => { const any = s.split(',').map(clause); rows = rows.filter(r => any.some(f => f(r))); return q },
        gte: (c, v) => (rows = rows.filter(r => Date.parse(r[c]) >= Date.parse(v)), q),
        lt: (c, v) => (rows = rows.filter(r => Date.parse(r[c]) < Date.parse(v)), q),
        order: () => q,
        range: async (from, to) => ({ data: rows.slice(from, to + 1), error: null }),
      }
      return q
    },
  }
}

const contact = (id, commercial_status, x = {}) => ({
  store_id: 's', id, name: `Cliente ${id}`, company: null, phone: '2220000000', segment: 'Hogar', zone: 'Puebla', owner_id: 'ana',
  commercial_status, next_action: 'Dar seguimiento', next_action_at: '2026-12-23', last_activity_at: '2026-12-20T18:00:00+00:00', ...x,
})
let n = 0
const activity = (contact_id, result, created_at, x = {}) => ({
  store_id: 's', id: `a${++n}`, contact_id, contact_name: null, user_id: 'ana', kind: 'llamada', result, note: null, quote_amount: null, sale_amount: null, created_at, ...x,
})

async function load({ contacts, activities, quotes = [], owner = null, uid = 'jefe', period = 'month', tests = [] }) {
  const db = fakeDb({ contacts, commercial_activities: activities, quotes })
  const storeContext = {
    getDb: () => db, getTestUserIds: async () => new Set(tests),
    getUserNameMap: async () => new Map([['ana', 'Ana'], ['luis', 'Luis'], ['prueba', 'Prueba']]),
  }
  const own = ['./paged', './commercial', './openQuote', './reports', './opportunities']
  const shared = Object.fromEntries(own.map(m => [m, require(`../lib/${m.slice(2)}.ts`)]))
  const commercialServer = { liveContactIds: rows => [...new Set(rows.map(r => r.contact_id).filter(Boolean))] }
  const openQuoteServer = loadIsolated('lib/openQuoteServer.ts', { mocks: { ...shared, './storeContext': storeContext, './commercialServer': commercialServer }, globals: { Map, Set, Promise, Array } })
  const { loadOpportunities } = loadIsolated('lib/opportunitiesServer.ts', {
    mocks: { ...shared, './storeContext': storeContext, './commercialServer': commercialServer, './openQuoteServer': openQuoteServer },
    globals: { Map, Set, Promise, Array, Number, Date },
  })
  const days = storeDays({ store: { timezone: 'America/Mexico_City' } }, NOW)
  return JSON.parse(JSON.stringify(await loadOpportunities({ storeId: 's', uid }, { owner, days, period })))
}
const brief = list => list.map(o => `${o.stage}:${o.name.replace('Cliente ', '')}`)

test('cada cliente va en su etapa', async () => {
  const contacts = [
    contact('hablado', 'contactado'), contact('viejo', 'interes'), contact('nuevo', 'nuevo'),
    contact('cotizado', 'cotizacion'), contact('recompra', 'cliente'), contact('compro', 'cliente'),
    contact('perdido', 'no_interesado'), contact('frio', 'no_interesado'), contact('regreso', 'contactado'),
  ]
  const activities = [
    activity('cotizado', 'cotizacion', '2026-12-10T18:00:00+00:00', { quote_amount: '24800.00', note: 'Cotización #1041' }),
    // Compró y después pidió otra: sigue abierta la segunda y la venta cuenta como ganada
    activity('recompra', 'venta', '2026-12-02T18:00:00+00:00', { sale_amount: 5000 }),
    activity('recompra', 'cotizacion', '2026-12-05T18:00:00+00:00', { quote_amount: 900 }),
    activity('compro', 'cotizacion', '2026-12-03T18:00:00+00:00', { quote_amount: 700 }),
    activity('compro', 'venta', '2026-12-18T18:00:00+00:00', { sale_amount: 650, user_id: 'luis', note: 'Cotización #1042 aceptada' }),
    activity('perdido', 'cotizacion', '2026-11-28T18:00:00+00:00', { quote_amount: 6300, note: 'Cotización #1043' }),
    activity('perdido', 'no_interesado', '2026-12-14T18:00:00+00:00', { note: 'Compró en otro lado' }),
    // Nunca se le cotizó: no es una oportunidad perdida
    activity('frio', 'no_interesado', '2026-12-14T18:00:00+00:00'),
    // Dijo que no, pero se le volvió a buscar y contestó: su cotización vuelve a estar abierta, no va también en Contactados
    activity('regreso', 'cotizacion', '2026-10-01T18:00:00+00:00', { quote_amount: 100 }),
    activity('regreso', 'no_interesado', '2026-10-05T18:00:00+00:00'),
  ]
  const list = await load({ contacts, activities })
  assert.deepEqual(brief(list), [
    'contactado:hablado', 'contactado:viejo', 'cotizacion:cotizado', 'cotizacion:recompra', 'cotizacion:regreso',
    'ganada:compro', 'ganada:recompra', 'perdida:perdido',
  ])
  const at = (stage, name) => list.find(o => o.stage === stage && o.name === `Cliente ${name}`)
  assert.deepEqual([at('cotizacion', 'cotizado').amount, at('cotizacion', 'cotizado').folio, at('cotizacion', 'cotizado').quoted_on], [24800, 1041, '2026-12-10'])
  // La venta es de quien la registró; lo que se anota solo no sale como nota
  assert.deepEqual([at('ganada', 'compro').owner_name, at('ganada', 'compro').folio, at('ganada', 'compro').note, at('ganada', 'compro').closed_on], ['Luis', 1042, null, '2026-12-18'])
  assert.deepEqual([at('perdida', 'perdido').amount, at('perdida', 'perdido').folio, at('perdida', 'perdido').note, at('perdida', 'perdido').closed_on], [6300, 1043, 'Compró en otro lado', '2026-12-14'])
  assert.equal(new Set(list.map(o => o.key)).size, list.length, 'ninguna llave se repite')
})

test('se perdió la cotización, no el cliente: sigue en Contactados y sale en Perdidas', async () => {
  const contacts = [contact('teo', 'contactado'), contact('fiel', 'cliente'), contact('otra', 'cotizacion'), contact('compro', 'cliente')]
  const lost = (id, at, x) => activity(id, 'cotizacion_perdida', at, x)
  const activities = [
    activity('teo', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 10739.74, note: 'Cotización #14' }), lost('teo', '2026-12-03T18:00:00+00:00', { note: 'Se le hizo caro' }),
    activity('fiel', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 80 }), lost('fiel', '2026-12-03T18:00:00+00:00'),
    // Se le volvió a cotizar: la nueva está abierta y la anterior ya no sale en Perdidas
    activity('otra', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 900 }), lost('otra', '2026-12-03T18:00:00+00:00'),
    activity('otra', 'cotizacion', '2026-12-05T18:00:00+00:00', { quote_amount: 300 }),
    // Y si al final compró, es ganada
    activity('compro', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 900 }), lost('compro', '2026-12-03T18:00:00+00:00'),
    activity('compro', 'cotizacion', '2026-12-05T18:00:00+00:00', { quote_amount: 300 }), activity('compro', 'venta', '2026-12-06T18:00:00+00:00', { sale_amount: 300 }),
  ]
  const list = await load({ contacts, activities })
  assert.deepEqual(brief(list).sort(), ['contactado:teo', 'cotizacion:otra', 'ganada:compro', 'perdida:fiel', 'perdida:teo'])
  const teo = list.find(o => o.stage === 'perdida' && o.name === 'Cliente teo')
  assert.deepEqual([teo.amount, teo.folio, teo.note, teo.closed_on], [10739.74, 14, 'Se le hizo caro', '2026-12-03'])
  assert.equal(list.find(o => o.stage === 'cotizacion').amount, 300)
  assert.equal(new Set(list.map(o => o.key)).size, list.length, 'ninguna llave se repite')
})

test('una cotización rechazada no es el monto de la oportunidad si le queda otra', async () => {
  const small = activity('teo', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 2100.18 })
  const big = activity('teo', 'cotizacion', '2026-12-05T18:00:00+00:00', { quote_amount: 10739.74 })
  const quotes = [{ store_id: 's', id: 'q1', contact_id: 'teo', activity_id: big.id, status: 'rejected' }, { store_id: 's', id: 'q2', contact_id: 'teo', activity_id: small.id, status: 'sent' }]
  const [o] = await load({ contacts: [contact('teo', 'cotizacion')], activities: [small, big], quotes })
  assert.deepEqual([o.stage, o.amount], ['cotizacion', 2100.18])
})

test('dijo que no, su cotización quedó rechazada y volvió: va en Contactados y ella en Perdidas', async () => {
  const quoted = activity('teo', 'cotizacion', '2026-12-01T18:00:00+00:00', { quote_amount: 900, note: 'Cotización #7' })
  const activities = [quoted, activity('teo', 'no_interesado', '2026-12-03T18:00:00+00:00'), activity('teo', 'contactado', '2026-12-10T18:00:00+00:00')]
  const quote = { store_id: 's', id: 'q1', contact_id: 'teo', activity_id: quoted.id, status: 'rejected', reopened_at: null }
  const back = await load({ contacts: [contact('teo', 'contactado')], activities, quotes: [quote] })
  assert.deepEqual(brief(back), ['contactado:teo', 'perdida:teo'])
  assert.deepEqual([back[1].folio, back[1].closed_on], [7, '2026-12-03'])
  // La reabrieron: vuelve a ser una oportunidad y deja de estar perdida
  const again = { ...quote, status: 'sent', reopened_at: '2026-12-12T18:00:00+00:00' }
  assert.deepEqual(brief(await load({ contacts: [contact('teo', 'cotizacion')], activities, quotes: [again] })), ['cotizacion:teo'])
})

test('el periodo es el de la tienda y solo cambia ganadas y perdidas', async () => {
  const contacts = [contact('hablado', 'contactado'), contact('a', 'cliente'), contact('b', 'cliente'), contact('p', 'no_interesado')]
  const activities = [
    // 1 dic a las 05:30 UTC todavía es 30 de noviembre en México
    activity('a', 'venta', '2026-12-01T05:30:00+00:00', { sale_amount: 10 }),
    activity('b', 'venta', '2026-12-01T06:30:00+00:00', { sale_amount: 20 }),
    // Se perdió en noviembre; en diciembre solo volvió a decir que no
    activity('p', 'cotizacion', '2026-11-01T18:00:00+00:00', { quote_amount: 30 }),
    activity('p', 'no_interesado', '2026-11-05T18:00:00+00:00'),
    activity('p', 'no_interesado', '2026-12-05T18:00:00+00:00'),
  ]
  assert.deepEqual(brief(await load({ contacts, activities })), ['contactado:hablado', 'ganada:b'])
  assert.deepEqual(brief(await load({ contacts, activities, period: 'last_month' })), ['contactado:hablado', 'ganada:a', 'perdida:p'])
  assert.deepEqual(brief(await load({ contacts, activities, period: 'year' })), ['contactado:hablado', 'ganada:b', 'ganada:a', 'perdida:p'])
})

test('un vendedor ve lo suyo; el equipo no cuenta las cuentas de prueba; una venta de un cliente borrado se conserva', async () => {
  const contacts = [
    contact('ana1', 'contactado'), contact('luis1', 'contactado', { owner_id: 'luis' }), contact('libre', 'contactado', { owner_id: null }),
    contact('prueba1', 'cotizacion', { owner_id: 'prueba' }), contact('luis2', 'cliente', { owner_id: 'luis' }),
  ]
  const activities = [
    activity('luis2', 'venta', '2026-12-10T18:00:00+00:00', { sale_amount: 40 }),
    activity(null, 'venta', '2026-12-09T18:00:00+00:00', { sale_amount: 50, user_id: 'luis', contact_name: 'Cliente ido' }),
  ]
  assert.deepEqual(brief(await load({ contacts, activities, owner: 'ana', uid: 'ana' })), ['contactado:ana1', 'ganada:luis2'])
  const team = await load({ contacts, activities, tests: ['prueba'] })
  assert.deepEqual(brief(team), ['contactado:ana1', 'contactado:libre', 'contactado:luis1', 'ganada:luis2', 'ganada:ido'])
  assert.deepEqual([team[4].id, team[4].name], [null, 'Cliente ido'])
  assert.ok(brief(await load({ contacts, activities, tests: ['prueba'], uid: 'prueba' })).includes('cotizacion:prueba1'), 'quien usa la cuenta de prueba ve lo suyo')
})

test('cuándo se perdió una cotización', () => {
  const quote = (at, amount = 10) => ({ result: 'cotizacion', quote_amount: amount, sale_amount: null, created_at: at })
  const sale = at => ({ result: 'venta', quote_amount: null, sale_amount: 5, created_at: at })
  assert.equal(lostQuoteOf([], [{ created_at: '2' }]), null)
  assert.equal(lostQuoteOf([quote('1'), sale('2')], [{ created_at: '3' }]), null, 'ya había comprado')
  assert.equal(lostQuoteOf([quote('1')], [{ created_at: '4' }, { created_at: '2' }]).lostAt, '2')
  assert.equal(lostQuoteOf([quote('1'), quote('3')], [{ created_at: '2' }, { created_at: '4' }]).lostAt, '4', 'cuenta la última cotización')
})

// ─── Vistas, filtros, orden y números ───────────────────────────────────────
const opp = (stage, x = {}) => ({
  key: Math.random().toString(), stage, id: 'c', name: 'Juan', company: null, phone: null, segment: null, zone: null, owner_id: 'ana', owner_name: 'Ana',
  amount: null, folio: null, note: null, next_action: null, next_action_at: '2026-12-22', days_idle: 1, quoted_on: null, closed_on: null, ...x,
})
const LIST = [
  opp('contactado'), opp('contactado', { owner_id: null }),
  opp('cotizacion', { amount: 100.1, days_idle: 8, zone: 'Atlixco' }), opp('cotizacion', { amount: 200.2, days_idle: 7, owner_id: 'luis', segment: 'Pintor' }),
  opp('ganada', { amount: 50 }), opp('perdida', { amount: 7 }),
]

test('las pestañas cuentan lo abierto o lo de su etapa', () => {
  const views = O.oppViews({ team: true, salesTeam: true }).map(v => v.key)
  assert.deepEqual(views, ['todas', 'mias', 'sin_contacto', 'ganadas', 'perdidas'])
  assert.deepEqual(views.map(v => O.viewTotal(LIST, v, 'ana')), [2, 1, 1, 1, 1])
  assert.deepEqual(views.map(v => O.inView(LIST, v, 'ana').length), [6, 4, 1, 1, 1])
  // Sin equipo que ver, una sola lista: la suya, o la de la tienda si trabaja una sola persona
  assert.deepEqual(O.oppViews({ team: false, salesTeam: true }).map(v => v.label).slice(0, 2), ['Mías', 'Más de 7 días sin contacto'])
  assert.equal(O.oppViews({ team: false, salesTeam: false })[0].label, 'Abiertas')
})

test('los filtros se juntan y la búsqueda no distingue acentos', () => {
  const by = f => O.filterOpportunities([
    opp('cotizacion', { name: 'José Pérez', folio: 1046, phone: '2221234567', zone: 'Atlixco' }), opp('cotizacion', { name: 'Ana', company: 'Hotel Miravalle', owner_id: null, segment: 'Hotel' }),
  ], { ...O.NO_FILTERS, ...f }).map(o => o.name)
  assert.deepEqual(by({}), ['José Pérez', 'Ana'])
  assert.deepEqual(by({ q: 'jose PEREZ' }), ['José Pérez'])
  assert.deepEqual(by({ q: '#1046' }), ['José Pérez'])
  assert.deepEqual(by({ q: '222 123' }), ['José Pérez'])
  assert.deepEqual(by({ q: 'mirav' }), ['Ana'])
  assert.deepEqual(by({ owner: ['none'] }), ['Ana'])
  assert.deepEqual(by({ zone: ['Atlixco', 'Puebla'], owner: ['ana'] }), ['José Pérez'])
  assert.deepEqual(by({ zone: ['Atlixco'], segment: ['Hotel'] }), [])
})

test('lo que urge va primero', () => {
  const order = list => O.sortStage(list).map(o => o.name)
  assert.deepEqual(order([
    opp('cotizacion', { name: '3 días', days_idle: 3 }), opp('cotizacion', { name: '9 días', days_idle: 9 }), opp('cotizacion', { name: 'sin seguimiento', days_idle: 1, next_action_at: null }),
  ]), ['sin seguimiento', '9 días', '3 días'])
  assert.deepEqual(order([
    opp('contactado', { name: 'sin fecha', next_action_at: null }), opp('contactado', { name: 'el 28', next_action_at: '2026-12-28' }), opp('contactado', { name: 'vencido', next_action_at: '2026-12-10' }),
  ]), ['vencido', 'el 28', 'sin fecha'])
  assert.deepEqual(order([opp('perdida', { name: 'p' }), opp('ganada', { name: 'el 2', closed_on: '2026-12-02' }), opp('ganada', { name: 'el 18', closed_on: '2026-12-18' })]), ['el 18', 'el 2', 'p'])
})

test('el renglón de la tarjeta: folio y nota, o de quién se trata', () => {
  const o = { folio: null, note: null, segment: 'Hogar', zone: 'Sur' }
  assert.equal(O.opportunityDetail(o), 'Hogar · Sur')
  assert.equal(O.opportunityDetail({ ...o, zone: null }), 'Hogar')
  assert.equal(O.opportunityDetail({ ...o, folio: 1041 }), '#1041 · Hogar')
  assert.equal(O.opportunityDetail({ ...o, folio: 1041, note: 'Fachada' }), '#1041 · Fachada')
  assert.equal(O.opportunityDetail({ ...o, note: 'Fachada' }), 'Fachada')
  assert.equal(O.opportunityDetail({ ...o, segment: null, zone: null }), '')
})

test('montos, esperado y nombre del periodo', () => {
  const quotes = LIST.filter(o => o.stage === 'cotizacion')
  assert.equal(O.amountOf(quotes), 300.3)
  assert.equal(O.expectedOf(quotes), 225)
  assert.deepEqual(O.OPP_PERIODS.map(p => O.periodName(p, '2027-01-04')), ['Enero', 'Diciembre', '2027'])
  assert.equal(O.isOppPeriod('week'), false)
})
