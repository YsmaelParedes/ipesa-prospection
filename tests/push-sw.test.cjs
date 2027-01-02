// El aviso en el dispositivo (public/sw.js): su botón dice la pantalla que abre.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

/** Recibe un push como el navegador y devuelve el aviso que se muestra. */
async function show(payload) {
  const on = {}
  let shown, done
  const self = {
    location: { origin: 'https://app.example' },
    addEventListener: (type, fn) => { on[type] = fn },
    registration: { showNotification: async (title, options) => { shown = { title, ...options } } },
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), { self, URL, Response, caches: {} })
  on.push({ data: payload && { json: () => payload }, waitUntil: p => { done = p } })
  await done
  return shown
}
const button = async url => (await show({ title: 'T', body: 'B', url, tag: 't' })).actions[0].title

test('cada aviso dice en su botón la pantalla que abre', async () => {
  assert.equal(await button('/whatsapp?phone=5215500000000'), 'Abrir chat')
  assert.equal(await button('/correo?t=abc'), 'Abrir correo')
  assert.equal(await button('/correo?f=scheduled'), 'Abrir correo')
  assert.equal(await button('/recordatorios'), 'Ver agenda')
  assert.equal(await button('/configuracion?tab=plan'), 'Ver mi plan')
  assert.equal(await button('/observaciones?id=abc'), 'Ver observación')
  assert.equal(await button('/'), 'Abrir Matices')  // errores de la plataforma
})

test('un chat vuelve a sonar, un recordatorio repetido no, y un push vacío también se muestra', async () => {
  assert.equal((await show({ url: '/whatsapp?phone=1', tag: 'wa-1' })).renotify, true)
  assert.equal((await show({ url: '/recordatorios', tag: 'rem-1' })).renotify, false)
  const empty = await show(null)
  assert.equal(empty.title, 'Matices')
  assert.equal(empty.actions[0].title, 'Ver agenda')
})
