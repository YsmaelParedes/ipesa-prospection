// Lo que ya se ve no se borra ni regresa al principio cuando algo se actualiza
// (lib/useCachedQuery con keep, lib/usePagedList), con la caché de verdad.
const { renderHook } = require('./render-hook.cjs')
const { loadIsolated } = require('./register-typescript.cjs')
const { test, beforeEach, after } = require('node:test')
const assert = require('node:assert/strict')

const realNow = Date.now, realFetch = global.fetch, realInterval = global.setInterval
let clock = 1_000_000
Date.now = () => clock
global.setInterval = () => 0
global.window = new EventTarget()
window.location = { pathname: '/contactos', replace: () => {}, reload: () => {} }
global.document = Object.assign(new EventTarget(), { visibilityState: 'visible' })
global.BroadcastChannel = class { postMessage() {} }

const api = require('../lib/apiClient.ts')
const profile = require('../lib/profile.ts')
const { LIST_MAX, listLimit } = require('../lib/paged.ts')
const { useCachedQuery } = require('../lib/useCachedQuery.ts')
const { stillListed, useGrowingQuery, usePagedList } = require('../lib/usePagedList.ts')

/** La base de la tienda: 1,200 contactos. Cada prueba la cambia a su gusto. */
let store, asked, answer
const list = url => {
  const sp = new URL(url, 'https://local').searchParams
  const rows = store.filter(c => !sp.get('zone') || c.zone === sp.get('zone'))
  return { contacts: rows.slice(0, listLimit(sp, 50)), total: rows.length }
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)) }
const views = []
const show = use => { const view = renderHook(use); views.push(view); return view }
const contacts = (path, options) => show(() => usePagedList(typeof path === 'function' ? path() : path, d => d.contacts, options))
const save = change => { change(); api.invalidateQueries(['/api/data/contacts']) }
const last = () => asked.at(-1)
const never = (view, bad) => assert.ok(!view.seen.some(bad), 'algo se quitó de la pantalla por un momento')

beforeEach(() => {
  while (views.length) views.pop().unmount()
  clock += 1_000_000
  store = Array.from({ length: 1200 }, (_, i) => ({ id: `c${i}`, name: `Contacto ${i}`, zone: i % 2 ? 'Puebla' : 'Cholula' }))
  asked = []
  answer = async url => Response.json(list(url))
  global.fetch = async url => {
    if (url === '/api/me') return Response.json({ user: { id: 'u1' }, store: { id: 's1', modules: {}, access: 'full' }, role: 'admin' })
    asked.push(url)
    return answer(url)
  }
  api.clearQueryCache(); profile.invalidateSession(false)
})
after(() => { Date.now = realNow; global.fetch = realFetch; global.setInterval = realInterval })

test('al guardar algo, la lista trae todo lo que ya se veía y nunca se vacía', async () => {
  const view = contacts('/api/data/contacts')
  assert.equal(view.result.loading, true)
  await settle()
  assert.equal(view.result.rows.length, 50)
  assert.equal(view.result.more, true)
  view.result.loadMore(); await settle()
  view.result.loadMore(); await settle()
  assert.equal(view.result.rows.length, 150)
  view.seen.length = 0
  save(() => store.unshift({ id: 'nuevo', name: 'Pinturas del Valle' }))
  await settle()
  assert.equal(last(), '/api/data/contacts?limit=150')
  assert.equal(view.result.rows.length, 150)
  assert.equal(view.result.rows[0].id, 'nuevo')
  never(view, r => r.rows.length < 150 || r.loading || r.loadingMore)
})

test('al volver a la ventana se actualiza sin regresar a la primera página', async () => {
  const view = contacts('/api/data/contacts')
  await settle()
  view.result.loadMore(); await settle()
  clock += 31_000
  store.pop(); store[60] = { id: 'otro', name: 'Otro' }
  view.seen.length = 0
  window.dispatchEvent(new Event('focus')); await settle()
  assert.equal(view.result.rows[60].id, 'otro')
  never(view, r => r.rows.length < 100)
})

test('otro filtro empieza de nuevo; volver al de antes también', async () => {
  let path = '/api/data/contacts'
  const view = contacts(() => path)
  await settle()
  view.result.loadMore(); await settle()
  path = '/api/data/contacts?zone=Puebla'; view.rerender()
  assert.equal(view.result.loading, true, 'sin keep, el filtro nuevo se ve cargando')
  await settle()
  assert.equal(view.result.rows.length, 50)
  assert.ok(view.result.rows.every(c => c.zone === 'Puebla'))
  path = '/api/data/contacts'; view.rerender(); await settle()
  assert.equal(view.result.rows.length, 50)
})

test('con keep, lo de antes sigue a la vista mientras llega el otro filtro', async () => {
  let path = '/api/data/contacts'
  const view = contacts(() => path, { keep: 'contactos' })
  await settle()
  view.result.loadMore(); await settle()
  view.seen.length = 0
  path = '/api/data/contacts?zone=Puebla'; view.rerender()
  assert.equal(view.result.rows.length, 100)
  await settle()
  assert.equal(view.result.rows.length, 50)
  assert.ok(view.result.rows.every(c => c.zone === 'Puebla'))
  never(view, r => !r.rows.length || r.loading || r.loadingMore)
})

test('«Ver más» que falla deja lo que había, que se sigue actualizando, y se puede repetir', async () => {
  const view = contacts('/api/data/contacts')
  await settle()
  const ok = answer
  answer = async () => { throw new TypeError('Failed to fetch') }
  view.result.loadMore(); await settle()
  assert.deepEqual([view.result.rows.length, view.result.moreFailed, view.result.loadingMore], [50, true, false])
  answer = ok
  save(() => { store[0] = { id: 'c0', name: 'Cambió' } }); await settle()
  assert.equal(view.result.rows[0].name, 'Cambió')
  clock += 1_000
  view.result.loadMore(); await settle()
  assert.deepEqual([view.result.rows.length, view.result.moreFailed], [100, false])
})

test('si alguien guarda mientras llega «Ver más», se vuelve a pedir y termina con todo', async () => {
  const view = contacts('/api/data/contacts')
  await settle()
  const ok = answer
  let release
  answer = url => new Promise(resolve => { release = () => resolve(ok(url)) })
  view.result.loadMore(); await settle()
  assert.equal(view.result.loadingMore, true)
  answer = ok
  save(() => store.shift()); release(); await settle()
  assert.deepEqual([view.result.rows.length, view.result.rows[0].id, view.result.loadingMore, view.result.moreFailed], [100, 'c1', false, false])
})

test('hasta 500: luego toca filtrar o buscar', async () => {
  const view = contacts('/api/data/contacts')
  await settle()
  for (let i = 0; i < 9; i++) { assert.equal(view.result.more, true); view.result.loadMore(); await settle() }
  assert.equal(LIST_MAX, 500)
  assert.deepEqual([view.result.rows.length, view.result.more, view.result.full], [500, false, true])
  save(() => { store.length = 480 }); await settle()
  assert.deepEqual([view.result.rows.length, view.result.more, view.result.full], [480, false, false])
})

test('sin conexión se queda lo que había; sin permiso, no', async () => {
  const view = contacts('/api/data/contacts', { keep: 'contactos' })
  await settle()
  view.seen.length = 0
  answer = async () => { throw new TypeError('Failed to fetch') }
  save(() => {}); await settle()
  assert.equal(view.result.rows.length, 50)
  assert.ok(view.result.error)
  never(view, r => r.rows.length < 50)
  answer = async () => Response.json({ error: 'Sin permiso' }, { status: 403 })
  save(() => {}); await settle()
  assert.equal(view.result.data, undefined)
  // Aunque se vuelva a pedir: lo de antes ya no regresa
  answer = () => new Promise(() => {})
  save(() => {}); await settle()
  assert.equal(view.result.data, undefined)
})

test('lo que se acaba de guardar se ve ya, hasta que contesta el servidor', async () => {
  const view = contacts('/api/data/contacts')
  await settle()
  const ok = answer
  let release
  answer = url => new Promise(resolve => { release = () => resolve(ok(url)) })
  save(() => {}); await settle()
  view.result.edit(d => ({ ...d, contacts: d.contacts.filter(c => c.id !== 'c0') }))
  view.result.edit(d => ({ ...d, contacts: d.contacts.filter(c => c.id !== 'c1') }))
  await settle()
  assert.deepEqual([view.result.rows.length, view.result.rows[0].id], [48, 'c2'])
  // Manda el servidor, aunque conteste lo mismo que antes del cambio
  release(); await settle()
  assert.deepEqual([view.result.rows.length, view.result.rows[0].id], [50, 'c0'])
})

test('dos listas en una consulta crecen por separado y se actualizan juntas', async () => {
  const view = show(() => useGrowingQuery('/api/data/commercial', { page: 30, max: 300, keep: 'hoy' }))
  await settle()
  assert.equal(last(), '/api/data/commercial')
  view.result.grow(); await settle()
  view.result.grow('vlimit'); await settle()
  assert.equal(last(), '/api/data/commercial?limit=60&vlimit=60')
  api.invalidateQueries(['/api/data/commercial']); await settle()
  assert.equal(last(), '/api/data/commercial?limit=60&vlimit=60')
  for (let i = 0; i < 12; i++) { view.result.grow(); await settle() }
  assert.equal(view.result.limits.limit, 300)
})

test('con keep, la ficha abierta no se vacía al actualizarse; sin keep, todo sigue como siempre', async () => {
  const path = '/api/data/contacts?q=uno'
  const kept = show(() => useCachedQuery(path, { keep: true })), plain = show(() => useCachedQuery(path))
  await settle()
  kept.seen.length = plain.seen.length = 0
  save(() => store.shift()); await settle()
  assert.equal(kept.result.data.contacts[0].id, 'c1')
  never(kept, r => !r.data || r.loading)
  assert.ok(plain.seen.some(r => !r.data))
  // Ya vencido se oculta la pantalla (QueryBoundary), pero lo escrito sigue ahí
  answer = async () => { throw new TypeError('Failed to fetch') }
  clock += 600_001
  kept.rerender()
  assert.equal(api.queryCache.expired(), true)
  assert.equal(kept.result.data.contacts[0].id, 'c1')
})

test('lo elegido que ya no está en la lista se suelta', () => {
  const rows = ['a', 'b', 'c'].map(id => ({ id })), chosen = new Set(['a', 'c'])
  assert.equal(stillListed(chosen, rows), chosen, 'sin cambios es la misma selección')
  assert.deepEqual([...stillListed(new Set(['a', 'x', 'c']), rows)], ['a', 'c'])
  assert.equal(stillListed(new Set(['x']), []).size, 0)
})

test('el servidor manda la página de siempre o lo que ya se veía, con tope', () => {
  const limit = (value, page = 50) => listLimit(new URLSearchParams(value === undefined ? '' : { limit: value }), page)
  assert.deepEqual([limit(), limit('150'), limit('9000'), limit('8'), limit('0'), limit('-5'), limit('abc'), limit('60.9'), limit(undefined, 100)],
    [50, 150, 500, 8, 50, 1, 50, 60, 100])
})

// ─── El servidor manda todos los que se piden ────────────────────────────────

/** Una consulta a la base de mentira: acepta cualquier filtro y contesta del renglón `from` al `to`. */
const query = rows => {
  let range = [0, rows.length]
  const q = new Proxy({}, {
    get: (_, name) => name === 'then'
      ? resolve => resolve({ data: rows.slice(range[0], range[1] + 1), count: rows.length, error: null })
      : (...args) => { if (name === 'range') range = args; return q },
  })
  return q
}
/** Pide una ruta de verdad con esa base; lo demás que importa se deja pasar vacío. */
async function get(file, search, db) {
  const mocks = {
    'next/server': { NextResponse: Response },
    '@/lib/storeContext': { getDb: () => db, requireStore: async () => ({ storeId: 's1', uid: 'u1', isAdmin: true }), getUserNameMap: async () => new Map(), getStoreMembers: async () => [] },
    '@/lib/serverTiming': { withServerTiming: f => f },
    '@/lib/commercialServer': { hasSalesTeam: () => false, withOwnerNames: async (_, rows) => rows },
    '@/lib/quotesServer': { QUOTE_COLUMNS: '*', storeToday: () => '2026-12-26', quoteToClient: r => r },
    '@/lib/productsServer': { PRODUCT_COLUMNS: '*', PRODUCT_WRITE: {}, getPriceLists: async () => [], productToClient: r => r },
    '@/lib/whatsappInbox': { contactsForPhones: async () => new Map() },
    '@/lib/campaignPeople': { noWhatsAppAmong: async () => new Set() },
    '@/lib/zonesServer': {}, '@/lib/contacts': { CONTACT_COLUMNS: '*' }, '@/lib/planLimits': {}, '@/lib/crypto': {},
  }
  const real = ['validation', 'paged', 'quotes', 'quoteList', 'reports', 'products', 'contactSearch', 'whatsappSafety', 'stores', 'phone', 'lineType', 'commercial', 'contactList'].map(n => `@/lib/${n}`)
  const route = loadIsolated(file, { mocks, real, globals: { URL, URLSearchParams, Response, console, Map, Set, Error } })
  const r = await route.GET({ nextUrl: new URL(`https://local/x?${search}`) })
  assert.equal(r.status, 200, await r.clone().text())
  return r.json()
}
const many = (n, id = 'id') => Array.from({ length: n }, (_, i) => ({ [id]: `r${i}` }))

test('Contactos y Cotizaciones: la primera página, lo que ya se veía o hasta 500', async () => {
  const db = { from: () => query(many(1200)) }
  for (const [file, key] of [['app/api/data/contacts/route.ts', 'contacts'], ['app/api/data/quotes/route.ts', 'quotes']]) {
    for (const [search, n, first] of [['', 50, 'r0'], ['limit=150', 150, 'r0'], ['limit=9000', 500, 'r0']]) {
      const d = await get(file, search, db)
      assert.deepEqual([d[key].length, d[key][0].id, d.total], [n, first, 1200], `${file} ?${search}`)
    }
  }
  // Una pestaña abierta desde antes todavía pide así
  assert.equal((await get('app/api/data/contacts/route.ts', 'offset=50&limit=50', db)).contacts[0].id, 'r50')
  assert.equal((await get('app/api/data/quotes/route.ts', 'page=2', db)).quotes[0].id, 'r100')
})

test('Productos: junta las partes de 100 que da la base, en orden y sin repetir', async () => {
  const rows = many(260), calls = []
  const db = { rpc: async (_, a) => { calls.push([a.p_offset, a.p_limit]); return { data: { total: 260, rows: rows.slice(a.p_offset, a.p_offset + Math.min(a.p_limit, 100)) }, error: null } } }
  const ids = async search => (await get('app/api/data/products/route.ts', search, db)).products.map(p => p.id)
  assert.equal((await ids('')).length, 50)
  assert.deepEqual(calls.splice(0), [[0, 50]])
  assert.deepEqual(await ids('limit=250'), rows.slice(0, 250).map(r => r.id))
  assert.deepEqual(calls.splice(0), [[0, 100], [100, 100], [200, 50]])
  assert.equal((await ids('limit=500')).length, 260)
  assert.equal((await ids('page=1'))[0], 'r50')
  // Alguien agregó uno al principio entre una parte y otra
  db.rpc = async (_, a) => ({ data: { total: 260, rows: rows.slice(Math.max(0, a.p_offset - 1), a.p_offset + 99) }, error: null })
  const twice = await ids('limit=200')
  assert.equal(new Set(twice).size, twice.length)
})

test('Chats: dice si hay más, también al pedir varios cientos', async () => {
  const rows = many(700, 'phone'), db = { rpc: async (_, a) => ({ data: rows.slice(0, a.p_limit), error: null }) }
  const chats = async search => { const d = await get('app/api/whatsapp/conversations/route.ts', search, db); return [d.conversations.length, d.hasMore] }
  assert.deepEqual(await chats('filter=all'), [100, true])
  assert.deepEqual(await chats('filter=all&limit=300'), [300, true])
  rows.length = 300
  assert.deepEqual(await chats('filter=all&limit=300'), [300, false])
})
