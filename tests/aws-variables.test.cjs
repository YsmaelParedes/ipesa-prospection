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
  assert.ok(plan({ STRIPE_SECRET_KEY: '  ' }).missing.includes('STRIPE_SECRET_KEY'))
  const { set, missing, skipped } = plan(Object.fromEntries(Object.keys(VARIABLES).filter(n => !VARIABLES[n].optional).map(n => [n, 'x-' + n])))
  assert.deepEqual(missing, [])
  assert.ok(skipped.includes('UMAMI_SCRIPT_URL'))
  const value = Object.fromEntries(set)
  assert.equal(value.AUTH_SMTP_PASSWORD, 'x-RESEND_API_KEY')
  assert.equal(value.MATICES_DB, 'amplify')
})
