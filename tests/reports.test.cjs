require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  parseFilters, filtersQuery, resolveRange, rangeLabel, rangeSpan, activeFilterCount, bucketFor, bucketStart, bucketLabel,
  bucketsFor, effectiveBucket, groupsFor, effectiveGroup, bucketName, DEFAULT_FILTERS, REPORT_THEMES, parseTheme, periodColumns,
} = require('../lib/reports.ts')
const { performanceDays } = require('../lib/exportSheets.ts')

const UUID = '0b6f2c1e-1111-4a2b-9c3d-123456789abc'
const sp = q => new URLSearchParams(q)
const range = (period, today, extra = {}) => resolveRange({ ...DEFAULT_FILTERS, period, ...extra }, today)

test('Reportes: los filtros de la dirección se leen y se vuelven a escribir igual', () => {
  assert.deepEqual(parseFilters(sp('')), DEFAULT_FILTERS)
  const f = parseFilters(sp(`period=custom&from=2026-11-03&to=2026-11-21&compare=0&sellers=${UUID},nope&zone=Centro&segment=Pintores`))
  assert.deepEqual(f, { period: 'custom', from: '2026-11-03', to: '2026-11-21', compare: false, sellers: [UUID], zone: 'Centro', segment: 'Pintores', group: '', bucket: '' })
  assert.equal(filtersQuery(f), `period=custom&from=2026-11-03&to=2026-11-21&compare=0&sellers=${UUID}&zone=Centro&segment=Pintores`)
  // Lo que es el valor de siempre no va en la dirección
  assert.equal(filtersQuery(DEFAULT_FILTERS), '')
  // Lo que no se entiende se queda en su valor de siempre
  assert.deepEqual(parseFilters(sp('period=siglo&from=2026-02-30&to=ayer')), DEFAULT_FILTERS)
  assert.equal(activeFilterCount(f), 3)
})

test('Reportes: este mes va del 1 al día de hoy y se compara con los mismos días del pasado', () => {
  assert.deepEqual(range('month', '2026-11-22'),
    { from: '2026-11-01', to: '2026-11-30', end: '2026-11-22', prevFrom: '2026-10-01', prevEnd: '2026-10-22', partial: true })
  // Marzo 30 contra febrero: se topa en el último día de febrero
  assert.equal(range('month', '2026-03-30').prevEnd, '2026-02-28')
})

test('Reportes: hoy, la semana, el mes pasado y el año', () => {
  assert.deepEqual(range('today', '2026-11-22'),
    { from: '2026-11-22', to: '2026-11-22', end: '2026-11-22', prevFrom: '2026-11-21', prevEnd: '2026-11-21', partial: false })
  // 2026-11-19 es jueves: la semana empieza el lunes 16
  const week = range('week', '2026-11-19')
  assert.deepEqual([week.from, week.to, week.end, week.prevFrom, week.prevEnd], ['2026-11-16', '2026-11-22', '2026-11-19', '2026-11-09', '2026-11-12'])
  assert.deepEqual(range('last_month', '2026-11-22'),
    { from: '2026-10-01', to: '2026-10-31', end: '2026-10-31', prevFrom: '2026-09-01', prevEnd: '2026-09-30', partial: false })
  const year = range('year', '2026-11-22')
  assert.deepEqual([year.from, year.to, year.end, year.prevFrom, year.prevEnd], ['2026-01-01', '2026-12-31', '2026-11-22', '2025-01-01', '2025-11-22'])
})

test('Reportes: las fechas elegidas se comparan con los mismos días justo antes', () => {
  assert.deepEqual(range('custom', '2026-11-22', { from: '2026-11-10', to: '2026-11-16' }),
    { from: '2026-11-10', to: '2026-11-16', end: '2026-11-16', prevFrom: '2026-11-03', prevEnd: '2026-11-09', partial: false })
  // Un rango que llega al futuro se cuenta hasta hoy
  const open = range('custom', '2026-11-22', { from: '2026-11-20', to: '2026-11-30' })
  assert.deepEqual([open.end, open.prevFrom, open.prevEnd, open.partial], ['2026-11-22', '2026-11-17', '2026-11-19', true])
  // Al revés, en el futuro o de más de un año: no sirve
  assert.equal(range('custom', '2026-11-22', { from: '2026-11-16', to: '2026-11-10' }), null)
  assert.equal(range('custom', '2026-11-22', { from: '2026-12-01', to: '2026-12-05' }), null)
  assert.equal(range('custom', '2026-11-22', { from: '2025-01-01', to: '2026-11-01' }), null)
  assert.equal(range('custom', '2026-11-22', { from: '', to: '' }), null)
})

test('Reportes: cómo se nombra el periodo', () => {
  const today = '2026-11-22'
  assert.equal(rangeLabel('month', range('month', today), today), 'Este mes · 1 al 22 nov')
  assert.equal(rangeLabel('last_month', range('last_month', today), today), 'Mes pasado · octubre')
  assert.equal(rangeLabel('today', range('today', today), today), 'Hoy · 22 nov')
  assert.equal(rangeSpan({ from: '2026-10-28', end: '2026-11-03' }, today), '28 oct al 3 nov')
  assert.equal(rangeSpan({ from: '2025-12-28', end: '2026-01-03' }, today), '28 dic 2025 al 3 ene')
})

test('Reportes: las columnas van por día, semana o mes según lo largo del periodo', () => {
  assert.equal(bucketFor(22), 'day')
  assert.equal(bucketFor(62), 'day')
  assert.equal(bucketFor(120), 'week')
  assert.equal(bucketFor(326), 'month')
  assert.equal(bucketStart('2026-11-19', 'week'), '2026-11-16')
  assert.equal(bucketStart('2026-11-19', 'month'), '2026-11-01')
  assert.equal(bucketLabel('2026-11-16', 'week'), '16 nov')
  assert.equal(bucketLabel('2026-11-01', 'month'), 'nov')
  assert.equal(bucketLabel('2026-11-09', 'day'), '9')
})

test('Reportes: «Agrupado por» y por día, semana o mes viajan en la dirección', () => {
  const f = parseFilters(sp('group=zona&bucket=week'))
  assert.equal(f.group, 'zona')
  assert.equal(f.bucket, 'week')
  assert.equal(filtersQuery(f), 'group=zona&bucket=week')
  // Lo que no existe se queda en el de siempre
  const bad = parseFilters(sp('group=color&bucket=hora'))
  assert.equal(bad.group, '')
  assert.equal(bad.bucket, '')
  // No cuentan como filtros del panel
  assert.equal(activeFilterCount(f), 0)
})

test('Reportes: por día, semana o mes solo lo que cabe en el periodo', () => {
  assert.deepEqual(bucketsFor(1), ['day'])
  assert.deepEqual(bucketsFor(7), ['day'])
  assert.deepEqual(bucketsFor(29), ['day', 'week'])
  assert.deepEqual(bucketsFor(60), ['day', 'week', 'month'])
  assert.deepEqual(bucketsFor(333), ['week', 'month'])
  // El elegido si cabe; si no, el de siempre
  assert.equal(effectiveBucket('week', 29), 'week')
  assert.equal(effectiveBucket('month', 29), 'day')
  assert.equal(effectiveBucket('day', 333), 'month')
  assert.equal(effectiveBucket('', 120), 'week')
})

test('Reportes: el vendedor no agrupa por vendedor', () => {
  assert.deepEqual(groupsFor(true), ['vendedor', 'fecha', 'zona', 'segmento'])
  assert.deepEqual(groupsFor(false), ['fecha', 'zona', 'segmento'])
  assert.equal(effectiveGroup('', true), 'vendedor')
  assert.equal(effectiveGroup('', false), 'fecha')
  assert.equal(effectiveGroup('vendedor', false), 'fecha')
  assert.equal(effectiveGroup('zona', false), 'zona')
})

test('Reportes: cómo se llama cada fecha en la tabla', () => {
  assert.equal(bucketName('2026-11-22', 'day', '2026-11-29'), '22 nov')
  assert.equal(bucketName('2026-11-16', 'week', '2026-11-29'), 'Semana del 16 nov')
  assert.equal(bucketName('2026-11-01', 'month', '2026-11-29'), 'Noviembre')
  assert.equal(bucketName('2025-12-01', 'month', '2026-11-29'), 'Diciembre 2025')
})

test('Reportes: el Excel de Desempeño trae lo vendido cada día y acumulado', () => {
  const rows = performanceDays({
    series: { axis: ['2026-11-01', '2026-11-02', '2026-11-03'], sold: [100, 100, 350.5], prevSold: [50, 80, 90], activity: [] },
  })
  assert.deepEqual(rows.map(r => [r.day, r.sold, r.sum, r.prev]),
    [['2026-11-01', 100, 100, 50], ['2026-11-02', 0, 100, 80], ['2026-11-03', 250.5, 350.5, 90]])
  // Los días que aún no llegan no salen
  assert.equal(performanceDays({ series: { axis: ['2026-11-01', '2026-11-02'], sold: [10, null], prevSold: [], activity: [] } }).length, 1)
})

test('Reportes: las columnas de Vendido se agrupan para caber en su tarjeta', () => {
  const axis = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10))
  // Un mes: una por día, sin los días que no han llegado
  assert.deepEqual(periodColumns(axis('2026-12-01', 5), [100, 100, 250, null, null]), [100, 0, 150])
  // Un año: una por mes, y la suma no cambia
  const year = axis('2026-01-01', 365)
  const byMonth = periodColumns(year, year.map((_, i) => (i + 1) * 10))
  assert.equal(byMonth.length, 12)
  assert.deepEqual(byMonth.slice(0, 2), [310, 280])
  assert.equal(byMonth.reduce((a, b) => a + b, 0), 3650)
  // Tres meses: una por semana
  assert.ok(periodColumns(axis('2026-09-01', 91), axis('2026-09-01', 91).map((_, i) => i)).length <= 14)
  assert.deepEqual(periodColumns([], []), [])
})

test('Reportes: el tema viene de la dirección; si no es uno conocido, el primero', () => {
  assert.equal(parseTheme('clientes'), 'clientes')
  assert.equal(parseTheme(null), 'comercial')
  assert.equal(parseTheme('otro'), REPORT_THEMES[0].key)
})
