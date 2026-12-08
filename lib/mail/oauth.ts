/**
 * Conectar Gmail u Outlook con OAuth 2.0 (solo servidor). La persona autoriza
 * en la página de Google o Microsoft y regresa a /api/email/<proveedor>/callback
 * con un código que aquí se cambia por el acceso.
 *
 *  · Google (proyecto matices-517101): permiso gmail.modify (leer, organizar
 *    y enviar; no borra para siempre). Cliente: GOOGLE_OAUTH_CLIENT_ID/SECRET.
 *    Además gmail.settings.basic (opcional) para la respuesta automática.
 *  · Microsoft (app «Matices» en Entra, cuentas de empresa y personales, por
 *    eso «common»): Mail.ReadWrite, Mail.Send y MailboxSettings.ReadWrite
 *    delegados, sin consentimiento de administrador. Cliente:
 *    MICROSOFT_OAUTH_CLIENT_ID/SECRET.
 *
 * Contra robos de la sesión: «state» al azar y PKCE (S256). Los dos viven en
 * una cookie cifrada, solo para /api/email, que dura 10 minutos.
 */
import { createHash, randomBytes } from 'node:crypto'
import { decryptSecret, encryptSecret } from '../crypto'
import type { MailProvider } from '../mailAccess'

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify'
/** Respuesta automática de Gmail. Opcional: si la persona no lo da, todo lo demás funciona. */
export const SETTINGS_SCOPE_GOOGLE = 'https://www.googleapis.com/auth/gmail.settings.basic'
const GOOGLE_SCOPES = ['openid', 'email', 'profile', GMAIL_SCOPE, SETTINGS_SCOPE_GOOGLE]
/** MailboxSettings: respuesta automática y categorías de Outlook (se piden al conectar, sin registrarlas antes). */
const MICROSOFT_SCOPES = ['openid', 'email', 'profile', 'offline_access', 'User.Read', 'Mail.ReadWrite', 'Mail.Send', 'MailboxSettings.ReadWrite']

/** ¿Dio el permiso de configuración (respuesta automática; en Outlook, también categorías)? */
export function hasSettingsScope(provider: MailProvider, scope: string): boolean {
  const granted = scope.split(/\s+/).map(s => s.toLowerCase())
  return provider === 'google'
    ? granted.includes(SETTINGS_SCOPE_GOOGLE.toLowerCase())
    : granted.some(s => s.endsWith('mailboxsettings.readwrite'))
}

export const OAUTH_COOKIE = 'mail_oauth'

type ProviderConfig = { clientId: string; clientSecret: string }

function config(provider: MailProvider): ProviderConfig | null {
  const [id, secret] = provider === 'google'
    ? [process.env.GOOGLE_OAUTH_CLIENT_ID, process.env.GOOGLE_OAUTH_CLIENT_SECRET]
    : [process.env.MICROSOFT_OAUTH_CLIENT_ID, process.env.MICROSOFT_OAUTH_CLIENT_SECRET]
  // Sin espacios ni saltos de línea que se cuelan al pegarlos en Vercel
  const clientId = id?.trim(), clientSecret = secret?.trim()
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

export const isConfigured = (provider: MailProvider) => !!config(provider)

export const redirectUri = (origin: string, provider: MailProvider) => `${origin}/api/email/${provider}/callback`

export type OAuthStart = { url: string; cookie: string }

/** Dirección de la página de Google o Microsoft, y la cookie con lo que hay que revisar al volver. */
export function startAuthorization(provider: MailProvider, uid: string, origin: string, loginHint?: string): OAuthStart {
  const cfg = config(provider)
  if (!cfg) throw new Error(`Falta configurar el cliente OAuth de ${provider}`)
  const state = randomBytes(24).toString('base64url')
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri(origin, provider),
    response_type: 'code',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  })
  let url: string
  if (provider === 'google') {
    params.set('scope', GOOGLE_SCOPES.join(' '))
    params.set('access_type', 'offline')
    // Siempre la ventana de permisos: así Google vuelve a dar el acceso de larga duración
    params.set('prompt', 'consent')
    params.set('include_granted_scopes', 'true')
    if (loginHint) params.set('login_hint', loginHint)
    url = `https://accounts.google.com/o/oauth2/v2/auth?${params}`
  } else {
    params.set('scope', MICROSOFT_SCOPES.join(' '))
    params.set('response_mode', 'query')
    params.set('prompt', 'select_account')
    if (loginHint) params.set('login_hint', loginHint)
    url = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}`
  }
  const cookie = encryptSecret(JSON.stringify({ provider, state, verifier, at: Date.now() }), `mail-oauth:${uid}`)
  return { url, cookie }
}

/** Revisa la cookie contra lo que regresó Google o Microsoft. Devuelve el verificador de PKCE. */
export function checkState(sealed: string | undefined, uid: string, provider: MailProvider, state: string | null): string | null {
  if (!sealed || !state) return null
  try {
    const saved = JSON.parse(decryptSecret(sealed, `mail-oauth:${uid}`)) as { provider: string; state: string; verifier: string; at: number }
    if (saved.provider !== provider || saved.state !== state || Date.now() - saved.at > 10 * 60_000) return null
    return saved.verifier
  } catch {
    return null
  }
}

export type TokenSet = {
  accessToken: string
  /** Microsoft da uno nuevo en cada renovación; Google, solo al conectar. */
  refreshToken: string | null
  expiresAt: Date
  scope: string
  idToken: string | null
}

export class OAuthError extends Error {
  constructor(message: string, readonly code: string, readonly status = 400) { super(message) }
}

const TOKEN_URL: Record<MailProvider, string> = {
  google: 'https://oauth2.googleapis.com/token',
  microsoft: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
}

async function tokenRequest(provider: MailProvider, body: Record<string, string>): Promise<TokenSet> {
  const cfg = config(provider)
  if (!cfg) throw new OAuthError('Falta configurar el cliente', 'not_configured', 500)
  const res = await fetch(TOKEN_URL[provider], {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, ...body }),
    signal: AbortSignal.timeout(15_000),
  })
  const data = await res.json().catch(() => ({})) as Record<string, unknown>
  if (!res.ok || typeof data.access_token !== 'string') {
    // invalid_grant: el acceso se revocó, venció o cambió la contraseña → hay que volver a conectar
    const code = typeof data.error === 'string' ? data.error : `http_${res.status}`
    throw new OAuthError(`El proveedor rechazó el acceso (${code}${providerDetail(data)})`, code, res.status >= 500 ? 502 : 400)
  }
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : null,
    expiresAt: new Date(Date.now() + (Number(data.expires_in) || 3600) * 1000),
    scope: typeof data.scope === 'string' ? data.scope : '',
    idToken: typeof data.id_token === 'string' ? data.id_token : null,
  }
}

/**
 * El motivo exacto para el aviso de errores (nunca llega a la pantalla):
 * Microsoft da un número AADSTS (7000215 = secreto equivocado, 7000222 =
 * secreto vencido); Google, una frase corta.
 */
function providerDetail(data: Record<string, unknown>): string {
  const ms = Array.isArray(data.error_codes) ? Number(data.error_codes[0]) : NaN
  if (Number.isInteger(ms) && ms > 0) return ` · AADSTS${ms}`
  const text = typeof data.error_description === 'string' ? data.error_description.replace(/[^\w .,:'-]/g, '').trim().slice(0, 80) : ''
  return text ? ` · ${text}` : ''
}

export function exchangeCode(provider: MailProvider, code: string, verifier: string, origin: string): Promise<TokenSet> {
  return tokenRequest(provider, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri(origin, provider),
    ...(provider === 'microsoft' ? { scope: MICROSOFT_SCOPES.join(' ') } : {}),
  })
}

export function refreshAccess(provider: MailProvider, refreshToken: string): Promise<TokenSet> {
  return tokenRequest(provider, {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    ...(provider === 'microsoft' ? { scope: MICROSOFT_SCOPES.join(' ') } : {}),
  })
}

/** Google: cancela el acceso en la cuenta de la persona. Microsoft no tiene algo así por app: basta con borrarlo. */
export async function revokeAccess(provider: MailProvider, refreshToken: string): Promise<void> {
  if (provider !== 'google') return
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000),
  }).catch(() => {})
}

/** Correo y nombre de la cuenta que se conectó. */
export async function accountIdentity(provider: MailProvider, tokens: TokenSet): Promise<{ email: string; name: string }> {
  if (provider === 'google') {
    // El id_token llegó directo de Google por HTTPS: basta con leerlo
    const payload = tokens.idToken ? JSON.parse(Buffer.from(tokens.idToken.split('.')[1] ?? '', 'base64url').toString('utf8') || '{}') : {}
    const email = typeof payload.email === 'string' ? payload.email : ''
    if (!email) throw new OAuthError('Google no dio el correo de la cuenta', 'no_email')
    return { email: email.toLowerCase(), name: typeof payload.name === 'string' ? payload.name : '' }
  }
  const res = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName', {
    headers: { Authorization: `Bearer ${tokens.accessToken}` }, signal: AbortSignal.timeout(15_000),
  })
  const me = await res.json().catch(() => ({})) as { displayName?: string; mail?: string | null; userPrincipalName?: string }
  const email = (me.mail || me.userPrincipalName || '').toLowerCase()
  if (!res.ok || !email.includes('@')) throw new OAuthError('Microsoft no dio el correo de la cuenta', 'no_email')
  return { email, name: me.displayName ?? '' }
}

/** Google deja desmarcar el permiso de Gmail en su ventana: sin él no hay bandeja. */
export function hasMailScope(provider: MailProvider, scope: string): boolean {
  const granted = scope.split(/\s+/).map(s => s.toLowerCase())
  return provider === 'google'
    ? granted.includes(GMAIL_SCOPE.toLowerCase())
    : granted.some(s => s.endsWith('mail.readwrite')) && granted.some(s => s.endsWith('mail.send'))
}
