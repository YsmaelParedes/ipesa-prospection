// Interruptor de la mudanza a AWS (lib/databaseKind.ts): sin MATICES_DB todo
// sigue en Supabase; con MATICES_DB=amplify los datos van a Amplify y lo que
// aún no se muda nunca toca Supabase. También el reparto de listas largas.
const { test, beforeEach, after } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')
const { usesAmplifyDb } = require('../lib/databaseKind.ts')
const { byList, listParts } = require('../lib/paged.ts')

const KEYS = ['MATICES_DB', 'AMPLIFY_BACKEND_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION']
const before = Object.fromEntries(KEYS.map(k => [k, process.env[k]]))
beforeEach(() => KEYS.forEach(k => { delete process.env[k] }))
after(() => KEYS.forEach(k => { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k] }))

/** lib/supabase-server.ts recién cargado, y las direcciones a las que llamó. */
function freshServer() {
  for (const f of ['supabase-server', 'amplifyDb', 'serverTiming']) delete require.cache[require.resolve(`../lib/${f}.ts`)]
  const calls = []
  const real = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input?.url ?? input), headers: new Headers(init?.headers ?? input?.headers) })
    return new Response('[{"id":"1"}]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return { server: require('../lib/supabase-server.ts'), calls, restore: () => { globalThis.fetch = real } }
}

test('sin la variable, o con supabase, sigue Supabase; otro valor no arranca', () => {
  assert.equal(usesAmplifyDb(), false)
  process.env.MATICES_DB = 'supabase'
  assert.equal(usesAmplifyDb(), false)
  process.env.MATICES_DB = 'amplify'
  assert.equal(usesAmplifyDb(), true)
  process.env.MATICES_DB = 'aws'
  assert.throws(usesAmplifyDb, /no conoce «aws»/)
})

test('apagado: los datos van a Supabase con su llave, aunque exista la base de Amplify', async () => {
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: 'llave', AMPLIFY_BACKEND_URL: 'https://b.backend.amplify.app' })
  const { server, calls, restore } = freshServer()
  try {
    const { data } = await server.getServerSupabase().from('contacts').select('id')
    assert.deepEqual(data, [{ id: '1' }])
    assert.match(calls[0].url, /^https:\/\/x\.supabase\.co\/rest\/v1\/contacts/)
  } finally { restore() }
})

test('encendido: los datos van a Amplify firmados, y cuentas y archivos fallan sin llamar a nadie', async () => {
  Object.assign(process.env, {
    MATICES_DB: 'amplify', AMPLIFY_BACKEND_URL: 'https://b.backend.amplify.app', AWS_REGION: 'us-east-2',
    AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE', AWS_SECRET_ACCESS_KEY: 'ejemplo',
    NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: 'llave',
  })
  const { server, calls, restore } = freshServer()
  try {
    const db = server.getServerSupabase()
    assert.deepEqual((await db.from('contacts').select('id')).data, [{ id: '1' }])
    await db.rpc('contact_facets', { p_store: 'x' })
    assert.deepEqual(calls.map(c => c.url.split('?')[0]), ['https://b.backend.amplify.app/rest/contacts', 'https://b.backend.amplify.app/rest/rpc/contact_facets'])
    for (const c of calls) {
      assert.match(c.headers.get('authorization') ?? '', /^AWS4-HMAC-SHA256 /)
      assert.doesNotMatch([...c.headers.values()].join(' '), /llave/)
    }
    const n = calls.length
    for (const r of [
      await db.storage.from('store-assets').upload('a', 'b'), await db.storage.from('store-assets').list('a'),
      await db.auth.admin.deleteUser('u'), await db.auth.admin.mfa.listFactors({ userId: 'u' }),
    ]) assert.match(r.error.message, /todavía no disponible en Amplify/)
    assert.equal(db.storage.from('store-assets').getPublicUrl('a').data.publicUrl, '')
    assert.equal(calls.length, n)
  } finally { restore() }
})

test('encendido sin la dirección de la base: error claro', () => {
  process.env.MATICES_DB = 'amplify'
  const { server, restore } = freshServer()
  try { assert.throws(() => server.getServerSupabase(), /necesita AMPLIFY_BACKEND_URL/) } finally { restore() }
})

// ── Listas largas ───────────────────────────────────────────────────────────
const uuids = n => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
const size = part => part.reduce((n, v) => n + encodeURIComponent(v).length + 3, 0)

test('listParts: cada trozo cabe en la dirección, sin repetir ni perder valores', () => {
  for (const [kind, max] of [['supabase', 6000], ['amplify', 1200]]) {
    process.env.MATICES_DB = kind
    const list = uuids(500)
    const parts = listParts([...list, ...list])
    assert.deepEqual(parts.flat(), list)
    assert.ok(parts.every(p => p.length && size(p) <= max), kind)
  }
  assert.deepEqual(listParts([]), [])
  // Un valor enorme (la dirección de un aviso push) va solo, no se pierde
  const long = 'https://push.example/' + 'x'.repeat(2000)
  assert.deepEqual(listParts(['a', long, 'b'], 1200), [['a'], [long], ['b']])
})

test('byList: junta las filas en el orden de la lista, con pocas consultas a la vez', async () => {
  process.env.MATICES_DB = 'amplify'
  let now = 0, most = 0
  const list = uuids(400)
  const rows = await byList(list, async part => {
    most = Math.max(most, ++now)
    await new Promise(r => setTimeout(r, part[0] === list[0] ? 15 : 1))  // el primero tarda más
    now--
    return part === null ? [] : { data: part.map(id => ({ id })), error: null }
  })
  assert.deepEqual(rows.map(r => r.id), list)
  assert.equal(most, 6)
  assert.deepEqual(await byList([], () => assert.fail('no debe consultar')), [])
})

test('byList: el error de un trozo se lanza y no se piden más', async () => {
  process.env.MATICES_DB = 'amplify'
  let asked = 0
  await assert.rejects(byList(uuids(2000), async () => ({ data: null, error: (asked++, new Error('sin base')) })), /sin base/)
  assert.ok(asked <= 6)
})
