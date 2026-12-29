const { loadIsolated } = require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  computeTotals, parseItems, parseQuoteSettings, validateQuoteSettings, displayStatus, fmtMoney, folioLabel,
  whatsappMessage, pdfFilename, isFilled, activityKindFor, addDaysIso, fmtLongDate, storeAddressLines, DEFAULT_TERMS,
} = require('../lib/quotes.ts')

test('totales: como en el PDF de ejemplo (2 cubetas a $1,336.03 + IVA 16 %)', () => {
  assert.deepEqual(computeTotals([{ quantity: 2, price: 1336.03 }], 'percent', 0, 16),
    { subtotal: 2672.06, discount: 0, tax: 427.53, total: 3099.59 })
})

test('totales: descuento en % o en pesos, nunca mayor que el subtotal', () => {
  const items = [{ quantity: 2, price: 1336.03 }, { quantity: 1, price: 899.5 }, { quantity: 3, price: 145 }]
  assert.deepEqual(computeTotals(items, 'percent', 5, 16), { subtotal: 4006.56, discount: 200.33, tax: 609, total: 4415.23 })
  assert.deepEqual(computeTotals(items, 'amount', 6.56, 0), { subtotal: 4006.56, discount: 6.56, tax: 0, total: 4000 })
  assert.equal(computeTotals(items, 'amount', 99999, 16).total, 0)
  assert.equal(computeTotals(items, 'percent', 150, 16).total, 0)
  assert.equal(computeTotals(items, 'percent', 0, 8).tax, 320.52)
})

test('totales: sin errores de redondeo de punto flotante', () => {
  assert.equal(computeTotals([{ quantity: 3, price: 0.1 }], 'percent', 0, 0).total, 0.3)
  // 1.5 × 33.33 = 49.995 → $50.00 (medio centavo hacia arriba), + IVA $8.00
  assert.equal(computeTotals([{ quantity: 1.5, price: 33.33 }], 'percent', 0, 16).total, 58)
  assert.equal(computeTotals([{ quantity: 0.333, price: 10.05 }], 'percent', 0, 0).total, 3.35)
  assert.equal(computeTotals([{ quantity: 1.005, price: 100 }], 'percent', 0, 0).total, 100.5)
})

test('renglones: limpia y redondea; rechaza lo inválido', () => {
  const ok = parseItems([{ description: 'Vinílica', quantity: '2', unit: ' cubeta ', price: '1336.034' }, { description: '', quantity: 0, price: 0 }])
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.items[0], { description: 'Vinílica', quantity: 2, unit: 'cubeta', price: 1336.03 })
  assert.equal(isFilled(ok.items[1]), false)
  assert.equal(parseItems({}).ok, false)
  assert.equal(parseItems([{ description: 'x', quantity: -1, price: 1 }]).ok, false)
  assert.equal(parseItems([{ description: 'x', quantity: 1, price: 'abc' }]).ok, false)
  assert.equal(parseItems(Array.from({ length: 101 }, () => ({}))).ok, false)
})

test('renglones del catálogo: conservan el producto y si su precio es de la principal', () => {
  const id = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE'
  const { items } = parseItems([
    { description: 'Vinílica', quantity: 1, unit: 'galón', price: 716.38, product_id: id, fallback: true },
    { description: 'Mano de obra', quantity: 1, unit: 'servicio', price: 2500, product_id: 'no-es-un-id', fallback: true },
    { description: 'Rodillo', quantity: 2, unit: 'pza', price: 74.14, product_id: id, fallback: 'sí' },
  ])
  assert.deepEqual(items[0], { description: 'Vinílica', quantity: 1, unit: 'galón', price: 716.38, product_id: id.toLowerCase(), fallback: true })
  assert.deepEqual(items[1], { description: 'Mano de obra', quantity: 1, unit: 'servicio', price: 2500 })
  assert.equal(items[2].fallback, undefined)
})

test('ajustes: valores por defecto y validación', () => {
  assert.deepEqual(parseQuoteSettings(null), { validDays: 15, terms: DEFAULT_TERMS, taxDefault: true, taxRate: 16, rfc: '', legalName: '' })
  assert.equal(parseQuoteSettings({ validDays: 0, taxRate: 8 }).validDays, 15)
  assert.equal(parseQuoteSettings({ taxRate: 8 }).taxRate, 8)
  assert.equal(parseQuoteSettings({ terms: '' }).terms, '')
  const base = { validDays: 30, terms: 'Pago de contado', taxDefault: false, taxRate: 8, rfc: 'plp010101ab1', legalName: 'Pinturas SA' }
  assert.deepEqual(validateQuoteSettings(base), { ok: true, value: { ...base, rfc: 'PLP010101AB1' } })
  assert.equal(validateQuoteSettings({ ...base, rfc: 'NO-ES-RFC' }).ok, false)
  assert.equal(validateQuoteSettings({ ...base, taxRate: 10 }).ok, false)
  assert.equal(validateQuoteSettings({ ...base, validDays: 400 }).ok, false)
})

test('estado: una enviada pasa a Vencida después de su fecha', () => {
  assert.equal(displayStatus('sent', '2026-11-16', '2026-11-17'), 'expired')
  assert.equal(displayStatus('sent', '2026-11-17', '2026-11-17'), 'sent')
  assert.equal(displayStatus('accepted', '2026-01-01', '2026-11-17'), 'accepted')
  assert.equal(displayStatus('draft', '2026-01-01', '2026-11-17'), 'draft')
})

test('formatos: dinero, folio, fechas, archivo y mensaje de WhatsApp', () => {
  assert.equal(fmtMoney(3099.6), '$3,099.60')
  assert.equal(fmtMoney(0), '$0.00')
  assert.equal(folioLabel(31), '#31')
  assert.equal(folioLabel(0), 'Nueva')
  assert.equal(fmtLongDate('2025-09-18'), '18 de septiembre de 2025')
  assert.equal(addDaysIso('2026-11-17', 15), '2026-12-02')
  assert.equal(pdfFilename(31, 'IPESA Lomas de Angelópolis'), 'Cotizacion-31-IPESA-Lomas-de-Angelopolis.pdf')
  assert.equal(whatsappMessage({ folio: 31, client_name: 'Juan Pérez', total: 3099.6 }, 'IPESA', 'https://x/c/1'),
    'Hola Juan, te comparto la cotización #31 de IPESA por $3,099.60. Puedes verla y descargarla aquí: https://x/c/1')
  assert.deepEqual(storeAddressLines({ address: 'Hidalgo 31', city: 'Puebla', state: 'Puebla' }), ['Hidalgo 31', 'Puebla, México'])
  assert.deepEqual(storeAddressLines({ address: null, city: 'Cholula', state: 'Puebla' }), ['Cholula, Puebla, México'])
})

test('tipo de actividad en Comercial según cómo se envió', () => {
  assert.equal(activityKindFor('correo'), 'correo')
  assert.equal(activityKindFor('en_persona'), 'visita')
  assert.equal(activityKindFor(null), 'visita')
  for (const via of ['whatsapp', 'chat', 'compartir', 'enlace']) assert.equal(activityKindFor(via), 'whatsapp')
})

test('una cotización subida: «subida» en la app, «Cotización» para el cliente', () => {
  const { clientQuoteName } = require('../lib/quotes.ts')
  assert.equal(folioLabel(null), 'subida')
  assert.equal(clientQuoteName(31), 'Cotización #31')
  assert.equal(clientQuoteName(null), 'Cotización')
  assert.equal(whatsappMessage({ folio: null, client_name: 'Ana', total: 1500 }, 'Pinturas', 'https://x/c/2'),
    'Hola Ana, te comparto la cotización de Pinturas por $1,500.00. Puedes verla y descargarla aquí: https://x/c/2')
})

test('archivo de una cotización subida: PDF, JPG o PNG de hasta 10 MB', () => {
  const { quoteFileMime, quoteFileProblem, QUOTE_FILE_PATH, MAX_QUOTE_FILE } = require('../lib/quoteFiles.ts')
  assert.equal(quoteFileMime('Cotizacion.PDF', ''), 'application/pdf')
  assert.equal(quoteFileMime('foto.jpeg', ''), 'image/jpeg')
  assert.equal(quoteFileMime('x', 'image/png'), 'image/png')
  assert.equal(quoteFileMime('hoja.xlsx', ''), null)
  assert.equal(quoteFileProblem({ name: 'a.pdf', type: 'application/pdf', size: 2048 }), null)
  assert.match(quoteFileProblem({ name: 'a.docx', type: '', size: 2048 }), /PDF o una foto/)
  assert.match(quoteFileProblem({ name: 'a.pdf', type: 'application/pdf', size: MAX_QUOTE_FILE + 1 }), /10 MB/)
  assert.match(quoteFileProblem({ name: 'a.pdf', type: 'application/pdf', size: 0 }), /vacío/)
  const store = '11111111-1111-4111-8111-111111111111'
  assert.ok(QUOTE_FILE_PATH.test(`${store}/22222222-2222-4222-8222-222222222222.pdf`))
  assert.ok(!QUOTE_FILE_PATH.test(`${store}/../22222222-2222-4222-8222-222222222222.pdf`))
  assert.ok(!QUOTE_FILE_PATH.test(`${store}/22222222-2222-4222-8222-222222222222.exe`))
})

test('correo de cotización: cierra con la firma de Correo o, sin ella, con la tienda', () => {
  const { emailMessage } = require('../lib/quotes.ts')
  const plain = emailMessage({ client_name: 'Jorge López' }, 'IPESA Lomas')
  assert.match(plain, /^Hola Jorge:\n\n/)
  assert.match(plain, /Quedo al pendiente de cualquier duda\.\n\nIPESA Lomas$/)
  // Firma en blanco: igual que sin firma
  assert.equal(emailMessage({ client_name: 'Jorge López' }, 'IPESA Lomas', '  \n '), plain)
  const signed = emailMessage({ client_name: '' }, 'IPESA Lomas', ' Ysmael Paredes\nIPESA Lomas de Angelópolis \n')
  assert.match(signed, /^Hola:\n\n/)
  assert.match(signed, /cualquier duda\.\n\n--\nYsmael Paredes\nIPESA Lomas de Angelópolis$/)
})

test('correo de cotización: el resumen va antes de la firma (la última línea «--»)', () => {
  const { splitSignature } = require('../lib/quotes.ts')
  assert.deepEqual(splitSignature('Hola:\n\nAdjunto.\n\n--\nYsmael\nVentas'), { body: 'Hola:\n\nAdjunto.', signature: 'Ysmael\nVentas' })
  // «-- » con espacio (el separador estándar) y varias: cuenta la última
  assert.deepEqual(splitSignature('Hola\n--\nnota\n\n-- \nYsmael'), { body: 'Hola\n--\nnota', signature: 'Ysmael' })
  // Sin firma, o con la línea «--» y nada debajo: todo es el mensaje
  assert.deepEqual(splitSignature('Hola:\n\nIPESA Lomas'), { body: 'Hola:\n\nIPESA Lomas', signature: '' })
  assert.deepEqual(splitSignature('Hola\n--\n  '), { body: 'Hola\n--', signature: '' })
  // Un guion largo en el texto no es firma
  assert.deepEqual(splitSignature('Precio -- neto\nGracias'), { body: 'Precio -- neto\nGracias', signature: '' })
})

// ─── El cliente de una cotización ya enviada (PATCH /api/data/quotes/[id]) ──
const [ID, TEO, ANA] = ['1', '2', '3'].map(n => `00000000-0000-4000-8000-00000000000${n}`)

/** Guarda `body` en una cotización con esos datos; regresa la respuesta y lo que se le pidió a la base. */
async function patchQuote(row, body) {
  const saved = { id: ID, status: 'sent', sent_via: 'correo', contact_id: null, activity_id: null, sale_activity_id: null, file_path: null, total: 100, issued_on: '2026-12-29', ...row }
  const calls = []
  const query = { eq: () => query, in: () => query, select: () => query, maybeSingle: async () => ({ data: saved, error: null }) }
  const db = {
    from: table => ({ update: changes => { calls.push(['update', table]); Object.assign(saved, changes); return query } }),
    rpc: async (name, args) => { calls.push([name, args.p_via, args.p_kind]); return { data: { ...saved, activity_id: 'a1' }, error: null } },
  }
  const json = (d, init) => ({ status: init?.status ?? 200, body: d })
  const { PATCH } = loadIsolated('app/api/data/quotes/[id]/route.ts', {
    real: ['@/lib/phone', '@/lib/quotes'],
    mocks: {
      'next/server': { NextResponse: { json } },
      '@/lib/storeContext': { getDb: () => db, getUserNameMap: async () => new Map(), requireStore: async () => ({ storeId: 's', uid: 'u', store: {} }) },
      '@/lib/commercialServer': { getVisibleContact: async () => ({ id: TEO }) },
      '@/lib/validation': { isUUID: () => true, readJson: async r => r, jsonError: (error, status = 400) => json({ error }, { status }), serverError: (_, e) => { throw e } },
      '@/lib/whatsappSafety': {}, '@/lib/quoteFilesServer': {},
      '@/lib/quotesServer': {
        getQuote: async () => ({ ...saved }), parseQuoteInput: data => ({ ok: true, data }), clientFromContact: async () => ({ client_name: 'Teo' }),
        totalsFor: q => ({ total: q.total }), quoteToClient: q => q, storeToday: () => '2026-12-29',
      },
    },
    globals: { Date, Map, Object, Number, Response },
  })
  return { ...await PATCH(body, { params: Promise.resolve({ id: ID }) }), calls }
}

test('una enviada que ya se registró con su cliente no se pasa a otro ni se queda sin él', async () => {
  for (const contact_id of [ANA, null]) {
    const r = await patchQuote({ contact_id: TEO, activity_id: 'a1' }, { contact_id })
    assert.deepEqual([r.status, r.calls.length], [409, 0])
    assert.match(r.body.error, /duplícala/)
  }
  // El editor siempre manda el cliente: con el mismo, guarda normal
  assert.equal((await patchQuote({ contact_id: TEO, activity_id: 'a1' }, { contact_id: TEO, notes: 'x' })).status, 200)
  // En borrador todavía se puede cambiar
  const draft = await patchQuote({ status: 'draft', contact_id: TEO }, { contact_id: ANA })
  assert.deepEqual([draft.status, draft.calls], [200, [['update', 'quotes']]])
})

test('se mandó sin elegir contacto: al ponérselo queda registrada con él', async () => {
  const r = await patchQuote({}, { contact_id: TEO })
  assert.deepEqual(r.calls, [['update', 'quotes'], ['send_quote', 'correo', 'correo']])
  assert.deepEqual([r.status, r.body.quote.activity_id], [200, 'a1'])
})
