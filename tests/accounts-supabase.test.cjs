// Cuentas en Supabase (lib/accounts/supabase.ts), lo que usa producción: lo
// mismo que hacía cada ruta antes de separar las cuentas (2026-12-15).
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { loadIsolated } = require('./register-typescript.cjs')

const EMAIL = 'ana@prueba.mx'
const VERIFIED = { id: 'f1', factor_type: 'totp', status: 'verified' }
const plain = value => JSON.parse(JSON.stringify(value))  // lo que sale del contexto aislado

function supabase() {
  const log = []
  const st = {
    user: { id: 'u1', email: EMAIL, user_metadata: { display_name: ' Ana ' }, factors: [] },
    error: null, aal: 'aal1', fromLink: false, updateError: null, signInError: null, mailError: null,
  }
  const token = () => `x.${Buffer.from(JSON.stringify({ aal: st.aal })).toString('base64url')}.y`
  const auth = {
    getSession: async () => ({ data: { session: st.user ? { access_token: token(), expires_at: 2000 } : null } }),
    getUser: async () => ({ data: { user: st.user }, error: st.error }),
    signInWithPassword: async c => { log.push(['signIn', c]); return { error: st.signInError } },
    signOut: async o => { log.push(['signOut', o]) },
    signUp: async c => { log.push(['signUp', c]); return st.signUp },
    resend: async c => { log.push(['resend', c]); return { error: st.mailError } },
    resetPasswordForEmail: async (...c) => { log.push(['reset', ...c]); return { error: st.mailError } },
    verifyOtp: async c => { log.push(['otp', c]); return { data: { user: st.user }, error: st.error } },
    exchangeCodeForSession: async () => ({ data: { user: st.user, session: { access_token: 'jwt' } }, error: null }),
    getClaims: async () => ({ data: { claims: st.claims }, error: null }),
    mfa: {
      listFactors: async () => ({ data: { all: st.user.factors }, error: null }),
      getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: st.aal } }),
      unenroll: async f => { log.push(['unenroll', f]) },
      enroll: async () => ({ data: { id: 'f9', totp: { qr_code: 'data:qr', secret: 'S' } }, error: null }),
      challengeAndVerify: async c => { log.push(['verify', c]); return { error: c.code === '123456' ? null : new Error('mal') } },
    },
    admin: {
      updateUserById: async (...c) => { log.push(['update', ...c]); return { error: st.updateError } },
      deleteUser: async id => { log.push(['delete', id]); return { error: null } },
      mfa: {
        listFactors: async () => ({ data: { factors: [{ id: 'f1' }, { id: 'f2' }] }, error: null }),
        deleteFactor: async f => { log.push(['deleteFactor', f.id]); return { error: null } },
      },
    },
  }
  const { supabaseAccounts } = loadIsolated('lib/accounts/supabase.ts', {
    mocks: {
      'next/headers': { cookies: async () => ({ getAll: () => [], set() {} }) },
      '@supabase/ssr': { createServerClient: () => ({ auth }) }, '@supabase/supabase-js': { createClient: () => ({ auth }) },
      '../aal': require('../lib/aal.ts'), '../database': { getServerSupabase: () => ({ auth }) }, '../sessionCookie': require('../lib/sessionCookie.ts'),
      '../passwordReset': {
        hasPasswordReset: async () => st.fromLink, grantPasswordReset: async id => { log.push(['grant', id]) }, clearPasswordReset: async () => { log.push(['clear']) },
      },
    },
    globals: { process: { env: {} }, Error, Date, Math, Array },
  })
  return { a: supabaseAccounts, st, log }
}

test('sesión: la persona con su nombre, y falta el código solo si activó la verificación', async () => {
  const { a, st } = supabase()
  const { token, expiresAt } = await a.sessionToken()
  assert.equal(expiresAt, 2_000_000)
  assert.deepEqual(plain(await a.checkSession(token)), { user: { id: 'u1', email: EMAIL, name: 'Ana' }, needsCode: false })
  st.user.factors = [VERIFIED]
  assert.equal((await a.checkSession(token)).needsCode, true)
  assert.equal(await a.passwordOwner(''), null)  // con solo la contraseña no se cambia nada
  st.aal = 'aal2'
  assert.equal((await a.checkSession((await a.sessionToken()).token)).needsCode, false)
  st.error = new Error('sesión cerrada')
  assert.equal(await a.checkSession(token), null)
})

test('entrar, registro y correos: las mismas respuestas de siempre', async () => {
  const { a, st, log } = supabase()
  assert.equal(await a.signIn(EMAIL, 'x'), 'ok')
  st.signInError = { code: 'email_not_confirmed' }
  assert.equal(await a.signIn(EMAIL, 'x'), 'unconfirmed')
  st.signInError = { code: 'invalid_credentials' }
  assert.equal(await a.signIn(EMAIL, 'x'), 'invalid')
  for (const [signUp, want] of [
    [{ data: { session: null }, error: null }, 'confirm-email'],
    [{ data: { session: {} }, error: null }, 'signed-in'],
    [{ data: {}, error: { message: 'User already registered' } }, 'taken'],
    [{ data: {}, error: { message: 'x', status: 429 } }, 'busy'],
    [{ data: {}, error: { message: 'Error sending confirmation email' } }, 'mail-failed'],
    [{ data: {}, error: { message: 'Password is weak' } }, 'weak'],
  ]) {
    st.signUp = signUp
    assert.equal(await a.register({ name: 'Luis', email: EMAIL, password: 'p', confirmUrl: 'https://m/auth/confirm' }), want)
  }
  assert.deepEqual(plain(log.at(-1)), ['signUp', { email: EMAIL, password: 'p', options: { data: { display_name: 'Luis' }, emailRedirectTo: 'https://m/auth/confirm' } }])
  assert.equal(await a.sendPasswordReset(EMAIL, 'u'), null)
  st.mailError = { message: 'email rate limit exceeded' }
  assert.equal(await a.resendConfirmation(EMAIL, 'u'), null)
  st.mailError = { message: 'smtp caído' }
  assert.match((await a.sendPasswordReset(EMAIL, 'u')).message, /smtp/)
})

test('enlaces: solo uno de recuperación de verdad deja cambiar la contraseña', async () => {
  const { a, st, log } = supabase()
  const link = q => a.openEmailLink(new URLSearchParams(q))
  assert.equal(await link('token_hash=h&type=signup'), 'signed-in')
  assert.equal(log.some(l => l[0] === 'grant'), false)
  assert.equal(await link('token_hash=h&type=recovery'), 'reset')
  assert.deepEqual(plain(log.at(-1)), ['grant', 'u1'])
  const now = Math.floor(Date.now() / 1000)
  st.claims = { sub: 'u1', amr: [{ method: 'recovery', timestamp: now }] }
  assert.equal(await link('code=c'), 'reset')
  st.claims = { sub: 'u1', amr: [{ method: 'password', timestamp: now }] }
  assert.equal(await link('code=c&next=/restablecer'), 'signed-in')
  st.claims = { sub: 'u1', amr: [{ method: 'recovery', timestamp: now - 3600 }] }
  assert.equal(await link('code=c'), 'signed-in')
  assert.equal(await link('type=inventado&token_hash=h'), 'invalid')
  st.error = new Error('vencido')
  assert.equal(await link('token_hash=h&type=signup'), 'invalid')
})

test('cambiar la contraseña: la actual o un enlace reciente, y cierra los demás equipos', async () => {
  const { a, st, log } = supabase()
  let owner = await a.passwordOwner('')
  assert.deepEqual([owner.key, owner.fromLink], ['user:u1', false])
  st.signInError = new Error('mal')
  assert.equal(await owner.change('Nueva1234', 'x'), 'wrong-current')
  st.signInError = null
  assert.equal(await owner.change('Igual1234', 'Igual1234'), 'same')
  assert.equal(await owner.change('Nueva1234', 'Igual1234'), 'ok')
  assert.deepEqual(plain(log.slice(-2)), [['update', 'u1', { password: 'Nueva1234' }], ['signOut', { scope: 'others' }]])
  st.fromLink = true
  owner = await a.passwordOwner('')
  assert.equal(await owner.change('Nueva1234', ''), 'ok')
  assert.deepEqual(plain(log.at(-2)), ['clear'])
  st.updateError = { message: 'Password is known to be weak' }
  assert.equal(await owner.change('Nueva1234', ''), 'weak')
})

test('dos pasos: alta, código y restablecer la de otra persona', async () => {
  const { a, st, log } = supabase()
  st.user.factors = [{ id: 'viejo', factor_type: 'totp', status: 'unverified' }]
  let step = await a.twoStep()
  assert.deepEqual([step.enrolled, step.verified, step.asksPassword], [false, false, false])
  assert.deepEqual(plain(await step.start('')), { factorId: 'f9', qr: 'data:qr', secret: 'S' })
  assert.deepEqual(plain(log.at(-1)), ['unenroll', { factorId: 'viejo' }])
  assert.equal(await step.verify('123456'), 'not-enrolled')
  st.user.factors = [VERIFIED]
  step = await a.twoStep()
  assert.equal(await step.start(''), 'already')
  assert.equal(await step.verify('000000'), 'wrong')
  assert.equal(await step.verify('123456', 'de-otra-persona'), 'ok')
  assert.equal(log.at(-1)[1].factorId, 'f1')
  await a.resetTwoStep('u2')
  assert.deepEqual(plain(log.slice(-2)), [['deleteFactor', 'f1'], ['deleteFactor', 'f2']])
  st.user = null
  assert.equal(await a.twoStep(), null)
})
