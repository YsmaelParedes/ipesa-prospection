// La conexión con la base (lib/database.ts): va firmada, sin llaves que guardar.
const { test, after } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')

const KEYS = ['AMPLIFY_BACKEND_URL', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION', 'BUCKET_NAME', 'BUCKET_REGION']
const before = Object.fromEntries(KEYS.map(k => [k, process.env[k]]))
const real = globalThis.fetch
KEYS.forEach(k => { delete process.env[k] })
after(() => {
  globalThis.fetch = real
  KEYS.forEach(k => { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k] })
})
const { getDb } = require('../lib/database.ts')

test('sin la dirección de la base: error claro', () => {
  assert.throws(() => getDb(), /Falta AMPLIFY_BACKEND_URL/)
})

test('los datos van firmados a la base y los archivos a su almacén', async () => {
  Object.assign(process.env, { AMPLIFY_BACKEND_URL: 'https://b.backend.amplify.app', AWS_REGION: 'us-east-2', AWS_ACCESS_KEY_ID: 'AKIDEXAMPLE', AWS_SECRET_ACCESS_KEY: 'ejemplo' })
  const calls = []
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input?.url ?? input), headers: new Headers(init?.headers ?? input?.headers) })
    return new Response('[{"id":"1"}]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const db = getDb()
  assert.equal(getDb(), db)
  assert.deepEqual((await db.from('contacts').select('id')).data, [{ id: '1' }])
  await db.rpc('contact_facets', { p_store: 'x' })
  assert.deepEqual(calls.map(c => c.url.split('?')[0]), ['https://b.backend.amplify.app/rest/contacts', 'https://b.backend.amplify.app/rest/rpc/contact_facets'])
  for (const c of calls) assert.match(c.headers.get('authorization') ?? '', /^AWS4-HMAC-SHA256 /)
  assert.match((await db.storage.from('store-assets').upload('a', 'b')).error.message, /Faltan BUCKET_NAME y BUCKET_REGION/)
  assert.match(db.storage.from('store-assets').getPublicUrl('a').data.publicUrl, /\/archivos\/store-assets\/a$/)
  assert.equal(calls.length, 2)
})
