require('./register-typescript.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { useTestDb, uuid, day, iso, IDS } = require('./test-db.cjs')
const { followupStep, previewStep, replayHistory } = require('../lib/followup.ts')
const { resultChoicesFor } = require('../lib/commercial.ts')

// El paso del seguimiento (lib/followup.ts) contra la base, con las funciones
// como están hoy en producción: log_commercial_activity guarda lo que decide el
// paso, repetir el historial da lo mismo que registrar uno por uno, y
// send_quote / decide_quote (que repiten las reglas en SQL) dejan al cliente
// igual que el paso.
const { STORE, ANA } = IDS
const TODAY = '2026-11-21'

const t = useTestDb({
  seed: async db => {
    await db.addStore(STORE, { name: 'Pinturas' })
    await db.addMember(STORE, ANA)
  },
})
const one = (sql, params) => t.one(sql, params)
const all = (sql, params) => t.all(sql, params)

const AVANCES = ['nuevo', 'contactado', 'cotizacion', 'cliente', 'no_interesado', 'depurar']
let n = 0
async function newContact(status = 'nuevo', action = null, at = null) {
  const id = uuid(++n)
  await t.query(`insert into public.contacts (id, store_id, name, commercial_status, next_action, next_action_at) values ($1, $2, $3, $4, $5, $6)`,
    [id, STORE, `Cliente ${n}`, status, action, at])
  return id
}
const current = async id => {
  const c = await one(`select commercial_status, next_action, next_action_at from public.contacts where id = $1`, [id])
  return { ...c, next_action_at: day(c.next_action_at) }
}
const state = async id => {
  const c = await one(`select commercial_status, next_action, next_action_at, last_activity_at, last_result, last_note, no_answer_streak
    from public.contacts where id = $1`, [id])
  return { ...c, next_action_at: day(c.next_action_at), last_activity_at: iso(c.last_activity_at) }
}
const history = async id => (await all(`select kind, result, note, next_action, next_action_at, created_at
  from public.commercial_activities where contact_id = $1 order by created_at, id`, [id]))
  .map(a => ({ ...a, next_action_at: day(a.next_action_at), created_at: iso(a.created_at) }))

/** Registra como la ruta: el paso decide y la base lo guarda. */
async function register(id, reg) {
  const checked = followupStep(await current(id), reg, TODAY)
  assert.ok(checked.ok, `${reg.kind}/${reg.result}: ${checked.error}`)
  const { step } = checked
  return one(`select * from public.log_commercial_activity($1, $2, $3, $4, $5, $6, null, null, $7, $8, $9, true)`,
    [STORE, ANA, id, reg.kind, reg.kind === 'nota' ? null : reg.result, reg.note ?? null, step.nextAction, step.nextAt, step.status])
}
/** Lo que el paso dice que debe pasar con ese resultado y su fecha sugerida. */
async function expected(id, kind, result) {
  const c = await current(id)
  const checked = followupStep(c, { kind, result, nextAt: previewStep(c, result, TODAY).suggestedAt }, TODAY)
  assert.ok(checked.ok)
  return { commercial_status: checked.step.status ?? c.commercial_status, next_action: checked.step.nextAction, next_action_at: checked.step.nextAt }
}

test('la base deja a cada cliente en el avance que decide el paso', async () => {
  for (const avance of AVANCES) {
    for (const kind of ['llamada', 'correo']) {
      for (const result of resultChoicesFor(kind)) {
        const id = await newContact(avance, 'Llamar', '2026-11-25')
        const want = await expected(id, kind, result)
        await register(id, { kind, result, nextAt: previewStep(await current(id), result, TODAY).suggestedAt })
        assert.deepEqual(await current(id), want, `${avance} + ${kind}/${result}`)
      }
    }
  }
})

test('repetir el historial da lo mismo que registrar uno por uno', async () => {
  const id = await newContact()
  const steps = [
    { kind: 'llamada', result: 'contactado', nextAt: '2026-11-24', note: 'Le interesa' },
    { kind: 'llamada', result: 'no_contesta', nextAt: '2026-11-22' },
    { kind: 'llamada', result: 'no_contesta', nextAt: '2026-11-23' },
    { kind: 'nota', note: 'Pidió catálogo' },
    { kind: 'whatsapp', result: 'cotizacion', nextAt: '2026-11-23' },
    { kind: 'llamada', result: 'contactado', nextAt: '2026-11-24' },
    { kind: 'correo', result: 'enviado', nextAt: '2026-11-24' },
    { kind: 'correo', result: 'correo_incorrecto' },
    { kind: 'visita', result: 'venta', nextAt: '2026-12-21' },
    { kind: 'llamada', result: 'contactado', nextAt: '2026-12-01' },
    { kind: 'whatsapp', result: 'cotizacion', nextAt: '2026-11-23' },
    { kind: 'llamada', result: 'no_contesta', nextAt: '2026-11-22' },
    { kind: 'llamada', result: 'cotizacion_perdida' },
  ]
  for (const reg of steps) {
    await register(id, reg)
    assert.deepEqual(replayHistory(await history(id)), await state(id), `después de ${reg.kind}/${reg.result ?? 'nota'}`)
  }
  assert.equal((await state(id)).commercial_status, 'cliente')
})

test('borrar una actividad vieja (sin cómo estaba antes) respeta Cotización', async () => {
  const id = await newContact()
  await register(id, { kind: 'whatsapp', result: 'cotizacion', nextAt: '2026-11-23' })
  await register(id, { kind: 'llamada', result: 'contactado', nextAt: '2026-11-24' })
  const last = await register(id, { kind: 'llamada', result: 'no_contesta', nextAt: '2026-11-22' })
  // Como las que se registraron antes del 21 de noviembre
  await t.query(`update public.commercial_activities set prev_state = null where contact_id = $1`, [id])
  const rest = (await history(id)).slice(0, -1)
  const restored = await one(`select * from public.commercial_delete_last_activity($1, $2, $3, $4, 'Borró Sin contacto')`,
    [STORE, ANA, last.id, JSON.stringify(replayHistory(rest))])
  assert.equal(restored.commercial_status, 'cotizacion')
  assert.equal(restored.next_action, 'Dar seguimiento')
  assert.equal(day(restored.next_action_at), '2026-11-24')
})

/** Una cotización subida en borrador, como la deja la ruta antes de send_quote. */
async function draftQuote(contact) {
  const id = uuid(5000 + ++n)
  await t.query(`insert into public.quotes
      (id, store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, subtotal, total, share_token,
       file_path, file_name, file_mime, file_size)
    values ($1, $2, null, $3, $4, 'Cliente', '[]', $5, '2026-12-06', 1500, 1500, $6, $7, 'Cotizacion.pdf', 'application/pdf', 1234)`,
  [id, STORE, ANA, contact, TODAY, `tok-${id}-xxxxxxxx`, `${STORE}/${uuid(9000 + n)}.pdf`])
  return id
}
const sendQuote = quote => one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', $4)`, [STORE, ANA, quote, TODAY])
const decideQuote = (quote, status, lost = 'no_interesado') => one(`select * from public.decide_quote($1, $2, $3, $4, true, 'whatsapp', $5, $6)`, [STORE, ANA, quote, status, TODAY, lost])

test('enviar una cotización deja al cliente igual que el paso (Cliente sigue Cliente)', async () => {
  for (const avance of AVANCES) {
    const id = await newContact(avance)
    const want = await expected(id, 'whatsapp', 'cotizacion')
    await sendQuote(await draftQuote(id))
    assert.deepEqual(await current(id), want, avance)
  }
})

test('aceptar o rechazar una cotización deja al cliente igual que el paso', async () => {
  for (const [decision, result] of [['accepted', 'venta'], ['rejected', 'no_interesado'], ['rejected', 'cotizacion_perdida']]) {
    for (const avance of AVANCES) {
      const id = await newContact(avance)
      const quote = await draftQuote(id)
      await sendQuote(quote)
      const want = await expected(id, 'whatsapp', result)
      await decideQuote(quote, decision, result === 'venta' ? undefined : result)
      assert.deepEqual(await current(id), want, `${avance} + ${decision}/${result}`)
    }
  }
})
