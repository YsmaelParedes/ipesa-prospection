require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { previewStep, followupStep, replayHistory, afterPhoneFix, mayEditFollowup, repeatedQuote, contactOnlyResult } = require('../lib/followup.ts')

// El paso del seguimiento: qué le pasa a un cliente al registrar, al borrar una
// actividad vieja y al corregirle el teléfono. Lo usan el formulario y el servidor.
const TODAY = '2026-10-23'
const at = (status, next_action = null, next_action_at = null) => ({ commercial_status: status, next_action, next_action_at })

test('cada resultado sugiere su fecha', () => {
  const p = r => previewStep(at('nuevo'), r, TODAY)
  assert.equal(p('no_contesta').suggestedAt, '2026-10-24')
  assert.equal(p('cotizacion').suggestedAt, '2026-10-25')
  assert.equal(p('no_interesado').suggestedAt, '2027-01-21')
  assert.equal(p('cotizacion_perdida').suggestedAt, '2026-10-26')
  assert.equal(p('numero_equivocado').suggestedAt, null)
  assert.equal(p('reprogramar').suggestedAt, '2026-10-24')
  assert.equal(previewStep(at('nuevo'), 'enviado', '2026-11-07').suggestedAt, '2026-11-10')
})

test('cada resultado mueve al cliente y lo dice', () => {
  const p = r => previewStep(at('nuevo'), r, TODAY)
  assert.equal(p('cotizacion').status, 'cotizacion')
  assert.equal(p('venta').status, 'cliente')
  assert.equal(p('respondio').status, 'contactado')
  assert.equal(p('no_contesta').status, null)
  assert.equal(p('numero_equivocado').status, 'depurar')
  assert.match(p('cotizacion').outcome, /75 %/)
  assert.match(p('no_interesado').outcome, /Sale de tu lista/)
})

test('una plática más no baja de Cotización; vender o perderla sí la mueve', () => {
  const p = r => previewStep(at('cotizacion'), r, TODAY)
  assert.equal(p('contactado').status, null)
  assert.equal(p('respondio').status, null)
  assert.match(p('contactado').outcome, /sigue abierta/)
  assert.equal(p('venta').status, 'cliente')
  assert.equal(p('no_interesado').status, 'no_interesado')
  assert.equal(p('no_contesta').status, null)
  assert.equal(previewStep(at('nuevo'), 'contactado', TODAY).status, 'contactado')
})

test('perder la cotización no es perder al cliente', () => {
  const p = status => previewStep(at(status), 'cotizacion_perdida', TODAY)
  assert.equal(p('cotizacion').status, 'contactado', 'ya no tiene cotización: regresa a Contactado')
  assert.match(p('cotizacion').outcome, /el cliente sigue contigo/)
  assert.equal(p('cliente').status, null, 'un Cliente sigue siendo Cliente')
  assert.match(p('cliente').outcome, /Sigue como Cliente/)
  assert.equal(p('contactado').status, null)
  assert.equal(p('no_interesado').status, 'contactado')
})

test('perder la cotización o al cliente se puede dejar sin fecha; lo demás no', () => {
  const step = (status, result, nextAt = null) => followupStep(at(status), { kind: 'llamada', result, nextAt }, TODAY)
  assert.deepEqual(step('cotizacion', 'cotizacion_perdida'), { ok: true, step: { status: 'contactado', nextAction: null, nextAt: null } })
  assert.deepEqual(step('cotizacion', 'cotizacion_perdida', '2026-10-26'), { ok: true, step: { status: 'contactado', nextAction: 'Dar seguimiento', nextAt: '2026-10-26' } })
  assert.deepEqual(step('cotizacion', 'no_interesado'), { ok: true, step: { status: 'no_interesado', nextAction: null, nextAt: null } })
  assert.equal(step('cotizacion', 'no_interesado', '2026-10-01').ok, false, 'si pone fecha, no puede ser pasada')
  for (const r of ['no_contesta', 'contactado', 'cotizacion', 'venta']) {
    assert.deepEqual(step('cotizacion', r), { ok: false, error: 'Elige cuándo volver a contactar' }, r)
    assert.equal(previewStep(at('cotizacion'), r, TODAY).undated, null, r)
  }
  assert.match(previewStep(at('cotizacion'), 'cotizacion_perdida', TODAY).undated, /sin fecha para volver/)
})

test('el avance solo sube: ni una plática ni otra cotización le quitan lo de Cliente', () => {
  const p = r => previewStep(at('cliente'), r, TODAY)
  for (const r of ['contactado', 'respondio', 'interes', 'cotizacion', 'venta']) assert.equal(p(r).status, null, r)
  assert.equal(p('contactado').outcome, 'Sigue como Cliente')
  assert.equal(p('cotizacion').outcome, 'Sigue como Cliente')
  assert.match(p('venta').outcome, /^Sigue como Cliente. Te recordamos ofrecer recompra/)
  // Solo perderlo o un número incorrecto lo bajan
  assert.equal(p('no_interesado').status, 'no_interesado')
  assert.equal(p('numero_equivocado').status, 'depurar')
  // Quien estaba fuera del camino vuelve a subir
  assert.equal(previewStep(at('no_interesado'), 'contactado', TODAY).status, 'contactado')
  assert.equal(previewStep(at('depurar'), 'cotizacion', TODAY).status, 'cotizacion')
  // Otra cotización a quien ya está en Cotización: sigue ahí, con su texto de siempre
  assert.equal(previewStep(at('cotizacion'), 'cotizacion', TODAY).status, null)
  assert.match(previewStep(at('cotizacion'), 'cotizacion', TODAY).outcome, /Oportunidades/)
})

test('qué resultados piden fecha', () => {
  assert.equal(previewStep(at('nuevo'), 'numero_equivocado', TODAY).needsDate, false)
  assert.equal(previewStep(at('nuevo'), 'contactado', TODAY).needsDate, true)
  // Un correo incorrecto conserva el seguimiento que tenía; sin seguimiento, pide fecha
  const kept = previewStep(at('contactado', 'Llamar', '2026-10-30'), 'correo_incorrecto', TODAY)
  assert.equal(kept.needsDate, false)
  assert.equal(kept.status, null)
  const none = previewStep(at('contactado'), 'correo_incorrecto', TODAY)
  assert.equal(none.needsDate, true)
  assert.match(none.outcome, /Elige cuándo llamarle/)
})

test('registrar: revisa lo elegido y decide lo que se guarda', () => {
  const step = (current, reg) => followupStep(current, reg, TODAY)
  assert.deepEqual(step(at('nuevo'), { kind: 'llamada', result: 'cotizacion', nextAt: '2026-10-25' }),
    { ok: true, step: { status: 'cotizacion', nextAction: 'Confirmar la cotización', nextAt: '2026-10-25' } })
  assert.deepEqual(step(at('nuevo'), { kind: 'llamada', result: 'numero_equivocado' }),
    { ok: true, step: { status: 'depurar', nextAction: null, nextAt: null } })
  assert.deepEqual(step(at('contactado', 'Llamar', '2026-10-30'), { kind: 'correo', result: 'correo_incorrecto' }),
    { ok: true, step: { status: null, nextAction: 'Llamar', nextAt: '2026-10-30' } })
  // Una nota no mueve el seguimiento y necesita texto
  assert.deepEqual(step(at('nuevo'), { kind: 'nota', note: 'Pidió catálogo' }), { ok: true, step: { status: null, nextAction: null, nextAt: null } })
  assert.deepEqual(step(at('nuevo'), { kind: 'nota', note: '  ' }), { ok: false, error: 'Escribe la nota' })
  assert.deepEqual(step(at('nuevo'), { kind: 'llamada' }), { ok: false, error: 'Elige el resultado' })
  assert.deepEqual(step(at('nuevo'), { kind: 'llamada', result: 'contactado' }), { ok: false, error: 'Elige cuándo volver a contactar' })
  // Los resultados de un correo solo valen para un correo
  assert.equal(step(at('nuevo'), { kind: 'llamada', result: 'enviado', nextAt: TODAY }).ok, false)
  assert.equal(step(at('nuevo'), { kind: 'correo', result: 'contactado', nextAt: TODAY }).ok, false)
  assert.equal(step(at('nuevo'), { kind: 'correo', result: 'venta', nextAt: TODAY }).ok, true)
})

test('no se registran fechas pasadas ni resultados que ya no se ofrecen', () => {
  assert.deepEqual(followupStep(at('nuevo'), { kind: 'llamada', result: 'contactado', nextAt: '2026-10-22' }, TODAY),
    { ok: false, error: 'Elige hoy o una fecha posterior' })
  assert.equal(followupStep(at('nuevo'), { kind: 'llamada', result: 'contactado', nextAt: TODAY }, TODAY).ok, true)
  // Sin fecha que elegir no hay nada que revisar
  assert.equal(followupStep(at('nuevo'), { kind: 'llamada', result: 'numero_equivocado', nextAt: '2026-10-01' }, TODAY).ok, true)
  for (const r of ['interes', 'reprogramar']) {
    assert.deepEqual(followupStep(at('nuevo'), { kind: 'llamada', result: r, nextAt: TODAY }, TODAY),
      { ok: false, error: 'Ese resultado no corresponde al tipo de actividad' })
  }
})

test('registrar a un Cliente no lo baja ni le cambia la acción sugerida', () => {
  assert.deepEqual(followupStep(at('cliente'), { kind: 'whatsapp', result: 'cotizacion', nextAt: '2026-10-25' }, TODAY),
    { ok: true, step: { status: null, nextAction: 'Confirmar la cotización', nextAt: '2026-10-25' } })
})

test('estado del cliente a partir de su historial (para borrar actividades viejas)', () => {
  // Sin actividades vuelve a Prospecto, sin seguimiento
  assert.deepEqual(replayHistory([]), {
    commercial_status: 'nuevo', next_action: null, next_action_at: null,
    last_activity_at: null, last_result: null, last_note: null, no_answer_streak: 0,
  })
  const act = (result, extra = {}) => ({ kind: 'llamada', result, note: null, next_action: 'Volver a llamar', next_action_at: '2026-11-25', created_at: '2026-11-20T10:00:00Z', ...extra })
  const s = replayHistory([
    act('contactado', { next_action: 'Dar seguimiento', next_action_at: '2026-11-23', note: 'Le interesa' }),
    act('no_contesta', { created_at: '2026-11-21T10:00:00Z' }),
    act('no_contesta', { created_at: '2026-11-22T10:00:00Z' }),
    { kind: 'nota', result: null, note: 'Pidió catálogo', next_action: null, next_action_at: null, created_at: '2026-11-22T12:00:00Z' },
  ])
  // «Sin contacto» no cambia el estado; la nota no cuenta como contacto pero sí es la última nota
  assert.equal(s.commercial_status, 'contactado')
  assert.equal(s.no_answer_streak, 2)
  assert.equal(s.last_result, 'no_contesta')
  assert.equal(s.last_note, 'Pidió catálogo')
  assert.equal(s.last_activity_at, '2026-11-22T10:00:00Z')
  assert.equal(s.next_action_at, '2026-11-25')
  // Al repetir el historial vale el mismo paso: una plática no baja de Cotización ni de Cliente
  assert.equal(replayHistory([act('cotizacion'), act('contactado')]).commercial_status, 'cotizacion')
  assert.equal(replayHistory([act('venta'), act('contactado'), act('cotizacion')]).commercial_status, 'cliente')
  assert.equal(replayHistory([act('venta'), act('no_interesado')]).commercial_status, 'no_interesado')
  assert.equal(replayHistory([act('cotizacion'), act('cotizacion_perdida')]).commercial_status, 'contactado')
  assert.equal(replayHistory([act('venta'), act('cotizacion'), act('cotizacion_perdida')]).commercial_status, 'cliente')
})

test('teléfono corregido: vuelve a la lista de hoy', () => {
  const past = (...results) => results.map(result => ({ result }))
  assert.deepEqual(afterPhoneFix(past('no_contesta', 'contactado', null), '2026-11-30'),
    { commercial_status: 'contactado', next_action: 'Llamar al número corregido', next_action_at: '2026-11-30', no_answer_streak: 0 })
  assert.equal(afterPhoneFix(past('no_contesta', 'numero_equivocado'), '2026-11-30').commercial_status, 'nuevo')
  assert.equal(afterPhoneFix([], '2026-11-30').commercial_status, 'nuevo')
  // Sin teléfono, pero con su dirección: también vuelve, para visitarlo
  assert.equal(afterPhoneFix([], '2026-11-30', { hasPhone: false }).next_action, 'Visitarlo en su dirección')
})

test('un mal número no le quita el avance: vuelve con el que tenía', () => {
  const past = (...results) => results.map(result => ({ result }))
  const status = history => afterPhoneFix(history, '2026-11-30').commercial_status
  assert.equal(status(past('cotizacion', 'venta', 'numero_equivocado')), 'cliente')
  assert.equal(status(past('contactado', 'cotizacion', 'no_contesta', 'numero_equivocado')), 'cotizacion')
  assert.equal(status(past('cotizacion', 'cotizacion_perdida', 'numero_equivocado')), 'contactado')
  assert.equal(status(past('venta', 'no_interesado', 'numero_equivocado')), 'contactado', 'había dicho que no: se le vuelve a buscar')
  assert.equal(status(past('reprogramar', 'numero_equivocado')), 'contactado', 'hubo plática')
  // Lo que tenía sin haberlo registrado aquí (importado) lo guarda la misma actividad
  const wrong = commercial_status => ({ result: 'numero_equivocado', prev_state: { commercial_status } })
  assert.equal(status([wrong('cliente')]), 'cliente')
  assert.equal(status([wrong('cotizacion'), wrong('depurar')]), 'cotizacion', 'lo marcaron dos veces')
  assert.equal(status([wrong('interes')]), 'contactado')
  assert.equal(status([wrong('no_interesado')]), 'contactado')
})

test('quién puede cambiar el seguimiento', () => {
  assert.equal(mayEditFollowup({ uid: 'ana', isAdmin: false }, 'ana'), true)
  assert.equal(mayEditFollowup({ uid: 'ana', isAdmin: false }, 'luis'), false)
  assert.equal(mayEditFollowup({ uid: 'ana', isAdmin: false }, null), true)
  assert.equal(mayEditFollowup({ uid: 'ana', isAdmin: true }, 'luis'), true)
  assert.equal(mayEditFollowup({ uid: null, isAdmin: false }, 'luis'), false)
})

// Al enviar una cotización desde Cotizaciones se registra sola; si el vendedor
// la vuelve a registrar con el mismo monto, se le avisa antes de guardar.
test('encuentra la cotización ya registrada con el mismo monto en los últimos 7 días', () => {
  const now = Date.parse('2026-12-12T19:15:00Z')
  const sent = { id: 'a', quote_amount: 7933.04, created_at: '2026-12-12T19:02:00Z', note: 'Cotización #13' }
  const history = [
    { id: 'b', quote_amount: null, created_at: '2026-12-11T10:00:00Z', note: null },
    sent,
    { id: 'c', quote_amount: '7933.04', created_at: '2026-11-30T10:00:00Z', note: null },
  ]
  assert.equal(repeatedQuote(history, 7933.04, now), sent)
  // El monto llega como texto desde la base y el vendedor lo escribe con centavos
  assert.equal(repeatedQuote([{ ...sent, quote_amount: '7933.04' }], 7933.04, now).id, 'a')
  assert.equal(repeatedQuote(history, 7933.05, now), null, 'otro monto es otra cotización')
  assert.equal(repeatedQuote(history, 0, now), null)
  assert.equal(repeatedQuote([], 7933.04, now), null)
})

test('una cotización de hace más de 7 días ya no cuenta como la misma', () => {
  const now = Date.parse('2026-12-12T19:15:00Z')
  const old = [{ quote_amount: 500, created_at: '2026-12-05T19:14:00Z', note: null }]
  assert.equal(repeatedQuote(old, 500, now), null)
  assert.equal(repeatedQuote([{ ...old[0], created_at: '2026-12-05T19:16:00Z' }], 500, now)?.quote_amount, 500)
})

test('con varias, avisa de la más reciente', () => {
  const now = Date.parse('2026-12-12T19:15:00Z')
  const list = [
    { id: 'vieja', quote_amount: 900, created_at: '2026-12-08T10:00:00Z', note: null },
    { id: 'nueva', quote_amount: 900, created_at: '2026-12-11T10:00:00.5+00:00', note: null },
  ]
  assert.equal(repeatedQuote(list, 900, now).id, 'nueva')
})

test('registrar solo el contacto: Contactado, o Enviado si es un correo', () => {
  assert.equal(contactOnlyResult('llamada'), 'contactado')
  assert.equal(contactOnlyResult('whatsapp'), 'contactado')
  assert.equal(contactOnlyResult('visita'), 'contactado')
  assert.equal(contactOnlyResult('correo'), 'enviado')
  // Ninguno vuelve a contar la cotización y la deja abierta
  assert.equal(previewStep(at('cotizacion'), 'contactado', TODAY).status, null)
  assert.equal(followupStep(at('cotizacion'), { kind: 'correo', result: contactOnlyResult('correo'), nextAt: '2026-10-25' }, TODAY).ok, true)
})
