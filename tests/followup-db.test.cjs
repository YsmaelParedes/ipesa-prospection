require('./register-typescript.cjs')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { followupStep, previewStep, replayHistory } = require('../lib/followup.ts')
const { resultChoicesFor } = require('../lib/commercial.ts')

// El paso del seguimiento (lib/followup.ts) contra la base, con las funciones
// como están hoy en producción: log_commercial_activity guarda lo que decide el
// paso, repetir el historial da lo mismo que registrar uno por uno, y
// send_quote / decide_quote (que repiten las reglas en SQL) dejan al cliente
// igual que el paso.
const STORE = '11111111-1111-4111-8111-111111111111'
const ANA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TODAY = '2026-11-21'
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const MIGRATIONS = path.join(__dirname, '../supabase/migrations')
let db

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0]
const all = async (sql, params = []) => (await db.query(sql, params)).rows
const day = v => (v instanceof Date ? v.toISOString().slice(0, 10) : v)
const iso = v => (v instanceof Date ? v.toISOString() : v)
const migrationFile = suffix => {
  const f = fs.readdirSync(MIGRATIONS).find(x => x.endsWith(suffix))
  assert.ok(f, `falta la migración ${suffix}`)
  return fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')
}
/** log_commercial_activity como estaba antes de las observaciones (que la redefinen con prev_state). */
function logActivitySql() {
  const src = fs.readFileSync(path.join(MIGRATIONS, '20261108015335_commercial_email_activity.sql'), 'utf8')
  const start = src.indexOf('create or replace function public.log_commercial_activity(')
  const end = src.indexOf('end $$;', start) + 'end $$;'.length
  return src.slice(start, end)
}

before(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users (id uuid primary key);
    insert into auth.users values ('${ANA}');
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table public.stores (id uuid primary key, name text);
    insert into public.stores values ('${STORE}', 'Pinturas');
    create table public.contacts (
      id uuid primary key, store_id uuid not null, name text not null, company text, owner_id uuid,
      commercial_status text not null default 'nuevo', next_action text, next_action_at date,
      last_activity_at timestamptz, last_result text, last_note text, no_answer_streak int not null default 0,
      updated_at timestamptz, unique (store_id, id));
    create table public.commercial_activities (
      id uuid primary key default gen_random_uuid(), store_id uuid not null, contact_id uuid,
      user_id uuid, kind text not null, result text, note text, quote_amount numeric(12,2), sale_amount numeric(12,2),
      next_action text, next_action_at date, is_followup boolean not null default false,
      created_at timestamptz not null default clock_timestamp(),
      foreign key (store_id, contact_id) references public.contacts(store_id, id) on delete set null (contact_id));
    create table public.paint_products (id uuid primary key);
    create table public.project_quotes (id uuid primary key);
    create function public.create_project_quote(p uuid) returns void language sql as $$ select $$;
  `)
  // En orden, hasta las versiones de hoy de las cuatro funciones
  await db.exec(logActivitySql())
  await db.exec(fs.readFileSync(path.join(MIGRATIONS, '20261118053424_quotes.sql'), 'utf8'))
  await db.exec(migrationFile('_observaciones_comercial.sql'))
  await db.exec(migrationFile('_cotizaciones_subidas.sql'))
})
after(async () => { await db?.close() })

const AVANCES = ['nuevo', 'contactado', 'cotizacion', 'cliente', 'no_interesado', 'depurar']
let n = 0
async function newContact(status = 'nuevo', action = null, at = null) {
  const id = uuid(++n)
  await db.query(`insert into public.contacts (id, store_id, name, commercial_status, next_action, next_action_at) values ($1, $2, $3, $4, $5, $6)`,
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
  await db.query(`update public.commercial_activities set prev_state = null where contact_id = $1`, [id])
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
  await db.query(`insert into public.quotes
      (id, store_id, folio, created_by, contact_id, client_name, items, issued_on, valid_until, subtotal, total, share_token,
       file_path, file_name, file_mime, file_size)
    values ($1, $2, null, $3, $4, 'Cliente', '[]', $5, '2026-12-06', 1500, 1500, $6, $7, 'Cotizacion.pdf', 'application/pdf', 1234)`,
  [id, STORE, ANA, contact, TODAY, `tok-${id}-xxxxxxxx`, `${STORE}/${uuid(9000 + n)}.pdf`])
  return id
}
const sendQuote = quote => one(`select * from public.send_quote($1, $2, $3, 'whatsapp', 'whatsapp', $4)`, [STORE, ANA, quote, TODAY])
const decideQuote = (quote, status) => one(`select * from public.decide_quote($1, $2, $3, $4, true, 'whatsapp', $5)`, [STORE, ANA, quote, status, TODAY])

test('enviar una cotización deja al cliente igual que el paso (Cliente sigue Cliente)', async () => {
  for (const avance of AVANCES) {
    const id = await newContact(avance)
    const want = await expected(id, 'whatsapp', 'cotizacion')
    await sendQuote(await draftQuote(id))
    assert.deepEqual(await current(id), want, avance)
  }
})

test('aceptar o rechazar una cotización deja al cliente igual que el paso', async () => {
  for (const [decision, result] of [['accepted', 'venta'], ['rejected', 'no_interesado']]) {
    for (const avance of AVANCES) {
      const id = await newContact(avance)
      const quote = await draftQuote(id)
      await sendQuote(quote)
      const want = await expected(id, 'whatsapp', result)
      await decideQuote(quote, decision)
      assert.deepEqual(await current(id), want, `${avance} + ${decision}`)
    }
  }
})
