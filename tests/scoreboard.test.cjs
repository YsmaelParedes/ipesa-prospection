require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { boardMembers, teamGoalsOf, resultBreakdown } = require('../lib/scoreboard.ts')
const { GOAL_KEYS, GOAL_METRICS, countActivities, parseGoalsConfig } = require('../lib/commercial.ts')

const ADMIN = 'a0000000-0000-4000-8000-000000000001'
const ANA = 'a0000000-0000-4000-8000-000000000002'
const LUIS = 'a0000000-0000-4000-8000-000000000003'
const PRUEBA = 'a0000000-0000-4000-8000-000000000004'
const BAJA = 'a0000000-0000-4000-8000-000000000005'
const members = [
  { user_id: ADMIN, role: 'admin', status: 'active' },
  { user_id: ANA, role: 'employee', status: 'active' },
  { user_id: LUIS, role: 'employee', status: 'active' },
  { user_id: PRUEBA, role: 'employee', status: 'active' },
  { user_id: BAJA, role: 'employee', status: 'inactive' },
]
const tests = new Set([PRUEBA])
const ids = list => list.map(m => m.user_id)

test('marcador: el equipo sin cuentas de prueba ni inactivos', () => {
  const { team } = boardMembers(members, { tests, rows: [], chosen: null, viewer: { uid: ADMIN, isAdmin: true } })
  assert.deepEqual(ids(team), [ADMIN, ANA, LUIS])
})

test('marcador: el administrador ve a los empleados y a quien tuvo actividad; o a los elegidos', () => {
  const admin = { uid: ADMIN, isAdmin: true }
  assert.deepEqual(ids(boardMembers(members, { tests, rows: [], chosen: null, viewer: admin }).people), [ANA, LUIS])
  assert.deepEqual(ids(boardMembers(members, { tests, rows: [{ user_id: ADMIN }], chosen: null, viewer: admin }).people), [ADMIN, ANA, LUIS])
  assert.deepEqual(ids(boardMembers(members, { tests, rows: [], chosen: new Set([LUIS, PRUEBA]), viewer: admin }).people), [LUIS])
})

test('marcador: un vendedor solo se ve a sí mismo', () => {
  const { people } = boardMembers(members, { tests, rows: [{ user_id: LUIS }], chosen: new Set([LUIS]), viewer: { uid: ANA, isAdmin: false } })
  assert.deepEqual(ids(people), [ANA])
})

test('la meta del equipo es la suma de las de cada quien', () => {
  const cfg = parseGoalsConfig({ calls: 30, effective: 15, quotes: 6, followups: 10, sales: 2, byUser: { [ANA]: { calls: 40, effective: 20, quotes: 8, followups: 12, sales: 3 } } })
  assert.deepEqual(teamGoalsOf(cfg, [{ user_id: ANA }, { user_id: LUIS }]), { calls: 70, effective: 35, quotes: 14, followups: 22, sales: 5 })
})

test('cómo les fue: sin notas, «Interés» cuenta como Contactado, en el orden en que se eligen', () => {
  const rows = [
    { kind: 'llamada', result: 'no_contesta' }, { kind: 'llamada', result: 'interes' }, { kind: 'whatsapp', result: 'contactado' },
    { kind: 'nota', result: null }, { kind: 'llamada', result: 'reprogramar' }, { kind: 'correo', result: 'enviado' },
    { kind: 'llamada', result: 'venta' },
  ]
  assert.deepEqual(resultBreakdown(rows), [
    { result: 'no_contesta', label: 'Sin contacto', count: 1 },
    { result: 'contactado', label: 'Contactado', count: 2 },
    { result: 'venta', label: 'Venta', count: 1 },
    { result: 'enviado', label: 'Enviado', count: 1 },
    { result: 'reprogramar', label: 'Reprogramar', count: 1 },
  ])
})

test('«Lo que hiciste hoy» y los conteos usan las mismas reglas', () => {
  const list = [
    { kind: 'llamada', result: 'cotizacion', is_followup: true, quote_amount: 100, sale_amount: null },
    { kind: 'whatsapp', result: 'venta', is_followup: false, quote_amount: null, sale_amount: 50 },
    { kind: 'llamada', result: 'no_contesta', is_followup: false, quote_amount: null, sale_amount: null },
  ]
  const counts = countActivities(list)
  for (const k of GOAL_KEYS) assert.equal(list.filter(GOAL_METRICS[k]).length, counts[k], k)
})
