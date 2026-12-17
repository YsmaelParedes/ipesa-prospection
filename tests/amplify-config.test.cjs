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

test('nada pasa de lo que permite el plan gratis: 1 unidad de base y 1 día de respaldo', () => {
  for (const backend of [config.backend, config.env.production.backend]) {
    const { maxBackendCapacityUnits = 1, backupRetentionDays = 1 } = backend.database ?? {}
    assert.deepEqual([maxBackendCapacityUnits, backupRetentionDays], [1, 1])
  }
})

test('cada correo de acceso lleva su enlace y su asunto', () => {
  for (const [flow, link] of [['verification', 'confirmationUrl'], ['resetPassword', 'resetUrl']]) {
    const html = fs.readFileSync(path.join(root, 'email-templates', `${flow}.html`), 'utf8')
    assert.match(html, /^\{\{!subject: .*Matices\}\}\n/)
    assert.deepEqual(html.match(/\{\{\w+\}\}/g), [`{{${link}}}`])
  }
})
