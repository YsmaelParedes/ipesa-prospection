/**
 * Las cuentas de Matices (entrar, registrarse, contraseña, verificación en dos
 * pasos) sin decir quién las guarda. Hay dos versiones mientras dura la mudanza
 * a AWS: supabase.ts (producción) y amplify.ts; accounts() elige una.
 */

/** Una persona con sesión. `id` es el de siempre (public.users / auth.users). */
export type SessionUser = { id: string; email: string; name: string }

export type CheckedSession = {
  user: SessionUser
  /** Activó la verificación en dos pasos y esta sesión aún no tiene el código. */
  needsCode: boolean
}

export type SignInResult = 'ok' | 'unconfirmed' | 'invalid'
export type RegisterResult = 'signed-in' | 'confirm-email' | 'taken' | 'busy' | 'mail-failed' | 'weak'
export type PasswordResult = 'ok' | 'ok-sign-in' | 'expired' | 'wrong-current' | 'same' | 'weak'

/** Quién cambia su contraseña. `fromLink`: abrió un enlace de recuperación hace poco, no se le pide la actual. */
export type PasswordOwner = { key: string; fromLink: boolean; change(next: string, current: string): Promise<PasswordResult> }

/** A dónde llevó el enlace de un correo: con sesión iniciada, confirmado pero sin sesión, o a elegir contraseña. */
export type EmailLinkResult = 'signed-in' | 'confirmed' | 'reset' | 'invalid'

export type TwoStepSetup = { factorId?: string; qr: string; secret: string }
export type TwoStep = {
  /** Para contar los intentos de esta persona. */
  key: string
  /** Ya tiene su app de autenticación dada de alta. */
  enrolled: boolean
  /** Esta sesión ya escribió el código. */
  verified: boolean
  email: string
  /** Para darla de alta hay que volver a escribir la contraseña. */
  asksPassword: boolean
  start(password: string): Promise<TwoStepSetup | 'already' | 'wrong-password'>
  verify(code: string, factorId?: string): Promise<'ok' | 'wrong' | 'not-enrolled' | 'locked' | 'expired'>
}

export type Accounts = {
  // ── La sesión de esta petición ──
  /** El token de la sesión, sin validarlo (null: no trae). `expiresAt` en milisegundos, si se sabe. */
  sessionToken(): Promise<{ token: string; expiresAt: number | null } | null>
  /** Lo valida con quien guarda las cuentas. null: ya no sirve. */
  checkSession(token: string): Promise<CheckedSession | null>
  /** Puso bien su contraseña pero no tendrá sesión hasta escribir el código. */
  waitingForCode(): Promise<boolean>
  signIn(email: string, password: string): Promise<SignInResult>
  signOut(): Promise<void>

  // ── Registro y correos ──
  register(person: { name: string; email: string; password: string; confirmUrl: string }): Promise<RegisterResult>
  /** Devuelve el error si de verdad falló el envío (un límite de correos no cuenta). */
  resendConfirmation(email: string, confirmUrl: string): Promise<Error | null>
  sendPasswordReset(email: string, resetUrl: string): Promise<Error | null>
  openEmailLink(params: URLSearchParams): Promise<EmailLinkResult>

  // ── Seguridad ──
  passwordOwner(current: string): Promise<PasswordOwner | null>
  twoStep(): Promise<TwoStep | null>

  // ── Otras personas (siempre después de revisar permisos) ──
  rename(userId: string, name: string): Promise<void>
  remove(userId: string): Promise<void>
  resetTwoStep(userId: string): Promise<void>
}
