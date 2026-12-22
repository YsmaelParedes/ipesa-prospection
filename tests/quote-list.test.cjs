// La lista de Cotizaciones (lib/quoteList.ts): cada vista pide las mismas que la etiqueta que se ve.
require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { QUOTE_ORDERS, QUOTE_PERIODS, QUOTE_STATUSES, QUOTE_VIEWS } = require('../lib/quoteList.ts')
const { STATUS_INFO, displayStatus } = require('../lib/quotes.ts')
const { ofQuoteStatus } = require('../lib/quotesServer.ts')

const TODAY = '2026-12-21'
const QUOTES = ['draft', 'sent', 'accepted', 'rejected'].flatMap(status =>
  ['2026-12-20', '2026-12-21', '2027-01-04'].map(valid_until => ({ status, valid_until })))
/** Una consulta de mentira que filtra una lista con los mismos métodos que la base. */
const query = rows => ({
  rows,
  eq: (k, v) => query(rows.filter(r => r[k] === v)),
  lt: (k, v) => query(rows.filter(r => r[k] < v)),
  gte: (k, v) => query(rows.filter(r => r[k] >= v)),
})

test('cada cotización cae en una sola vista, la de su etiqueta', () => {
  let n = 0
  for (const status of QUOTE_STATUSES) {
    const { rows } = ofQuoteStatus(query(QUOTES), status, TODAY)
    assert.ok(rows.length, status)
    for (const q of rows) assert.equal(displayStatus(q.status, q.valid_until, TODAY), status)
    n += rows.length
  }
  assert.equal(n, QUOTES.length)
})

test('hay una vista por estado, más «Todas»', () => {
  assert.deepEqual([...QUOTE_STATUSES].sort(), Object.keys(STATUS_INFO).sort())
  assert.deepEqual([QUOTE_VIEWS[0].key, QUOTE_VIEWS[0].label, QUOTE_VIEWS.length], ['', 'Todas', QUOTE_STATUSES.length + 1])
  assert.equal(QUOTE_ORDERS[0].value, 'recientes')
  assert.equal(QUOTE_PERIODS.includes('custom'), false)
})
