// amplify.jsonc: las cuentas de producción llevan exactamente las mismas reglas
// que las demás, más el correo propio. Si el bloque de producción se quedara
// corto, Amplify usaría sus valores de fábrica (p. ej. registro abierto).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const root = path.join(__dirname, '..')
const { config, error } = ts.parseConfigFileTextToJson('amplify.jsonc', fs.readFileSync(path.join(root, 'amplify.jsonc'), 'utf8'))

test('producción tiene las mismas reglas de cuentas, y nadie se registra directo', () => {
  assert.equal(error, undefined)
  const { platform, ...production } = config.env.production.backend.auth
  assert.deepEqual(production, config.backend.auth)
  assert.equal(production.emailAndPassword.disableSignUp, true)
  const { smtp } = platform.customEmail
  for (const secret of [smtp.username, smtp.password]) assert.match(secret, /^\$\{env:[A-Z_]+\}$/)  // nunca la clave escrita aquí
})

test('producción guarda 7 días de respaldo, como hoy en Supabase', () => {
  assert.deepEqual(config.env.production.backend.database, { maxBackendCapacityUnits: 2, backupRetentionDays: 7 })
})

test('cada correo de acceso lleva su enlace y su asunto', () => {
  for (const [flow, link] of [['verification', 'confirmationUrl'], ['resetPassword', 'resetUrl']]) {
    const html = fs.readFileSync(path.join(root, 'email-templates', `${flow}.html`), 'utf8')
    assert.match(html, /^\{\{!subject: .*Matices\}\}\n/)
    assert.deepEqual(html.match(/\{\{\w+\}\}/g), [`{{${link}}}`])
  }
})
