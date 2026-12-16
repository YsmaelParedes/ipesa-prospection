const { test } = require('node:test')
const assert = require('node:assert/strict')
const { loadIsolated } = require('./register-typescript.cjs')
const stores = require('../lib/stores.ts')

// Caché corta de sesión y tienda (lib/supabase-server.ts): cuántas veces se
// valida el token con el servicio de cuentas y se leen las membresías.
function setup({ now = 1_000_000 } = {}) {
  const state = {
    now, token: 'token-a', expiresAt: (now + 3_600_000) / 1000,
    authCalls: 0, memberCalls: 0, authFails: false, cookie: undefined, plan: 'cubeta', needsCode: false, waiting: false,
  }
  const person = token => ({ id: `user-${token}`, email: 'a@b.mx', name: 'Ana' })
  const accounts = {
    sessionToken: async () => state.token ? { token: state.token, expiresAt: state.expiresAt * 1000 } : null,
    checkSession: async token => {
      state.authCalls++
      await new Promise(r => setImmediate(r))
      return state.authFails ? null : { user: person(token), needsCode: state.needsCode }
    },
    waitingForCode: async () => state.waiting,
  }
  const memberships = async () => {
    state.memberCalls++
    await new Promise(r => setImmediate(r))
    return { data: [{ store_id: 'store-1', role: 'admin', created_at: '2026-01-01', stores: { id: 'store-1', plan: state.plan, status: 'active', paid_until: null, modules: {}, timezone: 'America/Mexico_City' } }], error: null }
  }
  // store_members: las membresías de la persona o, en Litro, los administradores (para saber quién es el principal)
  const membershipQuery = {
    select(cols) { this.cols = cols; return this }, eq() { return this },
    order() {
      const p = this.cols.includes('stores!inner') ? memberships() : Promise.resolve({ data: [{ user_id: 'user-token-a' }], error: null })
      return Object.assign(p, { order: () => p })
    },
  }
  const storesQuery = { select() { return this }, eq() { return this }, maybeSingle: async () => ({ data: { created_by: 'user-token-a' }, error: null }) }
  const mocks = {
    'node:crypto': require('node:crypto'),
    './serverTiming': { measure: (_, fn) => fn() },
    './database': { getServerSupabase: () => ({ from: table => (table === 'stores' ? storesQuery : membershipQuery) }) },
    './accounts': { accounts: () => accounts },
    'next/headers': { cookies: async () => ({ getAll: () => [], set() {}, get: () => state.cookie }) },
    './paged': { byList: (ids, query) => query([...ids]).then(r => r.data ?? []) },
    './stores': stores,
  }
  const api = loadIsolated('lib/supabase-server.ts', {
    mocks,
    globals: {
      process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_KEY: 'service' } },
      console: { error() {}, warn() {} }, Date: { now: () => state.now }, Map, Set, Promise, Response, Math, JSON, Object, Array, String, Number, Error,
    },
  })
  return { api, state }
}

test('una pantalla con varias peticiones a la vez valida la sesión una sola vez', async () => {
  const { api, state } = setup()
  const users = await Promise.all([1, 2, 3, 4, 5].map(() => api.getSessionUser()))
  assert.equal(state.authCalls, 1)
  assert.ok(users.every(u => u.id === 'user-token-a'))
  await api.getSessionUser()
  assert.equal(state.authCalls, 1, 'dentro de 30 s no se vuelve a validar')
  state.now += 30_000
  await api.getSessionUser()
  assert.equal(state.authCalls, 2, 'a los 30 s se vuelve a validar')
})

test('cada token se valida por separado y sin sesión no se llama a Auth', async () => {
  const { api, state } = setup()
  await api.getSessionUser()
  state.token = 'token-b'
  assert.equal((await api.getSessionUser()).id, 'user-token-b')
  assert.equal(state.authCalls, 2)
  state.token = null
  assert.equal(await api.getSessionUser(), null)
  assert.equal(state.authCalls, 2)
})

test('verificación en dos pasos: si la activó, sin el código no hay sesión (401 MFA_REQUIRED)', async () => {
  const { api, state } = setup()
  state.needsCode = true
  assert.equal(await api.getSessionUser(), null)
  const res = await api.requireStore()
  assert.equal(res.status, 401)
  assert.equal((await res.json()).code, 'MFA_REQUIRED')
  // Con el código (otro token) ya entra
  state.needsCode = false
  state.token = 'token-b'
  assert.equal((await api.getSessionUser()).id, 'user-token-b')
})

test('a medio entrar (Amplify no da sesión hasta el código): también MFA_REQUIRED; sin nada, UNAUTHENTICATED', async () => {
  const { api, state } = setup()
  state.token = null
  assert.equal((await (await api.requireUser()).json()).code, 'UNAUTHENTICATED')
  state.waiting = true
  assert.equal((await (await api.requireUser()).json()).code, 'MFA_REQUIRED')
})

test('un token rechazado no se guarda; fresh y forgetSessionUser obligan a validar otra vez', async () => {
  const { api, state } = setup()
  state.authFails = true
  assert.equal(await api.getSessionUser(), null)
  state.authFails = false
  assert.ok(await api.getSessionUser())
  assert.equal(state.authCalls, 2)
  await api.getSessionUser({ fresh: true })
  assert.equal(state.authCalls, 3)
  await api.forgetSessionUser()
  await api.getSessionUser()
  assert.equal(state.authCalls, 4)
  // Un rechazo tras el fresh tampoco deja un usuario guardado
  state.authFails = true
  assert.equal(await api.getSessionUser({ fresh: true }), null)
  assert.equal(await api.getSessionUser(), null)
})

test('la validación nunca dura más que el token', async () => {
  const { api, state } = setup()
  state.expiresAt = (state.now + 5_000) / 1000
  await api.getSessionUser()
  state.now += 5_000
  await api.getSessionUser()
  assert.equal(state.authCalls, 2)
  // Ya vencido: se valida en cada petición (Auth lo rechaza o la sesión se renueva)
  await api.getSessionUser()
  assert.equal(state.authCalls, 3)
})

test('membresías: 10 s en caché, compartidas entre peticiones simultáneas y borradas al cambiar el equipo', async () => {
  const { api, state } = setup()
  const user = { id: 'user-token-a' }  // el mismo que valida la sesión (requireStore)
  const [a, b] = await Promise.all([api.resolveStoreContext(user), api.resolveStoreContext(user)])
  assert.equal(a.storeId, 'store-1'); assert.equal(b.storeId, 'store-1')
  assert.equal(state.memberCalls, 1)
  await api.requireStore()
  state.now += 9_000
  await api.resolveStoreContext(user)
  assert.equal(state.memberCalls, 1)
  state.now += 1_000
  await api.resolveStoreContext(user)
  assert.equal(state.memberCalls, 2, 'a los 10 s se vuelven a leer')
  api.invalidateStoreMembers('store-1')
  await api.resolveStoreContext(user)
  assert.equal(state.memberCalls, 3, 'un cambio de equipo se ve al momento')
  api.invalidateStoreContextCache()
  await api.resolveStoreContext(user)
  assert.equal(state.memberCalls, 4)
})

test('requireStore({ feature }): 403 PLAN_FEATURE si el plan no la incluye', async () => {
  const { api, state } = setup()
  assert.equal((await api.requireStore({ feature: 'reports' })).storeId, 'store-1')
  assert.equal((await api.requireStore({ feature: 'salesTeam' })).storeId, 'store-1')
  api.invalidateStoreContextCache()
  // Litro (el administrador principal sí entra, pero sin lo del equipo)
  state.plan = 'litro'
  const res = await api.requireStore({ feature: 'reports' })
  assert.equal(res.status, 403)
  assert.deepEqual(await res.json(), { error: 'Reportes viene en el plan Cubeta.', code: 'PLAN_FEATURE' })
  const team = await api.requireStore({ feature: 'salesTeam' })
  assert.equal(team.status, 403)
  assert.match((await team.json()).error, /plan Cubeta/)
  assert.equal((await api.requireStore()).storeId, 'store-1')
})
