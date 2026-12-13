require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { computeTotals, quoteTotals, quoteSummary, parseItems, lineTaxRate } = require('../lib/quotes.ts')
const { lineFromProduct, netPrice } = require('../lib/products.ts')

const PID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const doc = (items, tax_rate, discount_kind = 'percent', discount_value = 0) => ({ items, tax_rate, discount_kind, discount_value })
/** Un renglón del catálogo con el precio con IVA de su producto. */
const fromCatalog = (gross, rate, quantity = 1, description = 'Producto') => {
  const p = lineFromProduct({ prices: { L: gross }, tax_rate: rate }, 'L', 'L')
  return { description, quantity, unit: 'pza', price: p.net, product_id: PID, tax_rate: p.tax_rate }
}

/** Como se calculaba antes de que cada renglón llevara su IVA (una sola tasa para todo). */
function before(items, kind, value, rate) {
  const cents = it => Math.round(Math.round(it.quantity * 1000) * Math.round(it.price * 100) / 1000)
  const sub = items.reduce((s, it) => s + cents(it), 0)
  const v = Math.max(0, Number(value) || 0)
  const disc = Math.min(sub, kind === 'percent' ? Math.round(sub * Math.min(v, 100) / 100) : Math.round(v * 100))
  const tax = Math.round((sub - disc) * (Number(rate) || 0) / 100)
  return { subtotal: sub / 100, discount: disc / 100, tax: tax / 100, total: (sub - disc + tax) / 100 }
}

test('las cotizaciones de antes (renglones sin IVA propio) dan los mismos totales', () => {
  let seed = 7
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let n = 0; n < 2000; n++) {
    const items = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => ({
      description: 'x', unit: '', quantity: Math.round(rnd() * 50000) / 1000, price: Math.round(rnd() * 500000) / 100,
    }))
    const kind = rnd() < 0.5 ? 'percent' : 'amount'
    const value = kind === 'percent' ? Math.round(rnd() * 3000) / 100 : Math.round(rnd() * 100000) / 100
    const rate = [0, 8, 16][Math.floor(rnd() * 3)]
    assert.deepEqual(computeTotals(items, kind, value, rate), before(items, kind, value, rate))
    assert.deepEqual(quoteTotals(doc(items, rate, kind, value)), before(items, kind, value, rate))
  }
})

test('un producto exento de $60 en una cotización con IVA 16 % da $60', () => {
  const q = doc([fromCatalog(60, 0)], 16)
  assert.deepEqual(quoteTotals(q), { subtotal: 60, discount: 0, tax: 0, total: 60 })
  assert.deepEqual(quoteSummary(q).taxLines, [{ label: 'IVA (exento)', amount: 0 }])
})

test('un producto con IVA 8 % de $108 en una cotización con IVA 16 % da $108', () => {
  const q = doc([fromCatalog(108, 8)], 16)
  assert.deepEqual(quoteTotals(q), { subtotal: 100, discount: 0, tax: 8, total: 108 })
  assert.deepEqual(quoteSummary(q).taxLines, [{ label: 'IVA 8 %', amount: 8 }])
})

test('una cotización sin IVA sigue sin cobrarlo en ningún renglón', () => {
  const q = doc([fromCatalog(831, 16), fromCatalog(108, 8), { description: 'Mano de obra', quantity: 1, unit: 'servicio', price: 500 }], 0)
  const s = quoteSummary(q)
  assert.deepEqual(s.totals, { subtotal: 1316.38, discount: 0, tax: 0, total: 1316.38 })
  assert.deepEqual(s.taxLines, [])
  assert.equal(s.noTax, true)
})

test('con una sola tasa la hoja se ve como antes', () => {
  const q = doc([fromCatalog(1549.79, 16, 2), { description: 'Rodillo', quantity: 1, unit: 'pza', price: 120 }], 16, 'percent', 5)
  const s = quoteSummary(q)
  assert.deepEqual(s.taxLines, [{ label: 'IVA 16 %', amount: s.totals.tax }])
  assert.equal(s.discountLabel, 'Descuento (5 %)')
  // Sin productos: el renglón de IVA de la cotización, en cero
  assert.deepEqual(quoteSummary(doc([], 16)).taxLines, [{ label: 'IVA 16 %', amount: 0 }])
  assert.deepEqual(quoteSummary(doc([], 8)).taxLines, [{ label: 'IVA 8 %', amount: 0 }])
})

test('con tasas distintas: un renglón de IVA por tasa y el descuento repartido', () => {
  // $116 con IVA 16 % (sin IVA: $100) + $108 con IVA 8 % (sin IVA: $100) + $60 exento
  const items = [fromCatalog(116, 16), fromCatalog(108, 8), fromCatalog(60, 0)]
  const s = quoteSummary(doc(items, 16))
  assert.deepEqual(s.totals, { subtotal: 260, discount: 0, tax: 24, total: 284 })
  assert.deepEqual(s.taxLines, [{ label: 'IVA 16 %', amount: 16 }, { label: 'IVA 8 %', amount: 8 }])

  // 10 %: $26 de descuento → $10 a cada producto de $100 y $6 al exento
  const d = quoteSummary(doc(items, 16, 'percent', 10))
  assert.deepEqual(d.totals, { subtotal: 260, discount: 26, tax: 21.6, total: 255.6 })
  assert.deepEqual(d.taxLines, [{ label: 'IVA 16 %', amount: 14.4 }, { label: 'IVA 8 %', amount: 7.2 }])
})

test('el descuento repartido suma exacto y el IVA de la hoja suma el total', () => {
  let seed = 11
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let n = 0; n < 1000; n++) {
    const items = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => (rnd() < 0.7
      ? fromCatalog(Math.round(rnd() * 300000) / 100, [16, 8, 0][Math.floor(rnd() * 3)], Math.round(rnd() * 20000) / 1000)
      : { description: 'A mano', quantity: Math.round(rnd() * 9000) / 1000, unit: '', price: Math.round(rnd() * 90000) / 100 }))
    const kind = rnd() < 0.5 ? 'percent' : 'amount'
    const value = kind === 'percent' ? Math.round(rnd() * 10000) / 100 : Math.round(rnd() * 50000) / 100
    const s = quoteSummary(doc(items, [16, 8][Math.floor(rnd() * 2)], kind, value))
    const t = s.totals
    assert.equal(Math.round(t.total * 100), Math.round(t.subtotal * 100) - Math.round(t.discount * 100) + Math.round(t.tax * 100))
    assert.equal(Math.round(s.taxLines.reduce((sum, l) => sum + l.amount, 0) * 100), Math.round(t.tax * 100))
    assert.ok(t.tax >= 0 && t.total >= 0)
  }
})

test('cambiar el IVA de la cotización no cambia el de los productos, solo el de lo escrito a mano', () => {
  const items = [fromCatalog(116, 16), { description: 'Flete', quantity: 1, unit: 'servicio', price: 100 }]
  assert.deepEqual(quoteTotals(doc(items, 16)), { subtotal: 200, discount: 0, tax: 32, total: 232 })
  assert.deepEqual(quoteTotals(doc(items, 8)), { subtotal: 200, discount: 0, tax: 24, total: 224 })
  assert.deepEqual(quoteSummary(doc(items, 8)).taxLines, [{ label: 'IVA 16 %', amount: 16 }, { label: 'IVA 8 %', amount: 8 }])
  assert.equal(lineTaxRate({ tax_rate: 0 }, 16), 0)
  assert.equal(lineTaxRate({}, 8), 8)
  assert.equal(lineTaxRate({ tax_rate: 16 }, 0), 0)
})

test('redondeo: cada tasa se redondea a centavos', () => {
  // 3 × $33.33 sin IVA a 16 % y 3 × $33.33 a 8 %
  const p16 = { description: 'a', quantity: 3, unit: '', price: 33.33, product_id: PID, tax_rate: 16 }
  const p8 = { description: 'b', quantity: 3, unit: '', price: 33.33, product_id: PID, tax_rate: 8 }
  assert.deepEqual(quoteTotals(doc([p16, p8], 16)), { subtotal: 199.98, discount: 0, tax: 24, total: 223.98 })
  assert.equal(netPrice(108, 8), 100)
})

test('renglones: el IVA del producto se guarda solo en los del catálogo y solo si es 16, 8 o 0', () => {
  const { items } = parseItems([
    { description: 'Exento', quantity: 1, price: 60, product_id: PID, tax_rate: 0 },
    { description: 'Frontera', quantity: 1, price: 100, product_id: PID, tax_rate: '8' },
    { description: 'Raro', quantity: 1, price: 100, product_id: PID, tax_rate: 5 },
    { description: 'Vacío', quantity: 1, price: 100, product_id: PID, tax_rate: null },
    { description: 'A mano', quantity: 1, price: 100, tax_rate: 0 },
  ])
  assert.equal(items[0].tax_rate, 0)
  assert.equal(items[1].tax_rate, 8)
  assert.equal(items[2].tax_rate, undefined)
  assert.equal(items[3].tax_rate, undefined)
  assert.equal(items[4].tax_rate, undefined)
  assert.equal(items[4].product_id, undefined)
})

test('lineFromProduct: precio de la lista sin IVA, su IVA y si es de la principal', () => {
  const p = { prices: { pub: 116, may: 104.4 }, tax_rate: 16 }
  assert.deepEqual(lineFromProduct(p, 'may', 'pub'), { price: 104.4, net: 90, tax_rate: 16, fallback: false })
  assert.deepEqual(lineFromProduct(p, 'otra', 'pub'), { price: 116, net: 100, tax_rate: 16, fallback: true })
  assert.deepEqual(lineFromProduct({ prices: {}, tax_rate: 0 }, 'may', 'pub'), { price: null, net: null, tax_rate: 0, fallback: false })
})
