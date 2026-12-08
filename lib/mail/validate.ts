/**
 * Revisión de lo que manda el navegador a /api/email (solo servidor): nada
 * se le pasa a Gmail u Outlook sin revisar tipo y tamaño.
 */
import { EMAIL_RE } from './mime'
import { MAX_ATTACHMENTS_BYTES, MAX_RECIPIENTS, MAIL_ACTIONS, type ComposeInput, type MailAction, type MailAddress, type UploadedAttachment } from './types'
import type { MailProvider } from '../mailAccess'

/** Ids de Gmail (hex) y de Graph (base64 con = + / -). */
const ID_RE = /^[A-Za-z0-9_=+/-]{1,400}$/
export const isProviderId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

function addresses(v: unknown, label: string): Result<MailAddress[]> {
  if (v === undefined || v === null) return { ok: true, value: [] }
  if (!Array.isArray(v)) return { ok: false, error: `${label}: lista inválida` }
  const out: MailAddress[] = []
  for (const a of v) {
    const email = typeof a?.email === 'string' ? a.email.trim().toLowerCase() : ''
    if (email.length > 320 || !EMAIL_RE.test(email)) return { ok: false, error: `Revisa el correo «${String(a?.email ?? '').slice(0, 60)}»` }
    const name = typeof a?.name === 'string' ? a.name.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : ''
    if (!out.some(x => x.email === email)) out.push({ name: name || email, email })
  }
  return { ok: true, value: out }
}

const MIME_RE = /^[\w.+-]+\/[\w.+-]+$/

function uploads(v: unknown, provider: MailProvider): Result<UploadedAttachment[]> {
  if (v === undefined || v === null) return { ok: true, value: [] }
  if (!Array.isArray(v) || v.length > 20) return { ok: false, error: 'Puedes adjuntar hasta 20 archivos' }
  const out: UploadedAttachment[] = []
  let total = 0
  for (const a of v) {
    if (typeof a?.path !== 'string' || a.path.length > 200) return { ok: false, error: 'Vuelve a adjuntar el archivo' }
    const name = typeof a?.name === 'string' ? a.name.replace(/[\r\n\\/]+/g, '_').trim().slice(0, 200) : ''
    const size = Number(a?.size)
    if (!name || !(size >= 0)) return { ok: false, error: 'Vuelve a adjuntar el archivo' }
    total += size
    out.push({ path: a.path, name, mime: typeof a?.mime === 'string' && MIME_RE.test(a.mime) ? a.mime : 'application/octet-stream', size })
  }
  if (total > MAX_ATTACHMENTS_BYTES[provider]) {
    return { ok: false, error: `Los adjuntos pasan de ${Math.round(MAX_ATTACHMENTS_BYTES[provider] / 1024 / 1024)} MB` }
  }
  return { ok: true, value: out }
}

export function parseCompose(body: Record<string, unknown>, provider: MailProvider, opts: { sending: boolean }): Result<ComposeInput> {
  const mode = body.mode
  if (mode !== 'new' && mode !== 'reply' && mode !== 'replyAll' && mode !== 'forward') return { ok: false, error: 'Tipo de correo inválido' }
  const refId = body.refId === null || body.refId === undefined || body.refId === '' ? null : body.refId
  const draftId = body.draftId === null || body.draftId === undefined || body.draftId === '' ? null : body.draftId
  if (refId !== null && !isProviderId(refId)) return { ok: false, error: 'Correo de referencia inválido' }
  if (draftId !== null && !isProviderId(draftId)) return { ok: false, error: 'Borrador inválido' }
  if (mode !== 'new' && !refId) return { ok: false, error: 'Falta el correo al que respondes' }
  const to = addresses(body.to, 'Para'), cc = addresses(body.cc, 'Cc'), bcc = addresses(body.bcc, 'Cco')
  for (const r of [to, cc, bcc]) if (!r.ok) return r
  const all = [...(to as { value: MailAddress[] }).value, ...(cc as { value: MailAddress[] }).value, ...(bcc as { value: MailAddress[] }).value]
  if (all.length > MAX_RECIPIENTS) return { ok: false, error: `Puedes escribirle a ${MAX_RECIPIENTS} personas como máximo` }
  if (opts.sending && !all.length) return { ok: false, error: 'Escribe al menos un destinatario' }
  const subject = typeof body.subject === 'string' ? body.subject.replace(/[\r\n]+/g, ' ').slice(0, 900) : ''
  const text = typeof body.text === 'string' ? body.text.slice(0, 200_000) : ''
  const files = uploads(body.attachments, provider)
  if (!files.ok) return files
  return {
    ok: true,
    value: {
      mode, refId: refId as string | null, draftId: draftId as string | null,
      to: (to as { value: MailAddress[] }).value, cc: (cc as { value: MailAddress[] }).value, bcc: (bcc as { value: MailAddress[] }).value,
      subject, text, attachments: files.value,
    },
  }
}

export function parseAction(body: Record<string, unknown>): Result<{ ids: string[]; action: MailAction }> {
  const action = body.action
  if (typeof action !== 'string' || !MAIL_ACTIONS.includes(action as MailAction)) return { ok: false, error: 'Acción inválida' }
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 100 || !body.ids.every(isProviderId)) return { ok: false, error: 'Elige hasta 100 correos' }
  return { ok: true, value: { ids: [...new Set(body.ids as string[])], action: action as MailAction } }
}
