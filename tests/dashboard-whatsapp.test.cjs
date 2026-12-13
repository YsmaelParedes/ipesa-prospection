const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')

let credentials = null, failure = false
const isolated = loadIsolated('lib/dashboardWhatsApp.ts', {
  mocks: {
    './storeWhatsApp': { getStoreWhatsAppCreds: async () => { if (failure) throw new Error('database unavailable'); return credentials } },
    './whatsappQuota': { getMessagingLimit: async () => ({ limit: 250 }), uniqueRecipientsOutsideWindow24h: async () => 12 },
  },
})
// El resultado nace en otro contexto: se copia para compararlo por valor
const getDashboardWhatsAppUsage = async id => structuredClone(await isolated.getDashboardWhatsAppUsage(id))

test('an unconnected store has unknown usage, not an outage or a zero balance', async () => {
  credentials = null; failure = false
  assert.deepEqual(await getDashboardWhatsAppUsage('test'), { used: null, limit: null })
})
test('a connected store returns measured usage', async () => {
  credentials = {}; failure = false
  assert.deepEqual(await getDashboardWhatsAppUsage('test'), { used: 12, limit: 250 })
})
test('a failed lookup remains an error result', async () => {
  failure = true
  assert.equal(await getDashboardWhatsAppUsage('test'), null)
})
