// El esquema de AWS (migrations/) mientras conviven Supabase y Amplify.
//  1. Es igual al de Supabase pieza por pieza, salvo lo que cambia a propósito
//     (las personas viven en public.users). Si alguien agrega una migración en
//     supabase/ y no su par en migrations/, esta prueba lo dice.
//  2. Los permisos siguen cerrados y las personas funcionan con su tabla nueva.
// Las demás pruebas de la base también corren sobre él:
//    MATICES_DB=amplify node --test tests/quotes-db.test.cjs
// (salvo las que prueban el historial de Supabase con `until` o sus archivos).
const ONLY_CATALOG = process.argv.includes('--catalogo')  // el proceso aparte que lee el de Supabase
process.env.MATICES_DB = ONLY_CATALOG ? 'supabase' : 'amplify'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { createTestDb, useTestDb, IDS } = require('./test-db.cjs')

/** Todo lo que define el esquema, como líneas de texto comparables. */
const CATALOG = `
  select 'columna ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '-') as d
    from information_schema.columns where table_schema = 'public'
  union all select 'indice ' || indexdef from pg_indexes where schemaname = 'public'
  union all select 'regla ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid)
    from pg_constraint where connamespace = 'public'::regnamespace and contype <> 'n'
  union all select 'disparador ' || pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid
    where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
  union all select 'vista ' || viewname || ' ' || definition from pg_views where schemaname = 'public'
  union all select 'funcion ' || pg_get_functiondef(oid) from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f'
  union all select 'rls ' || relname || ' ' || relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  union all select 'permiso ' || r || ' ' || c.relname || ' ' || p from pg_class c, unnest(array['anon','authenticated','service_role']) r,
    unnest(array['select','insert','update','delete']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v') and has_table_privilege(r, c.oid, p)
  union all select 'ejecutar ' || r || ' ' || f.oid::regprocedure from pg_proc f, unnest(array['anon','authenticated','service_role']) r
    where f.pronamespace = 'public'::regnamespace and has_function_privilege(r, f.oid, 'execute')`

/** Iguala lo que cambia a propósito (dónde viven las personas) y lo que es solo forma de escribirlo. */
function normal(d) {
  d = d.replace(/\r/g, '').replace(/\bauth\.users\b/g, 'public.users').replace(/u\.raw_user_meta_data ->> 'display_name'/g, 'u.display_name')
    .replace(/errcode = 'P0002'/g, "errcode = 'PT404'")  // ver migrations/*_errores_no_encontrado.sql
  if (!d.startsWith('regla ')) return d
  // Postgres escribe «a and b and c» con más o menos paréntesis según cómo se creó la regla
  return d.replace('REFERENCES public.users(', 'REFERENCES users(').replace(/[()]/g, '')
}

async function catalog() {
  const t = await createTestDb()
  try { return (await t.all(CATALOG)).map(r => normal(r.d)).sort() } finally { await t.close() }
}

if (ONLY_CATALOG) {
  catalog().then(c => process.stdout.write(JSON.stringify(c)))
} else {
  test('el esquema de AWS es igual al de Supabase (falta una migración en migrations/ si no)', async () => {
    const supabase = JSON.parse(execFileSync(process.execPath, [__filename, '--catalogo'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }))
    const aws = await catalog()
    const own = /^(columna users\.|indice .* ON public\.users |regla (public\.)?users |rls users |permiso service_role users |funcion .*public\.account_person\(|ejecutar service_role account_person\()/
    assert.deepEqual({
      faltan: supabase.filter(x => !aws.includes(x)),
      sobran: aws.filter(x => !supabase.includes(x) && !own.test(x)),
    }, { faltan: [], sobran: [] })
    assert.ok(aws.length > 700, `solo se compararon ${aws.length} piezas`)
  })

  const t = useTestDb()

  test('nadie entra sin el servidor: ni tablas ni funciones para anon o authenticated', async () => {
    for (const role of ['anon', 'authenticated']) {
      await t.asRole(role, async () => {
        await assert.rejects(t.query('select * from public.users'), /permission denied/)
        await assert.rejects(t.query('select * from public.contacts'), /permission denied/)
        await assert.rejects(t.query('select * from public.store_member_directory($1)', [IDS.STORE]), /permission denied/)
      })
    }
    const open = await t.all(`select f.oid::regprocedure::text as f from pg_proc f where f.pronamespace = 'public'::regnamespace
      and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute'))`)
    assert.deepEqual(open.map(x => x.f), ['reminders_due(text)'])
  })

  test('«no encontrado» usa PT404: ninguna función se queda con P0002', async () => {
    assert.deepEqual(await t.all(`select proname from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%P0002%'`), [])
    await assert.rejects(t.query(`select public.decide_quote($1, $2, $3, 'accepted', false, 'whatsapp', current_date)`, [IDS.STORE, IDS.ANA, IDS.OTHER]),
      { code: 'PT404', message: 'Cotización no encontrada' })
  })

  test('account_person: encuentra, une por correo o crea a la persona de una cuenta', async () => {
    const person = async (account, email, name = 'Nombre', signedIn = false) =>
      t.scalar('select public.account_person($1, $2, $3, $4)', [account, email, name, signedIn])
    const account = (id, email) => t.query(`insert into auth."user" (id, name, email) values ($1, 'X', $2)`, [id, email])
    await t.addUser(IDS.ANA, { email: 'Ana@prueba.mx', name: 'Ana' })
    await account('c-ana', 'ana@prueba.mx'); await account('c-nueva', 'nueva@prueba.mx'); await account('c-otra', 'ana2@prueba.mx')
    // Viene de Supabase: se une a su persona de siempre (aunque cambien mayúsculas) y conserva su nombre
    assert.deepEqual(await person('c-ana', 'ana@prueba.mx', 'Otro nombre'), { id: IDS.ANA, email: 'Ana@prueba.mx', name: 'Ana' })
    assert.equal((await t.one('select last_sign_in_at from public.users where id = $1', [IDS.ANA])).last_sign_in_at, null)
    assert.equal((await person('c-ana', 'ana@prueba.mx', '', true)).id, IDS.ANA)
    assert.ok((await t.one('select last_sign_in_at from public.users where id = $1', [IDS.ANA])).last_sign_in_at)
    // Nueva: se crea una vez
    const made = await person('c-nueva', 'Nueva@prueba.mx', '  Nueva  ')
    assert.deepEqual([made.email, made.name], ['nueva@prueba.mx', 'Nueva'])
    assert.equal((await person('c-nueva', 'nueva@prueba.mx')).id, made.id)
    // Nadie se queda con la persona de otra cuenta por traer su correo
    await assert.rejects(person('c-otra', 'ana@prueba.mx'))
    assert.equal((await t.one('select auth_id from public.users where id = $1', [IDS.ANA])).auth_id, 'c-ana')
    await t.query(`delete from auth."user"`)  // y con sus cuentas se van sus personas
    assert.equal(await t.scalar('select count(*)::int from public.users'), 0)
  })

  test('users: un correo por persona, y al borrar su cuenta se va de sus tiendas sin perder el historial', async () => {
    await t.addStore(IDS.STORE)
    await t.addMember(IDS.STORE, IDS.ANA, { email: 'ana@prueba.mx', name: 'Ana' })
    await assert.rejects(t.addUser(IDS.LUIS, { email: 'ANA@prueba.mx' }), /unique/)
    await t.query(`insert into auth."user" (id, name, email) values ('cuenta-1', 'Ana', 'ana@prueba.mx')`)
    await t.query(`update public.users set auth_id = 'cuenta-1' where id = $1`, [IDS.ANA])
    await t.query(`insert into public.commercial_activities (store_id, user_id, kind) values ($1, $2, 'nota')`, [IDS.STORE, IDS.ANA])
    assert.equal((await t.one('select display_name from public.store_member_directory($1)', [IDS.STORE])).display_name, 'Ana')
    await t.query(`delete from auth."user" where id = 'cuenta-1'`)
    assert.equal(await t.scalar('select count(*)::int from public.store_members'), 0)
    assert.equal((await t.one('select user_id from public.commercial_activities')).user_id, null)
  })
}
