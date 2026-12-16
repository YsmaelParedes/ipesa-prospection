// Sitio en pausa (MATICES_PAUSA=1): nada lee ni escribe mientras se copian los
// datos, y Meta y Stripe reciben 503 para que reintenten.
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')
const { NextRequest } = require('next/server')
const { pausedResponse } = require('../lib/pause.ts')

const ask = (path, { method = 'GET', cookie } = {}) => pausedResponse(new NextRequest('https://sitio.example' + path, { method, headers: cookie ? { cookie } : {} }))
afterEach(() => { delete process.env.MATICES_PAUSA })

test('sin la variable no cambia nada', () => {
  for (const path of ['/', '/contactos', '/api/data/contacts']) assert.equal(ask(path), null)
  process.env.MATICES_PAUSA = '0'
  assert.equal(ask('/contactos'), null)
})

test('en pausa, avisos, tareas y datos contestan 503 para reintentar', async () => {
  process.env.MATICES_PAUSA = '1'
  for (const [path, method] of [['/api/webhooks/whatsapp', 'POST'], ['/api/webhooks/whatsapp/clave', 'POST'], ['/api/webhooks/stripe', 'POST'], ['/api/cron/agenda', 'GET'], ['/api/data/contacts', 'GET'], ['/api/auth/login', 'POST']]) {
    const res = ask(path, { method })
    assert.equal(res.status, 503, path)
    assert.equal(res.headers.get('retry-after'), '300')
    assert.match((await res.json()).error, /unos minutos/)
  }
})

test('en pausa, la app muestra el aviso y el sitio de presentación sigue', async () => {
  process.env.MATICES_PAUSA = '1'
  for (const path of ['/contactos', '/login', '/cotizacion/abc']) {
    const res = ask(path)
    assert.equal(res.status, 503, path)
    assert.match(await res.text(), /Volvemos en unos minutos/)
  }
  assert.equal(ask('/', { cookie: 'sb-localhost-auth-token=base64-eyJhIjoxfQ' }).status, 503)
  for (const path of ['/', '/inicio', '/inicio/precios', '/privacidad', '/robots.txt']) assert.equal(ask(path), null, path)
})
