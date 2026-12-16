import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { createClient, type EmailOtpType, type User } from '@supabase/supabase-js'
import { needsMfa } from '../aal'
import { getServerSupabase } from '../database'
import { clearPasswordReset, grantPasswordReset, hasPasswordReset } from '../passwordReset'
import { SESSION_COOKIE_OPTIONS } from '../sessionCookie'
import type { Accounts, SessionUser } from './types'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

/** Cliente que lee y renueva la sesión en las cookies de esta petición. */
async function getAuthClient() {
  const cookieStore = await cookies()
  return createServerClient(URL_, ANON, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {}
      },
    },
  })
}

const personOf = (user: User): SessionUser => ({
  id: user.id,
  email: user.email ?? '',
  name: (user.user_metadata?.display_name as string | undefined)?.trim() || user.email?.split('@')[0] || 'Usuario',
})

/** Un límite de correos no es una falla; el envío que no funciona, sí. */
const mailError = (error: { message: string; status?: number } | null): Error | null =>
  !error || /rate limit/i.test(error.message) || error.status === 429 ? null : new Error(error.message)

/** Comprueba la contraseña actual con un cliente aparte (no toca las cookies de la sesión). */
async function currentPasswordIsValid(email: string, password: string): Promise<boolean> {
  const verifier = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await verifier.auth.signInWithPassword({ email, password })
  if (error) return false
  await verifier.auth.signOut({ scope: 'local' }).catch(() => {})  // cierra esa sesión de verificación
  return true
}

async function sessionToken() {
  const { data: { session } } = await (await getAuthClient()).auth.getSession()
  return session ? { token: session.access_token, expiresAt: session.expires_at ? session.expires_at * 1000 : null } : null
}

/** El usuario validado contra Supabase Auth (getSession solo lee la cookie: nunca se confía en ella). */
async function validUser(token: string): Promise<User | null> {
  const { data: { user }, error } = await (await getAuthClient()).auth.getUser(token)
  return error ? null : user
}

async function currentUser(): Promise<{ user: User; token: string } | null> {
  const session = await sessionToken().catch(() => null)
  const user = session && await validUser(session.token).catch(() => null)
  return user ? { user, token: session!.token } : null
}

const OTP_TYPES: EmailOtpType[] = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']

export const supabaseAccounts: Accounts = {
  sessionToken,

  async checkSession(token) {
    const user = await validUser(token)
    return user && { user: personOf(user), needsCode: needsMfa(user.factors, token) }
  },

  // En Supabase la sesión ya existe aunque falte el código: checkSession lo dice con needsCode
  waitingForCode: async () => false,

  async signIn(email, password) {
    const { error } = await (await getAuthClient()).auth.signInWithPassword({ email, password })
    // Supabase solo reporta «sin confirmar» si la contraseña es correcta: no revela cuentas a terceros
    return !error ? 'ok' : error.code === 'email_not_confirmed' ? 'unconfirmed' : 'invalid'
  },

  async signOut() {
    await (await getAuthClient()).auth.signOut()
  },

  async register({ name, email, password, confirmUrl }) {
    const { data, error } = await (await getAuthClient()).auth.signUp({
      email, password, options: { data: { display_name: name }, emailRedirectTo: confirmUrl },
    })
    // Con confirmación de correo activa no hay sesión hasta que abra el enlace.
    // (Si el correo ya existía, Supabase responde igual para no revelarlo.)
    if (!error) return data.session ? 'signed-in' : 'confirm-email'
    const msg = error.message.toLowerCase()
    if (msg.includes('already registered')) return 'taken'
    if (msg.includes('rate limit') || error.status === 429) return 'busy'
    if (msg.includes('sending') && msg.includes('email')) return 'mail-failed'
    if (msg.includes('password')) return 'weak'
    throw error
  },

  async resendConfirmation(email, confirmUrl) {
    const { error } = await (await getAuthClient()).auth.resend({ type: 'signup', email, options: { emailRedirectTo: confirmUrl } })
    return mailError(error)
  },

  async sendPasswordReset(email, resetUrl) {
    const { error } = await (await getAuthClient()).auth.resetPasswordForEmail(email, { redirectTo: resetUrl })
    return mailError(error)
  },

  /**
   * Acepta:
   *   · ?token_hash=…&type=… (plantillas recomendadas: funciona en cualquier dispositivo)
   *   · ?code=…              (plantilla por defecto: mismo navegador que lo pidió)
   * Un enlace de recuperación válido además habilita, por 15 minutos, cambiar
   * la contraseña sin escribir la actual (lib/passwordReset.ts).
   */
  async openEmailLink(params) {
    const tokenHash = params.get('token_hash')
    const type = params.get('type') as EmailOtpType | null
    const code = params.get('code')
    const supabase = await getAuthClient()
    let user: User | null = null
    let recovery = false
    if (tokenHash && type && OTP_TYPES.includes(type)) {
      const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
      if (!error) user = data.user
      recovery = type === 'recovery'
    } else if (code) {
      const flowId = params.get('sb_flow_id')
      const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
      if (!error) user = data.user
      // Ni `next` ni redirectType (almacenado en el navegador) conceden permisos.
      // La prueba de recuperación debe venir del JWT firmado por Supabase.
      if (!error && data.session) {
        const { data: verified, error: claimsError } = await supabase.auth.getClaims(data.session.access_token)
        const methods = verified?.claims.amr
        const now = Math.floor(Date.now() / 1000)
        recovery = !claimsError && verified?.claims.sub === user?.id && Array.isArray(methods)
          && methods.some(m => typeof m === 'object' && m.method === 'recovery'
            && typeof m.timestamp === 'number' && m.timestamp <= now + 60
            && m.timestamp > now - 15 * 60)
      }
    }
    if (!user) return 'invalid'
    if (recovery) await grantPasswordReset(user.id)
    return recovery ? 'reset' : 'signed-in'
  },

  async passwordOwner() {
    const current = await currentUser()
    const user = current?.user
    // Con la verificación activada y sin el código, esta sesión solo sirve para verificarse
    if (!user?.email || needsMfa(user.factors, current!.token)) return null
    const fromLink = await hasPasswordReset(user.id)
    return {
      key: `user:${user.id}`,
      fromLink,
      async change(next, currentPassword) {
        if (!fromLink) {
          if (!(await currentPasswordIsValid(user.email!, currentPassword))) return 'wrong-current'
          if (currentPassword === next) return 'same'
        }
        const { error } = await getServerSupabase().auth.admin.updateUserById(user.id, { password: next })
        if (error) {
          const msg = error.message.toLowerCase()
          if (msg.includes('different from the old')) return 'same'
          if (msg.includes('weak') || msg.includes('pwned') || msg.includes('password')) return 'weak'
          throw error
        }
        if (fromLink) await clearPasswordReset()
        // Cierra la sesión en los demás dispositivos; esta sigue activa
        await (await getAuthClient()).auth.signOut({ scope: 'others' }).catch(() => {})
        return 'ok'
      },
    }
  },

  async twoStep() {
    const current = await currentUser()
    if (!current) return null
    const client = await getAuthClient()
    const { data, error } = await client.auth.mfa.listFactors()
    if (error) throw error
    const active = data.all.filter(f => f.factor_type === 'totp' && f.status === 'verified')
    const { data: level } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
    return {
      key: current.user.id,
      enrolled: active.length > 0,
      verified: level?.currentLevel === 'aal2',
      email: current.user.email ?? '',
      asksPassword: false,
      async start() {
        if (active.length) return 'already'
        // Un alta que no se terminó (se cerró la página antes del código) se reemplaza
        for (const f of data.all.filter(f => f.status === 'unverified')) await client.auth.mfa.unenroll({ factorId: f.id })
        const { data: made, error } = await client.auth.mfa.enroll({ factorType: 'totp', issuer: 'Matices', friendlyName: 'App de autenticación' })
        if (error) throw error
        return { factorId: made.id, qr: made.totp.qr_code, secret: made.totp.secret }
      },
      async verify(code, wanted) {
        // Al darse de alta llega el factor nuevo (sin verificar); al entrar, se usa el que ya tiene
        const factorId = wanted && data.all.some(f => f.id === wanted) ? wanted : active[0]?.id
        if (!factorId) return 'not-enrolled'
        const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code })
        return error ? 'wrong' : 'ok'
      },
    }
  },

  async rename(userId, name) {
    const { error } = await getServerSupabase().auth.admin.updateUserById(userId, {
      user_metadata: { display_name: name },  // Auth combina con el resto de user_metadata
    })
    if (error) throw error
  },

  async remove(userId) {
    const { error } = await getServerSupabase().auth.admin.deleteUser(userId)
    if (error) throw error
  },

  async resetTwoStep(userId) {
    const { mfa } = getServerSupabase().auth.admin
    const { data, error } = await mfa.listFactors({ userId })
    if (error) throw error
    for (const f of data.factors) {
      const { error: delError } = await mfa.deleteFactor({ id: f.id, userId })
      if (delError) throw delError
    }
  },
}
