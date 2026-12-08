/**
 * Armar correos (solo servidor): el texto en HTML, la cita del correo al que
 * se responde y el mensaje MIME completo que se le entrega a Gmail.
 */
import { randomBytes } from 'node:crypto'
import type { MailAddress } from './types'

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const URL_RE = /\b(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g

/** Texto que escribió la persona → HTML (saltos de línea y enlaces). */
export function textToHtml(text: string): string {
  const body = escapeHtml(text).replace(URL_RE, url => `<a href="${url}">${url}</a>`).replace(/\r?\n/g, '<br>')
  return `<div dir="ltr" style="font-family:Arial,Helvetica,sans-serif;font-size:14px">${body}</div>`
}

/** HTML de un correo recibido → texto (para la versión sin formato y para citar). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head|title)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Solo lo de dentro de <body> (un correo trae su propio <html> y <head>). */
export function bodyInner(html: string): string {
  const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)
  return (m ? m[1] : html).replace(/<(script|head|title|meta|link)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<(meta|link)[^>]*>/gi, '')
}

export const formatAddressText = (a: MailAddress) => a.name && a.name !== a.email ? `${a.name} <${a.email}>` : a.email

export type QuoteSource = {
  from: MailAddress
  to: MailAddress[]
  cc: MailAddress[]
  subject: string
  date: string
  html: string
}

function longDate(iso: string, timeZone: string): string {
  const d = new Date(iso)
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { timeZone, ...o }).format(d)
  return `${fmt({ weekday: 'short' })}, ${fmt({ day: 'numeric', month: 'short', year: 'numeric' })} a las ${fmt({ hour: '2-digit', minute: '2-digit', hour12: false })}`
}

/** Cita como la de Gmail: «El lun, 7 dic 2026 a las 10:42, Ana <ana@…> escribió:». */
export function replyQuote(src: QuoteSource, timeZone: string): { html: string; text: string } {
  const who = src.from.name && src.from.name !== src.from.email
    ? `${escapeHtml(src.from.name)} &lt;${escapeHtml(src.from.email)}&gt;`
    : escapeHtml(src.from.email)
  const line = `El ${escapeHtml(longDate(src.date, timeZone))}, ${who} escribió:`
  const html = `<br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">${line}<br></div>`
    + `<blockquote class="gmail_quote" style="margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex">${bodyInner(src.html)}</blockquote></div>`
  const quoted = htmlToText(src.html).split('\n').map(l => `> ${l}`).join('\n')
  const plain = `El ${longDate(src.date, timeZone)}, ${formatAddressText(src.from)} escribió:\n${quoted}`
  return { html, text: plain }
}

/** Encabezado de reenvío, como el de Gmail. */
export function forwardQuote(src: QuoteSource, timeZone: string): { html: string; text: string } {
  const list = (xs: MailAddress[]) => xs.map(formatAddressText).join(', ')
  const rows: [string, string][] = [
    ['De', formatAddressText(src.from)],
    ['Date', longDate(src.date, timeZone)],
    ['Subject', src.subject],
    ['To', list(src.to)],
    ...(src.cc.length ? [['Cc', list(src.cc)] as [string, string]] : []),
  ]
  const html = `<br><div class="gmail_quote"><div dir="ltr" class="gmail_attr">---------- Mensaje reenviado ---------<br>`
    + rows.map(([k, v]) => `${k}: ${escapeHtml(v)}<br>`).join('') + `</div><br><br>${bodyInner(src.html)}</div>`
  const text = `---------- Mensaje reenviado ---------\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${htmlToText(src.html)}`
  return { html, text }
}

// ─── MIME ────────────────────────────────────────────────────────────────────

const isAscii = (s: string) => /^[\x20-\x7E]*$/.test(s)

/** Encabezado con acentos o eñes en palabras codificadas (RFC 2047), en trozos cortos. */
export function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ')
  if (isAscii(clean)) return clean
  const words: string[] = []
  let chunk = ''
  for (const ch of clean) {
    if (Buffer.byteLength(chunk + ch, 'utf8') > 45) { words.push(chunk); chunk = '' }
    chunk += ch
  }
  if (chunk) words.push(chunk)
  return words.map(w => `=?UTF-8?B?${Buffer.from(w, 'utf8').toString('base64')}?=`).join('\r\n ')
}

export function encodeAddress(a: MailAddress): string {
  const email = a.email.replace(/[\r\n<>]/g, '')
  if (!a.name || a.name === a.email) return email
  const name = a.name.replace(/[\r\n]/g, ' ')
  return isAscii(name) ? `"${name.replace(/["\\]/g, '\\$&')}" <${email}>` : `${encodeHeader(name)} <${email}>`
}

const wrap76 = (b64: string) => b64.replace(/.{1,76}/g, '$&\r\n')

/** Nombre de archivo: versión con acentos (RFC 2231) y una sencilla para programas viejos. */
function filenameParams(name: string): string {
  const safe = name.replace(/[\r\n"\\]/g, '_')
  if (isAscii(safe)) return `filename="${safe}"`
  const ascii = safe.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/"/g, '') || 'archivo'
  return `filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`
}

export type MimeAttachment = { name: string; mime: string; data: Buffer }

export type MimeInput = {
  from: MailAddress
  to: MailAddress[]
  cc: MailAddress[]
  bcc: MailAddress[]
  subject: string
  text: string
  html: string
  inReplyTo?: string | null
  references?: string | null
  attachments?: MimeAttachment[]
  /** Encabezados propios (X-…), por ejemplo para retomar un borrador. */
  extraHeaders?: Record<string, string>
}

const boundary = () => `=_matices_${randomBytes(12).toString('hex')}`

/** El correo completo en formato MIME, listo para Gmail. */
export function buildMime(m: MimeInput): Buffer {
  const lines: string[] = []
  const h = (k: string, v: string) => lines.push(`${k}: ${v}`)
  h('MIME-Version', '1.0')
  h('Date', new Date().toUTCString().replace('GMT', '+0000'))
  h('From', encodeAddress(m.from))
  if (m.to.length) h('To', m.to.map(encodeAddress).join(',\r\n '))
  if (m.cc.length) h('Cc', m.cc.map(encodeAddress).join(',\r\n '))
  // Gmail usa Bcc para entregar y lo quita antes de mandarlo
  if (m.bcc.length) h('Bcc', m.bcc.map(encodeAddress).join(',\r\n '))
  h('Subject', encodeHeader(m.subject))
  if (m.inReplyTo) h('In-Reply-To', m.inReplyTo.replace(/[\r\n]/g, ''))
  if (m.references) h('References', m.references.replace(/[\r\n]+/g, ' '))
  for (const [k, v] of Object.entries(m.extraHeaders ?? {})) h(k, v.replace(/[\r\n]/g, ''))

  const alt = boundary()
  const altPart = [
    `--${alt}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(m.text, 'utf8').toString('base64')),
    `--${alt}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(Buffer.from(m.html, 'utf8').toString('base64')),
    `--${alt}--`,
    '',
  ].join('\r\n')

  const files = m.attachments ?? []
  if (!files.length) {
    h('Content-Type', `multipart/alternative; boundary="${alt}"`)
    return Buffer.from(`${lines.join('\r\n')}\r\n\r\n${altPart}`, 'utf8')
  }
  const mixed = boundary()
  h('Content-Type', `multipart/mixed; boundary="${mixed}"`)
  const parts: string[] = [`--${mixed}\r\nContent-Type: multipart/alternative; boundary="${alt}"\r\n\r\n${altPart}`]
  for (const f of files) {
    const type = /^[\w.+-]+\/[\w.+-]+$/.test(f.mime) ? f.mime : 'application/octet-stream'
    parts.push([
      `--${mixed}`,
      `Content-Type: ${type}; name="${f.name.replace(/[\r\n"\\]/g, '_')}"`,
      `Content-Disposition: attachment; ${filenameParams(f.name)}`,
      'Content-Transfer-Encoding: base64',
      '',
      wrap76(f.data.toString('base64')),
    ].join('\r\n'))
  }
  return Buffer.from(`${lines.join('\r\n')}\r\n\r\n${parts.join('\r\n')}\r\n--${mixed}--\r\n`, 'utf8')
}

// ─── Direcciones ─────────────────────────────────────────────────────────────

/** «Ana López <ana@x.com>, "Pérez, Juan" <j@y.mx>, otra@z.com» → lista. */
export function parseAddressList(value: string | null | undefined): MailAddress[] {
  if (!value) return []
  const out: MailAddress[] = []
  let cur = '', quoted = false, angle = 0
  const flush = () => {
    const part = cur.trim(); cur = ''
    if (!part) return
    const m = /^(.*?)\s*<([^>]+)>\s*$/.exec(part)
    if (m) {
      const email = m[2].trim().toLowerCase()
      const name = m[1].trim().replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1').trim()
      if (email.includes('@')) out.push({ name: name || email, email })
    } else if (part.includes('@')) {
      const email = part.replace(/^"|"$/g, '').trim().toLowerCase()
      out.push({ name: email, email })
    }
  }
  for (const ch of value) {
    if (ch === '"' && angle === 0) quoted = !quoted
    else if (ch === '<' && !quoted) angle++
    else if (ch === '>' && !quoted) angle = Math.max(0, angle - 1)
    if (ch === ',' && !quoted && angle === 0) { flush(); continue }
    cur += ch
  }
  flush()
  return out
}

export const EMAIL_RE = /^[^\s@<>(),;:"\[\]]+@[^\s@<>(),;:"\[\]]+\.[^\s@<>(),;:"\[\]]+$/
