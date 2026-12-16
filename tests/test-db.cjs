// Base de prueba (PGlite) con el esquema de hoy: supabase/schema.sql (foto al
// 2026-10-03) + cada migración posterior en orden, sobre unas cuñas mínimas de
// Supabase (roles, auth, storage, pg_cron y pg_net). Así ninguna prueba corre
// una versión vieja de una función: si una migración nueva redefine algo, las
// pruebas lo ven sin tocarlas.
//
// La primera vez arma la base (unos segundos) y guarda una copia en la carpeta
// temporal del sistema, con el hash de todo el SQL en el nombre; las siguientes
// pruebas la abren de esa copia. Si cambia una migración, el hash cambia y se
// vuelve a armar.
//
//   const { useTestDb, uuid, IDS } = require('./test-db.cjs')
//   const t = useTestDb({ seed: async db => { … } })   // before/after de node:test
//   test('…', async () => { const row = await t.one('select …') })
//
// Con MATICES_DB=amplify la base se arma con migrations/ (el esquema de AWS,
// ver tests/amplify-db.test.cjs) en lugar del de Supabase.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const { before, after } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')

const AMPLIFY = process.env.MATICES_DB === 'amplify'
const AMPLIFY_MIGRATIONS = path.join(__dirname, '..', 'migrations')
const ROOT = path.join(__dirname, '..', 'supabase')
const MIGRATIONS = path.join(ROOT, 'migrations')
/** La copia guardada solo sirve con la misma versión de PGlite. */
const PGLITE_VERSION = (() => {
  let dir = path.dirname(require.resolve('@electric-sql/pglite'))
  while (!fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir)
  return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version
})()
/** Última migración que ya está dentro de supabase/schema.sql. */
const SCHEMA_UNTIL = '20261003120400'

/** Lo mínimo de Supabase que el esquema y las migraciones esperan encontrar. */
const SHIMS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  -- Como en Supabase: el servidor (service_role) puede todo en public; anon y
  -- authenticated nada (20261002120000_security_hardening les quitó lo de omisión).
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to service_role;
  alter default privileges in schema public grant all on sequences to service_role;
  alter default privileges in schema public grant all on functions to service_role;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email varchar(255),
    raw_user_meta_data jsonb,
    raw_app_meta_data jsonb,
    last_sign_in_at timestamptz,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[],
    created_at timestamptz default now(), updated_at timestamptz default now()
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
    name text, owner uuid, metadata jsonb, created_at timestamptz default now()
  );
  create schema extensions;
  create schema cron;
  create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text);
  create table cron.job_run_details (runid bigserial primary key, jobid bigint, status text, end_time timestamptz);
  create function cron.schedule(p_name text, p_schedule text, p_command text) returns bigint language sql as $$
    insert into cron.job (jobname, schedule, command) values (p_name, p_schedule, p_command)
    on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
    returning jobid $$;
  create function cron.unschedule(p_name text) returns boolean language sql as
    $$ with d as (delete from cron.job where jobname = p_name returning 1) select exists (select 1 from d) $$;
  create schema net;
  create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language sql as $$ select 0::bigint $$;
  -- El cotizador por m² vivió en producción fuera de las migraciones; 20261118053424_quotes lo borra.
  create table public.paint_products (id uuid primary key);
  create table public.project_quotes (id uuid primary key, created_by uuid);
`

/**
 * Lo mínimo de Amplify: sus roles, sus cuentas (id de texto, sin permiso para
 * tocarlas) y que los permisos de omisión de una tabla o función nueva no
 * lleguen a anon ni authenticated.
 */
const AMPLIFY_SHIMS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth."user" (
    id text primary key, name text not null, email text not null unique,
    "emailVerified" boolean not null default false, "createdAt" timestamptz not null default now()
  );
  create function auth.uid() returns text language sql stable as $$ select null::text $$;
  create schema extensions;
`

/** pg_cron y pg_net no existen en PGlite: sus cuñas viven arriba. */
const stripExtensions = sql => sql.replace(/^\s*(create|drop) extension[^;]*;/gim, '-- (extensión omitida en la base de prueba)')

const migrationFiles = () => fs.readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort()

/** Los pedazos de SQL, en orden, hasta la migración `until` (exclusiva, por prefijo de versión). */
function buildSteps(until) {
  if (AMPLIFY) {
    if (until) throw new Error('`until` es del historial de Supabase: con MATICES_DB=amplify no aplica')
    // Como Amplify: cada archivo completo en una transacción
    return [{ name: 'shims', sql: AMPLIFY_SHIMS }, ...fs.readdirSync(AMPLIFY_MIGRATIONS).filter(f => f.endsWith('.sql')).sort()
      .map(f => ({ name: f, sql: `begin;\n${fs.readFileSync(path.join(AMPLIFY_MIGRATIONS, f), 'utf8')}\ncommit;` }))]
  }
  const steps = [{ name: 'shims', sql: SHIMS }, {
    name: 'schema.sql',
    // pg_dump pone las funciones antes que las tablas: como al restaurarlo, sin validar cuerpos
    sql: `set check_function_bodies = false;\n${fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8')}\nreset check_function_bodies;`,
  }]
  for (const f of migrationFiles()) {
    const version = f.slice(0, 14)
    if (version <= SCHEMA_UNTIL) continue
    if (until && version >= until) break
    steps.push({ name: f, sql: stripExtensions(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')) })
  }
  return steps
}

/** Una migración por su sufijo (`_quotes.sql`) o nombre completo; falla si no existe. */
function migration(suffix) {
  const f = migrationFiles().find(x => x === suffix || x.endsWith(suffix))
  if (!f) throw new Error(`falta la migración ${suffix}`)
  return fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')
}

const cache = new Map()
/** Copia (tar) de la base armada: en memoria y, comprimida, en la carpeta temporal. */
async function snapshot(until) {
  const steps = buildSteps(until)
  const hash = crypto.createHash('sha256')
  hash.update(`pglite-${PGLITE_VERSION}\n`)
  for (const s of steps) hash.update(`${s.name}\n${s.sql}\n`)
  const key = hash.digest('hex').slice(0, 16)
  if (cache.has(key)) return cache.get(key)
  const file = path.join(os.tmpdir(), `matices-test-db-${key}.tar.gz`)
  let tar
  if (fs.existsSync(file)) {
    // gunzip de Node (nativo): mucho más rápido que dejar que PGlite descomprima
    tar = zlib.gunzipSync(fs.readFileSync(file))
  } else {
    const db = await PGlite.create()
    for (const s of steps) {
      try { await db.exec(s.sql) } catch (e) { await db.close(); throw new Error(`base de prueba: falló ${s.name}: ${e.message}`) }
    }
    tar = Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer())
    await db.close()
    const tmp = `${file}.${process.pid}.tmp`
    fs.writeFileSync(tmp, zlib.gzipSync(tar, { level: 1 }))
    try { fs.renameSync(tmp, file) } catch { fs.rmSync(tmp, { force: true }) }
  }
  const blob = new Blob([tar])
  cache.set(key, blob)
  return blob
}

/**
 * Una base nueva con el esquema de hoy (o hasta antes de la migración `until`,
 * por ejemplo '20261114163642' para cargar datos antes de que corra).
 */
async function createTestDb({ until, seed } = {}) {
  const db = await PGlite.create({ loadDataDir: await snapshot(until) })
  let pending = until ? buildSteps().filter(s => /^\d{14}_/.test(s.name) && s.name.slice(0, 14) >= until) : []
  const t = {
    db,
    query: (sql, params = []) => db.query(sql, params),
    exec: sql => db.exec(sql),
    one: async (sql, params = []) => (await db.query(sql, params)).rows[0],
    all: async (sql, params = []) => (await db.query(sql, params)).rows,
    scalar: async (sql, params = []) => {
      const row = (await db.query(sql, params)).rows[0]
      return row ? Object.values(row)[0] : undefined
    },
    /** Corre fn con el rol dado (anon, authenticated) y regresa a postgres. */
    asRole: async (role, fn) => {
      await db.exec(`set role ${role}`)
      try { return await fn(t) } finally { await db.exec('reset role') }
    },
    truncate: (...tables) => db.exec(`truncate ${tables.join(', ')} cascade`),
    migration,
    /** Con `until`: corre las migraciones que faltan (las de esa versión en adelante). */
    migrateRest: async () => {
      for (const s of pending) {
        try { await db.exec(s.sql) } catch (e) { throw new Error(`base de prueba: falló ${s.name}: ${e.message}`) }
      }
      pending = []
    },
    /** Dónde viven las personas en esta base. */
    usersTable: AMPLIFY ? 'public.users' : 'auth.users',
    /** Una persona; `name` va en display_name como en el registro. */
    addUser: async (id, { email, name, lastSignIn = null } = {}) => {
      if (AMPLIFY) {
        await db.query(`insert into public.users (id, email, display_name, last_sign_in_at) values ($1, $2, $3, $4) on conflict (id) do nothing`,
          [id, email ?? `${id}@prueba.mx`, name ?? null, lastSignIn])
        return id
      }
      await db.query(
        `insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at) values ($1, $2, $3, $4) on conflict (id) do nothing`,
        [id, email ?? `${id}@prueba.mx`, name ? { display_name: name } : {}, lastSignIn])
      return id
    },
    /** Una tienda; por omisión Cubeta activa (sin el tope de contactos de Litro). */
    addStore: async (id, fields = {}) => {
      const row = { name: 'Pinturas de prueba', slug: `tienda-${id.slice(0, 8)}`, plan: 'cubeta', status: 'active', ...fields }
      const cols = Object.keys(row)
      await db.query(
        `insert into public.stores (id, ${cols.join(', ')}) values ($1, ${cols.map((_, i) => `$${i + 2}`).join(', ')})`,
        [id, ...cols.map(c => (row[c] !== null && typeof row[c] === 'object' && !(row[c] instanceof Date) ? JSON.stringify(row[c]) : row[c]))])
      return id
    },
    /** Integrante de una tienda (crea la persona si no existe). */
    addMember: async (storeId, userId, { role = 'employee', status = 'active', isTest = false, name, email } = {}) => {
      await t.addUser(userId, { name, email })
      await db.query(`insert into public.store_members (store_id, user_id, role, status, is_test) values ($1, $2, $3, $4, $5)`,
        [storeId, userId, role, status, isTest])
      return userId
    },
    close: () => db.close(),
  }
  if (seed) await seed(t)
  return t
}

/**
 * Para un archivo de node:test: arma la base en before() (con `seed` dentro del
 * mismo paso) y la cierra en after(). Regresa un objeto que se llena antes de
 * las pruebas. Ojo: los before() de primer nivel de node:test no se esperan
 * entre sí; para preparar datos usa `seed`, o `await t.ready()` en tu before().
 */
function useTestDb(opts = {}) {
  let promise
  const handle = {
    ready: () => (promise ??= createTestDb(opts).then(t => Object.assign(handle, t))),
  }
  before(() => handle.ready())
  after(async () => { if (promise) await (await promise).close() })
  return handle
}

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
/** Fecha AAAA-MM-DD de una columna date (PGlite la regresa como Date). */
const day = v => (v instanceof Date ? v.toISOString().slice(0, 10) : v)
const iso = v => (v instanceof Date ? v.toISOString() : v)
const IDS = {
  STORE: '11111111-1111-4111-8111-111111111111',
  OTHER: '22222222-2222-4222-8222-222222222222',
  ADMIN: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  ANA: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  LUIS: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
}

module.exports = { createTestDb, useTestDb, migration, buildSteps, uuid, day, iso, IDS }
