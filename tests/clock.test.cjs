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

/* ── Si el Worker se detiene ─────────────────────────────────────────── */

const { workerProblem } = require('../lib/clock.ts')
const { loadIsolated } = require('./register-typescript.cjs')
const LOCAL = '2026-12-16T12:20:30'  // NOW en la hora de la tienda
const RECENT = '2026-12-16T15:00:00Z'
const pending = (reminder_date, over = {}) => ({ reminder_date, completado: false, push_sent: false, ...over })

test('un recordatorio sin avisar delata al Worker detenido; lo demás no', () => {
  const problem = (list, lastUsed = RECENT) => workerProblem(list, LOCAL, lastUsed, NOW)
  assert.match(problem([pending('2026-12-16T12:00:00'), pending('2026-12-16 09:00:00')]), /^2 recordatorio\(s\)/)
  assert.equal(problem([
    pending('2026-12-16T12:10:00'),                       // hace 10 min: todavía puede salir
    pending('2026-12-16T13:00:00'),                       // no le toca
    pending('2026-12-16T12:00:00', { push_sent: true }),  // ya se avisó
    pending('2026-12-16T12:00:00', { completado: true }),
    pending('2026-12-14T12:00:00'),                       // viejo
  ]), null)
})

test('sin recordatorios también se nota: más de un día sin llamar', () => {
  assert.equal(workerProblem([], LOCAL, '2026-12-15T17:00:00Z', NOW), null)  // 25 h
  assert.match(workerProblem([], LOCAL, '2026-12-15T16:00:00Z', NOW), /más de un día sin llamar/)
})

/** watchWorker con una base y un reporte de mentira. */
function watcher(keys) {
  const reports = [], reads = []
  const query = { select: () => query, order: () => query, limit: async () => { reads.push(1); return keys } }
  const { watchWorker } = loadIsolated('lib/clock.ts', {
    mocks: {
      'next/cache': {}, './paged': {}, './datetime': require('../lib/datetime.ts'),
      './database': { getDb: () => ({ from: table => { assert.equal(table, 'cron_keys'); return query } }) },
      './errorReport': { reportErrorNow: async r => { reports.push(r.error.message) } },
    },
    globals: { console: { error() {} } },
  })
  return { watchWorker, reports, reads }
}

test('la app lo revisa a lo más cada 10 minutos y avisa al operador', async () => {
  const w = watcher({ data: [{ last_used_at: RECENT }], error: null })
  const late = [pending('2026-12-16T12:00:00')]
  await w.watchWorker(late, LOCAL, NOW)
  await w.watchWorker(late, LOCAL, NOW + 9 * 60_000)
  assert.deepEqual([w.reports.length, w.reads.length], [1, 1])
  await w.watchWorker(late, LOCAL, NOW + 10 * 60_000)
  assert.equal(w.reports.length, 2)
})

test('un ambiente sin Worker no avisa, y una falla de la base no tumba nada', async () => {
  for (const keys of [{ data: [], error: null }, { data: null, error: new Error('sin base') }]) {
    const w = watcher(keys)
    await w.watchWorker([pending('2026-12-16T12:00:00')], LOCAL, NOW)
    assert.deepEqual(w.reports, [])
  }
})
