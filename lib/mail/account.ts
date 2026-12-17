/**
 * La cuenta de correo conectada de cada persona (solo servidor). En la base
 * solo va el acceso, cifrado (contexto mail:<user_id>: copiado a otra persona
 * no se puede descifrar), y sus preferencias. Los correos nunca se guardan.
 */
import { getServerSupabase } from '../supabase-server'
import { decryptSecret, encryptSecret, hasEncryptionKey } from '../crypto'
import type { MailProvider } from '../mailAccess'
import { TABS, type MailAccountInfo, type MailTab } from './types'
import { hasSettingsScope, OAuthError, refreshAccess, revokeAccess, type TokenSet } from './oauth'
import { clockChanged } from '../clock'

export type MailAccountRow = {
  user_id: string
  provider: MailProvider
  email: string
  name: string
  refresh_token_enc: string
  access_token_enc: string | null
  access_expires_at: string | null
  scopes: string
  signature: string
  undo_seconds: number
  /** Pestañas de Recibidos a la vista, separadas por coma (promotions, social, updates, other). */
  tabs: string
  shortcuts: boolean
  notify: boolean
  notify_cursor: string | null
}

const COLUMNS = 'user_id, provider, email, name, refresh_token_enc, access_token_enc, access_expires_at, scopes, signature, undo_seconds, tabs, shortcuts, notify, notify_cursor'
const ctx = (uid: string) => `mail:${uid}`

export async function getMailAccount(uid: string): Promise<MailAccountRow | null> {
  const { data, error } = await getServerSupabase().from('mail_accounts').select(COLUMNS).eq('user_id', uid).maybeSingle()
  if (error) throw error
  return (data as MailAccountRow | null) ?? null
}

export function accountInfo(row: MailAccountRow): MailAccountInfo {
  const tabs = row.tabs.split(',').filter((t): t is MailTab => t !== 'primary' && TABS[row.provider].includes(t as MailTab))
  return {
    provider: row.provider, email: row.email, name: row.name, signature: row.signature, undoSeconds: row.undo_seconds,
    tabs, shortcuts: row.shortcuts, notify: row.notify, canSettings: hasSettingsScope(row.provider, row.scopes),
  }
}

/** Guarda la cuenta recién conectada (reemplaza la anterior, si había). */
export async function saveMailAccount(uid: string, provider: MailProvider, identity: { email: string; name: string }, tokens: TokenSet): Promise<void> {
  if (!tokens.refreshToken) throw new OAuthError('No llegó el acceso de larga duración. Vuelve a intentarlo.', 'no_refresh_token')
  const previous = await getMailAccount(uid)
  const row = {
    user_id: uid,
    provider,
    email: identity.email,
    name: identity.name.slice(0, 200),
    refresh_token_enc: encryptSecret(tokens.refreshToken, ctx(uid)),
    access_token_enc: encryptSecret(tokens.accessToken, ctx(uid)),
    access_expires_at: tokens.expiresAt.toISOString(),
    scopes: tokens.scope.slice(0, 2000),
    // Las preferencias se conservan si vuelve a conectar la misma cuenta
    ...(previous && previous.email === identity.email && previous.provider === provider ? {} : {
      signature: '', undo_seconds: 5, tabs: 'promotions,social,updates,other', shortcuts: true, notify: true,
    }),
    notify_cursor: null,
    notify_check_at: null,
    connected_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  const { error } = await getServerSupabase().from('mail_accounts').upsert(row, { onConflict: 'user_id' })
  if (error) throw error
  memo.delete(uid)
  clockChanged()
  // Si cambió de cuenta, la anterior deja de tener acceso y sus programados y pospuestos ya no aplican
  if (previous && (previous.email !== identity.email || previous.provider !== provider)) {
    const db = getServerSupabase()
    await Promise.all([db.from('mail_scheduled').delete().eq('user_id', uid), db.from('mail_snoozed').delete().eq('user_id', uid)])
    await revokeAccess(previous.provider, decryptSecret(previous.refresh_token_enc, ctx(uid))).catch(() => {})
  }
}

/** Desconectar: cancela el acceso con Google (Microsoft no tiene cómo) y lo borra al momento. */
export async function deleteMailAccount(uid: string): Promise<void> {
  const row = await getMailAccount(uid)
  memo.delete(uid)
  if (!row) return
  const { error } = await getServerSupabase().from('mail_accounts').delete().eq('user_id', uid)
  if (error) throw error
  try { await revokeAccess(row.provider, decryptSecret(row.refresh_token_enc, ctx(uid))) } catch { /* ya no está en la base */ }
}

export type MailSettingsPatch = { signature?: string; undo_seconds?: number; tabs?: string; shortcuts?: boolean; notify?: boolean }

export async function updateMailSettings(uid: string, patch: MailSettingsPatch): Promise<void> {
  const { error } = await getServerSupabase().from('mail_accounts')
    .update({ ...patch, updated_at: new Date().toISOString() }).eq('user_id', uid)
  if (error) throw error
  if (patch.notify) clockChanged()
}

/** Acceso de corta duración en memoria de esta instancia (se renueva 2 minutos antes de vencer). */
const memo = new Map<string, { token: string; expires: number }>()
const pending = new Map<string, Promise<string>>()

/**
 * El acceso vigente; lo renueva si ya venció o si `force` (el proveedor lo
 * rechazó con 401). Sin acceso válido: OAuthError('invalid_grant').
 */
export async function accessToken(row: MailAccountRow, force = false): Promise<string> {
  const uid = row.user_id
  const now = Date.now()
  const hit = memo.get(uid)
  if (!force && hit && hit.expires - now > 120_000) return hit.token
  if (!force && row.access_token_enc && row.access_expires_at && Date.parse(row.access_expires_at) - now > 120_000) {
    try {
      const token = decryptSecret(row.access_token_enc, ctx(uid))
      memo.set(uid, { token, expires: Date.parse(row.access_expires_at) })
      return token
    } catch { /* se renueva abajo */ }
  }
  // Una sola renovación a la vez por persona en esta instancia
  const running = pending.get(uid)
  if (running) return running
  const job = (async () => {
    let refreshToken: string
    // Guardado con otra llave de cifrado: no se puede abrir, y la persona debe volver a conectarlo
    try {
      refreshToken = decryptSecret(row.refresh_token_enc, ctx(uid))
    } catch (error) {
      throw hasEncryptionKey() ? new OAuthError('Acceso guardado con otra llave de cifrado', 'invalid_grant') : error
    }
    const tokens = await refreshAccess(row.provider, refreshToken)
    memo.set(uid, { token: tokens.accessToken, expires: tokens.expiresAt.getTime() })
    const update: Record<string, string> = {
      access_token_enc: encryptSecret(tokens.accessToken, ctx(uid)),
      access_expires_at: tokens.expiresAt.toISOString(),
      updated_at: new Date().toISOString(),
    }
    // Microsoft cambia el acceso de larga duración en cada renovación
    if (tokens.refreshToken) update.refresh_token_enc = encryptSecret(tokens.refreshToken, ctx(uid))
    await getServerSupabase().from('mail_accounts').update(update).eq('user_id', uid)
    return tokens.accessToken
  })().finally(() => pending.delete(uid))
  pending.set(uid, job)
  return job
}
