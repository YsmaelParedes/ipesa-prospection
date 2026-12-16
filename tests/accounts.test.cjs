// Cuentas en Amplify (lib/accounts/amplify.ts) y la sesión de las páginas.
// Se prueba contra un servicio simulado que responde como el de verdad
// (comprobado en la vista previa el 2026-12-15): mismos códigos de error, la
// cookie con «__Host-», la sesión que cambia al activar la verificación y el
// celular anterior que sigue guardado al restablecerla.
// La versión de Supabase está en tests/accounts-supabase.test.cjs.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { loadIsolated } = require('./register-typescript.cjs')
const cookieNames = require('../lib/sessionCookie.ts')
const { SESSION_COOKIE, CODE_COOKIE } = cookieNames

const SITE = 'https://b.backend.amplify.app'
const EMAIL = 'ana@prueba.mx'

/** Frasco de cookies del navegador, como next/headers. */
function jar(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    values,
    get: name => values.has(name) ? { name, value: values.get(name) } : undefined,
    has: name => values.has(name),
    set(name, value, options) {
      assert.equal(options.httpOnly, true, `${name} debe ser httpOnly`)
      if (options.maxAge === 0 || !value) values.delete(name); else values.set(name, value)
    },
  }
}

/** Servicio de cuentas simulado: personas con contraseña, el código 123456 y sus sesiones. */
function service() {
  const s = { users: [], sessions: new Map(), pending: new Map(), mails: [], calls: [], n: 0, down: 0, reset: new Map() }
  const answer = (status, body, cookies = []) => {
    const headers = new Headers({ 'content-type': 'application/json' })
    for (const c of cookies) headers.append('set-cookie', `${c}; Path=/; HttpOnly; Secure; SameSite=Lax`)
    return new Response(JSON.stringify(body), { status, headers })
  }
  const bad = (status, code) => answer(status, { code, message: code })
  const open = user => { const id = `ses%2B${++s.n}`; s.sessions.set(id, user); return id }
  const closeAll = (user, except) => { for (const [k, v] of s.sessions) if (v === user && k !== except) s.sessions.delete(k) }
  // Primero borra la variante vieja, vacía, y luego pone la buena
  const given = id => ['__Secure-amplifygen3.session_token=; Max-Age=0', `__Host-amplifygen3.session_token=${id}`]
  const pub = u => ({ id: u.id, email: u.email, name: u.name, emailVerified: u.emailVerified, twoFactorEnabled: u.twoFactorEnabled })
  s.add = u => {
    const user = { id: `c-${s.users.length + 1}`, name: 'Ana', password: 'Correcta1', emailVerified: true, twoFactorEnabled: false, totp: false, ...u }
    s.users.push(user)
    return user
  }
  const routes = {
    '/get-session': ({ sid, user }) => answer(200, user ? { session: { token: sid }, user: pub(user) } : null),
    '/sign-in/email': ({ body }) => {
      const u = s.users.find(x => x.email === body.email)
      if (!u || u.password !== body.password) return bad(401, 'INVALID_EMAIL_OR_PASSWORD')
      if (!u.emailVerified) return bad(403, 'EMAIL_NOT_VERIFIED')
      if (!u.twoFactorEnabled) return answer(200, { user: pub(u) }, given(open(u)))
      const id = `dos%2B${++s.n}`
      s.pending.set(id, u)
      return answer(200, { twoFactorRedirect: true, twoFactorMethods: ['totp'] }, [`__Host-amplifygen3.two_factor=${id}`])
    },
    '/sign-out': ({ sid }) => { s.sessions.delete(sid); return answer(200, { success: true }) },
    '/reset-password': ({ body }) => {
      const u = s.reset.get(body.token)
      if (!u) return bad(400, 'INVALID_TOKEN')
      if (body.newPassword.length < 8) return bad(400, 'PASSWORD_TOO_SHORT')
      u.password = body.newPassword
      s.reset.delete(body.token)
      closeAll(u)
      return answer(200, { status: true })
    },
    '/two-factor/verify-totp': ({ sid, user, body, twoFactor }) => {
      const u = user ?? s.pending.get(twoFactor)
      if (!u) return bad(401, 'INVALID_TWO_FACTOR_COOKIE')
      if (s.locked) return bad(429, 'ACCOUNT_TEMPORARILY_LOCKED')
      if (body.code !== '123456') return bad(401, 'INVALID_CODE')
      u.twoFactorEnabled = u.totp = true
      if (user) s.sessions.delete(sid)
      return answer(200, { user: pub(u) }, given(open(u)))
    },
    '/revoke-other-sessions': ({ sid, user }) => { closeAll(user, sid); return answer(200, { status: true }) },
    '/change-password': ({ user, body }) => {
      if (body.currentPassword !== user.password) return bad(400, 'INVALID_PASSWORD')
      user.password = body.newPassword
      closeAll(user)
      return answer(200, { user: pub(user) }, given(open(user)))
    },
    '/two-factor/enable': ({ user, body }) => body.password !== user.password ? bad(400, 'INVALID_PASSWORD')
      : user.totp ? bad(400, 'TOTP_ALREADY_ENABLED')
      : answer(200, { totpURI: 'otpauth://totp/Matices:ana?secret=CLAVESECRETA&issuer=Matices', backupCodes: ['a'] }),
    '/two-factor/disable': ({ sid, user, body }) => {
      if (body.password !== user.password) return bad(400, 'INVALID_PASSWORD')
      user.totp = user.twoFactorEnabled = false
      s.sessions.delete(sid)
      return answer(200, { status: true }, given(open(user)))
    },
  }
  const mail = path => ({ body }) => {
    if (s.mailStatus) return bad(s.mailStatus, 'X')
    s.mails.push({ path, ...body })
    return answer(200, { status: true })
  }
  for (const path of ['/send-verification-email', '/request-password-reset']) routes[path] = mail(path)

  s.fetch = async (url, init) => {
    const { origin, pathname } = new URL(url)
    assert.equal(origin, SITE)
    assert.equal(init.headers.apikey, 'publicable')
    assert.equal(init.headers.origin, SITE)
    const path = pathname.replace(/^\/auth/, '')
    s.calls.push(path)
    if (s.down > 0) { s.down--; return bad(503, 'DATABASE_UNAVAILABLE') }
    const sent = Object.fromEntries((init.headers.cookie ?? '').split('; ').filter(Boolean).map(c => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]))
    const sid = sent['__Host-amplifygen3.session_token']
    const user = s.sessions.get(sid)
    if (!user && ['/revoke-other-sessions', '/change-password', '/two-factor/enable', '/two-factor/disable'].includes(path)) return bad(401, 'UNAUTHORIZED')
    return routes[path]({ sid, user, twoFactor: sent['__Host-amplifygen3.two_factor'], body: init.body ? JSON.parse(init.body) : {} })
  }
  const find = id => s.users.find(u => u.id === id)
  s.admin = {
    async createUser({ email, name, password }) {
      if (password.length < 8) return { data: null, error: { status: 400, message: 'password must be at least 8 characters' } }
      if (s.users.some(u => u.email === email)) return { data: null, error: { status: 400, message: 'user already exists; use another email' } }
      return { data: { user: s.add({ email, name, password, emailVerified: false }) }, error: null }
    },
    listUsers: async ({ search }) => ({ data: { users: s.users.filter(u => u.email.includes(search.value)) }, error: null }),
    async setUserPassword({ userId, newPassword }) { find(userId).password = newPassword; return { data: {}, error: null } },
    async updateUser({ userId, data }) { Object.assign(find(userId), data); return { data: {}, error: null } },
    async deleteUser({ userId }) { s.users = s.users.filter(u => u.id !== userId); return { data: {}, error: null } },
  }
  return s
}

const ENV = { AMPLIFY_BACKEND_URL: SITE, AMPLIFY_BACKEND_PUBLISHABLE_KEY: 'publicable' }
const loadHttp = s => loadIsolated('lib/accounts/amplifyHttp.ts', {
  globals: { process: { env: ENV }, fetch: s.fetch, URL, AbortSignal, Error, String, JSON, Promise, setTimeout: fn => setImmediate(fn) },
})

function amplify(s = service(), cookies = jar()) {
  const people = new Map()
  const byId = id => [...people].find(([, p]) => p.id === id)
  const db = {
    async rpc(name, args) {
      assert.equal(name, 'account_person')
      if (!people.has(args.p_account)) people.set(args.p_account, { id: `persona-${args.p_account}`, email: args.p_email, name: args.p_name, signIns: 0 })
      const p = people.get(args.p_account)
      if (args.p_signed_in) p.signIns++
      return { data: p, error: null }
    },
    from: () => ({
      select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: { auth_id: byId(id)?.[0] ?? null }, error: null }) }) }),
      update: patch => ({ eq: async (_c, id) => { byId(id)[1].name = patch.display_name; return { error: null } } }),
      delete: () => ({ eq: async (_c, id) => { s.deletedPerson = id; return { error: null } } }),
    }),
  }
  const { amplifyAccounts } = loadIsolated('lib/accounts/amplify.ts', {
    real: ['node:crypto', 'uqr'],
    mocks: {
      'next/headers': { cookies: async () => cookies },
      '@aws-amplifygen3/auth-js/server': { createServerAdmin: ({ baseUrl }) => { assert.equal(baseUrl, `${SITE}/auth`); return s.admin } },
      '../database': { getServerSupabase: () => db }, '../sessionCookie': cookieNames, './amplifyHttp': loadHttp(s),
      './leakedPassword': { isLeakedPassword: async password => password === 'Filtrada1' },
    },
    globals: { process: { env: ENV }, URL, URLSearchParams, Error, Date, Promise, encodeURIComponent },
  })
  return { a: amplifyAccounts, s, cookies, people }
}

test('entrar: guarda la sesión en la cookie de Matices y devuelve a la persona de siempre', async () => {
  const { a, s, cookies, people } = amplify()
  s.add({ email: EMAIL })
  assert.equal(await a.signIn(EMAIL, 'Mala12345'), 'invalid')
  assert.equal(await a.signIn('nadie@prueba.mx', 'Correcta1'), 'invalid')
  assert.equal(cookies.values.size, 0)
  assert.equal(await a.signIn(EMAIL, 'Correcta1'), 'ok')
  const { token } = await a.sessionToken()
  assert.equal(token, 'ses%2B1')  // tal cual la dio: volver a codificarla la invalida
  assert.deepEqual({ ...(await a.checkSession(token)).user }, { id: 'persona-c-1', email: EMAIL, name: 'Ana' })
  assert.equal(people.get('c-1').signIns, 1)  // validar la sesión no cuenta como entrar
  await a.signOut()
  assert.equal(cookies.values.size, 0)
  assert.equal(s.sessions.size, 0)
})

test('una sesión que ya no sirve no entra; si el servicio falla, reintenta y no saca a nadie', async () => {
  const { a, s, cookies } = amplify()
  s.add({ email: EMAIL })
  await a.signIn(EMAIL, 'Correcta1')
  const { token } = await a.sessionToken()
  s.down = 1
  assert.ok(await a.checkSession(token))
  s.down = 2
  await assert.rejects(a.checkSession(token), /503 DATABASE_UNAVAILABLE/)
  assert.ok(cookies.has(SESSION_COOKIE))
  s.sessions.clear()
  assert.equal(await a.checkSession(token), null)
  // y no toca la cookie: otra petición pudo acabar de poner la nueva
  assert.ok(cookies.has(SESSION_COOKIE))
  s.down = 1
  await assert.rejects(a.signIn(EMAIL, 'Correcta1'), /503/)  // no es «credenciales incorrectas»
})

test('sin confirmar el correo no entra, y una cuenta sin confirmar nunca se une a una persona', async () => {
  const { a, s, people } = amplify()
  const u = s.add({ email: EMAIL, emailVerified: false })
  assert.equal(await a.signIn(EMAIL, 'Correcta1'), 'unconfirmed')
  s.sessions.set('rara', u)
  await assert.rejects(a.checkSession('rara'), /sin correo confirmado/)
  assert.equal(people.size, 0)
})

test('registro: crea sin sesión y manda el correo; no revela quién ya tiene cuenta', async () => {
  const { a, s, cookies } = amplify()
  s.add({ email: 'cliente@prueba.mx' })
  const go = (email, password = 'Nueva1234') => a.register({ name: 'Luis', email, password, confirmUrl: 'https://matices.app/auth/confirm' })
  assert.equal(await go('luis@prueba.mx'), 'confirm-email')
  assert.deepEqual(s.mails, [{ path: '/send-verification-email', email: 'luis@prueba.mx', callbackURL: 'https://matices.app/auth/confirm' }])
  assert.equal(await go('cliente@prueba.mx'), 'confirm-email')
  assert.equal(s.mails.length, 1)
  assert.equal(s.users[0].password, 'Correcta1')  // y no le cambia nada
  // Se registró antes sin confirmar: vale la contraseña nueva
  assert.equal(await go('luis@prueba.mx', 'Otra12345'), 'confirm-email')
  assert.equal(s.users[1].password, 'Otra12345')
  assert.equal(await go('eva@prueba.mx', 'corta'), 'weak')
  assert.equal(await go('eva@prueba.mx', 'Filtrada1'), 'weak')
  s.mailStatus = 429
  assert.equal(await go('eva@prueba.mx'), 'busy')
  s.mailStatus = 500
  assert.equal(await go('eva@prueba.mx'), 'mail-failed')
  assert.equal(cookies.values.size, 0)
})

test('enlaces de los correos: confirmar manda a entrar; el de contraseña deja elegirla una vez', async () => {
  const { a, s, cookies } = amplify()
  const u = s.add({ email: EMAIL })
  const link = q => a.openEmailLink(new URLSearchParams(q))
  assert.equal(await link('next=/bienvenida'), 'confirmed')
  assert.equal(await link('error=INVALID_TOKEN'), 'invalid')
  assert.equal(await link('token_hash=x&type=recovery'), 'invalid')  // enlaces viejos de Supabase
  assert.equal(await a.passwordOwner(''), null)
  await a.signIn(EMAIL, 'Correcta1')
  s.reset.set('tk', u)
  assert.equal(await link('token=tk&next=/restablecer'), 'reset')
  const owner = await a.passwordOwner('')
  assert.equal(owner.fromLink, true)
  assert.doesNotMatch(owner.key, /tk$/)  // la llave del límite de intentos no guarda el token
  assert.equal(await owner.change('corta', ''), 'weak')
  assert.equal(await owner.change('Nueva1234', ''), 'ok-sign-in')
  assert.equal(u.password, 'Nueva1234')
  assert.equal(cookies.values.size, 0)
  await link('token=tk')
  assert.equal(await (await a.passwordOwner('')).change('Otra12345', ''), 'expired')
})

test('cambiar la contraseña: pide la actual, cierra las demás sesiones y sigue en esta', async () => {
  const { a, s, cookies } = amplify()
  const u = s.add({ email: EMAIL })
  await a.signIn(EMAIL, 'Correcta1')
  s.sessions.set('otro-equipo', u)
  cookies.set('crm_pw_reset', 'de-otra-persona', { httpOnly: true })  // un enlace abierto antes no cuenta aquí
  const owner = await a.passwordOwner('Correcta1')
  assert.deepEqual([owner.key, owner.fromLink], ['user:c-1', false])
  assert.equal(await owner.change('Nueva1234', 'Mala12345'), 'wrong-current')
  assert.equal(await owner.change('Correcta1', 'Correcta1'), 'same')
  assert.equal(await owner.change('Nueva1234', 'Correcta1'), 'ok')
  assert.equal(s.sessions.size, 1)
  assert.ok(await a.checkSession((await a.sessionToken()).token))
})

test('dos pasos: activarla, entrar con código y que un administrador la restablezca', async () => {
  const { a, s, cookies } = amplify()
  const u = s.add({ email: EMAIL })
  assert.equal(await a.twoStep(), null)
  await a.signIn(EMAIL, 'Correcta1')
  s.sessions.set('otro-equipo', u)
  let step = await a.twoStep()
  assert.deepEqual([step.enrolled, step.verified, step.asksPassword], [false, false, true])
  assert.equal(await step.start('Mala12345'), 'wrong-password')
  const setup = await step.start('Correcta1')
  assert.equal(setup.secret, 'CLAVESECRETA')
  assert.match(decodeURIComponent(setup.qr), /^data:image\/svg\+xml;utf-8,<svg /)
  assert.equal(await step.verify('000000'), 'wrong')
  assert.equal(await step.verify('123456'), 'ok')
  assert.equal(s.sessions.size, 1)  // la del otro equipo, sin código, se cerró
  step = await a.twoStep()
  assert.deepEqual([step.enrolled, step.verified, await step.start('Correcta1')], [true, true, 'already'])

  // Entrar: con la contraseña no hay sesión, solo permiso para poner el código
  await a.signOut()
  assert.equal(await a.signIn(EMAIL, 'Correcta1'), 'ok')
  assert.deepEqual([...cookies.values.keys()], [CODE_COOKIE])
  assert.equal(await a.sessionToken(), null)
  assert.equal(await a.waitingForCode(), true)
  step = await a.twoStep()
  assert.deepEqual([step.enrolled, step.verified, step.email], [true, false, EMAIL])
  assert.equal(await step.verify('000000'), 'wrong')
  s.locked = true
  assert.equal(await step.verify('123456'), 'locked')
  s.locked = false
  assert.equal(await step.verify('123456'), 'ok')
  assert.deepEqual([...cookies.values.keys()], [SESSION_COOKIE])

  // Perdió el celular: entra sin código y da de alta el nuevo, aunque Amplify guarde el anterior
  await a.resetTwoStep('persona-c-1')
  await a.signOut()
  await a.signIn(EMAIL, 'Correcta1')
  step = await a.twoStep()
  assert.equal(step.enrolled, false)
  assert.equal((await step.start('Correcta1')).secret, 'CLAVESECRETA')
  assert.equal(u.totp, false)
  assert.equal(await (await a.twoStep()).verify('123456'), 'ok')
})

test('el permiso para poner el código vence: hay que volver a entrar', async () => {
  const { a, s, cookies } = amplify()
  s.add({ email: EMAIL, twoFactorEnabled: true, totp: true })
  await a.signIn(EMAIL, 'Correcta1')
  const step = await a.twoStep()
  s.pending.clear()
  assert.equal(await step.verify('123456'), 'expired')
  assert.equal(cookies.values.size, 0)
})

test('nombre y baja: el nombre vive en la persona; sin cuenta todavía se borra solo la persona', async () => {
  const { a, s, people } = amplify()
  s.add({ email: EMAIL })
  await a.signIn(EMAIL, 'Correcta1')
  await a.rename('persona-c-1', 'Ana María')
  assert.equal(people.get('c-1').name, 'Ana María')
  await a.remove('persona-c-1')
  assert.equal(s.users.length, 0)
  await a.remove('sin-cuenta')
  assert.equal(s.deletedPerson, 'sin-cuenta')
})

test('páginas: pregunta una vez por sesión, y una caída del servicio no saca a nadie', async () => {
  const s = service()
  const u = s.add({ email: EMAIL })
  s.sessions.set('viva', u)
  let now = 1_000_000
  const { pageSession } = loadIsolated('lib/accounts/pageSession.ts', {
    mocks: {
      'next/server': { NextResponse: { next: () => 'sigue' } }, '@supabase/ssr': { createServerClient: () => assert.fail('no usa Supabase') },
      '../aal': {}, '../databaseKind': { usesAmplifyDb: () => true }, '../sessionCookie': cookieNames, './amplifyHttp': loadHttp(s),
    },
    globals: { process: { env: ENV }, Map, Date: { now: () => now } },
  })
  const page = async cookies => {
    const { session } = await pageSession({ cookies: jar(cookies) })
    return session && { ...session }
  }
  const signedIn = { needsCode: false, twoStepDone: false }
  assert.equal(await page({}), null)
  assert.equal(s.calls.length, 0)
  assert.deepEqual([await page({ [SESSION_COOKIE]: 'viva' }), await page({ [SESSION_COOKIE]: 'viva' })], [signedIn, signedIn])
  assert.equal(s.calls.length, 1)
  now += 31_000
  u.twoFactorEnabled = true
  assert.deepEqual(await page({ [SESSION_COOKIE]: 'viva' }), { needsCode: false, twoStepDone: true })
  assert.equal(await page({ [SESSION_COOKIE]: 'muerta' }), null)
  assert.deepEqual(await page({ [CODE_COOKIE]: 'x' }), { needsCode: true, twoStepDone: false })
  s.down = 2
  assert.deepEqual(await page({ [SESSION_COOKIE]: 'otra' }), signedIn)
})

test('contraseñas filtradas: solo sale el inicio de su resumen y, sin respuesta, no estorba', async () => {
  const { isLeakedPassword } = require('../lib/accounts/leakedPassword.ts')
  const real = globalThis.fetch
  let url, answer
  globalThis.fetch = async u => { url = String(u); return answer() }
  try {
    // SHA-1 de «password»: 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    answer = () => new Response('0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824')
    assert.equal(await isLeakedPassword('password'), true)
    assert.equal(url, 'https://api.pwnedpasswords.com/range/5BAA6')
    assert.equal(await isLeakedPassword('otra'), false)
    answer = () => new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:0')  // relleno
    assert.equal(await isLeakedPassword('password'), false)
    for (answer of [() => new Response('', { status: 503 }), () => { throw new Error('sin red') }]) assert.equal(await isLeakedPassword('password'), false)
  } finally { globalThis.fetch = real }
})
