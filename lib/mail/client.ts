/**
 * Correo en el navegador: llamadas a /api/email y lo que se calcula para
 * responder (a quién, con qué asunto) y para mostrar fechas y nombres como
 * Gmail u Outlook.
 */
import { apiFetch, invalidateQueries } from '../apiClient'
import { useCachedQuery } from '../useCachedQuery'
import { useSession } from '../profile'
import type { MailAccess, MailProvider } from '../mailAccess'
import type { DraftContent } from './provider'
import { LABEL_COLORS, type AutoReply, type ComposeInput, type ComposeMode, type MailAccountInfo, type MailAction, type MailAddress, type MailLabel, type MailMessage, type MailTab, type UploadedAttachment } from './types'

export type AccountResponse = { account: MailAccountInfo | null; access: MailAccess }

/** La cuenta conectada (solo si la tienda tiene Correo). */
export function useMailAccount() {
  const session = useSession()
  const enabled = !!session?.store?.mail?.section
  const q = useCachedQuery<AccountResponse>(enabled ? '/api/email/account' : null)
  return { ...q, enabled }
}

export class MailRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await apiFetch(path, init)
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new MailRequestError(d.error || 'No se pudo completar. Intenta de nuevo.', r.status, d.code)
  return d as T
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const mailAct = (ids: string[], action: MailAction) => call<{ ok: true }>('/api/email/actions', json('POST', { ids, action }))
export const saveDraftRequest = (input: ComposeInput) => call<{ draftId: string; savedAt: string }>('/api/email/drafts', json('POST', input))
export const sendRequest = (input: ComposeInput) => call<{ ok: true }>('/api/email/send', json('POST', input))
export const deleteDraftRequest = (id: string) => call<{ ok: true }>(`/api/email/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const loadDraftRequest = (id: string) => call<DraftContent>(`/api/email/drafts/${encodeURIComponent(id)}`)
export type SettingsPatch = { signature?: string; undoSeconds?: number; tabs?: MailTab[]; shortcuts?: boolean; notify?: boolean }
export const updateSettings = (patch: SettingsPatch) => call<{ account: MailAccountInfo }>('/api/email/account', json('PATCH', patch))
export const disconnectMail = () => call<{ ok: true }>('/api/email/account', { method: 'DELETE' })
export const createLabel = (name: string, kind?: MailLabel['kind']) => call<{ label: MailLabel }>('/api/email/labels', json('POST', { name, kind }))
export const applyLabels = (ids: string[], add: string[], remove: string[]) => call<{ ok: true }>('/api/email/labels/apply', json('POST', { ids, add, remove }))
export const moveTo = (ids: string[], to: string) => call<{ ok: true }>('/api/email/move', json('POST', { ids, to }))
export const scheduleRequest = (input: ComposeInput, sendAt: string) => call<{ ok: true; draftId: string; sendAt: string }>('/api/email/schedule', json('POST', { ...input, sendAt }))
export const cancelScheduled = (draftId: string) => call<{ ok: true }>(`/api/email/scheduled/${encodeURIComponent(draftId)}`, { method: 'DELETE' })
export const sendScheduledNow = (draftId: string) => call<{ ok: true }>(`/api/email/scheduled/${encodeURIComponent(draftId)}`, { method: 'POST' })
export const snoozeRequest = (ids: string[], until: string) => call<{ ok: true; until: string }>('/api/email/snooze', json('POST', { ids, until }))
export const unsnoozeRequest = (ids: string[]) => call<{ ok: true }>('/api/email/snooze', json('DELETE', { ids }))
export const saveAutoReply = (reply: AutoReply) => call<{ ok: true }>('/api/email/autoreply', json('PUT', reply))

/** Listas y contadores de nuevo (después de guardar o descartar un borrador, que no los recarga solos). */
export const refreshMailLists = () => invalidateQueries(['/api/email/messages', '/api/email/counts'])

/** Sube un adjunto al almacenamiento de paso (directo, sin pasar por el servidor). */
export async function uploadAttachment(file: File): Promise<UploadedAttachment> {
  const { path, signedUrl, headers } = await call<{ path: string; signedUrl: string; headers: Record<string, string> }>('/api/email/uploads', json('POST', { size: file.size }))
  const put = await fetch(signedUrl, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream', ...headers }, body: file })
  if (!put.ok) throw new Error('No se pudo subir el archivo. Revisa tu conexión e intenta de nuevo.')
  return { path, name: file.name, mime: file.type || 'application/octet-stream', size: file.size }
}

// ─── Responder ───────────────────────────────────────────────────────────────

const without = (list: MailAddress[], ...emails: string[]) => list.filter(a => !emails.includes(a.email))
const unique = (list: MailAddress[]) => list.filter((a, i) => list.findIndex(b => b.email === a.email) === i)

/** A quién va una respuesta: como Gmail (Responder a: si lo trae; si el correo es mío, a sus destinatarios). */
export function replyRecipients(msg: MailMessage, mode: ComposeMode, me: string): { to: MailAddress[]; cc: MailAddress[] } {
  if (mode === 'forward' || mode === 'new') return { to: [], cc: [] }
  const mine = msg.from.email === me
  const primary = mine ? msg.to : msg.replyTo.length ? msg.replyTo : [msg.from]
  if (mode === 'reply') return { to: unique(primary), cc: [] }
  const to = unique(without([...primary, ...(mine ? [] : msg.to)], me))
  const cc = without(unique(msg.cc), me, ...to.map(a => a.email))
  return { to: to.length ? to : unique(primary), cc }
}

/** «Re:» / «Fwd:» en Gmail y «RE:» / «RV:» en Outlook, sin repetirlos. */
export function prefixSubject(subject: string, mode: ComposeMode, provider: MailProvider): string {
  if (mode === 'new') return subject
  const forward = mode === 'forward'
  const prefix = provider === 'google' ? (forward ? 'Fwd:' : 'Re:') : (forward ? 'RV:' : 'RE:')
  const re = forward ? /^(fwd?|rv|reenv(í|i)o):\s*/i : /^(re|rv):\s*/i
  return re.test(subject.trim()) ? subject.trim() : `${prefix} ${subject.trim()}`.trim()
}

/** Texto inicial con la firma (como Gmail: la firma va antes de la cita). */
export const withSignature = (signature: string) => signature.trim() ? `\n\n--\n${signature.trim()}` : ''

// ─── Mostrar ─────────────────────────────────────────────────────────────────

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

/** Fecha en la lista: «10:42», «5 dic» o «5/12/24» (Gmail); «10:42», «dom 6/12» o «5/12/2026» (Outlook). */
export function listDate(iso: string, provider: MailProvider, now = new Date()): string {
  const d = new Date(iso)
  if (sameDay(d, now)) return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (provider === 'google') {
    return d.getFullYear() === now.getFullYear()
      ? d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '')
      : d.toLocaleDateString('es-MX', { day: 'numeric', month: 'numeric', year: '2-digit' })
  }
  const days = (now.getTime() - d.getTime()) / 86_400_000
  if (days < 7) return `${d.toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')} ${d.getDate()}/${d.getMonth() + 1}`
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
}

/** Fecha completa dentro de la conversación. */
export function fullDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\./g, '')
}

/** Grupo de fechas de Outlook: Hoy, Ayer, Esta semana, Semana pasada, Este mes, Anteriores. */
export function dateGroup(iso: string, now = new Date()): string {
  const d = new Date(iso)
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const t = d.getTime()
  if (t >= start.getTime()) return 'Hoy'
  if (t >= start.getTime() - 86_400_000) return 'Ayer'
  const weekStart = start.getTime() - ((start.getDay() + 6) % 7) * 86_400_000
  if (t >= weekStart) return 'Esta semana'
  if (t >= weekStart - 7 * 86_400_000) return 'Semana pasada'
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return 'Este mes'
  return 'Anteriores'
}

/** «yo» en lugar de mi propio correo; si no, el nombre (o el correo). */
export const nameOf = (a: MailAddress, me: string) => a.email === me ? 'yo' : (a.name || a.email)

export const initials = (name: string) => name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?'

/** Color estable de la inicial según el correo (paleta de Matices). */
export const AVATAR_TONES = [
  ['var(--brand-softer)', 'var(--brand-strong)'], ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'],
  ['var(--c-lime-soft)', 'var(--c-lime-ink)'], ['var(--c-green-soft)', 'var(--c-green-ink)'], ['var(--paper-2)', 'var(--ink-2)'],
] as const
export function toneOf(email: string) {
  let h = 0
  for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AVATAR_TONES[h % AVATAR_TONES.length]
}

/** Color estable de una etiqueta o categoría según su nombre (paleta de Matices). */
export function labelTone(name: string): readonly [string, string] {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return LABEL_COLORS[h % LABEL_COLORS.length]
}

// ─── Programar y posponer ────────────────────────────────────────────────────

export type LaterOption = { label: string; at: Date }

const at = (base: Date, days: number, hour: number) => { const d = new Date(base); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d }
const weekday = (d: Date) => d.toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', '')
const hm = (d: Date) => d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
/** «mañana 8:00», «sáb 8:00». */
export const laterHint = (d: Date, now = new Date()) =>
  `${d.toDateString() === now.toDateString() ? 'hoy' : d.toDateString() === at(now, 1, 0).toDateString() ? 'mañana' : weekday(d)} ${hm(d)}`

/** Posponer, como Gmail: más tarde hoy, mañana, este fin de semana, la próxima semana. */
export function snoozeOptions(now = new Date()): LaterOption[] {
  const out: LaterOption[] = []
  const later = new Date(now); later.setHours(now.getHours() + 3, 0, 0, 0)
  if (later.getDate() === now.getDate() && now.getHours() < 18) out.push({ label: 'Más tarde hoy', at: later })
  out.push({ label: 'Mañana', at: at(now, 1, 8) })
  const dow = now.getDay()
  if (dow !== 6 && dow !== 0) out.push({ label: 'Este fin de semana', at: at(now, 6 - dow, 8) })
  out.push({ label: 'La próxima semana', at: at(now, ((8 - dow) % 7) || 7, 8) })
  return out
}

/** Programar envío, como Gmail: mañana en la mañana o en la tarde, y el lunes. */
export function scheduleOptions(now = new Date()): LaterOption[] {
  const dow = now.getDay()
  const out: LaterOption[] = [
    { label: 'Mañana por la mañana', at: at(now, 1, 8) },
    { label: 'Mañana por la tarde', at: at(now, 1, 13) },
  ]
  // El lunes, si no es mañana
  if (dow !== 0) out.push({ label: 'El lunes por la mañana', at: at(now, ((8 - dow) % 7) || 7, 8) })
  return out
}

export const fileSize = (n: number) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

/** «Ana López <ana@x.com>, otra@y.com» escrito a mano → direcciones. */
export function parseTyped(raw: string): MailAddress[] {
  return raw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).flatMap(part => {
    const m = /^(.*?)\s*<([^>]+)>$/.exec(part)
    const email = (m ? m[2] : part).trim().replace(/^mailto:/i, '').toLowerCase()
    if (!/^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/.test(email)) return []
    const name = m ? m[1].trim().replace(/^"(.*)"$/, '$1') : ''
    return [{ name: name || email, email }]
  })
}
