// Base de prueba (PGlite) con el esquema de hoy: migrations/ en orden, sobre lo
// mínimo de Amplify (sus roles y sus cuentas). Así ninguna prueba corre una
// versión vieja de una función: si una migración nueva redefine algo, las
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
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const zlib = require('node:zlib')
const { before, after } = require('node:test')
const { PGlite } = require('@electric-sql/pglite')

const MIGRATIONS = path.join(__dirname, '..', 'migrations')
/** La copia guardada solo sirve con la misma versión de PGlite. */
const PGLITE_VERSION = (() => {
  let dir = path.dirname(require.resolve('@electric-sql/pglite'))
  while (!fs.existsSync(path.join(dir, 'package.json'))) dir = path.dirname(dir)
  return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version
})()

/**
 * Lo mínimo de Amplify: sus roles, sus cuentas (id de texto, sin permiso para
 * tocarlas) y que los permisos de omisión de una tabla o función nueva no
 * lleguen a anon ni authenticated.
 */
const SHIMS = `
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

/** Los pedazos de SQL, en orden. Como Amplify: cada archivo completo en una transacción. */
const buildSteps = () => [
  { name: 'shims', sql: SHIMS },
  ...fs.readdirSync(MIGRATIONS).filter(f => f.endsWith('.sql')).sort()
    .map(f => ({ name: f, sql: `begin;\n${fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')}\ncommit;` })),
]

const cache = new Map()
/** Copia (tar) de la base armada: en memoria y, comprimida, en la carpeta temporal. */
async function snapshot() {
  const steps = buildSteps()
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

/** Una base nueva con el esquema de hoy. */
async function createTestDb({ seed } = {}) {
  const db = await PGlite.create({ loadDataDir: await snapshot() })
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
    /** Una persona (su cuenta en auth."user" es aparte). */
    addUser: async (id, { email, name, lastSignIn = null } = {}) => {
      await db.query(`insert into public.users (id, email, display_name, last_sign_in_at) values ($1, $2, $3, $4) on conflict (id) do nothing`,
        [id, email ?? `${id}@prueba.mx`, name ?? null, lastSignIn])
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

module.exports = { createTestDb, useTestDb, uuid, day, iso, IDS }
