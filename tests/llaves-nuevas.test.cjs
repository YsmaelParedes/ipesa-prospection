// Cambiar las llaves de avisos y de cifrado (al pasar a AWS): los avisos se
// registran solos otra vez y el correo pide volver a conectarse, sin errores.
const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')

const NOW = Buffer.alloc(65, 4), BEFORE = Buffer.alloc(65, 9)
const buffer = b => new Uint8Array(b).buffer

function browser({ madeWith, fails = false }) {
  const log = []
  let current = madeWith === undefined ? null : sub('viejo', madeWith)
  function sub(id, key) {
    return {
      endpoint: 'https://push.example/' + id, options: { applicationServerKey: key && buffer(key) },
      toJSON() { return { endpoint: this.endpoint } }, async unsubscribe() { log.push('baja ' + id); current = null },
    }
  }
  const reg = { pushManager: {
    getSubscription: async () => current,
    async subscribe({ applicationServerKey }) {
      if (fails) throw new Error('hace falta un toque')
      log.push('alta'); current = sub('nuevo', Buffer.from(applicationServerKey)); return current
    },
  } }
  const lib = loadIsolated('lib/pushClient.ts', { globals: {
    process: { env: { NEXT_PUBLIC_VAPID_PUBLIC_KEY: NOW.toString('base64url') } },
    navigator: { serviceWorker: { getRegistration: async () => reg, ready: Promise.resolve(reg) } },
    window: { atob, dispatchEvent() {} }, Event, encodeURIComponent,
    fetch: async (url, init = {}) => {
      log.push(`${init.method ?? 'GET'} ${init.body ?? ''}`.trim())
      return { ok: true, json: async () => ({ subscribed: true, notifyWhatsapp: false }) }
    },
  } })
  return { lib, log, get current() { return current } }
}

test('un registro con las llaves de ahora no se toca', async () => {
  const b = browser({ madeWith: NOW })
  assert.equal(await b.lib.refreshDevicePush(b.current), b.current)
  assert.deepEqual(b.log, [])
})

test('si el navegador no dice con qué llave se hizo, no se toca', async () => {
  const b = browser({ madeWith: null })
  assert.equal(await b.lib.refreshDevicePush(b.current), b.current)
  assert.deepEqual(b.log, [])
})

test('con llaves anteriores se registra otra vez y conserva que no quiere los de WhatsApp', async () => {
  const b = browser({ madeWith: BEFORE })
  const fresh = await b.lib.refreshDevicePush(b.current)
  assert.equal(fresh.endpoint, 'https://push.example/nuevo')
  assert.deepEqual(b.log, [
    'GET', 'DELETE {"endpoint":"https://push.example/viejo"}', 'baja viejo', 'alta',
    'POST {"endpoint":"https://push.example/nuevo","notifyWhatsapp":false}',
  ])
})

test('si el navegador exige un toque, queda como apagado para que se lo sugieran', async () => {
  const b = browser({ madeWith: BEFORE, fails: true })
  assert.equal(await b.lib.refreshDevicePush(b.current), null)
})

test('un correo guardado con otra llave de cifrado pide conectarse otra vez', async () => {
  const { OAuthError } = require('../lib/mail/oauth.ts')
  const { accessToken } = require('../lib/mail/account.ts')
  const { encryptSecret } = require('../lib/crypto.ts')
  const before = process.env.CREDENTIALS_ENCRYPTION_KEY
  try {
    process.env.CREDENTIALS_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64')
    const row = { user_id: 'u1', provider: 'microsoft', refresh_token_enc: encryptSecret('x', 'mail:u1'), access_token_enc: null, access_expires_at: null }
    process.env.CREDENTIALS_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64')
    await assert.rejects(accessToken(row), error => error instanceof OAuthError && error.code === 'invalid_grant' && error.status < 500)
    delete process.env.CREDENTIALS_ENCRYPTION_KEY  // sin llave es una falla nuestra, no de la persona
    await assert.rejects(accessToken(row), error => !(error instanceof OAuthError))
  } finally {
    if (before === undefined) delete process.env.CREDENTIALS_ENCRYPTION_KEY
    else process.env.CREDENTIALS_ENCRYPTION_KEY = before
  }
})
