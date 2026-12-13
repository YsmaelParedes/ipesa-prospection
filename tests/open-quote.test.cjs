require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { openQuoteOf, quoteOutcome, quoteAmountOf, isQuote, isSale, lastSaleAt, repeatedQuote } = require('../lib/openQuote.ts')
const followup = require('../lib/followup.ts')

const act = (result, created_at, quote_amount = null, sale_amount = null) => ({ result, created_at, quote_amount, sale_amount })

test('un monto cuenta solo si es mayor que cero', () => {
  assert.equal(quoteAmountOf({ quote_amount: '1500.50' }), 1500.5)
  assert.equal(quoteAmountOf({ quote_amount: 0 }), null)
  assert.equal(quoteAmountOf({ quote_amount: null }), null)
  assert.equal(isQuote(act('cotizacion', 'x')), true, 'una cotización sin monto también es cotización')
  assert.equal(isQuote(act('contactado', 'x', 0)), false)
  assert.equal(isSale(act('venta', 'x')), true, 'una venta sin monto también es venta')
  assert.equal(isSale(act('contactado', 'x', null, 0)), false)
})

test('en Cotización la cotización está abierta, con el monto de la última que lo tiene', () => {
  const history = [
    act('cotizacion', '2026-12-01T10:00:00Z', 900),
    act('contactado', '2026-12-03T10:00:00Z'),
    act('cotizacion', '2026-12-05T10:00:00Z', 0),
  ]
  assert.deepEqual(openQuoteOf('cotizacion', history), { open: true, amount: 900, quotedAt: '2026-12-01T10:00:00Z' })
  assert.deepEqual(openQuoteOf('cotizacion', []), { open: true, amount: null, quotedAt: null }, 'aunque no haya monto')
})

test('un Cliente que pidió otra cotización la tiene abierta hasta que vuelve a comprar', () => {
  const sold = [act('cotizacion', '2026-11-01T10:00:00Z', 500), act('venta', '2026-11-03T10:00:00Z', null, 500)]
  assert.equal(openQuoteOf('cliente', sold).open, false)
  const again = [...sold, act('cotizacion', '2026-12-01T10:00:00Z', 1200)]
  assert.deepEqual(openQuoteOf('cliente', again), { open: true, amount: 1200, quotedAt: '2026-12-01T10:00:00Z' })
  assert.equal(openQuoteOf('cliente', [...again, act('venta', '2026-12-02T10:00:00Z')]).open, false, 'una venta sin monto la cierra')
  assert.equal(lastSaleAt(again), '2026-11-03T10:00:00Z')
})

test('perdido no tiene cotización abierta; el orden del historial no importa', () => {
  const history = [act('no_interesado', '2026-12-02T10:00:00Z'), act('cotizacion', '2026-12-01T10:00:00Z', 300)]
  assert.equal(openQuoteOf('no_interesado', history).open, false)
  assert.equal(openQuoteOf('depurar', history).open, false)
  assert.equal(openQuoteOf('contactado', [...history].reverse()).open, true)
  assert.equal(openQuoteOf('nuevo', []).open, false)
})

test('cómo terminó una cotización (Reportes)', () => {
  assert.equal(quoteOutcome('2026-12-01T10:00:00Z', 'cliente', '2026-12-01T10:00:00Z'), 'ganada', 'una venta el mismo instante la gana')
  assert.equal(quoteOutcome('2026-12-01T10:00:00Z', 'cliente', '2026-11-30T10:00:00Z'), 'abierta', 'una venta anterior no la gana')
  assert.equal(quoteOutcome('2026-12-01T10:00:00Z', 'no_interesado', null), 'perdida')
  assert.equal(quoteOutcome('2026-12-01T10:00:00Z', 'depurar', '2026-12-02T10:00:00Z'), 'ganada')
  assert.equal(quoteOutcome('2026-12-01T10:00:00Z', undefined, null), 'abierta', 'contacto borrado')
})

test('la cotización repetida vive aquí y Comercial la sigue usando igual', () => {
  assert.equal(followup.repeatedQuote, repeatedQuote)
  const now = Date.parse('2026-12-10T12:00:00Z')
  const a = { id: 'a', quote_amount: 450, created_at: '2026-12-08T12:00:00Z' }
  assert.equal(repeatedQuote([a], 450, now), a)
  assert.equal(repeatedQuote([a], 451, now), null)
})
