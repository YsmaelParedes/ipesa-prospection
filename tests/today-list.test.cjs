require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { todayPart, dueWhen, isDue, mineOrFree } = require('../lib/todayList.ts')

const TODAY = '2026-12-13'
const ME = 'me', OTHER = 'otra'
const c = (o = {}) => ({ owner_id: null, phone: '2221234567', commercial_status: 'nuevo', next_action_at: null, last_activity_at: null, ...o })

test('cuándo toca: vencido, hoy o después', () => {
  assert.equal(dueWhen('2026-12-12', TODAY), 'late')
  assert.equal(dueWhen(TODAY, TODAY), 'today')
  assert.equal(dueWhen('2026-12-14', TODAY), 'later')
})

test('Pendientes: con fecha de hoy o vencida, míos o sin asignar, sin Número incorrecto', () => {
  assert.equal(todayPart(c({ next_action_at: TODAY, last_activity_at: 'x', commercial_status: 'contactado' }), ME, TODAY), 'pend')
  assert.equal(todayPart(c({ next_action_at: '2026-12-01', owner_id: ME, last_activity_at: 'x' }), ME, TODAY), 'pend')
  assert.equal(todayPart(c({ next_action_at: '2026-12-01', owner_id: OTHER }), ME, TODAY), null, 'de otra persona')
  assert.equal(todayPart(c({ next_action_at: '2026-12-01', commercial_status: 'depurar', last_activity_at: 'x' }), ME, TODAY), null)
  assert.equal(todayPart(c({ next_action_at: '2026-12-20', last_activity_at: 'x' }), ME, TODAY), null, 'le toca después')
  assert.equal(isDue({ next_action_at: null, commercial_status: 'nuevo' }, TODAY), false)
})

test('Nuevos: prospecto con teléfono, sin trabajar y sin fecha', () => {
  assert.equal(todayPart(c(), ME, TODAY), 'fresh')
  assert.equal(todayPart(c({ owner_id: ME }), ME, TODAY), 'fresh')
  assert.equal(todayPart(c({ commercial_status: 'contactado' }), ME, TODAY), null)
  assert.equal(todayPart(c({ next_action_at: '2026-12-20' }), ME, TODAY), null)
  assert.equal(todayPart(c({ last_activity_at: '2026-12-01T10:00:00Z' }), ME, TODAY), null)
})

test('Para visita: sin teléfono y sin trabajar; si ya le toca hoy va solo en Pendientes', () => {
  assert.equal(todayPart(c({ phone: null }), ME, TODAY), 'visit')
  assert.equal(todayPart(c({ phone: null, next_action_at: '2026-12-20' }), ME, TODAY), 'visit')
  assert.equal(todayPart(c({ phone: null, next_action_at: TODAY }), ME, TODAY), 'pend')
  assert.equal(todayPart(c({ phone: null, next_action_at: '2026-12-01' }), ME, TODAY), 'pend')
  assert.equal(todayPart(c({ phone: null, owner_id: OTHER }), ME, TODAY), null)
  assert.equal(mineOrFree({ owner_id: null }, ME), true)
})
