// Los números del Inicio (lib/monthlyNumbers.ts) y la lista de Mi día (lib/dashboard.ts).
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('./register-typescript.cjs')
const { addUp, byMonth, changeOf, daysLabel, lastMonths, metricText, monthTitle, shortPesos, shownMonths } = require('../lib/monthlyNumbers.ts')
const { dayItems, dueReminders } = require('../lib/dashboard.ts')

const row = (month, user, n = {}) => ({ month, user, sold: 0, sales: 0, quoted: 0, quotes: 0, calls: 0, effectiveCalls: 0, effective: 0, ...n })
const plain = v => v.replace(/\s/g, ' ')

test('los últimos meses cruzan el año, también en un día 31', () => {
  assert.deepEqual(lastMonths('2027-01-31', 3), ['2026-11', '2026-12', '2027-01'])
  assert.deepEqual(lastMonths('2026-12-21', 13).at(0), '2025-12')
})

test('suma a todo el equipo o a una persona; un mes sin nada va en ceros', () => {
  const rows = [row('2026-11', 'a', { sold: 100, sales: 1 }), row('2026-11', null, { sold: 50, sales: 1 }), row('2026-12', 'b', { calls: 4 })]
  assert.equal(addUp(rows).sold, 150)
  assert.equal(addUp(rows, 'a').sold, 100)
  assert.deepEqual(byMonth(rows, ['2026-10', '2026-11', '2026-12']).map(n => [n.sold, n.calls]), [[0, 0], [150, 0], [0, 4]])
})

test('la gráfica empieza donde hay datos, con seis meses como mínimo', () => {
  const months = lastMonths('2026-12-21', 12)
  assert.equal(shownMonths([row('2026-01', 'a')], months).length, 12)
  assert.equal(shownMonths([row('2026-04', 'a')], months)[0], '2026-04')
  assert.equal(shownMonths([row('2026-11', 'a')], months)[0], '2026-07')
  assert.equal(shownMonths([], months).length, 6)
})

test('la comparación: sube, baja, igual o sin nada antes', () => {
  assert.deepEqual(changeOf(112, 100), { dir: 'up', pct: 12 })
  assert.deepEqual(changeOf(50, 100), { dir: 'down', pct: 50 })
  assert.deepEqual(changeOf(1001, 1000), { dir: 'up', pct: 1 }, 'nunca «0 %» con flecha')
  assert.deepEqual(changeOf(7, 7), { dir: 'same', pct: 0 })
  assert.deepEqual(changeOf(7, 0), { dir: 'up', pct: null })
  assert.deepEqual(changeOf(0, 0), { dir: 'same', pct: null })
})

test('textos: pesos cortos, días comparados y nombre del mes', () => {
  assert.deepEqual([850, 1500, 9_949, 9_950, 486_300, 999_499, 999_500, 1_240_000, 14_449_665].map(shortPesos).map(plain),
    ['$850', '$1.5 mil', '$9.9 mil', '$10 mil', '$486 mil', '$999 mil', '$1 M', '$1.24 M', '$14.4 M'])
  assert.equal(daysLabel('2026-11-01', '2026-11-21'), '1 al 21 nov')
  assert.equal(daysLabel('2026-11-01', '2026-11-01'), '1 nov')
  assert.equal(monthTitle('2026-12'), 'Diciembre 2026')
})

test('cada cifra se explica sola, también en ceros y en singular', () => {
  const sub = (m, n) => metricText(m, row('', '', n)).sub
  assert.equal(sub('sold', { sold: 500, sales: 1 }), '1 venta')
  assert.equal(sub('sold', {}), 'Sin ventas')
  assert.equal(sub('quotes', { quotes: 3 }), 'Sin monto')
  assert.equal(sub('effectiveCalls', { calls: 684, effectiveCalls: 312 }), '46 % de 684 hechas')
  assert.equal(sub('effectiveCalls', {}), 'Sin llamadas', 'sin dividir entre cero')
  assert.equal(sub('effective', { effective: 418, effectiveCalls: 312 }), '106 por otros medios')
  assert.equal(metricText('sold', row('', '', { sold: 1000, sales: 4 })).more, '4 ventas · promedio $250')
})

// ─── Mi día ──────────────────────────────────────────────────────────────────

const now = new Date('2026-12-21T10:00:00')
const call = (id, when = 'today') => ({ id, name: id, action: null, when })
const chat = phone => ({ phone, name: null, text: '', at: '2026-12-21T09:00:00' })
const reminder = (id, fecha_recordatorio, completado = false) => ({ id, fecha_recordatorio, completado, nota: id, lead_name: '' })
const keys = list => list.map(x => x.key)

test('en la agenda de hoy: vencidos y de hoy, sin completados ni de mañana', () => {
  const list = [reminder('tarde', '2026-12-21T16:00:00'), reminder('ayer', '2026-12-20T09:00:00'), reminder('mañana', '2026-12-22T09:00:00'), reminder('hecho', '2026-12-21T08:00:00', true)]
  assert.deepEqual(dueReminders(list, now).map(r => r.id), ['ayer', 'tarde'])
})

test('Mi día intercala: muchas llamadas no tapan un chat ni un recordatorio', () => {
  const calls = Array.from({ length: 8 }, (_, i) => call(`c${i}`, 'late'))
  const all = { calls, chats: [chat('1')], reminders: [reminder('r', '2026-12-21T09:00:00')] }
  assert.deepEqual(keys(dayItems(all, now, null, 5)), ['c-c0', 'w-1', 'r-r', 'c-c1', 'c-c2'])
  assert.deepEqual(keys(dayItems(all, now, 'chat', 5)), ['w-1'])
  assert.equal(dayItems(all, now, 'call', 5).length, 5)
  assert.equal(dayItems(all, now, 'reminder', 5)[0].late, true)
})

test('los contactos nuevos solo llenan lo que sobra', () => {
  const all = { calls: [call('hoy'), call('nuevo', 'new')], chats: [chat('1')], reminders: [] }
  assert.deepEqual(keys(dayItems(all, now, null, 8)), ['c-hoy', 'w-1', 'c-nuevo'])
  assert.deepEqual(keys(dayItems(all, now, null, 2)), ['c-hoy', 'w-1'])
  assert.deepEqual(dayItems({ calls: [], chats: [], reminders: [] }, now, null, 8), [])
})
