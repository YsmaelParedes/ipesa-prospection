require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { firstStepIds, firstSteps, nextStep } = require('../lib/firstSteps.ts')

const CUBETA_ADMIN = { isAdmin: true, planWhatsApp: true, whatsappOn: false, team: true }
const LITRO_ADMIN = { isAdmin: true, planWhatsApp: false, whatsappOn: false, team: false }

test('administrador en Cubeta: WhatsApp primero y equipo al final (5 pasos)', () => {
  assert.deepEqual(firstStepIds(CUBETA_ADMIN), ['whatsapp', 'clientes', 'llamada', 'cotizacion', 'equipo'])
})

test('administrador en Litro: sin WhatsApp ni equipo', () => {
  assert.deepEqual(firstStepIds(LITRO_ADMIN), ['clientes', 'llamada', 'cotizacion'])
})

test('vendedor: el chat solo si la tienda tiene WhatsApp encendido', () => {
  assert.deepEqual(firstStepIds({ isAdmin: false, planWhatsApp: true, whatsappOn: true, team: true }), ['chat', 'llamada', 'recordatorio', 'cotizacion'])
  assert.deepEqual(firstStepIds({ isAdmin: false, planWhatsApp: true, whatsappOn: false, team: true }), ['llamada', 'recordatorio', 'cotizacion'])
})

test('nunca más de 5 pasos', () => {
  for (const isAdmin of [true, false]) for (const planWhatsApp of [true, false]) for (const whatsappOn of [true, false]) for (const team of [true, false]) {
    assert.ok(firstStepIds({ isAdmin, planWhatsApp, whatsappOn, team }).length <= 5)
  }
})

test('lo hecho se marca y el que sigue es el primero pendiente, aunque haya hechos después', () => {
  const steps = firstSteps(['whatsapp', 'clientes', 'llamada', 'cotizacion'], { clientes: true, cotizacion: true })
  assert.deepEqual(steps.map(s => s.done), [false, true, false, true])
  assert.equal(nextStep(steps).id, 'whatsapp')
  assert.equal(nextStep(firstSteps(['clientes'], { clientes: true })), null)
})

test('cada paso lleva a una pantalla de la app', () => {
  for (const s of firstSteps(['whatsapp', 'clientes', 'chat', 'llamada', 'recordatorio', 'cotizacion', 'equipo'], {})) {
    assert.match(s.href, /^\/[a-z]/)
    assert.ok(s.title && s.text && s.cta)
  }
})
