/**
 * Entrada de toda ruta de /api/email (solo servidor): sesión, tienda con
 * Correo en su plan (Cubeta) y la cuenta conectada de la persona. Cada quien
 * solo llega a su propia cuenta; ni los administradores ven la de otros.
 */
import { NextResponse } from 'next/server'
import { getServerSupabase, requireStore, type StoreContext } from '../supabase-server'
import { mailAccess, quotesNeedAccount, type MailAccess } from '../mailAccess'
import { DAY, HOUR } from '../rateLimit'
import { getMailAccount, type MailAccountRow } from './account'
import { GmailClient } from './gmail'
import { MailApiError } from './http'
import { OutlookClient } from './outlook'
import type { MailClient } from './provider'
import type { MailContactMatch } from './types'

export type MailContext = { ctx: StoreContext; account: MailAccountRow; client: MailClient }

export const mailJsonError = (error: string, status: number, code?: string) =>
  NextResponse.json(code ? { error, code } : { error }, { status })

/**
 * La tienda y lo que puede usar de Correo, calculado una sola vez: sin Correo
 * en el plan, el 403 PLAN_FEATURE de requireStore; con el plan pero aún sin
 * abrirse para la tienda (lib/mailAccess.ts), MAIL_UNAVAILABLE.
 */
async function mailStore(opts: { write?: boolean }): Promise<{ ctx: StoreContext; access: MailAccess } | Response> {
  const ctx = await requireStore({ feature: 'mail', write: opts.write })
  if (ctx instanceof Response) return ctx
  const access = mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })
  if (!access.section) return mailJsonError('Correo todavía no está disponible para tu tienda', 403, 'MAIL_UNAVAILABLE')
  return { ctx, access }
}

/** Tienda con Correo (sin exigir cuenta conectada): conectar, ver si hay cuenta. */
export async function requireMailStore(opts: { write?: boolean } = {}): Promise<StoreContext | Response> {
  const store = await mailStore(opts)
  return store instanceof Response ? store : store.ctx
}

/** La cuenta conectada de la persona y su cliente de Gmail u Outlook, si su tienda la deja usarla. */
async function connected(ctx: StoreContext, access: MailAccess, notConnected: string): Promise<MailContext | Response> {
  const account = await getMailAccount(ctx.uid).catch(() => null)
  if (!account) return mailJsonError(notConnected, 404, 'MAIL_NOT_CONNECTED')
  // Gmail solo en las tiendas que lo tienen permitido
  if (!access[account.provider]) return mailJsonError('Tu tienda todavía no puede usar Gmail en Matices', 403, 'MAIL_UNAVAILABLE')
  const client = account.provider === 'google' ? new GmailClient(account) : new OutlookClient(account)
  return { ctx, account, client }
}

export async function requireMail(opts: { write?: boolean } = {}): Promise<MailContext | Response> {
  const store = await mailStore(opts)
  if (store instanceof Response) return store
  return connected(store.ctx, store.access, 'Conecta tu correo para usar esta sección')
}

/**
 * La cuenta de Correo para enviar una cotización (la ruta ya tiene su
 * tienda): mismas reglas que requireMail, sin volver a pedir la sesión.
 */
export async function mailOf(ctx: StoreContext): Promise<MailContext | Response> {
  const access = mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })
  if (!access.section) return mailJsonError('Correo todavía no está disponible para tu tienda', 403, 'MAIL_UNAVAILABLE')
  return connected(ctx, access, 'Conecta tu correo en la sección Correo para enviar cotizaciones por correo')
}

/**
 * ¿Esta cotización sale de la cuenta de la persona? Donde cualquiera puede
 * conectar la suya, siempre (sin cuenta, mailOf explica que falta); si la
 * tienda aún no puede usar Gmail, solo cuando ya conectó una que sirve.
 */
export async function quoteFromAccount(ctx: StoreContext): Promise<boolean> {
  const access = mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })
  if (!access.section) return false
  if (quotesNeedAccount(access)) return true
  const account = await getMailAccount(ctx.uid)
  return !!account && access[account.provider]
}

/** Freno contra envíos masivos desde una cuenta (Gmail y Outlook también tienen los suyos). */
export const SEND_LIMITS = (uid: string) => [
  { key: `mail-send:${uid}`, max: 60, windowMs: HOUR },
  { key: `mail-send-day:${uid}`, max: 400, windowMs: DAY },
]
export const SEND_LIMIT_ERROR = 'Enviaste muchos correos seguidos. Espera un rato antes de mandar más.'

/** Error de Gmail/Outlook → respuesta que la pantalla sabe explicar. */
export function mailFailure(context: string, error: unknown, fallback = 'No se pudo completar. Intenta de nuevo.') {
  if (error instanceof MailApiError) {
    return mailJsonError(error.message, error.status, error.code === 'reconnect' ? 'MAIL_RECONNECT' : `MAIL_${error.code.toUpperCase()}`)
  }
  console.error(`[${context}]`, error instanceof Error ? error.message : error)
  return mailJsonError(fallback, 500)
}

const EMAIL_SAFE = /^[^\s@,()"'\\]+@[^\s@,()"'\\]+$/

/** Quiénes de la conversación están en Contactos de la tienda (por su correo). */
export async function matchContacts(storeId: string, emails: string[], max = 30): Promise<Record<string, MailContactMatch>> {
  const wanted = [...new Set(emails.map(e => e.trim().toLowerCase()).filter(e => EMAIL_SAFE.test(e)))].slice(0, max)
  if (!wanted.length) return {}
  const { data } = await getServerSupabase().from('contacts').select('id, name, email')
    .eq('store_id', storeId)
    .or(wanted.map(e => `email.ilike.${e.replace(/[%_]/g, '\\$&')}`).join(','))
    .limit(max * 2)
  const out: Record<string, MailContactMatch> = {}
  for (const c of (data ?? []) as { id: string; name: string; email: string | null }[]) {
    const email = (c.email ?? '').trim().toLowerCase()
    if (email && wanted.includes(email) && !out[email]) out[email] = { id: c.id, name: c.name, email }
  }
  return out
}
