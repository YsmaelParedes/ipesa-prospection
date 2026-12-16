import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server'
import { renderSVG } from 'uqr'
import { getServerSupabase } from '../database'
import { CODE_COOKIE, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from '../sessionCookie'
import { accountOfSession, authCall, type AmplifyAccount, type AuthAnswer } from './amplifyHttp'
import { isLeakedPassword } from './leakedPassword'
import type { Accounts, SessionUser } from './types'

// ─── Cookies ─────────────────────────────────────────────────────────────────
/** Enlace para elegir contraseña, abierto hace poco (el token que mandó Amplify: sirve una vez y una hora). */
const RESET_COOKIE = 'crm_pw_reset'
const MINUTE = 60
// La cookie dura más que la sesión: cuándo vence lo decide Amplify (30 días sin uso, amplify.jsonc)
const LASTS: Record<string, number> = { [SESSION_COOKIE]: 400 * 24 * 60 * MINUTE, [CODE_COOKIE]: 10 * MINUTE, [RESET_COOKIE]: 15 * MINUTE }

async function readCookie(name: string): Promise<string | undefined> {
  return (await cookies()).get(name)?.value || undefined
}
/** Vacía, la borra (cookies().delete no sirve para las «__Host-»: les falta «secure»). */
async function writeCookie(name: string, value: string) {
  try {
    (await cookies()).set(name, value, { ...SESSION_COOKIE_OPTIONS, path: '/', maxAge: value ? LASTS[name] : 0 })
  } catch { /* al pintar una página no se pueden escribir cookies */ }
}
const dropCookie = (name: string) => writeCookie(name, '')

/** En CODE_COOKIE van la sesión a medias y el correo con el que entró, para mostrarlo. */
async function pendingCode(): Promise<{ twoFactor: string; email: string } | null> {
  const [twoFactor, email = ''] = (await readCookie(CODE_COOKIE))?.split(' ') ?? []
  return twoFactor ? { twoFactor, email } : null
}

// ─── Personas ────────────────────────────────────────────────────────────────
let adminClient: ReturnType<typeof createServerAdmin> | null = null
/** Administración de cuentas: entra con la firma de AWS del servidor, sin llave. */
const admin = () => adminClient ??= createServerAdmin({ baseUrl: `${process.env.AMPLIFY_BACKEND_URL?.replace(/\/+$/, '')}/auth` })

/**
 * La persona de Matices de una cuenta (public.account_person). Solo con el
 * correo confirmado: por él se une a su historial de antes de la mudanza.
 */
async function personOf(account: AmplifyAccount, signedIn = false): Promise<SessionUser> {
  if (account.emailVerified !== true) throw new Error('Cuenta de Amplify con sesión y sin correo confirmado')
  const { data, error } = await getServerSupabase().rpc('account_person', {
    p_account: account.id, p_email: account.email, p_name: account.name ?? '', p_signed_in: signedIn,
  })
  if (error) throw error
  const person = data as { id: string; email: string; name: string | null }
  return { id: person.id, email: person.email, name: person.name?.trim() || person.email.split('@')[0] || 'Usuario' }
}

/** Empieza la sesión en este navegador. */
async function enter(answer: AuthAnswer) {
  if (!answer.session || !answer.body?.user) throw failed('sesión', answer)
  await personOf(answer.body.user, true)
  await writeCookie(SESSION_COOKIE, answer.session)
  await dropCookie(CODE_COOKIE)
}

const failed = (what: string, { status, code }: AuthAnswer) => new Error(`Cuentas de Amplify (${what}): ${status} ${code}`.trim())

async function accountId(userId: string): Promise<string | null> {
  const { data, error } = await getServerSupabase().from('users').select('auth_id').eq('id', userId).maybeSingle()
  if (error) throw error
  return (data?.auth_id as string | null | undefined) ?? null
}

// ─── Correos ─────────────────────────────────────────────────────────────────
async function sendMail(path: string, body: object): Promise<{ error: Error | null; busy: boolean }> {
  const answer = await authCall('POST', path, { body }).catch((error: Error) => error)
  if (answer instanceof Error) return { error: answer, busy: false }
  const busy = answer.status === 429
  return { error: answer.ok || busy ? null : failed(path, answer), busy }
}
const sendConfirmation = (email: string, callbackURL: string) => sendMail('/send-verification-email', { email, callbackURL })

export const amplifyAccounts: Accounts = {
  async sessionToken() {
    const token = await readCookie(SESSION_COOKIE)
    return token ? { token, expiresAt: null } : null
  },

  async checkSession(token) {
    const account = await accountOfSession(token)
    // Si ya no sirve, la cookie no se borra: una consulta de fondo que salió con la
    // sesión anterior borraría la nueva, recién puesta al cambiar la contraseña
    return account ? { user: await personOf(account), needsCode: false } : null
  },

  waitingForCode: async () => !!(await pendingCode()),

  async signIn(email, password) {
    const answer = await authCall('POST', '/sign-in/email', { body: { email, password } })
    // Solo lo dice si la contraseña es correcta: no revela cuentas a terceros
    if (answer.code === 'EMAIL_NOT_VERIFIED') return 'unconfirmed'
    if (answer.status === 400 || answer.status === 401) return 'invalid'
    if (!answer.ok) throw failed('entrar', answer)
    if (answer.twoFactor) {
      await writeCookie(CODE_COOKIE, `${answer.twoFactor} ${email.trim().toLowerCase()}`)
      await dropCookie(SESSION_COOKIE)
    } else {
      await enter(answer)
    }
    return 'ok'
  },

  async signOut() {
    const session = await readCookie(SESSION_COOKIE)
    if (session) await authCall('POST', '/sign-out', { session, body: {} }).catch(() => {})
    await dropCookie(SESSION_COOKIE)
    await dropCookie(CODE_COOKIE)
  },

  async register({ name, email, password, confirmUrl }) {
    if (await isLeakedPassword(password)) return 'weak'
    const { error } = await admin().createUser({ name, email, password })
    if (error) {
      if (/password/i.test(error.message)) return 'weak'
      if (!/already exists/i.test(error.message)) throw error
      const { data, error: findError } = await admin().listUsers({ search: { field: 'email', value: email } })
      if (findError) throw findError
      const account = data.users.find(u => u.email?.toLowerCase() === email)
      // Ya es cliente: se responde igual que a uno nuevo para no revelar quién tiene cuenta
      if (!account || account.emailVerified) return 'confirm-email'
      // Se registró antes y nunca confirmó: vale la contraseña que acaba de elegir
      const { error: passwordError } = await admin().setUserPassword({ userId: account.id, newPassword: password })
      if (passwordError) throw passwordError
      await admin().updateUser({ userId: account.id, data: { name } })
    }
    const mail = await sendConfirmation(email, confirmUrl)
    return mail.busy ? 'busy' : mail.error ? 'mail-failed' : 'confirm-email'
  },

  resendConfirmation: async (email, confirmUrl) => (await sendConfirmation(email, confirmUrl)).error,
  sendPasswordReset: async (email, redirectTo) => (await sendMail('/request-password-reset', { email, redirectTo })).error,

  /**
   * Amplify revisa el enlace y manda aquí solo si sirve (si venció, muestra su
   * propia página): con ?token= el de la contraseña, sin nada el de confirmar.
   */
  async openEmailLink(params) {
    const token = params.get('token')
    if (token) {
      await writeCookie(RESET_COOKIE, token)
      return 'reset'
    }
    // Los de Supabase (token_hash, code) ya no sirven después de la mudanza
    return ['error', 'token_hash', 'code'].some(p => params.has(p)) ? 'invalid' : 'confirmed'
  },

  async passwordOwner(current) {
    const token = await readCookie(RESET_COOKIE)
    // Quien escribe su contraseña actual está en Seguridad, aunque haya abierto un enlace antes
    if (token && !current) {
      return {
        key: `link:${createHash('sha256').update(token).digest('base64url')}`,
        fromLink: true,
        async change(newPassword) {
          if (await isLeakedPassword(newPassword)) return 'weak'
          const answer = await authCall('POST', '/reset-password', { body: { token, newPassword } })
          if (['INVALID_TOKEN', 'TOKEN_EXPIRED'].includes(answer.code)) { await dropCookie(RESET_COOKIE); return 'expired' }
          if (/PASSWORD/.test(answer.code)) return 'weak'
          if (!answer.ok) throw failed('restablecer', answer)
          // Amplify cierra todas sus sesiones, también la de este navegador
          await dropCookie(RESET_COOKIE)
          await dropCookie(SESSION_COOKIE)
          return 'ok-sign-in'
        },
      }
    }
    const session = await readCookie(SESSION_COOKIE)
    const account = session ? await accountOfSession(session) : null
    if (!account) return null
    return {
      key: `user:${account.id}`,
      fromLink: false,
      async change(newPassword, currentPassword) {
        if (newPassword === currentPassword) return 'same'
        if (await isLeakedPassword(newPassword)) return 'weak'
        const answer = await authCall('POST', '/change-password', { session, body: { currentPassword, newPassword, revokeOtherSessions: true } })
        if (answer.code === 'INVALID_PASSWORD') return 'wrong-current'
        if (/PASSWORD/.test(answer.code)) return 'weak'
        if (!answer.ok || !answer.session) throw failed('cambiar contraseña', answer)
        await writeCookie(SESSION_COOKIE, answer.session)  // las demás se cierran; esta sigue con un token nuevo
        return 'ok'
      },
    }
  },

  async twoStep() {
    const session = await readCookie(SESSION_COOKIE)
    const account = session ? await accountOfSession(session) : null
    const pending = account ? null : await pendingCode()
    if (!account && !pending) return null
    const enrolled = !account || !!account.twoFactorEnabled
    return {
      key: account?.id ?? createHash('sha256').update(pending!.twoFactor).digest('base64url'),
      enrolled,
      verified: !!account && enrolled,
      email: account?.email ?? pending!.email,
      asksPassword: true,

      async start(password) {
        if (enrolled) return 'already'
        let live = session!
        let answer = await authCall('POST', '/two-factor/enable', { session: live, body: { password } })
        if (answer.code === 'TOTP_ALREADY_ENABLED') {
          // Un administrador la restableció: Amplify deja de pedir el código, pero guarda
          // el celular anterior hasta que se quita aquí (y con eso cambia la sesión)
          const off = await authCall('POST', '/two-factor/disable', { session: live, body: { password } })
          if (off.code === 'INVALID_PASSWORD') return 'wrong-password'
          if (!off.ok) throw failed('quitar la verificación anterior', off)
          if (off.session) await writeCookie(SESSION_COOKIE, live = off.session)
          answer = await authCall('POST', '/two-factor/enable', { session: live, body: { password } })
        }
        if (answer.code === 'INVALID_PASSWORD') return 'wrong-password'
        const uri = answer.body?.totpURI as string | undefined
        if (!answer.ok || !uri) throw failed('activar la verificación', answer)
        return {
          qr: `data:image/svg+xml;utf-8,${encodeURIComponent(renderSVG(uri, { border: 2 }))}`,
          secret: new URL(uri).searchParams.get('secret') ?? '',
        }
      },

      async verify(code) {
        const answer = await authCall('POST', '/two-factor/verify-totp', { session: account ? session : undefined, twoFactor: pending?.twoFactor, body: { code } })
        if (answer.code === 'INVALID_CODE') return 'wrong'
        if (answer.status === 429) return 'locked'
        if (pending && answer.status === 401) { await dropCookie(CODE_COOKIE); return 'expired' }
        if (answer.code.startsWith('TOTP_NOT_')) return 'not-enrolled'
        if (!answer.ok) throw failed('código', answer)
        if (pending) {
          await enter(answer)
        } else if (answer.session) {
          await writeCookie(SESSION_COOKIE, answer.session)
          // Recién activada: las sesiones abiertas sin código en otros equipos se cierran
          const others = await authCall('POST', '/revoke-other-sessions', { session: answer.session, body: {} })
          if (!others.ok) throw failed('cerrar las demás sesiones', others)
        }
        return 'ok'
      },
    }
  },

  /** El nombre vive en public.users; el de la cuenta solo es el que escribió al registrarse. */
  async rename(userId, name) {
    const { error } = await getServerSupabase().from('users').update({ display_name: name, updated_at: new Date().toISOString() }).eq('id', userId)
    if (error) throw error
  },

  async remove(userId) {
    const account = await accountId(userId)
    // Al borrar la cuenta se va su persona (auth_id … on delete cascade)
    const { error } = account
      ? await admin().deleteUser({ userId: account })
      : await getServerSupabase().from('users').delete().eq('id', userId)
    if (error) throw error
  },

  async resetTwoStep(userId) {
    const account = await accountId(userId)
    if (!account) return
    const { error } = await admin().updateUser({ userId: account, data: { twoFactorEnabled: false } })
    if (error) throw error
  },
}
