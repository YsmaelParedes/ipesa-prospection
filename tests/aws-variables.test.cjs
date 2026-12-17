// Variables para publicar en Amplify (scripts/aws/variables.mjs): que no se
// olvide ninguna de las que lee el código y que las secretas vayan cifradas.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const load = () => import('../scripts/aws/variables.mjs')
function* sources(dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (e.isDirectory()) yield* sources(path.join(dir, e.name))
    else if (/\.tsx?$/.test(e.name)) yield path.join(dir, e.name)
  }
}

test('toda variable que lee el código está en la lista', async () => {
  const { VARIABLES, NOT_NEEDED } = await load()
  const files = [...['app', 'lib', 'components'].filter(d => fs.existsSync(path.join(root, d))).flatMap(d => [...sources(d)]), 'proxy.ts', 'next.config.ts']
  const used = new Set(files.flatMap(f => [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)].map(m => m[1])))
  assert.deepEqual([...used].filter(n => !VARIABLES[n] && !NOT_NEEDED.includes(n)), [])
})

test('lo secreto va cifrado y nada secreto llega al navegador', async () => {
  const { VARIABLES } = await load()
  for (const [name, rules] of Object.entries(VARIABLES)) {
    if (/SECRET|PRIVATE|PASSWORD|_KEY$|TOKEN/.test(name) && !name.startsWith('NEXT_PUBLIC_')) assert.equal(rules.secret, true, name)
    if (name.startsWith('NEXT_PUBLIC_')) assert.equal(rules.secret, undefined, name)
  }
})

test('si falta una necesaria lo dice; la clave del correo sale de Resend', async () => {
  const { plan, VARIABLES } = await load()
  assert.ok(plan({}).missing.includes('STRIPE_SECRET_KEY'))
  assert.ok(plan({}).missing.includes('RESEND_API_KEY') && !plan({}).missing.includes('AUTH_SMTP_PASSWORD'))
  assert.ok(plan({ STRIPE_SECRET_KEY: '  ' }).missing.includes('STRIPE_SECRET_KEY'))
  const { set, missing, skipped } = plan(Object.fromEntries(Object.keys(VARIABLES).filter(n => !VARIABLES[n].optional).map(n => [n, 'x-' + n])))
  assert.deepEqual(missing, [])
  assert.ok(skipped.includes('UMAMI_SCRIPT_URL'))
  const value = Object.fromEntries(set)
  assert.equal(value.AUTH_SMTP_PASSWORD, 'x-RESEND_API_KEY')
  assert.equal(value.MATICES_DB, 'amplify')
})

test('avisa si una llave es de prueba, está incompleta o va en otro renglón', async () => {
  const { plan } = await load()
  const uuid = '11111111-1111-4111-8111-111111111111'
  const bad = { STRIPE_SECRET_KEY: 'sk_test_x', CREDENTIALS_ENCRYPTION_KEY: 'corta', WHATSAPP_PHONE_NUMBER_ID: '+52 222', MICROSOFT_OAUTH_CLIENT_SECRET: uuid }
  assert.deepEqual(plan(bad).odd.sort(), Object.keys(bad).sort())
  const good = { STRIPE_SECRET_KEY: 'sk_live_x', CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), WHATSAPP_PHONE_NUMBER_ID: '123456789', MICROSOFT_OAUTH_CLIENT_ID: uuid }
  assert.deepEqual(plan(good).odd, [])
})

test('junta el archivo de Vercel con el propio; lo que Vercel no deja ver cuenta como faltante', async () => {
  const { merge, plan } = await load()
  const vercel = 'RESEND_API_KEY="re_de_vercel"\nSTRIPE_SECRET_KEY=""\nTURNSTILE_SECRET_KEY="[SENSITIVE]"\nWHATSAPP_ACCESS_TOKEN="de_vercel"\n'
  assert.deepEqual(merge(vercel), { RESEND_API_KEY: 're_de_vercel', WHATSAPP_ACCESS_TOKEN: 'de_vercel' })
  const both = merge(vercel, 'RESEND_API_KEY=\nSTRIPE_SECRET_KEY=sk_live_mia\nWHATSAPP_ACCESS_TOKEN=mio\n')
  assert.deepEqual(both, { RESEND_API_KEY: 're_de_vercel', STRIPE_SECRET_KEY: 'sk_live_mia', WHATSAPP_ACCESS_TOKEN: 'mio' })
  assert.ok(plan(both).missing.includes('TURNSTILE_SECRET_KEY'))
})
