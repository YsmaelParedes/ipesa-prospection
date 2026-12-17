// El reloj que no despierta a la base (lib/clock.ts): qué hora publica en /reloj.txt.
require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { nextDue, nextHour, nextMailCheck } = require('../lib/clock.ts')

const at = iso => Date.parse(iso)
const iso = ms => ms === null ? null : new Date(ms).toISOString()
const NOW = at('2026-12-16T18:20:30Z')  // 12:20:30 en el centro de México
const due = (reminders, moments = []) => iso(nextDue({ reminders, moments }, NOW))
const rem = (reminder_date, timezone = 'America/Mexico_City') => ({ reminder_date, stores: { timezone } })

test('sin nada con hora no hay a quién despertar', () => {
  assert.equal(due([]), null)
})

test('un recordatorio se mide con la hora local de su tienda', () => {
  assert.equal(due([rem('2026-12-16T13:00:00')]), '2026-12-16T19:00:00.000Z')
  assert.equal(due([{ reminder_date: '2026-12-16 13:00:00', stores: null }]), '2026-12-16T19:00:00.000Z')  // sin zona: México
  // La fecha menor no es la que toca antes: en Tijuana todavía son las 10:20
  assert.equal(due([rem('2026-12-16T12:30:00', 'America/Tijuana'), rem('2026-12-16T12:45:00')]), '2026-12-16T18:45:00.000Z')
})

test('gana lo primero, sea recordatorio, correo programado o revisión de correo', () => {
  assert.equal(due([rem('2026-12-16T13:00:00')], ['2026-12-16T18:40:00+00:00', '2026-12-17T14:00:00Z']), '2026-12-16T18:40:00.000Z')
  assert.equal(due([], [null]), iso(NOW))  // correo recién conectado: se revisa ya
})

test('lo que se quedó pendiente se reintenta cada minuto al principio y luego cada hora', () => {
  assert.equal(due([], ['2026-12-16T18:15:00Z']), '2026-12-16T18:15:00.000Z')
  assert.equal(due([], ['2026-12-16T17:00:00Z']), '2026-12-16T19:00:00.000Z')
  assert.equal(iso(nextHour(at('2026-12-16T19:00:00Z'))), '2026-12-16T20:00:00.000Z')
})

test('el correo nuevo se revisa a la hora en punto, de 8 a 20 h de México', () => {
  assert.equal(iso(nextMailCheck(NOW)), '2026-12-16T19:00:00.000Z')
  assert.equal(iso(nextMailCheck(at('2026-12-17T01:10:00Z'))), '2026-12-17T02:00:00.000Z')  // 19:10 → 20:00
  assert.equal(iso(nextMailCheck(at('2026-12-17T02:00:05Z'))), '2026-12-17T14:00:00.000Z')  // 20:00 → mañana a las 8
})
