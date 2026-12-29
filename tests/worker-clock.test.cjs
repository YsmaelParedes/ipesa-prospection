// El reloj de las tareas automáticas (workers/avisos): qué llama en cada horario.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const DIR = path.join(__dirname, '..', 'workers', 'avisos')
const CONFIG = fs.readFileSync(path.join(DIR, 'wrangler.toml'), 'utf8')
const ENV = { APP_URL: 'https://app.example', CLOCK_URL: 'https://app.example/reloj.txt', CRON_KEY: 'secreta' }

async function run(cron, clock) {
  const { default: worker } = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(DIR, 'worker.js'), 'utf8'))}`)
  const calls = [], real = globalThis.fetch, error = console.error
  console.error = () => {}
  globalThis.fetch = async (url, init) => {
    calls.push(String(url))
    assert.ok(!String(url).includes('secreta'))
    if (String(url) === ENV.CLOCK_URL) { assert.equal(init.headers.Authorization, undefined); return clock() }
    assert.equal(init.headers.Authorization, 'Bearer secreta')
    return new Response('{}')
  }
  try { let work; await worker.scheduled({ cron }, ENV, { waitUntil: p => { work = p } }); await work } finally { globalThis.fetch = real; console.error = error }
  return calls.map(u => u.replace(/^https:\/\/[^/]+/, ''))
}

test('cada minuto lee la hora publicada y solo despierta a la app si ya llegó', async () => {
  const says = text => run('* * * * *', () => new Response(text))
  const asks = ['/reloj.txt'], calls = ['/reloj.txt', '/api/cron/reminders']
  assert.deepEqual(await says('nada'), asks)
  assert.deepEqual(await says(new Date(Date.now() + 60_000).toISOString()), asks)
  assert.deepEqual(await says(new Date(Date.now() - 1000).toISOString()), calls)
  // Ante la duda, llama a la app: un aviso no se pierde por esto
  for (const odd of ['ahora', '', '<html>']) assert.deepEqual(await says(odd), calls)
  for (const broken of [() => new Response('no', { status: 503 }), () => { throw new Error('sin red') }]) {
    assert.deepEqual(await run('* * * * *', broken), calls)
  }
  assert.match(CONFIG, /^CLOCK_URL = "https:\/\/www\.matices\.app\/reloj\.txt"$/m)
})

test('las tareas diarias: el resumen de la mañana y la limpieza, cada una en su horario', async () => {
  assert.deepEqual(await run('0 14 * * *'), ['/api/cron/agenda'])
  assert.deepEqual(await run('0 15 * * *'), ['/api/cron/retention'])
  assert.deepEqual(JSON.parse(/crons = (\[.*\])/.exec(CONFIG)[1]), ['* * * * *', '0 14 * * *', '0 15 * * *'])
})

test('cada llamada con su llave queda anotada, y sin poder anotarla la tarea corre igual', async () => {
  const { loadIsolated } = require('./register-typescript.cjs')
  const key = 'a'.repeat(64)
  const key_hash = require('node:crypto').createHash('sha256').update(key).digest('hex')
  const call = async (token, updateError = null) => {
    const marks = []
    const table = {
      select: async () => ({ data: [{ key_hash }], error: null }),
      update: row => ({ eq: async (column, value) => { marks.push({ ...row, [column]: value }); return { error: updateError } } }),
    }
    const { authorizeCron } = loadIsolated('lib/reminderPush.ts', {
      mocks: {
        './todayList': {}, './paged': {}, './push': {}, './datetime': {}, './clock': {},
        './storeContext': { getDb: () => ({ from: name => { assert.equal(name, 'cron_keys'); return table } }) },
      },
      real: ['node:crypto'],
      globals: { Buffer, console: { error() {} } },
    })
    const ok = await authorizeCron({ headers: new Headers(token ? { authorization: `Bearer ${token}` } : {}) })
    return { ok, marks }
  }
  const good = await call(key)
  assert.equal(good.ok, true)
  assert.equal(good.marks.length, 1)
  assert.equal(good.marks[0].key_hash, key_hash)
  assert.ok(Date.parse(good.marks[0].last_used_at))
  assert.equal((await call(key, new Error('sin base'))).ok, true)
  for (const bad of [null, 'b'.repeat(64)]) assert.deepEqual(await call(bad), { ok: false, marks: [] })
})
