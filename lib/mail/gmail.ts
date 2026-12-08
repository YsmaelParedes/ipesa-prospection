/**
 * Adaptador de Gmail (API de Gmail v1, permiso gmail.modify). En Gmail la
 * lista es de conversaciones (threads); responder o reenviar se hace sobre un
 * mensaje de la conversación. Solo servidor.
 */
import { randomBytes } from 'node:crypto'
import type { MailAccountRow } from './account'
import { MailApiError, mailError, mapLimit, providerFetch, providerJson } from './http'
import { buildMime, htmlToText, parseAddressList, textToHtml, type MimeAttachment } from './mime'
import type { DraftContent, ListOptions, MailClient, MessageBody, NewMail, OriginalMessage, OutgoingMessage } from './provider'
import type { AutoReply, ComposeInput, ComposeMode, MailAction, MailAddress, MailAttachment, MailCounts, MailFolder, MailLabel, MailListItem, MailListPage, MailMessage, MailTab, MailThread } from './types'
import { DAY_RE, dayOf, zonedDayBoundary } from './dates'
import { SETTINGS_SCOPE_GOOGLE } from './oauth'

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me'
const UPLOAD = 'https://gmail.googleapis.com/upload/gmail/v1/users/me'
const PAGE_SIZE = 25

type GHeader = { name: string; value: string }
type GPart = { partId?: string; mimeType?: string; filename?: string; headers?: GHeader[]; body?: { size?: number; data?: string; attachmentId?: string }; parts?: GPart[] }
type GMessage = { id: string; threadId: string; labelIds?: string[]; snippet?: string; internalDate?: string; payload?: GPart }
type GThread = { id: string; messages?: GMessage[] }

const LABEL: Partial<Record<MailFolder, string>> = { inbox: 'INBOX', starred: 'STARRED', sent: 'SENT', drafts: 'DRAFT', spam: 'SPAM', trash: 'TRASH' }

/** Pestaña de Recibidos → categoría de Gmail. */
const CATEGORY: Partial<Record<MailTab, string>> = { promotions: 'promotions', social: 'social', updates: 'updates' }
const CATEGORY_LABEL: Partial<Record<MailTab, string>> = {
  primary: 'CATEGORY_PERSONAL', promotions: 'CATEGORY_PROMOTIONS', social: 'CATEGORY_SOCIAL', updates: 'CATEGORY_UPDATES',
}
/** Etiquetas propias de la persona (las del sistema son INBOX, STARRED, CATEGORY_…). */
const isUserLabel = (id: string) => id.startsWith('Label_')

/** Pestañas que la persona tiene a la vista (además de Principal). */
export const enabledTabs = (tabs: string) => tabs.split(',').filter((t): t is MailTab => t === 'promotions' || t === 'social' || t === 'updates')

const header = (part: GPart | undefined, name: string) =>
  part?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? null

const decodeEntities = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

const dateOf = (m: GMessage) => new Date(Number(m.internalDate) || Date.now()).toISOString()
const has = (m: GMessage, label: string) => !!m.labelIds?.includes(label)
const first = (list: MailAddress[]): MailAddress => list[0] ?? { name: '(sin remitente)', email: '' }

/** Partes del mensaje, recorriendo las anidadas. */
function walk(part: GPart | undefined, out: GPart[] = []): GPart[] {
  if (!part) return out
  out.push(part)
  for (const p of part.parts ?? []) walk(p, out)
  return out
}

/** Imagen dentro del texto (cid) y no adjunto que se lista aparte. */
function isInline(p: GPart): boolean {
  const disposition = (header(p, 'Content-Disposition') ?? '').toLowerCase()
  return !!header(p, 'Content-ID') && !disposition.startsWith('attachment')
}

function attachmentsOf(m: GMessage): MailAttachment[] {
  return walk(m.payload)
    .filter(p => p.filename && p.body?.attachmentId && !isInline(p))
    .map(p => ({ id: p.body!.attachmentId!, name: p.filename!, mime: p.mimeType || 'application/octet-stream', size: p.body?.size ?? 0 }))
}

function decode(data: string, part: GPart): string {
  const buf = Buffer.from(data, 'base64url')
  const charset = /charset="?([^";\s]+)"?/i.exec(header(part, 'Content-Type') ?? '')?.[1]?.toLowerCase() || 'utf-8'
  try { return new TextDecoder(charset).decode(buf) } catch { return buf.toString('utf8') }
}

function toMessage(m: GMessage): MailMessage {
  return {
    id: m.id,
    from: first(parseAddressList(header(m.payload, 'From'))),
    to: parseAddressList(header(m.payload, 'To')),
    cc: parseAddressList(header(m.payload, 'Cc')),
    replyTo: parseAddressList(header(m.payload, 'Reply-To')),
    subject: header(m.payload, 'Subject') ?? '',
    date: dateOf(m),
    snippet: decodeEntities(m.snippet ?? ''),
    unread: has(m, 'UNREAD'),
    starred: has(m, 'STARRED'),
    draft: has(m, 'DRAFT'),
    attachments: attachmentsOf(m),
  }
}

function itemFromThread(t: GThread): MailListItem {
  const all = t.messages ?? []
  const sent = all.filter(m => !has(m, 'DRAFT'))
  const shown = sent.length ? sent : all
  const last = shown[shown.length - 1]
  const senders: MailAddress[] = []
  for (const m of shown) {
    const a = first(parseAddressList(header(m.payload, 'From')))
    if (a.email && !senders.some(s => s.email === a.email)) senders.push(a)
  }
  return {
    id: t.id,
    threadId: t.id,
    from: senders,
    to: parseAddressList(header(last?.payload, 'To')),
    subject: header(shown[0]?.payload, 'Subject') ?? '',
    snippet: decodeEntities(last?.snippet ?? ''),
    date: last ? dateOf(last) : new Date().toISOString(),
    unread: all.some(m => has(m, 'UNREAD')),
    starred: all.some(m => has(m, 'STARRED')),
    hasAttachments: all.some(m => (m.payload?.mimeType ?? '').toLowerCase() === 'multipart/mixed'),
    count: sent.length,
    draft: all.some(m => has(m, 'DRAFT')),
    labels: [...new Set(all.flatMap(m => (m.labelIds ?? []).filter(isUserLabel)))],
  }
}

function draftItem(d: { id: string; message: GMessage }): MailListItem {
  const m = d.message
  return {
    id: m.threadId,
    threadId: m.threadId,
    from: [first(parseAddressList(header(m.payload, 'From')))],
    to: parseAddressList(header(m.payload, 'To')),
    subject: header(m.payload, 'Subject') ?? '',
    snippet: decodeEntities(m.snippet ?? ''),
    date: dateOf(m),
    unread: false,
    starred: has(m, 'STARRED'),
    hasAttachments: (m.payload?.mimeType ?? '').toLowerCase() === 'multipart/mixed',
    count: 1,
    draft: true,
    draftId: d.id,
    labels: (m.labelIds ?? []).filter(isUserLabel),
  }
}

const METADATA = 'format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date'

/** Lo que cambia cada acción (en toda la conversación). */
const MODIFY: Partial<Record<MailAction, { addLabelIds?: string[]; removeLabelIds?: string[] }>> = {
  read: { removeLabelIds: ['UNREAD'] },
  unread: { addLabelIds: ['UNREAD'] },
  star: { addLabelIds: ['STARRED'] },
  unstar: { removeLabelIds: ['STARRED'] },
  archive: { removeLabelIds: ['INBOX'] },
  inbox: { addLabelIds: ['INBOX'] },
  spam: { addLabelIds: ['SPAM'], removeLabelIds: ['INBOX'] },
  notspam: { addLabelIds: ['INBOX'], removeLabelIds: ['SPAM'] },
}

/** Correos citados recientes: el guardado automático de un borrador no los vuelve a pedir cada vez. */
const originals = new Map<string, { at: number; value: OriginalMessage }>()

export class GmailClient implements MailClient {
  constructor(private account: MailAccountRow) {}

  private get<T>(path: string) { return providerJson<T>(this.account, `${BASE}${path}`) }
  private post<T>(path: string, body?: unknown) {
    return providerJson<T>(this.account, `${BASE}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    })
  }

  /** Filtro de la pestaña: Principal es lo que no cae en las otras pestañas que tiene a la vista. */
  private tabQuery(tab: MailTab | null | undefined): string | null {
    const on = enabledTabs(this.account.tabs)
    if (!tab || !on.length) return null
    if (tab === 'primary') return on.map(t => `-category:${CATEGORY[t]}`).join(' ')
    return on.includes(tab) && CATEGORY[tab] ? `category:${CATEGORY[tab]}` : null
  }

  async list(folder: MailFolder, { q, page, tab, label }: ListOptions): Promise<MailListPage> {
    if (folder === 'drafts' && !q) return this.listDrafts(page)
    const params = new URLSearchParams({ maxResults: String(PAGE_SIZE) })
    // Buscar, como en Gmail, busca en todo el correo (menos spam y papelera)
    const labelId = q ? null : folder === 'label' ? label ?? null : LABEL[folder]
    if (folder === 'label' && !q && !labelId) throw mailError('not_found', 404)
    if (labelId) params.append('labelIds', labelId)
    if (!q && (folder === 'spam' || folder === 'trash')) params.set('includeSpamTrash', 'true')
    const query = q ? q.slice(0, 500) : folder === 'inbox' ? this.tabQuery(tab) : null
    if (query) params.set('q', query)
    if (page) params.set('pageToken', page)
    const res = await this.get<{ threads?: { id: string }[]; nextPageToken?: string; resultSizeEstimate?: number }>(`/threads?${params}`)
    const threads = await mapLimit(res.threads ?? [], 8, t => this.get<GThread>(`/threads/${t.id}?${METADATA}`).catch(() => null))
    return {
      items: threads.filter((t): t is GThread => !!t?.messages?.length).map(itemFromThread),
      next: res.nextPageToken ?? null,
      total: res.resultSizeEstimate ?? null,
    }
  }

  private async listDrafts(page?: string | null): Promise<MailListPage> {
    const params = new URLSearchParams({ maxResults: String(PAGE_SIZE) })
    if (page) params.set('pageToken', page)
    const res = await this.get<{ drafts?: { id: string; message: { id: string; threadId: string } }[]; nextPageToken?: string; resultSizeEstimate?: number }>(`/drafts?${params}`)
    return { items: await this.draftItems((res.drafts ?? []).map(d => d.id)), next: res.nextPageToken ?? null, total: res.resultSizeEstimate ?? null }
  }

  async items(ids: string[]): Promise<MailListItem[]> {
    const threads = await mapLimit(ids, 8, id => this.get<GThread>(`/threads/${encodeURIComponent(id)}?${METADATA}`).catch(() => null))
    return threads.filter((t): t is GThread => !!t?.messages?.length).map(itemFromThread)
  }

  async draftItems(draftIds: string[]): Promise<MailListItem[]> {
    const drafts = await mapLimit(draftIds, 8, id =>
      this.get<{ id: string; message: GMessage }>(`/drafts/${encodeURIComponent(id)}?format=metadata`).catch(() => null))
    return drafts.filter((d): d is { id: string; message: GMessage } => !!d?.message).map(draftItem)
  }

  /** Conversaciones sin leer con todas esas etiquetas (cálculo de Gmail: aproximado, exacto en números chicos). */
  private async unread(...labelIds: string[]): Promise<number> {
    const params = new URLSearchParams({ maxResults: '1' })
    for (const l of [...labelIds, 'UNREAD']) params.append('labelIds', l)
    const r = await this.get<{ resultSizeEstimate?: number }>(`/threads?${params}`).catch(() => ({ resultSizeEstimate: 0 }))
    return r.resultSizeEstimate ?? 0
  }

  async counts(): Promise<Omit<MailCounts, 'scheduled'>> {
    type Label = { messagesTotal?: number; threadsUnread?: number; threadsTotal?: number }
    const on = enabledTabs(this.account.tabs)
    const [inbox, drafts, spam, ...tabCounts] = await Promise.all([
      ...['INBOX', 'DRAFT', 'SPAM'].map(l => this.get<Label>(`/labels/${l}`).catch(() => ({} as Label))),
      ...(on.length ? (['primary', ...on] as MailTab[]).map(t => this.unread('INBOX', CATEGORY_LABEL[t]!)) : []),
    ]) as [Label, Label, Label, ...number[]]
    const tabs: Partial<Record<MailTab, number>> = {}
    if (on.length) (['primary', ...on] as MailTab[]).forEach((t, i) => { tabs[t] = tabCounts[i] })
    // Con pestañas, Recibidos cuenta solo lo de Principal (como Gmail)
    return { inbox: on.length ? tabs.primary ?? 0 : inbox.threadsUnread ?? 0, drafts: drafts.messagesTotal ?? 0, spam: spam.threadsUnread ?? 0, tabs }
  }

  async thread(id: string): Promise<Omit<MailThread, 'contacts'>> {
    const t = await this.get<GThread>(`/threads/${encodeURIComponent(id)}?format=full`)
    const msgs = t.messages ?? []
    if (!msgs.length) throw mailError('not_found', 404)
    const messages = msgs.map(toMessage)
    return {
      id: t.id,
      subject: messages.find(m => !m.draft)?.subject ?? messages[0].subject,
      messages,
      inInbox: msgs.some(m => has(m, 'INBOX')),
      inSpam: msgs.some(m => has(m, 'SPAM')),
      inTrash: msgs.some(m => has(m, 'TRASH')),
      labels: [...new Set(msgs.flatMap(m => (m.labelIds ?? []).filter(isUserLabel)))],
    }
  }

  private async message(id: string): Promise<GMessage> {
    return this.get<GMessage>(`/messages/${encodeURIComponent(id)}?format=full`)
  }

  private async partText(messageId: string, part: GPart): Promise<string> {
    if (part.body?.data) return decode(part.body.data, part)
    if (part.body?.attachmentId) {
      const a = await this.get<{ data?: string }>(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(part.body.attachmentId)}`)
      return a.data ? decode(a.data, part) : ''
    }
    return ''
  }

  private async bodyOf(m: GMessage): Promise<MessageBody> {
    const parts = walk(m.payload)
    const textual = (type: string) => parts.find(p => (p.mimeType ?? '').toLowerCase() === type && !p.filename)
    const htmlPart = textual('text/html')
    const textPart = textual('text/plain')
    const inline: Record<string, string> = {}
    for (const p of parts) {
      const cid = header(p, 'Content-ID')
      if (cid && p.body?.attachmentId) inline[cid.replace(/^<|>$/g, '')] = p.body.attachmentId
    }
    return {
      html: htmlPart ? await this.partText(m.id, htmlPart) : null,
      text: !htmlPart && textPart ? await this.partText(m.id, textPart) : null,
      inline,
    }
  }

  async body(messageId: string): Promise<MessageBody> {
    return this.bodyOf(await this.message(messageId))
  }

  async attachment(messageId: string, attachmentId: string): Promise<Buffer> {
    const a = await this.get<{ data?: string }>(`/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`)
    if (!a.data) throw mailError('not_found', 404)
    return Buffer.from(a.data, 'base64url')
  }

  async act(ids: string[], action: MailAction): Promise<void> {
    await mapLimit(ids, 5, async id => {
      const path = `/threads/${encodeURIComponent(id)}`
      if (action === 'trash') return void await this.post(`${path}/trash`)
      if (action === 'untrash') return void await this.post(`${path}/untrash`)
      const change = MODIFY[action]
      if (change) await this.post(`${path}/modify`, change)
    })
  }

  async original(messageId: string): Promise<OriginalMessage> {
    const key = `${this.account.user_id}:${messageId}`
    const hit = originals.get(key)
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value
    const m = await this.message(messageId)
    const body = await this.bodyOf(m)
    const msg = toMessage(m)
    const value: OriginalMessage = {
      id: m.id,
      threadId: m.threadId,
      from: msg.from, to: msg.to, cc: msg.cc, replyTo: msg.replyTo,
      subject: msg.subject,
      date: msg.date,
      html: body.html ?? textToHtml(body.text ?? ''),
      messageIdHeader: header(m.payload, 'Message-ID') ?? header(m.payload, 'Message-Id'),
      references: header(m.payload, 'References'),
      attachments: msg.attachments,
    }
    if (originals.size > 500) originals.clear()
    originals.set(key, { at: Date.now(), value })
    return value
  }

  async draft(draftId: string): Promise<DraftContent> {
    const d = await this.get<{ id: string; message: GMessage }>(`/drafts/${encodeURIComponent(draftId)}?format=full`)
    const m = d.message
    const ref = /^(new|reply|replyAll|forward):(.*)$/.exec(header(m.payload, 'X-Matices-Ref') ?? '')
    const parts = walk(m.payload)
    const plain = parts.find(p => (p.mimeType ?? '').toLowerCase() === 'text/plain' && !p.filename)
    const html = parts.find(p => (p.mimeType ?? '').toLowerCase() === 'text/html' && !p.filename)
    // Los borradores de Matices guardan en el texto sin formato solo lo que escribió la persona
    const text = plain ? await this.partText(m.id, plain) : html ? htmlToText(await this.partText(m.id, html)) : ''
    return {
      draftId: d.id,
      mode: (ref?.[1] as ComposeMode | undefined) ?? 'new',
      refId: ref?.[2] || null,
      to: parseAddressList(header(m.payload, 'To')),
      cc: parseAddressList(header(m.payload, 'Cc')),
      bcc: parseAddressList(header(m.payload, 'Bcc')),
      subject: header(m.payload, 'Subject') ?? '',
      text: text.replace(/\r\n/g, '\n'),
      attachments: [],
    }
  }

  private from(): MailAddress { return { name: this.account.name, email: this.account.email } }

  private threading(out: OutgoingMessage, mode: ComposeMode) {
    const o = out.original
    if (!o || mode === 'new') return { threadId: undefined, inReplyTo: null, references: null }
    return {
      threadId: o.threadId,
      inReplyTo: mode === 'forward' ? null : o.messageIdHeader,
      references: mode === 'forward' ? null : [o.references, o.messageIdHeader].filter(Boolean).join(' ') || null,
    }
  }

  async saveDraft(input: ComposeInput, out: OutgoingMessage): Promise<string> {
    const th = this.threading(out, input.mode)
    const raw = buildMime({
      from: this.from(), to: input.to, cc: input.cc, bcc: input.bcc, subject: input.subject,
      text: input.text, html: out.html, inReplyTo: th.inReplyTo, references: th.references,
      extraHeaders: { 'X-Matices-Ref': `${input.mode}:${input.refId ?? ''}` },
    }).toString('base64url')
    const message = { raw, ...(th.threadId ? { threadId: th.threadId } : {}) }
    if (input.draftId) {
      try {
        const d = await providerJson<{ id: string }>(this.account, `${BASE}/drafts/${encodeURIComponent(input.draftId)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: input.draftId, message }),
        })
        return d.id ?? input.draftId
      } catch (error) {
        // Lo borraron desde Gmail: se crea otro
        if (!(error instanceof MailApiError && error.code === 'not_found')) throw error
      }
    }
    const d = await this.post<{ id: string }>('/drafts', { message })
    return d.id
  }

  async deleteDraft(draftId: string): Promise<void> {
    await providerFetch(this.account, `${BASE}/drafts/${encodeURIComponent(draftId)}`, { method: 'DELETE' }).catch(error => {
      if (!(error instanceof MailApiError && error.code === 'not_found')) throw error
    })
  }

  /** El correo completo, listo para salir: texto, cita y adjuntos (al reenviar, también los del original, como en Gmail). */
  private async fullMime(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]) {
    const th = this.threading(out, input.mode)
    const forwarded: MimeAttachment[] = input.mode === 'forward' && out.original
      ? await mapLimit(out.original.attachments, 3, async a => ({ name: a.name, mime: a.mime, data: await this.attachment(out.original!.id, a.id) }))
      : []
    const raw = buildMime({
      from: this.from(), to: input.to, cc: input.cc, bcc: input.bcc, subject: input.subject,
      text: out.plain, html: out.html, inReplyTo: th.inReplyTo, references: th.references,
      attachments: [...forwarded, ...files],
    })
    return { raw, threadId: th.threadId }
  }

  /** Subida en dos partes (datos + correo): admite hasta 35 MB, más que el envío normal. */
  private async upload<T>(path: string, meta: unknown, raw: Buffer): Promise<T> {
    const b = `matices_${randomBytes(12).toString('hex')}`
    const body = Buffer.concat([
      Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: message/rfc822\r\n\r\n`, 'utf8'),
      raw,
      Buffer.from(`\r\n--${b}--\r\n`, 'utf8'),
    ])
    return providerJson<T>(this.account, `${UPLOAD}${path}?uploadType=multipart`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body, timeoutMs: 60_000,
    })
  }

  async send(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<void> {
    const { raw, threadId } = await this.fullMime(input, out, files)
    await this.upload('/messages/send', threadId ? { threadId } : {}, raw)
    if (input.draftId) await this.deleteDraft(input.draftId).catch(() => {})
  }

  async prepareScheduled(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<string> {
    const { raw, threadId } = await this.fullMime(input, out, files)
    // Un borrador nuevo con todo (el que se iba guardando solo tenía el texto)
    const d = await this.upload<{ id: string }>('/drafts', { message: threadId ? { threadId } : {} }, raw)
    if (input.draftId && input.draftId !== d.id) await this.deleteDraft(input.draftId).catch(() => {})
    return d.id
  }

  async sendDraft(draftId: string): Promise<void> {
    await this.post('/drafts/send', { id: draftId })
  }

  // ─── Etiquetas ─────────────────────────────────────────────────────────────

  async labels(): Promise<MailLabel[]> {
    const r = await this.get<{ labels?: { id: string; name: string; type?: string }[] }>('/labels')
    return (r.labels ?? []).filter(l => l.type === 'user' && isUserLabel(l.id))
      .map(l => ({ id: l.id, name: l.name, color: null, kind: 'label' as const }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }

  async createLabel(name: string): Promise<MailLabel> {
    const existing = (await this.labels()).find(l => l.name.toLowerCase() === name.toLowerCase())
    if (existing) return existing
    const l = await this.post<{ id: string; name: string }>('/labels', { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' })
    return { id: l.id, name: l.name, color: null, kind: 'label' }
  }

  async applyLabels(ids: string[], add: string[], remove: string[]): Promise<void> {
    const addLabelIds = add.filter(isUserLabel)
    const removeLabelIds = remove.filter(isUserLabel)
    if (!addLabelIds.length && !removeLabelIds.length) return
    await mapLimit(ids, 5, id => this.post(`/threads/${encodeURIComponent(id)}/modify`, { addLabelIds, removeLabelIds }))
  }

  async moveTo(ids: string[], labelId: string): Promise<void> {
    if (!isUserLabel(labelId)) throw mailError('not_found', 404)
    await mapLimit(ids, 5, id => this.post(`/threads/${encodeURIComponent(id)}/modify`, { addLabelIds: [labelId], removeLabelIds: ['INBOX'] }))
  }

  // ─── Respuesta automática (permiso gmail.settings.basic) ───────────────────

  private needSettings() {
    if (!this.account.scopes.split(/\s+/).includes(SETTINGS_SCOPE_GOOGLE)) throw mailError('scope', 409)
  }

  async autoReply(tz: string): Promise<AutoReply> {
    this.needSettings()
    const v = await this.get<{
      enableAutoReply?: boolean; responseSubject?: string; responseBodyPlainText?: string; responseBodyHtml?: string
      restrictToContacts?: boolean; startTime?: string; endTime?: string
    }>('/settings/vacation')
    return {
      enabled: !!v.enableAutoReply,
      start: v.startTime ? dayOf(new Date(Number(v.startTime)), tz) : null,
      end: v.endTime ? dayOf(new Date(Number(v.endTime)), tz) : null,
      subject: v.responseSubject ?? '',
      message: v.responseBodyPlainText ?? (v.responseBodyHtml ? htmlToText(v.responseBodyHtml) : ''),
      contactsOnly: !!v.restrictToContacts,
    }
  }

  async setAutoReply(r: AutoReply, timeZone: string): Promise<void> {
    this.needSettings()
    await providerJson(this.account, `${BASE}/settings/vacation`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        enableAutoReply: r.enabled,
        responseSubject: r.subject,
        responseBodyPlainText: r.message,
        responseBodyHtml: textToHtml(r.message),
        restrictToContacts: r.contactsOnly,
        restrictToDomain: false,
        ...(r.start && DAY_RE.test(r.start) ? { startTime: String(zonedDayBoundary(r.start, timeZone).getTime()) } : {}),
        ...(r.end && DAY_RE.test(r.end) ? { endTime: String(zonedDayBoundary(r.end, timeZone, true).getTime()) } : {}),
      }),
    })
  }

  // ─── Correo nuevo (avisos) ─────────────────────────────────────────────────

  async newMail(cursor: string | null): Promise<NewMail> {
    const fresh = async () => ({ cursor: (await this.get<{ historyId: string }>('/profile')).historyId, items: [] })
    if (!cursor || !/^\d{1,30}$/.test(cursor)) return fresh()
    type H = { history?: { messagesAdded?: { message: { id: string; labelIds?: string[] } }[] }[]; historyId?: string; nextPageToken?: string }
    let r: H
    try {
      r = await this.get<H>(`/history?${new URLSearchParams({ startHistoryId: cursor, historyTypes: 'messageAdded', labelId: 'INBOX', maxResults: '50' })}`)
    } catch (error) {
      // El historial ya no llega tan atrás: se empieza de nuevo
      if (error instanceof MailApiError && error.code === 'not_found') return fresh()
      throw error
    }
    const noisy = new Set(enabledTabs(this.account.tabs).map(t => CATEGORY_LABEL[t]!))
    const added = (r.history ?? []).flatMap(h => h.messagesAdded ?? []).map(a => a.message)
      .filter(m => { const l = m.labelIds ?? []; return l.includes('INBOX') && l.includes('UNREAD') && !l.includes('SENT') && !l.includes('DRAFT') && !l.some(x => noisy.has(x)) })
    const unique = added.filter((m, i) => added.findIndex(x => x.id === m.id) === i).slice(-3)
    const items = (await mapLimit(unique, 3, m => this.get<GMessage>(`/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`).catch(() => null)))
      .filter((m): m is GMessage => !!m)
      .map(m => ({ id: m.threadId, from: first(parseAddressList(header(m.payload, 'From'))), subject: header(m.payload, 'Subject') ?? '' }))
    return { cursor: r.historyId ?? cursor, items }
  }

  // ─── Ficha del contacto ────────────────────────────────────────────────────

  async withPerson(email: string, page: string | null): Promise<MailListPage> {
    return this.list('all', { q: `from:${email} OR to:${email} OR cc:${email}`, page })
  }
}
