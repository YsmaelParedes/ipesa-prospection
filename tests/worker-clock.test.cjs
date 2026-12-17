// El reloj de las tareas automáticas (workers/avisos): qué llama en cada
// horario y que los dos archivos de configuración no repitan una tarea.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const DIR = path.join(__dirname, '..', 'workers', 'avisos')
const ENV = { APP_URL: 'https://app.example', DUE_URL: 'https://base.example/rpc/reminders_due', DUE_KEY: 'publica', CRON_KEY: 'secreta' }

async function run(cron, due, env = ENV) {
  const { default: worker } = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(DIR, 'worker.js'), 'utf8'))}`)
  const calls = [], real = globalThis.fetch, error = console.error
  console.error = () => {}
  globalThis.fetch = async (url, init) => {
    calls.push(String(url))
    assert.ok(!String(url).includes('secreta'))
    return [ENV.DUE_URL, env.CLOCK_URL].includes(String(url)) ? due() : (assert.equal(init.headers.Authorization, 'Bearer secreta'), new Response('{}'))
  }
  try { let work; await worker.scheduled({ cron }, env, { waitUntil: p => { work = p } }); await work } finally { globalThis.fetch = real; console.error = error }
  return calls.map(u => u.replace(/^https:\/\/[^/]+/, ''))
}

test('cada minuto pregunta primero y solo despierta a la app si toca', async () => {
  assert.deepEqual(await run('* * * * *', () => Response.json(false)), ['/rpc/reminders_due'])
  assert.deepEqual(await run('* * * * *', () => Response.json(true)), ['/rpc/reminders_due', '/api/cron/reminders'])
  for (const broken of [() => new Response('no', { status: 503 }), () => { throw new Error('sin red') }]) {
    assert.deepEqual(await run('* * * * *', broken), ['/rpc/reminders_due', '/api/cron/reminders'])
  }
  assert.deepEqual(await run('* * * * *', null, { ...ENV, DUE_URL: '' }), ['/api/cron/reminders'])
})

test('en Amplify lee la hora publicada y nunca pregunta a la base', async () => {
  const env = { ...ENV, CLOCK_URL: 'https://app.example/reloj.txt' }
  const says = text => run('* * * * *', () => new Response(text), env)
  const asks = ['/reloj.txt'], calls = ['/reloj.txt', '/api/cron/reminders']
  assert.deepEqual(await says('nada'), asks)
  assert.deepEqual(await says(new Date(Date.now() + 60_000).toISOString()), asks)
  assert.deepEqual(await says(new Date(Date.now() - 1000).toISOString()), calls)
  // Ante la duda, llama a la app: un aviso no se pierde por esto
  for (const odd of ['ahora', '', '<html>']) assert.deepEqual(await says(odd), calls)
  assert.deepEqual(await run('* * * * *', () => new Response('no', { status: 503 }), env), calls)
  assert.match(fs.readFileSync(path.join(DIR, 'wrangler.amplify.toml'), 'utf8'), /^CLOCK_URL = "https:\/\/www\.matices\.app\/reloj\.txt"$/m)
})

test('las tareas diarias: las mismas y a la misma hora que en vercel.json, y las lanza un solo reloj', async () => {
  const crons = file => JSON.parse(/crons = (\[.*\])/.exec(fs.readFileSync(path.join(DIR, file), 'utf8'))[1])
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).crons
  for (const { path: route, schedule } of vercel) assert.deepEqual(await run(schedule, null), [route])
  assert.deepEqual(crons('wrangler.toml'), ['* * * * *'])
  assert.deepEqual(crons('wrangler.amplify.toml'), ['* * * * *', ...vercel.map(c => c.schedule)])
})
