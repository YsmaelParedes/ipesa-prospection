require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { campaignSheets } = require('../lib/exportSheets.ts')
const { readBack, tableRows, XLSX } = require('./read-workbook.cjs')

// Excel de Resultados de campañas: un resumen por campaña y cada
// destinatario con su estado y el motivo si no le llegó (el teléfono, como en
// todas las descargas: 10 dígitos).
const recipient = (fields) => ({
  phone: '2221234567', contactId: null, name: 'Ana', segment: 'Pintor', bucket: 'read',
  sentAt: '2026-11-20T16:00:00Z', updatedAt: '2026-11-20T16:05:00Z', kind: null, error: null,
  replied: false, reply: null, previousFailures: 0, lastFailedAt: null, receivedLater: false, attempts: 1, ...fields,
})
const campaign = (template, recipients) => ({
  id: `${template}.1`, template, label: 'Pintor', startedAt: '2026-11-20T16:00:00Z', endedAt: '2026-11-20T16:10:00Z',
  total: recipients.length, read: recipients.filter(r => r.bucket === 'read').length, delivered: 0, pending: 0,
  failed: recipients.filter(r => r.bucket === 'failed').length, replied: recipients.filter(r => r.replied).length,
  recipients,
})

test('resumen y destinatarios de varias campañas', () => {
  const list = [
    campaign('promo_noviembre', [recipient({ replied: true }), recipient({ phone: '2229876543', name: null, bucket: 'failed', kind: 'no_whatsapp' })]),
    campaign('aviso_tienda', [recipient({ bucket: 'failed', kind: 'other', error: 'Error raro de Meta' })]),
  ]
  const [summary, people] = campaignSheets(list, {})
  assert.equal(summary.name, 'Resumen')
  assert.deepEqual(tableRows(summary).map(r => [r['Campaña'], r['Destinatarios'], r['No llegaron'], r['Respondieron']]),
    [['Promo noviembre', 2, 1, 1], ['Aviso tienda', 1, 1, 0]])
  assert.equal(people.name, 'Destinatarios')
  assert.deepEqual(tableRows(people).map(r => [r['Campaña'], r['Teléfono'], r['Estado'], r['Por qué no llegó']]), [
    ['Promo noviembre', '2221234567', 'Respondió', null],
    ['Promo noviembre', '2229876543', 'No llegó', 'No tiene WhatsApp'],
    ['Aviso tienda', '2221234567', 'No llegó', 'Error raro de Meta'],
  ])

  // El archivo se arma y se vuelve a leer igual (un texto que empieza con «=» sigue siendo texto)
  const back = readBack(campaignSheets([campaign('x', [recipient({ name: '=1+1' })])], {}))
  assert.deepEqual(back.SheetNames, ['Resumen', 'Destinatarios'])
  const rows = XLSX.utils.sheet_to_json(back.Sheets.Destinatarios, { range: 4 })
  assert.equal(rows[0]['Nombre'], '=1+1')
  assert.ok(!Object.values(back.Sheets.Destinatarios).some(c => c && typeof c === 'object' && c.f), 'no debe haber fórmulas')
})
