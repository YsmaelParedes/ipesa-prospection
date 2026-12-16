// Al guardar o importar contactos se les unen los mensajes de WhatsApp que ya
// habían llegado de su número (lib/contacts.ts): una búsqueda por lista, y
// cambios solo a los que de verdad tienen mensajes sueltos.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { loadIsolated } = require('./register-typescript.cjs')

function setup(messages, { fail = false } = {}) {
  const log = { reads: 0, updated: [], optOut: [], reported: 0 }
  const from = () => {
    const f = { phones: null, phone: null, patch: null }
    const q = {
      select: () => q, order: () => q, is: () => q,
      eq: (c, v) => { if (c === 'phone') f.phone = v; return q },
      in: (_c, v) => { f.phones = v; return q },
      update: p => { f.patch = p; return q },
      range: () => q,
      then: (ok, no) => Promise.resolve().then(() => {
        if (fail) return { data: null, error: new Error('sin base') }
        if (!f.patch) { log.reads++; return { data: messages.filter(m => !m.contact_id && f.phones.includes(m.phone)).map(m => ({ phone: m.phone })), error: null } }
        const hit = messages.filter(m => !m.contact_id && m.phone === f.phone)
        hit.forEach(m => Object.assign(m, f.patch)); log.updated.push(f.phone)
        return { data: hit, error: null }
      }).then(ok, no),
    }
    return q
  }
  const { linkWhatsAppMessages } = loadIsolated('lib/contacts.ts', {
    mocks: {
      './supabase-server': { getServerSupabase: () => ({ from }) },
      './validation': {}, './contactSchema': {},
      './phone': require('../lib/phone.ts'), './paged': require('../lib/paged.ts'),
      './whatsappSafety': { isOptOutMessage: t => t === 'BAJA' },
      './whatsappQuota': { markOptOut: async (_s, id) => { log.optOut.push(id) } },
      './errorReport': { reportError: () => { log.reported++ } },
    },
    globals: { console: { error() {} }, Promise, Set, Error },
  })
  return { link: linkWhatsAppMessages, log }
}
const contacts = Array.from({ length: 500 }, (_, i) => ({ id: `c${i}`, phone: `22200${String(i).padStart(5, '0')}` }))

test('importar 500 contactos no hace una consulta por cada uno', async () => {
  const messages = [
    { phone: '2220000003', contact_id: null, direction: 'inbound', body: 'Hola' },
    { phone: '2220000007', contact_id: null, direction: 'inbound', body: 'BAJA' },
    { phone: '2220000009', contact_id: 'otro', direction: 'inbound', body: 'BAJA' },
  ]
  const { link, log } = setup(messages)
  await link('s', contacts)
  assert.ok(log.reads <= 20, `${log.reads} búsquedas`)
  assert.deepEqual(log.updated.sort(), ['2220000003', '2220000007'])
  assert.deepEqual(messages.map(m => m.contact_id), ['c3', 'c7', 'otro'])
  assert.deepEqual(log.optOut, ['c7'])  // pidió la baja antes de estar registrado
})

test('un contacto escrito con espacios o 52 encuentra sus mensajes; sin teléfono no se busca', async () => {
  const messages = [{ phone: '2220000003', contact_id: null, direction: 'inbound', body: 'Hola' }]
  const { link, log } = setup(messages)
  await link('s', [{ id: 'a', phone: '+52 222 000 0003' }, { id: 'b', phone: null }])
  assert.equal(messages[0].contact_id, 'a')
  await link('s', [{ id: 'b', phone: null }])
  assert.equal(log.reads, 1)
})

test('si la base falla, el contacto ya guardado no da error: se reporta', async () => {
  const { link, log } = setup([], { fail: true })
  await link('s', contacts.slice(0, 2))
  assert.equal(log.reported, 1)
})
