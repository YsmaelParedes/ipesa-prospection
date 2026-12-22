require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { AGENDA_VIEWS, agendaGroups, inAgendaView, followupItem, reminderItem, itemWhen, groupOf, gapDays, monthStart, monthCells, monthLabel, fmtDayLong } = require('../lib/agenda.ts')
const { nextStepWhen } = require('../lib/contactList.ts')

// Lunes 14 de diciembre de 2026, 10:00
const TODAY = '2026-12-14'
const NOW = new Date('2026-12-14T10:00:00')
const rem = (id, fecha, o = {}) => reminderItem({ id, lead_id: null, lead_name: '', nota: id, fecha_recordatorio: fecha, completado: false, completado_at: null, type: 'call', ...o }, NOW)
const fol = (id, at) => followupItem({ id, name: id, next_action_at: at }, TODAY)

test('los grupos: vencidos (también los de hoy que ya pasaron), hoy, mañana, la semana hasta el domingo y después', () => {
  const groups = agendaGroups([
    rem('lejos', '2026-12-21T09:00:00'), rem('domingo', '2026-12-20T09:00:00'), rem('miercoles', '2026-12-16T09:00:00'),
    rem('manana', '2026-12-15T09:00:00'), rem('en-la-tarde', '2026-12-14T16:30:00'), rem('en-la-manana', '2026-12-14T09:00:00'),
    fol('seg-hoy', TODAY), fol('seg-ayer', '2026-12-13'),
  ], TODAY)
  assert.deepEqual(groups.map(g => [g.id, g.items.map(i => i.key)]), [
    ['late', ['c-seg-ayer', 'r-en-la-manana']],
    ['today', ['c-seg-hoy', 'r-en-la-tarde']],
    ['tomorrow', ['r-manana']],
    ['week', ['r-miercoles', 'r-domingo']],
    ['later', ['r-lejos']],
  ])
  assert.equal(groups.find(g => g.id === 'week').sub, 'hasta el domingo 20')
  assert.equal(groups.find(g => g.id === 'today').sub, 'lunes 14 de diciembre')
})

test('sábado y domingo: «Esta semana» no se brinca a la siguiente', () => {
  const on = (day, today) => groupOf({ day, late: false }, today)
  assert.equal(on('2026-12-20', '2026-12-19'), 'tomorrow')   // sábado → domingo
  assert.equal(on('2026-12-21', '2026-12-19'), 'later')
  assert.equal(on('2026-12-21', '2026-12-20'), 'tomorrow')   // domingo → lunes
  assert.equal(on('2026-12-22', '2026-12-20'), 'later')
})

test('un seguimiento de hoy no está vencido; uno de ayer sí', () => {
  assert.equal(fol('a', TODAY).late, false)
  assert.equal(fol('a', '2026-12-13').late, true)
})

test('cuándo toca cada renglón', () => {
  const when = (i, same) => itemWhen(i, TODAY, same)
  assert.equal(when(rem('a', '2026-12-14T09:00:00')), 'Hoy, 09:00')
  assert.equal(when(fol('a', '2026-12-13')), 'Ayer')
  assert.equal(when(fol('a', '2026-12-04')), 'Hace 10 días')
  assert.equal(when(fol('a', '2026-10-02')), '2 oct')
  assert.equal(when(rem('a', '2026-12-14T16:30:00')), '16:30')
  assert.equal(when(fol('a', TODAY)), '')
  assert.equal(when(rem('a', '2026-12-16T09:00:00')), 'mié 16, 09:00')
  assert.equal(when(rem('a', '2027-01-04T09:00:00')), 'lun 4 ene 2027, 09:00')
  assert.equal(when(rem('a', '2026-12-16T09:00:00'), true), '09:00')
})

test('el calendario va de lunes a domingo, con semanas completas', () => {
  const dec = monthStart(TODAY, 0)
  const cells = monthCells(dec)
  assert.equal(monthLabel(dec), 'Diciembre 2026')
  assert.equal(cells.length, 35)
  assert.deepEqual(cells[0], { day: '2026-11-30', date: 30, outside: true })
  assert.deepEqual(cells[1], { day: '2026-12-01', date: 1, outside: false })
  assert.equal(cells.at(-1).day, '2027-01-03')
  assert.equal(monthLabel(monthStart(TODAY, 1)), 'Enero 2027')
  assert.equal(monthLabel(monthStart('2026-01-31', 1)), 'Febrero 2026', 'desde un 31 no se salta febrero')
  assert.equal(monthCells(monthStart('2027-02-10', 0)).length, 28, 'febrero que empieza en lunes: 4 semanas')
})

test('días entre fechas y fecha larga, sin recorrerse por el horario', () => {
  assert.equal(gapDays('2026-12-31', '2026-12-14'), 17)
  assert.equal(gapDays('2026-12-01', '2026-12-14'), -13)
  assert.equal(fmtDayLong('2026-12-20'), 'domingo 20 de diciembre')
})

test('Contactos: cuándo toca el siguiente paso', () => {
  const w = day => nextStepWhen(day, TODAY)
  assert.deepEqual(w('2026-12-11'), { tone: 'late', label: 'Vencido, 11 dic' })
  assert.deepEqual(w('2026-12-13'), { tone: 'late', label: 'Vencido, 13 dic' })
  assert.deepEqual(w('2025-10-30'), { tone: 'late', label: 'Vencido, 30 oct 2025' })
  assert.deepEqual(w(TODAY), { tone: 'today', label: 'Hoy' })
  assert.deepEqual(w('2026-12-15'), { tone: 'later', label: 'Mañana' })
  assert.deepEqual(w('2026-12-18'), { tone: 'later', label: '18 dic' })
  assert.deepEqual(w('2027-01-12'), { tone: 'later', label: '12 ene 2027' })
})

test('las vistas: vencidos, hoy y próximos reparten lo pendiente sin repetir', () => {
  const items = [
    fol('ayer', '2026-12-13'), rem('ya-paso', '2026-12-14T09:00:00'), rem('en-la-tarde', '2026-12-14T16:30:00'),
    fol('hoy', TODAY), rem('manana', '2026-12-15T09:00:00'), rem('lejos', '2026-12-28T09:00:00'),
  ]
  const of = view => items.filter(i => inAgendaView(i, view, TODAY)).map(i => i.key)
  assert.deepEqual(of('vencidos'), ['c-ayer', 'r-ya-paso'])
  assert.deepEqual(of('hoy'), ['r-en-la-tarde', 'c-hoy'])
  assert.deepEqual(of('proximos'), ['r-manana', 'r-lejos'])
  assert.equal(of('pendientes').length, items.length)
  assert.equal(AGENDA_VIEWS[0].key, 'pendientes')
})
