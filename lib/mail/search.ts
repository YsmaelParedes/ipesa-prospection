/**
 * Búsqueda avanzada de Correo: lo que se llena en el formulario se convierte
 * en el texto de búsqueda que entiende cada proveedor (Gmail: from: to:
 * subject: has:attachment after: before:; Outlook: KQL con from: to:
 * subject: hasattachments: received>=). Sin dependencias: cliente y pruebas.
 */
import type { MailProvider } from '../mailAccess'

export type SearchFields = {
  from: string
  to: string
  subject: string
  /** Contiene las palabras. */
  words: string
  /** No contiene. */
  without: string
  attachment: boolean
  /** AAAA-MM-DD (incluido). */
  after: string
  /** AAAA-MM-DD (incluido). */
  before: string
}

export const EMPTY_SEARCH: SearchFields = { from: '', to: '', subject: '', words: '', without: '', attachment: false, after: '', before: '' }

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Un valor con espacios va entre comillas; las comillas que traiga se quitan. */
function term(v: string): string {
  const clean = v.replace(/["()]/g, ' ').replace(/\s+/g, ' ').trim()
  return /\s/.test(clean) ? `"${clean}"` : clean
}

/** El día siguiente (Gmail: before: no incluye ese día). */
function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function buildSearch(f: SearchFields, provider: MailProvider): string {
  const out: string[] = []
  const google = provider === 'google'
  if (f.from.trim()) out.push(`from:${term(f.from)}`)
  if (f.to.trim()) out.push(`to:${term(f.to)}`)
  if (f.subject.trim()) out.push(`subject:${term(f.subject)}`)
  if (f.words.trim()) out.push(f.words.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim())
  for (const w of f.without.replace(/["()]/g, ' ').split(/\s+/).filter(Boolean)) out.push(google ? `-${w}` : `NOT ${w}`)
  if (f.attachment) out.push(google ? 'has:attachment' : 'hasattachments:true')
  if (DAY.test(f.after)) out.push(google ? `after:${f.after.replace(/-/g, '/')}` : `received>=${f.after}`)
  if (DAY.test(f.before)) out.push(google ? `before:${nextDay(f.before).replace(/-/g, '/')}` : `received<=${f.before}`)
  return out.join(' ')
}

/** Lee lo que se puede de una búsqueda ya escrita (para volver a abrir el formulario lleno). */
export function parseSearch(q: string): SearchFields {
  const f: SearchFields = { ...EMPTY_SEARCH }
  const rest: string[] = []
  const without: string[] = []
  const re = /(\w+)(:|>=|<=)("[^"]*"|\S+)|(-|NOT\s+)(\S+)|("[^"]*"|\S+)/g
  for (const m of q.matchAll(re)) {
    if (m[1]) {
      const key = m[1].toLowerCase()
      const value = m[3].replace(/^"|"$/g, '')
      if (key === 'from' && m[2] === ':') f.from = value
      else if (key === 'to' && m[2] === ':') f.to = value
      else if (key === 'subject' && m[2] === ':') f.subject = value
      else if ((key === 'has' && value === 'attachment') || (key === 'hasattachments' && value === 'true')) f.attachment = true
      else if (key === 'after' && m[2] === ':') f.after = value.replace(/\//g, '-')
      else if (key === 'before' && m[2] === ':') {
        const day = value.replace(/\//g, '-')
        if (DAY.test(day)) { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); f.before = d.toISOString().slice(0, 10) }
      } else if (key === 'received' && m[2] === '>=') f.after = value
      else if (key === 'received' && m[2] === '<=') f.before = value
      else rest.push(m[0])
    } else if (m[4]) without.push(m[5])
    else rest.push(m[6])
  }
  f.words = rest.join(' ')
  f.without = without.join(' ')
  return f
}
