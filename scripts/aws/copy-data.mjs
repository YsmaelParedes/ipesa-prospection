// Copia Matices de Supabase a Amplify: personas, tablas, archivos y cuentas.
// A Supabase solo le lee. Cada tabla se compara renglón por renglón dentro de
// la misma transacción: si algo no quedó idéntico, no se guarda nada.
//
//   node --env-file=<.env.local> scripts/aws/copy-data.mjs ensayo
//       Carga los datos en una base en la memoria de esta computadora, con el
//       esquema de Amplify, y la tira al terminar. Dice si todo cabe.
//   … scripts/aws/copy-data.mjs production [--borrar-destino]
//       La copia de verdad (docs/cambio-a-aws.md). Se niega si ya hay tiendas;
//       --borrar-destino las quita primero, y solo mientras www.matices.app
//       siga en Vercel.
//
// Lee NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_KEY; para Amplify usa tu
// sesión de AWS (AWS_PROFILE, AWS_REGION). Nunca imprime datos de personas.
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'

const require = createRequire(import.meta.url)
const PAGE = 1000
const SKIP = ['users', 'rate_limits']  // las personas vienen de auth.users; los contadores de intentos empiezan en cero
const FILE_FOLDERS = ['store-assets', 'whatsapp-media', 'quote-files']  // mail-files es de paso: no se copia

const [target, ...flags] = process.argv.slice(2)
const SOURCE = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_KEY
if (!['ensayo', 'preview', 'production'].includes(target) || !SOURCE || !KEY) {
  console.error('Uso: node --env-file=<.env.local> scripts/aws/copy-data.mjs <ensayo|preview|production> [--borrar-destino]')
  process.exit(1)
}
const auth = { apikey: KEY, Authorization: `Bearer ${KEY}` }
const aws = (...args) => JSON.parse(execFileSync('aws', ['amplifygen3', ...args, '--output', 'json'], { encoding: 'utf8', maxBuffer: 1 << 28 }))

/** Una página como texto: los números y las fechas pasan tal cual, sin que JavaScript los redondee. */
async function page(table, order, from) {
  const res = await fetch(`${SOURCE}/rest/v1/${table}?select=*&order=${order}&limit=${PAGE}&offset=${from}`, { headers: { ...auth, Prefer: 'count=exact' } })
  if (!res.ok) throw new Error(`${table}: Supabase respondió ${res.status} ${(await res.text()).slice(0, 200)}`)
  return { text: await res.text(), total: Number(res.headers.get('content-range').split('/')[1]) }
}

/** Las personas (auth.users no se lee por tabla). Las contraseñas y los dos pasos no se pueden mover. */
async function people() {
  const all = []
  for (let n = 1; ; n++) {
    const res = await fetch(`${SOURCE}/auth/v1/admin/users?page=${n}&per_page=200`, { headers: auth })
    if (!res.ok) throw new Error(`personas: Supabase respondió ${res.status}`)
    const { users } = await res.json()
    all.push(...users)
    if (users.length < 200) return all
  }
}

async function openTarget() {
  if (target === 'ensayo') {
    process.env.MATICES_DB = 'amplify'
    const t = await require('../../tests/test-db.cjs').createTestDb()
    // Como queda el sitio nuevo con solo abrirse: ya con algo suyo guardado
    await t.all(`insert into public.stripe_events (id, type) values ('evt_ensayo', 'ensayo')`)
    return { all: t.all, close: t.close }
  }
  const { Client } = require('pg')
  const t = aws('db', 'token', '--env', target)
  const client = new Client({ host: t.host, port: t.port, user: t.user, database: t.database, password: t.token ?? t.Token ?? t.password, ssl: { rejectUnauthorized: true } })
  await client.connect()
  return { all: async (sql, params) => (await client.query(sql, params)).rows, close: () => client.end() }
}

/** Tablas con sus columnas, en un orden en el que cada una va después de las que necesita. */
async function tables(db) {
  const list = await db.all(`
    select c.relname as name,
      (select array_agg(a.attname::text order by a.attnum) from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = '') as columns,
      (select coalesce(array_agg(a.attname::text), '{}') from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated <> '') as computed,
      (select array_agg(a.attname::text order by k.n) from pg_index i, unnest(i.indkey) with ordinality k(att, n), pg_attribute a
        where i.indrelid = c.oid and i.indisprimary and a.attrelid = c.oid and a.attnum = k.att) as key,
      (select a.attname::text from pg_attribute a where a.attrelid = c.oid and a.attidentity <> '') as identity,
      coalesce((select array_agg(distinct f.confrelid::regclass::text) from pg_constraint f
        where f.conrelid = c.oid and f.contype = 'f' and f.confrelid <> c.oid), '{}') as needs
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`)
  const pending = list.filter(t => !SKIP.includes(t.name)), done = new Set(['users']), sorted = []
  const ready = t => t.needs.map(n => n.replace(/^public\.|"/g, '')).every(n => done.has(n) || n === t.name || !list.some(x => x.name === n))
  while (pending.length) {
    const i = pending.findIndex(ready)
    if (i < 0) throw new Error(`Tablas que se necesitan entre sí: ${pending.map(t => t.name).join(', ')}`)
    const [t] = pending.splice(i, 1)
    done.add(t.name); sorted.push(t)
  }
  return sorted
}

async function copyTable(db, { name, columns, computed, key, identity }) {
  const cols = columns.map(c => `"${c}"`).join(', ')
  const order = (key ?? columns).join(',')
  let copied = 0, total = 0
  do {
    const p = await page(name, order, copied)
    total = p.total
    if (!total) break
    // pg_temp.origen guarda lo leído para compararlo después
    const [{ n }] = await db.all(`with d as (insert into pg_temp.origen select $1, x from jsonb_array_elements($2::jsonb) x returning 1) select count(*)::int as n from d`, [name, p.text])
    await db.all(`insert into public."${name}" (${cols}) overriding system value select ${cols} from jsonb_populate_recordset(null::public."${name}", $1::jsonb)`, [p.text])
    copied += n
    if (!n) break
  } while (copied < total)
  // Igual en los dos sentidos: ni falta, ni sobra, ni cambió un dato (salvo columnas calculadas)
  const own = `select to_jsonb(r) from (select ${cols} from public."${name}") r`
  const source = `select x - $2::text[] from pg_temp.origen where tabla = $1`
  const [{ n: different }] = await db.all(`select ((select count(*) from ((${own}) except (${source})) a) + (select count(*) from ((${source}) except (${own})) b))::int as n`, [name, computed])
  const [{ n: rows }] = await db.all(`select count(*)::int as n from public."${name}"`)
  if (different || rows !== total) throw new Error(`${name}: no quedó igual (${rows} de ${total} renglones, ${different} distintos)`)
  if (identity) await db.all(`select setval(pg_get_serial_sequence('public."${name}"', '${identity}'), greatest((select max("${identity}") from public."${name}"), 1))`)
  return rows
}

async function copyData() {
  const db = await openTarget()
  try {
    const list = await tables(db)
    await db.all('begin')
    try {
      await db.all(`set local timezone to 'UTC'`)
      const [{ n }] = await db.all('select count(*)::int as n from public.stores')
      if (n && !flags.includes('--borrar-destino')) throw new Error(`Ya hay ${n} tiendas en ${target}. Si es una copia anterior, repite con --borrar-destino`)
      // También sin tiendas: con solo abrirse, el sitio nuevo ya guardó los precios de Stripe
      await db.all(`truncate ${list.map(t => `public."${t.name}"`).join(', ')}, public.users`)
      await db.all('create temp table origen (tabla text not null, x jsonb not null) on commit drop')
      // Los datos ya traen lo que calculan los disparadores (cupos, resumen de chats, responsables)
      for (const t of list) await db.all(`alter table public."${t.name}" disable trigger user`)

      const users = await people()
      await db.all(`insert into public.users (id, email, display_name, email_confirmed_at, last_sign_in_at, created_at)
        select id, lower(email), nullif(btrim(name), ''), confirmed, last, created
          from jsonb_to_recordset($1::jsonb) as u(id uuid, email text, name text, confirmed timestamptz, last timestamptz, created timestamptz)`,
      [JSON.stringify(users.map(u => ({ id: u.id, email: u.email, name: u.user_metadata?.display_name ?? '', confirmed: u.email_confirmed_at ?? null, last: u.last_sign_in_at ?? null, created: u.created_at })))])
      console.log(`✔ personas: ${users.length}`)

      let rows = 0
      for (const t of list) {
        const n = await copyTable(db, t)
        rows += n
        if (n) console.log(`✔ ${t.name}: ${n}`)
      }
      for (const t of list) await db.all(`alter table public."${t.name}" enable trigger user`)
      await db.all(target === 'ensayo' ? 'rollback' : 'commit')
      console.log(`${target === 'ensayo' ? 'Ensayo: todo cabe y queda igual' : `Copiado a ${target}`}: ${rows} renglones de ${list.length} tablas`)
    } catch (error) {
      await db.all('rollback').catch(() => {})
      throw error
    }
  } finally { await db.close() }
}

/** Los archivos, con la misma ruta: logos, fotos de plantillas y cotizaciones subidas. */
async function copyFiles() {
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
  const s3 = new S3Client({ region: process.env.AWS_REGION })
  const source = createClient(SOURCE, KEY, { auth: { persistSession: false } }).storage
  const walk = async (bucket, folder = '') => {
    const { data, error } = await bucket.list(folder, { limit: 1000 })
    if (error) throw error
    return (await Promise.all(data.map(f => f.id ? [`${folder}${folder && '/'}${f.name}`] : walk(bucket, `${folder}${folder && '/'}${f.name}`)))).flat()
  }
  for (const folder of FILE_FOLDERS) {
    const paths = await walk(source.from(folder))
    for (const path of paths) {
      const { data, error } = await source.from(folder).download(path)
      if (error) throw error
      const Body = Buffer.from(await data.arrayBuffer())
      if (target !== 'ensayo') {
        await s3.send(new PutObjectCommand({ Bucket: `matices-archivos-${target}`, Key: `${folder}/${path}`, Body, ContentType: data.type, ContentMD5: crypto.createHash('md5').update(Body).digest('base64') }))
      }
    }
    if (paths.length) console.log(`✔ archivos de ${folder}: ${paths.length}`)
  }
}

/**
 * Una cuenta por persona, con una contraseña al azar que nadie ve: entran la
 * primera vez con «¿La olvidaste?». Sin cuenta, ese correo no les llega.
 */
async function createAccounts() {
  const { createServerAdmin } = await import('@aws-amplifygen3/auth-js/server')
  const url = aws('backend', 'info', '--env', target)
  const base = url.url ?? url.Url ?? url.BackendUrl ?? url.backendUrl
  if (!base) throw new Error('No se encontró la dirección de la base (aws amplifygen3 backend info)')
  const admin = createServerAdmin({ baseUrl: `${base.replace(/\/+$/, '')}/auth` })
  const db = await openTarget()
  try {
    const waiting = await db.all(`select id, email, coalesce(display_name, split_part(email, '@', 1)) as name from public.users where auth_id is null and email_confirmed_at is not null`)
    for (const u of waiting) {
      const create = () => admin.createUser({ email: u.email, name: u.name, password: `Aa1${crypto.randomBytes(30).toString('base64url')}`, data: { emailVerified: true } })
      let { data, error } = await create()
      if (error && /already exists/i.test(error.message)) {
        // De una prueba o de alguien que se registró con ese correo antes del cambio: se
        // borra con su contraseña y sus sesiones, para que solo entre el dueño del correo
        const found = await admin.listUsers({ search: { field: 'email', value: u.email } })
        const old = found.data?.users.find(a => a.email?.toLowerCase() === u.email.toLowerCase())
        if (!old) throw new Error('cuenta: existe pero no se encontró')
        const removed = await admin.deleteUser({ userId: old.id })
        if (removed.error) throw new Error(`cuenta: ${removed.error.message}`)
        ;({ data, error } = await create())
      }
      if (error) throw new Error(`cuenta: ${error.message}`)
      const account = data?.user
      if (!account) throw new Error('cuenta: no se creó')
      await db.all('update public.users set auth_id = $1, updated_at = now() where id = $2 and auth_id is null', [account.id, u.id])
    }
    console.log(`✔ cuentas listas: ${waiting.length}`)
  } finally { await db.close() }
}

if (flags.includes('--borrar-destino') && target === 'production') {
  const live = await fetch('https://www.matices.app/', { method: 'HEAD' })
  if (!live.headers.has('x-vercel-id')) throw new Error('www.matices.app ya no está en Vercel: la base de Amplify es la buena y no se borra')
}
await copyData()
await copyFiles()
if (target !== 'ensayo') await createAccounts()
