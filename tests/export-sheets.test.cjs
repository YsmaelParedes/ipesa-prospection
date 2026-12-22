// Qué lleva cada Excel que se descarga (lib/exportSheets) y que sus fórmulas y
// gráficas digan lo mismo que la pantalla.
const { importRows, readBack, tableRows, wrongCharts, wrongFormulas, XLSX } = require('./read-workbook.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const S = require('../lib/exportSheets.ts')
const { serial } = require('../lib/exportTables.ts')
const { buildContactImport, contactSheetHeaders, guessContactMapping } = require('../lib/contactSheet.ts')
const { buildImport, guessMapping, priceColumnsOf } = require('../lib/products.ts')

const store = { name: 'Pinturas Ana & Hijos', timezone: 'America/Mexico_City' }
const now = new Date('2026-12-22T20:05:00Z')
const TODAY = '2026-12-22'
const names = sheets => sheets.map(s => s.name)
const find = (sheets, name) => sheets.find(s => s.name === name)

/** Todas las fórmulas y gráficas del archivo dan lo que dicen, y Excel lo puede abrir. */
function correct(sheets, atLeast = 0) {
  const { count, wrong } = wrongFormulas(sheets)
  assert.deepEqual(wrong, [])
  assert.deepEqual(wrongCharts(sheets), [])
  assert.ok(count >= atLeast, `${count} fórmulas; se esperaban ${atLeast} o más`)
  assert.deepEqual(readBack(sheets).SheetNames, names(sheets))
  for (const s of sheets) assert.ok(s.name.length <= 31 && !/[\\/?*[\]:]/.test(s.name), s.name)
}

const counts = (calls, sold, quoted = 1000) => ({ calls, effective: 5, quotes: 4, followups: 3, sales: 2, emails: 1, quoted, sold })
const goals = { calls: 30, effective: 15, quotes: 6, followups: 10, sales: 2 }
const report = {
  scope: 'store', from: '2026-12-01', end: '2026-12-03', prevFrom: '2026-11-01', prevEnd: '2026-11-03',
  totals: counts(12, 500.5), prev: counts(8, 0), goals, compliance: 0.62, prevCompliance: 0.67,
  people: [
    { name: 'Beto', counts: counts(2, 100.25), prev: counts(4, 200), goals, compliance: 0.2 },
    { name: 'Ana', counts: counts(10, 400.25), prev: counts(4, 0), goals, compliance: 0.9 },
  ],
  quotedOutcome: { open: 600, won: 300, lost: 100 }, newClients: 3, prevNewClients: 0,
  series: { axis: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'], sold: [100, 100, 500.5, null], prevSold: [50, 80], bucket: 'day', activity: [{ start: '2026-12-01', count: 4 }, { start: '2026-12-02', count: 0 }] },
  byZone: [{ name: 'Centro', value: 300.5 }, { name: 'Cholula', value: 200 }, { name: 'Atlixco', value: 0 }],
  bySegment: [{ name: 'Pintor', value: 500.5 }],
  options: { sellers: [{ id: 'a', name: 'Ana' }] },
}
const detail = {
  quoted: [{ client: 'Hotel', seller: 'Ana', amount: 1000, at: '2026-12-02T04:30:00Z', status: 'ganada' }, { client: '=1+1', seller: 'Beto', amount: 20.5, at: '2026-12-02T18:00:00Z', status: 'abierta' }],
  sold: [{ client: 'Hotel', seller: 'Ana', amount: 500.5, at: '2026-12-03T18:00:00Z' }],
}

test('Desempeño: portada, detalle y cada fórmula con el número de la pantalla', () => {
  const sheets = S.performanceSheets(report, detail, { store, filters: { sellers: ['a'], zone: 'Centro', segment: '' }, now })
  assert.deepEqual(names(sheets), ['Resumen', 'Por vendedor', 'Por día', 'Contactos registrados', 'Por zona', 'Por segmento', 'Cotizaciones', 'Ventas'])
  correct(sheets, 40)
  const cover = sheets[0]
  assert.equal(cover.rows[2].cells[1].v, 'Pinturas Ana & Hijos · 1 al 3 dic 2026 · Vendedor: Ana · Zona: Centro · Descargado el 22 dic 2026 a las 14:05')
  // Los seis números de arriba salen de su indicador
  const cards = cover.rows[5].cells.slice(1).map((c, i) => [c.v, cover.rows[6].cells[i + 1]])
  assert.deepEqual(cards.map(([label, c]) => [label, c.v]), [['Meta cumplida', 0.62], ['Llamadas', 12], ['Contactos efectivos', 5], ['Cotizaciones', 4], ['Ventas', 2], ['Vendido', 500.5]])
  for (const [label, c] of cards) assert.equal(cover.rows[Number(c.f.slice(1)) - 1].cells[1].v, label)
  // Las reglas de color y las barras caen en los indicadores, no un renglón antes o después
  const head = cover.rows.findIndex(r => r.cells[1]?.v === 'Indicador') + 1
  assert.ok(cover.rules.some(r => r.kind === 'bar' && r.ref === `G${head + 1}:G${head + 6}`))
  assert.ok(cover.rules.some(r => r.kind === 'below' && r.ref.startsWith(`E${head + 1}:`)))
  // Dos gráficas: la línea y los vendedores con las zonas (un solo segmento no se compara)
  assert.deepEqual(cover.charts.map(c => c.title), ['Vendido acumulado, día por día', 'Vendido por vendedor', 'Vendido por zona'])
  // Ninguna gráfica se encima con otra ni con la tabla
  assert.ok(cover.charts.every(c => c.at.to.row < head), 'las gráficas terminan antes de la tabla')
})

test('Desempeño: vendedores de más a menos vendido y sin comparar contra cero', () => {
  const sheets = S.performanceSheets(report, detail, { store, now })
  const rows = tableRows(find(sheets, 'Por vendedor'))
  assert.deepEqual(rows.map(r => [r.Vendedor, r.Vendido, r['Meta cumplida'], r.Cambio]), [['Ana', 400.25, 0.9, null], ['Beto', 100.25, 0.2, 100.25 / 200 - 1]])
  assert.equal(find(sheets, 'Por vendedor').rows[3].cells[0].v, 'Total de la tienda')
  // La fecha es la de la tienda: 04:30 UTC del día 2 todavía es el día 1
  assert.equal(tableRows(find(sheets, 'Cotizaciones'))[0].Fecha, serial('2026-12-01T22:30'))
  assert.deepEqual(tableRows(find(sheets, 'Por zona')).map(r => r.Zona), ['Centro', 'Cholula'])
})

test('Mi avance: sin la hoja del equipo, y un periodo sin nada también abre', () => {
  const zero = { ...counts(0, 0, 0), effective: 0, quotes: 0, followups: 0, sales: 0, emails: 0 }
  const sheets = S.performanceSheets({
    ...report, scope: 'mine', totals: zero, prev: zero, goals: { calls: 0, effective: 0, quotes: 0, followups: 0, sales: 0 }, compliance: 0, prevCompliance: 0,
    people: [{ name: 'Ana', counts: zero, goals, compliance: 0 }], byZone: [], bySegment: [], quotedOutcome: undefined, newClients: undefined,
    series: { axis: ['2026-12-22'], sold: [0], prevSold: [], activity: [] },
  }, { quoted: [], sold: [] }, { store: {}, now })
  assert.equal(sheets[0].rows[1].cells[1].v, 'Mi avance')
  assert.ok(!names(sheets).includes('Por vendedor'))
  assert.deepEqual(sheets[0].charts, [])
  assert.equal(find(sheets, 'Ventas').rows.at(-1).cells[0].v, 'Sin ventas en este periodo.')
  correct(sheets)
})

test('Equipo hoy: quien va mejor, primero', () => {
  const d = { today: TODAY, people: [{ name: 'Ana', day: counts(1, 0), goals, dayCompliance: 0.1 }, { name: 'Beto', day: counts(9, 50), goals, dayCompliance: 0.8 }], team: { day: counts(10, 50), goals, compliance: 0.45 } }
  const sheet = S.teamTodaySheet(d, store, now)
  correct([sheet])
  assert.deepEqual(tableRows(sheet).map(r => [r.Vendedor, r['Meta del día']]), [['Beto', 0.8], ['Ana', 0.1]])
  assert.equal(sheet.rows[3].cells[0].v, 'Todo el equipo')
})

const opportunity = fields => ({ key: 'k', id: '1', stage: 'cotizacion', name: 'Ana', company: null, phone: '522221112233', segment: 'Hotel', zone: 'Centro', owner_id: '1', owner_name: 'Beto', amount: 1000, folio: 7, note: null, next_action: 'Llamar', next_action_at: '2026-12-24', days_idle: 2, quoted_on: '2026-12-01', closed_on: null, ...fields })

test('Oportunidades: lo que se ve y cuánto suma cada avance y cada vendedor', () => {
  const list = [opportunity({}), opportunity({ stage: 'ganada', amount: 500.5, closed_on: '2026-12-10' }), opportunity({ stage: 'contactado', amount: null, folio: null, owner_name: null, company: 'Hotel Sol' })]
  const sheets = S.opportunitySheets(list, store, now)
  assert.deepEqual(names(sheets), ['Oportunidades', 'Por avance', 'Por vendedor'])
  correct(sheets, 20)
  assert.deepEqual(tableRows(sheets[1]).map(r => [r.Avance, r.Oportunidades, r.Monto]), [['Contactado', 1, 0], ['Cotización', 1, 1000], ['Ganada', 1, 500.5]])
  assert.deepEqual(tableRows(sheets[2]).map(r => r.Vendedor), ['Beto', 'Sin asignar'])
  const [open, won, company] = tableRows(sheets[0])
  assert.equal(open['Teléfono'], '2221112233')
  assert.equal(open.Fecha, serial('2026-12-24'))
  assert.equal(won['Próximo seguimiento'], null)   // ya se cerró
  assert.deepEqual([company.Cliente, company.Contacto], ['Hotel Sol', 'Ana'])
  // De una sola persona no hace falta su hoja; sin ninguna, el archivo abre
  assert.deepEqual(names(S.opportunitySheets(list.slice(0, 2), store, now)), ['Oportunidades', 'Por avance'])
  correct(S.opportunitySheets([], store, now))
})

const quote = fields => ({
  folio: 12, client_name: 'Hotel Sol', client_phone: '2221112233', client_email: 'a@b.mx', status: 'sent', issued_on: '2026-12-01', valid_until: '2026-12-31',
  items: [{ description: 'Vinílica', quantity: 3, unit: 'cubeta', price: 100.5 }, { description: '', quantity: 1, unit: '', price: 0 }],
  subtotal: '301.50', discount: 0, tax: '48.24', total: '349.74', notes: 'Precios en pesos', sent_at: '2026-12-02T01:00:00Z', viewed_at: null, user_name: 'Ana', ...fields,
})

test('Cotizaciones: sus estados, cada producto y los archivos subidos', () => {
  const quotes = [quote({}), quote({ folio: 13, valid_until: '2026-12-05' }), quote({ folio: null, file_name: 'vieja.pdf', status: 'accepted', total: 1000 })]
  const sheets = S.quoteSheets(quotes, TODAY, { store, report: true, filters: S.quoteFilters('period=month&q=hotel', quotes), now })
  assert.deepEqual(names(sheets), ['Cotizaciones', 'Por estado', 'Productos cotizados'])
  correct(sheets, 15)
  const [sent, expired, file] = tableRows(sheets[0])
  assert.deepEqual([sent.Estado, expired.Estado, file.Estado], ['Enviada', 'Vencida', 'Aceptada'])
  assert.deepEqual([sent.Total, sent.Enviada, sent.Productos], [349.74, serial('2026-12-01T19:00'), '3 cubeta Vinílica a $100.50'])
  assert.deepEqual([file.Folio, file.Productos], ['Subida', 'Archivo subido: vieja.pdf'])
  assert.deepEqual(tableRows(sheets[2]).map(r => [r.Producto, r['Importe sin IVA'], r.Folio]), [['Vinílica', 301.5, 12], ['Vinílica', 301.5, 13]])
  assert.match(sheets[0].rows[2].cells[0].v, /Este mes · Busca «hotel»/)
  correct(S.quoteSheets([], TODAY, { store, report: true, now }))
})

const contact = fields => ({
  id: 'c1', name: 'Ana López', phone: '522221112233', email: 'ana@correo.mx', company: 'Pinturas Ana', segment: 'Pintor', acquisition_channel: 'Visita',
  zone: 'Cholula', address: 'Calle 1', colonia: 'Centro', postal_code: '02000', line_type: 'whatsapp', commercial_status: 'cotizacion', owner_name: 'Sofía',
  next_action: 'Llamar', next_action_at: '2026-12-15', last_note: '=Pidió precio\ny crédito', created_at: '2026-12-01T05:00:00Z', ...fields,
})
const lists = [{ id: 'pub', name: 'Público', is_main: true }, { id: 'apl', name: 'Aplazo', is_main: false }]
const product = fields => ({ id: 'p1', kind: 'product', name: 'Rodillo', ext_key: null, sku: '0012', barcode: '7501411115640', category: 'COMPLEMENTOS', brand: null, unit: 'Pieza', description: null, cost: 50.5, tax_rate: 16, stock: 3, prices: { pub: 90 }, created_at: '', updated_at: '', ...fields })

test('Contactos: el archivo descargado se vuelve a subir sin perder nada', async () => {
  const sheet = S.contactsSheet([contact({}), contact({ name: 'Beto', phone: null, email: null })], { profile: 'list', timezone: store.timezone })
  const { headers, rows } = await importRows([sheet], 'Contactos')
  assert.deepEqual(headers, contactSheetHeaders('list'))
  // Los números que son texto conservan sus ceros
  assert.equal(rows[0]['C.P.'], '02000')
  assert.equal(rows[0]['Última nota'], '=Pidió precio\ny crédito')
  const plan = buildContactImport(rows, guessContactMapping(headers))
  assert.deepEqual(plan.valid, [{
    name: 'Ana López', phone: '2221112233', email: 'ana@correo.mx', company: 'Pinturas Ana', address: 'Calle 1', postal_code: '02000', segment: 'Pintor', acquisition_channel: 'Visita',
  }])
})

test('Productos: el archivo descargado se vuelve a subir, con el IVA y los ceros del SKU', async () => {
  const sheets = [S.productsSheet([product({}), product({ id: 'p2', name: 'Igualación', kind: 'service', stock: 9, tax_rate: 8, prices: { pub: 60, apl: 70 } }), product({ id: 'p3', tax_rate: 0 })], lists, { withCost: true }), S.productsHelpSheet()]
  const { headers, rows } = await importRows(sheets, 'Productos')
  const plan = buildImport(rows, guessMapping(headers), priceColumnsOf(headers), { pricesIncludeTax: true })
  assert.deepEqual(plan.lists, ['Público', 'Aplazo'])
  assert.deepEqual(plan.items[0], { name: 'Rodillo', key: 'p1', kind: 'product', sku: '0012', barcode: '7501411115640', category: 'COMPLEMENTOS', unit: 'Pieza', stock: 3, cost: 50.5, tax_rate: 16, prices: [90, null] })
  assert.deepEqual(plan.items.map(i => [i.key, i.kind, i.stock, i.tax_rate]), [['p1', 'product', 3, 16], ['p2', 'service', undefined, 8], ['p3', 'product', 3, 0]])
  // Las listas para elegir también alcanzan los renglones que se agreguen
  assert.ok(sheets[0].choices.some(c => c.options?.includes('Servicio') && c.ref.endsWith('504')))
  // Dos listas que se llaman igual no dejan el archivo sin abrir
  correct([S.productsSheet([product({})], [...lists, { id: 'x', name: 'público', is_main: false }], { withCost: false })])
})

const recipient = fields => ({
  phone: '2221234567', contactId: null, name: 'Ana', segment: 'Pintor', bucket: 'read', sentAt: '2026-11-20T16:00:00Z', updatedAt: '2026-11-20T16:05:00Z', kind: null, error: null,
  replied: false, reply: null, previousFailures: 0, lastFailedAt: null, receivedLater: false, attempts: 1, ...fields,
})
const campaign = (template, recipients) => ({ id: `${template}.1`, template, label: 'Pintor', startedAt: '2026-11-20T16:00:00Z', endedAt: '2026-11-20T16:10:00Z', recipients })

test('Campañas: varias con su total; una sola, con su gráfica y sin repetirse', () => {
  const list = [
    campaign('promo_noviembre', [recipient({ replied: true, reply: '¿Precio?' }), recipient({ bucket: 'delivered' }), recipient({ bucket: 'failed', kind: 'no_whatsapp' })]),
    campaign('aviso_tienda', [recipient({ bucket: 'failed', kind: 'other', error: 'Message failed to send' })]),
  ]
  const many = S.campaignSheets(list, store, now)
  assert.deepEqual(names(many), ['Resumen', 'Destinatarios', 'Por qué no llegaron'])
  correct(many, 12)
  assert.equal(many[0].rows[3].cells[0].v, 'Total')
  const one = S.campaignSheets(list.slice(0, 1), store, now)
  correct(one, 3)
  assert.deepEqual(one[0].rows[3].cells, [])
  assert.deepEqual(one[0].charts[0].series[0].data.values, [3, 2, 1, 1])
  // A todos les llegó: no hay hoja de motivos
  assert.deepEqual(names(S.campaignSheets([campaign('x', [recipient({})])], store, now)), ['Resumen', 'Destinatarios'])
})

const activity = fields => ({ contact_id: 'c1', contact_name: null, kind: 'llamada', result: 'cotizacion', note: '', quote_amount: '1200.50', sale_amount: null, next_action: null, next_action_at: null, created_at: '2026-12-02T01:00:00Z', user_name: 'Ana', ...fields })

test('Toda tu información: la portada dice qué trae y sus hojas se vuelven a subir', async () => {
  const parts = {
    contacts: [contact({})], activities: [activity({}), activity({ contact_id: null, contact_name: 'Don Beto' })],
    reminders: [{ reminder_date: '2026-12-24T09:30:00', lead_name: 'Ana', nota: 'Llamar', type: 'call', completado: false, completado_at: null, user_name: 'Ana' }],
    quotes: [quote({})], products: [product({})], lists, catalogs: [{ type: 'segment', label: 'Pintor' }],
  }
  const sheets = S.storeSheets(parts, TODAY, store, now)
  assert.deepEqual(names(sheets), ['Resumen', 'Contactos', 'Historial comercial', 'Agenda', 'Cotizaciones', 'Productos cotizados', 'Productos', 'Catálogos'])
  correct(sheets)
  const [cover, , history, agenda] = sheets
  // Cada enlace de la portada lleva a la hoja que nombra, con cuántos registros trae
  for (const { ref, sheet } of cover.links) {
    const [, name, count] = cover.rows[Number(ref.slice(1)) - 1].cells
    assert.deepEqual([name.v, count.v], [sheet, find(sheets, sheet).table?.count ?? 0])
  }
  assert.deepEqual(tableRows(history).map(r => r.Cliente), ['Pinturas Ana', 'Don Beto (borrado)'])
  // La hora de la agenda ya es la de la tienda
  assert.equal(tableRows(agenda)[0]['Fecha y hora'], serial('2026-12-24T09:30'))
  // Subir este mismo archivo: cada pantalla lee su hoja, no la portada
  const contacts = await importRows(sheets, 'Contactos')
  assert.equal(contacts.sheet, 'Contactos')
  assert.equal(buildContactImport(contacts.rows, guessContactMapping(contacts.headers)).valid.length, 1)
  assert.equal((await importRows(sheets, 'Productos')).rows[0].Clave, 'p1')
  // Una tienda recién abierta también la puede descargar
  correct(S.storeSheets({ contacts: [], activities: [], reminders: [], quotes: [], products: [], lists: [], catalogs: [] }, TODAY, {}, now))
})

test('las fechas son fechas de Excel; lo que no lo es se queda como texto', () => {
  const asDay = n => { const d = XLSX.SSF.parse_date_code(n); return [d.y, d.m, d.d, d.H, d.M] }
  assert.deepEqual(asDay(serial('2026-12-22')), [2026, 12, 22, 0, 0])
  assert.deepEqual(asDay(serial('2026-12-22T14:05')), [2026, 12, 22, 14, 5])
  assert.equal(serial('mañana'), null)
})
