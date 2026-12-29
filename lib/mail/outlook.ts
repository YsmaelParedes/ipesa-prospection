/**
 * Adaptador de Outlook (Microsoft Graph v1.0, permisos delegados
 * Mail.ReadWrite y Mail.Send). En Outlook la lista es de mensajes y la
 * conversación se arma con su conversationId. Se piden ids que no cambian al
 * mover un mensaje de carpeta (ImmutableId). Solo servidor.
 */
import type { MailAccountRow } from './account'
import { MailApiError, mailError, mapLimit, providerFetch, providerJson } from './http'
import { htmlToText, textToHtml, type MimeAttachment } from './mime'
import type { DraftContent, ListOptions, MailClient, MessageBody, NewMail, OriginalMessage, OutgoingMessage } from './provider'
import type { AutoReply, ComposeInput, ComposeMode, MailAction, MailAddress, MailAttachment, MailCounts, MailFolder, MailLabel, MailListItem, MailListPage, MailMessage, MailThread } from './types'
import { DAY_RE, zonedDayBoundary } from './dates'
import { hasSettingsScope } from './oauth'

const ROOT = 'https://graph.microsoft.com/v1.0'
const BASE = `${ROOT}/me`
const PAGE_SIZE = 25
const SELECT = 'id,conversationId,subject,bodyPreview,from,toRecipients,ccRecipients,replyTo,receivedDateTime,isRead,isDraft,flag,hasAttachments,parentFolderId,categories'
/** Propiedad propia en el borrador: cómo se empezó (respuesta, reenvío) y el texto que escribió la persona. */
const COMPOSE_PROP = 'String {00020329-0000-0000-C000-000000000046} Name MaticesCompose'
const SMALL_ATTACHMENT = 3 * 1024 * 1024
const CHUNK = 320 * 1024 * 12

const WELL_KNOWN: Partial<Record<MailFolder, string>> = {
  inbox: 'inbox', sent: 'sentitems', drafts: 'drafts', archive: 'archive', spam: 'junkemail', trash: 'deleteditems',
}
/** Carpetas del sistema: no se listan como carpetas propias. */
const SYSTEM_FOLDERS = ['inbox', 'drafts', 'sentitems', 'deleteditems', 'junkemail', 'archive', 'outbox', 'conversationhistory', 'scheduled', 'syncissues', 'clutter']
/** Colores de categoría de Outlook que se usan al crear una (preset0 rojo, preset1 naranja…). */
const PRESETS = ['preset0', 'preset8', 'preset3', 'preset7', 'preset4', 'preset1', 'preset12', 'preset10']

/** Prioritarios y Otros: con filtro y orden por fecha juntos, Graph pide que la fecha también esté en el filtro. */
const SINCE_EVER = 'receivedDateTime ge 1900-01-01T00:00:00Z'

type GRecipient = { emailAddress?: { name?: string; address?: string } }
type GMessage = {
  id: string; conversationId?: string; subject?: string; bodyPreview?: string
  from?: GRecipient; toRecipients?: GRecipient[]; ccRecipients?: GRecipient[]; bccRecipients?: GRecipient[]; replyTo?: GRecipient[]
  receivedDateTime?: string; isRead?: boolean; isDraft?: boolean; flag?: { flagStatus?: string }
  hasAttachments?: boolean; parentFolderId?: string; internetMessageId?: string; categories?: string[]
  body?: { contentType?: string; content?: string }; uniqueBody?: { contentType?: string; content?: string }
  singleValueExtendedProperties?: { id: string; value: string }[]
}
type GAttachment = { id: string; name?: string; contentType?: string; size?: number; isInline?: boolean; contentId?: string; '@odata.type'?: string }

const addr = (r: GRecipient | undefined): MailAddress | null => {
  const email = r?.emailAddress?.address?.toLowerCase()
  return email ? { name: r?.emailAddress?.name || email, email } : null
}
const addrs = (list: GRecipient[] | undefined) => (list ?? []).map(addr).filter((a): a is MailAddress => !!a)
const recipients = (list: MailAddress[]) => list.map(a => ({ emailAddress: { name: a.name || a.email, address: a.email } }))

const fileAttachments = (list: GAttachment[]): MailAttachment[] => list
  .filter(a => !a.isInline && (a['@odata.type'] ?? '#microsoft.graph.fileAttachment') === '#microsoft.graph.fileAttachment')
  .map(a => ({ id: a.id, name: a.name || 'archivo', mime: a.contentType || 'application/octet-stream', size: a.size ?? 0 }))

/** Carpetas de cada persona (bandeja, eliminados…) por su id, para saber dónde está un mensaje. */
const folderMemo = new Map<string, { at: number; ids: Record<'inbox' | 'trash' | 'spam' | 'drafts', string> }>()
const systemMemo = new Map<string, { at: number; ids: Set<string> }>()
const originals = new Map<string, { at: number; value: OriginalMessage }>()

export class OutlookClient implements MailClient {
  constructor(private account: MailAccountRow) {}

  private headers(extra?: Record<string, string>) {
    return { Prefer: 'IdType="ImmutableId"', ...extra }
  }
  private get<T>(path: string) {
    return providerJson<T>(this.account, path.startsWith('https://') ? path : `${BASE}${path}`, { headers: this.headers() })
  }
  private send_<T>(method: 'POST' | 'PATCH', path: string, body?: unknown) {
    return providerJson<T>(this.account, `${BASE}${path}`, {
      method, headers: this.headers({ 'Content-Type': 'application/json' }), body: JSON.stringify(body ?? {}),
    })
  }

  private toItem(m: GMessage): MailListItem {
    const from = addr(m.from)
    return {
      id: m.id,
      threadId: m.conversationId ?? m.id,
      from: from ? [from] : [{ name: this.account.name || this.account.email, email: this.account.email }],
      to: addrs(m.toRecipients),
      subject: m.subject ?? '',
      snippet: (m.bodyPreview ?? '').replace(/\s+/g, ' ').trim(),
      date: m.receivedDateTime ?? new Date().toISOString(),
      unread: m.isRead === false,
      starred: m.flag?.flagStatus === 'flagged',
      hasAttachments: !!m.hasAttachments,
      count: 1,
      draft: !!m.isDraft,
      draftId: m.isDraft ? m.id : null,
      labels: m.categories ?? [],
    }
  }

  private get tabsOn() { return this.account.tabs.split(',').includes('other') }

  async list(folder: MailFolder, { q, page, tab, label }: ListOptions): Promise<MailListPage> {
    let url: string
    if (page) {
      // La siguiente página la da Microsoft; solo se acepta si es de esta misma cuenta
      if (!page.startsWith(`${BASE}/`)) throw mailError('not_found', 404)
      url = page
    } else {
      const params = new URLSearchParams({ $top: String(PAGE_SIZE), $select: SELECT })
      if (q) {
        params.set('$search', `"${q.replace(/["\\]/g, ' ').slice(0, 300)}"`)
        url = `${BASE}/messages?${params}`
      } else if (folder === 'starred') {
        params.set('$filter', "flag/flagStatus eq 'flagged'")
        url = `${BASE}/messages?${params}`
      } else {
        params.set('$orderby', 'receivedDateTime desc')
        params.set('$count', 'true')
        if (folder === 'inbox' && tab && this.tabsOn) params.set('$filter', `${SINCE_EVER} and inferenceClassification eq '${tab === 'other' ? 'other' : 'focused'}'`)
        const where = folder === 'label' ? label && /^[A-Za-z0-9_=+/-]{1,400}$/.test(label) ? encodeURIComponent(label) : null : WELL_KNOWN[folder] ?? 'inbox'
        if (!where) throw mailError('not_found', 404)
        url = `${BASE}/mailFolders/${where}/messages?${params}`
      }
    }
    const res = await this.get<{ value?: GMessage[]; '@odata.nextLink'?: string; '@odata.count'?: number }>(url)
    const items = (res.value ?? []).map(m => this.toItem(m))
    if (folder === 'starred' || q) items.sort((a, b) => b.date.localeCompare(a.date))
    return { items, next: res['@odata.nextLink'] ?? null, total: res['@odata.count'] ?? null }
  }

  async items(ids: string[]): Promise<MailListItem[]> {
    const list = await mapLimit(ids, 4, id => this.get<GMessage>(`/messages/${encodeURIComponent(id)}?$select=${SELECT}`).catch(() => null))
    return list.filter((m): m is GMessage => !!m).map(m => this.toItem(m))
  }

  draftItems(draftIds: string[]): Promise<MailListItem[]> { return this.items(draftIds) }

  /** Sin leer en Prioritarios u Otros. */
  private async unreadIn(kind: 'focused' | 'other'): Promise<number> {
    const params = new URLSearchParams({ $filter: `inferenceClassification eq '${kind}' and isRead eq false`, $count: 'true', $top: '1', $select: 'id' })
    const r = await this.get<{ '@odata.count'?: number }>(`/mailFolders/inbox/messages?${params}`).catch(() => ({} as { '@odata.count'?: number }))
    return r['@odata.count'] ?? 0
  }

  async counts(): Promise<Omit<MailCounts, 'scheduled'>> {
    type F = { unreadItemCount?: number; totalItemCount?: number }
    const [inbox, drafts, spam] = await Promise.all(['inbox', 'drafts', 'junkemail']
      .map(f => this.get<F>(`/mailFolders/${f}?$select=unreadItemCount,totalItemCount`).catch(() => ({} as F))))
    const tabs = this.tabsOn ? { primary: await this.unreadIn('focused'), other: await this.unreadIn('other') } : {}
    return { inbox: inbox.unreadItemCount ?? 0, drafts: drafts.totalItemCount ?? 0, spam: spam.unreadItemCount ?? 0, tabs }
  }

  private async folders() {
    const uid = this.account.user_id
    const hit = folderMemo.get(uid)
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.ids
    const [inbox, trash, spam, drafts] = await Promise.all(['inbox', 'deleteditems', 'junkemail', 'drafts']
      .map(f => this.get<{ id: string }>(`/mailFolders/${f}?$select=id`).then(r => r.id).catch(() => '')))
    const ids = { inbox, trash, spam, drafts }
    if (folderMemo.size > 1000) folderMemo.clear()
    folderMemo.set(uid, { at: Date.now(), ids })
    return ids
  }

  private async attachmentsOf(messageId: string): Promise<GAttachment[]> {
    const r = await this.get<{ value?: GAttachment[] }>(`/messages/${encodeURIComponent(messageId)}/attachments?$select=id,name,contentType,size,isInline`)
    return r.value ?? []
  }

  private toMessage(m: GMessage, attachments: GAttachment[]): MailMessage {
    const item = this.toItem(m)
    return {
      id: m.id,
      from: item.from[0],
      to: addrs(m.toRecipients),
      cc: addrs(m.ccRecipients),
      replyTo: addrs(m.replyTo),
      subject: m.subject ?? '',
      date: item.date,
      snippet: item.snippet,
      unread: item.unread,
      starred: item.starred,
      draft: item.draft,
      attachments: fileAttachments(attachments),
    }
  }

  async thread(id: string): Promise<Omit<MailThread, 'contacts'>> {
    const [selected, folders] = await Promise.all([
      this.get<GMessage>(`/messages/${encodeURIComponent(id)}?$select=${SELECT}`),
      this.folders(),
    ])
    let list: GMessage[] = [selected]
    if (selected.conversationId) {
      const params = new URLSearchParams({ $filter: `conversationId eq '${selected.conversationId.replace(/'/g, "''")}'`, $select: SELECT, $top: '50' })
      const r = await this.get<{ value?: GMessage[] }>(`/messages?${params}`).catch(() => ({ value: [selected] }))
      // Como en Outlook: lo eliminado y el correo no deseado no aparecen en la conversación (salvo el que abriste)
      list = (r.value ?? [selected]).filter(m => m.id === selected.id || (m.parentFolderId !== folders.trash && m.parentFolderId !== folders.spam))
      if (!list.some(m => m.id === selected.id)) list.push(selected)
    }
    list.sort((a, b) => (a.receivedDateTime ?? '').localeCompare(b.receivedDateTime ?? ''))
    const messages = await mapLimit(list, 3, async m => this.toMessage(m, m.hasAttachments ? await this.attachmentsOf(m.id).catch(() => []) : []))
    return {
      id: selected.id,
      subject: selected.subject ?? '',
      messages,
      inInbox: selected.parentFolderId === folders.inbox,
      inSpam: selected.parentFolderId === folders.spam,
      inTrash: selected.parentFolderId === folders.trash,
      labels: selected.categories ?? [],
    }
  }

  async body(messageId: string, full: boolean): Promise<MessageBody> {
    const m = await this.get<GMessage>(`/messages/${encodeURIComponent(messageId)}?$select=body,uniqueBody,hasAttachments`)
    // En la conversación se muestra solo lo nuevo de cada mensaje (uniqueBody), como Outlook
    const unique = !full && m.uniqueBody?.content?.trim() ? m.uniqueBody : null
    const body = unique ?? m.body
    const isHtml = (body?.contentType ?? 'html').toLowerCase() === 'html'
    const inline: Record<string, string> = {}
    if (isHtml && /src\s*=\s*["']?cid:/i.test(body?.content ?? '')) {
      const list = await this.get<{ value?: GAttachment[] }>(`/messages/${encodeURIComponent(messageId)}/attachments?$select=id,isInline,microsoft.graph.fileAttachment/contentId`)
        .catch(() => this.get<{ value?: GAttachment[] }>(`/messages/${encodeURIComponent(messageId)}/attachments`))
        .catch(() => ({ value: [] as GAttachment[] }))
      for (const a of list.value ?? []) if (a.contentId) inline[a.contentId.replace(/^<|>$/g, '')] = a.id
    }
    return { html: isHtml ? body?.content ?? '' : null, text: isHtml ? null : body?.content ?? '', inline }
  }

  async attachment(messageId: string, attachmentId: string): Promise<Buffer> {
    const res = await providerFetch(this.account, `${BASE}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/$value`, {
      headers: this.headers(), timeoutMs: 45_000,
    })
    return Buffer.from(await res.arrayBuffer())
  }

  async act(ids: string[], action: MailAction): Promise<void> {
    const request = (id: string, i: number) => {
      const url = `/me/messages/${encodeURIComponent(id)}`
      const h = { 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }
      switch (action) {
        case 'read': case 'unread':
          return { id: String(i), method: 'PATCH', url, headers: h, body: { isRead: action === 'read' } }
        case 'star': case 'unstar':
          return { id: String(i), method: 'PATCH', url, headers: h, body: { flag: { flagStatus: action === 'star' ? 'flagged' : 'notFlagged' } } }
        default: {
          const destinationId = action === 'archive' ? 'archive' : action === 'trash' ? 'deleteditems' : action === 'spam' ? 'junkemail' : 'inbox'
          return { id: String(i), method: 'POST', url: `${url}/move`, headers: h, body: { destinationId } }
        }
      }
    }
    await this.batch(ids, request)
  }

  async original(messageId: string): Promise<OriginalMessage> {
    const key = `${this.account.user_id}:${messageId}`
    const hit = originals.get(key)
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.value
    const m = await this.get<GMessage>(`/messages/${encodeURIComponent(messageId)}?$select=${SELECT},body,internetMessageId`)
    const msg = this.toMessage(m, m.hasAttachments ? await this.attachmentsOf(m.id).catch(() => []) : [])
    const isHtml = (m.body?.contentType ?? 'html').toLowerCase() === 'html'
    const value: OriginalMessage = {
      id: m.id,
      threadId: m.conversationId ?? m.id,
      from: msg.from, to: msg.to, cc: msg.cc, replyTo: msg.replyTo,
      subject: msg.subject,
      date: msg.date,
      html: isHtml ? m.body?.content ?? '' : textToHtml(m.body?.content ?? ''),
      messageIdHeader: m.internetMessageId ?? null,
      references: null,
      attachments: msg.attachments,
    }
    if (originals.size > 500) originals.clear()
    originals.set(key, { at: Date.now(), value })
    return value
  }

  async draft(draftId: string): Promise<DraftContent> {
    const params = new URLSearchParams({
      $select: `${SELECT},body,bccRecipients`,
      $expand: `singleValueExtendedProperties($filter=id eq '${COMPOSE_PROP}')`,
    })
    const m = await this.get<GMessage>(`/messages/${encodeURIComponent(draftId)}?${params}`)
    let saved: { mode?: string; refId?: string | null; text?: string } = {}
    try { saved = JSON.parse(m.singleValueExtendedProperties?.[0]?.value ?? '{}') } catch { /* borrador hecho en Outlook */ }
    const mode = (['new', 'reply', 'replyAll', 'forward'].includes(saved.mode ?? '') ? saved.mode : 'new') as ComposeMode
    const attachments = m.hasAttachments ? fileAttachments(await this.attachmentsOf(m.id).catch(() => [])) : []
    return {
      draftId: m.id,
      mode,
      refId: saved.refId ?? null,
      to: addrs(m.toRecipients),
      cc: addrs(m.ccRecipients),
      bcc: addrs(m.bccRecipients),
      subject: m.subject ?? '',
      text: typeof saved.text === 'string' ? saved.text : htmlToText(m.body?.content ?? ''),
      attachments,
    }
  }

  async saveDraft(input: ComposeInput, out: OutgoingMessage): Promise<string> {
    const payload = {
      subject: input.subject,
      body: { contentType: 'HTML', content: out.html },
      toRecipients: recipients(input.to),
      ccRecipients: recipients(input.cc),
      bccRecipients: recipients(input.bcc),
      singleValueExtendedProperties: [{ id: COMPOSE_PROP, value: JSON.stringify({ mode: input.mode, refId: input.refId, text: input.text.slice(0, 50_000) }) }],
    }
    if (input.draftId) {
      try {
        await this.send_('PATCH', `/messages/${encodeURIComponent(input.draftId)}`, payload)
        return input.draftId
      } catch (error) {
        // Lo borraron desde Outlook: se crea otro
        if (!(error instanceof MailApiError && error.code === 'not_found')) throw error
      }
    }
    if (input.mode === 'new' || !input.refId) return (await this.send_<{ id: string }>('POST', '/messages', payload)).id
    // Respuesta o reenvío: Outlook lo deja en la misma conversación (y al reenviar copia los adjuntos)
    const action = input.mode === 'forward' ? 'createForward' : input.mode === 'replyAll' ? 'createReplyAll' : 'createReply'
    const created = await this.send_<{ id: string }>('POST', `/messages/${encodeURIComponent(input.refId)}/${action}`, {})
    await this.send_('PATCH', `/messages/${encodeURIComponent(created.id)}`, payload)
    return created.id
  }

  async deleteDraft(draftId: string): Promise<void> {
    await providerFetch(this.account, `${BASE}/messages/${encodeURIComponent(draftId)}`, { method: 'DELETE', headers: this.headers() }).catch(error => {
      if (!(error instanceof MailApiError && error.code === 'not_found')) throw error
    })
  }

  private async attach(draftId: string, f: MimeAttachment): Promise<void> {
    const path = `/messages/${encodeURIComponent(draftId)}/attachments`
    if (f.data.length <= SMALL_ATTACHMENT) {
      await this.send_('POST', path, { '@odata.type': '#microsoft.graph.fileAttachment', name: f.name, contentType: f.mime, contentBytes: f.data.toString('base64') })
      return
    }
    // Más de 3 MB: por partes, con una sesión de subida
    const session = await this.send_<{ uploadUrl?: string }>('POST', `${path}/createUploadSession`, {
      AttachmentItem: { attachmentType: 'file', name: f.name, size: f.data.length, contentType: f.mime },
    })
    if (!session.uploadUrl?.startsWith('https://')) throw mailError('provider', 502)
    for (let start = 0; start < f.data.length; start += CHUNK) {
      const end = Math.min(f.data.length, start + CHUNK)
      const res = await fetch(session.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream', 'Content-Range': `bytes ${start}-${end - 1}/${f.data.length}` },
        body: new Uint8Array(f.data.subarray(start, end)),
        signal: AbortSignal.timeout(45_000),
      })
      if (!res.ok) throw mailError(res.status === 413 ? 'too_large' : 'provider', res.status === 413 ? 413 : 502)
    }
  }

  async send(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<void> {
    const draftId = await this.prepareScheduled(input, out, files)
    await this.sendDraft(draftId)
  }

  async prepareScheduled(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<string> {
    const draftId = await this.saveDraft(input, out)
    for (const f of files) await this.attach(draftId, f)
    return draftId
  }

  async sendDraft(draftId: string): Promise<void> {
    await this.send_('POST', `/messages/${encodeURIComponent(draftId)}/send`)
  }

  // ─── Categorías y carpetas propias ─────────────────────────────────────────

  private get canSettings() { return hasSettingsScope('microsoft', this.account.scopes) }

  /** Ids de las carpetas del sistema (una sola petición en lote), para no listarlas como propias. */
  private async systemFolders(): Promise<Set<string>> {
    const uid = this.account.user_id
    const hit = systemMemo.get(uid)
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.ids
    const res = await providerJson<{ responses?: { id: string; status: number; body?: { id?: string } }[] }>(this.account, `${ROOT}/$batch`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: SYSTEM_FOLDERS.map((f, i) => ({ id: String(i), method: 'GET', url: `/me/mailFolders/${f}?$select=id`, headers: { Prefer: 'IdType="ImmutableId"' } })) }),
    })
    const ids = new Set((res.responses ?? []).flatMap(r => r.status < 300 && r.body?.id ? [r.body.id] : []))
    if (systemMemo.size > 1000) systemMemo.clear()
    systemMemo.set(uid, { at: Date.now(), ids })
    return ids
  }

  async labels(): Promise<MailLabel[]> {
    type Folder = { id: string; displayName?: string }
    const [system, top, inside, categories] = await Promise.all([
      this.systemFolders(),
      this.get<{ value?: Folder[] }>('/mailFolders?$top=100&$select=id,displayName').catch(() => ({ value: [] as Folder[] })),
      this.get<{ value?: Folder[] }>('/mailFolders/inbox/childFolders?$top=100&$select=id,displayName').catch(() => ({ value: [] as Folder[] })),
      this.canSettings
        ? this.get<{ value?: { displayName: string; color?: string }[] }>('/outlook/masterCategories').catch(() => ({ value: [] }))
        : Promise.resolve({ value: [] as { displayName: string; color?: string }[] }),
    ])
    const folders = [...(top.value ?? []), ...(inside.value ?? [])].filter(f => !system.has(f.id) && f.displayName)
      .map(f => ({ id: f.id, name: f.displayName!, color: null, kind: 'folder' as const }))
    const cats = (categories.value ?? []).map(c => ({ id: c.displayName, name: c.displayName, color: c.color ?? null, kind: 'category' as const }))
    const byName = (a: MailLabel, b: MailLabel) => a.name.localeCompare(b.name, 'es')
    return [...cats.sort(byName), ...folders.sort(byName)]
  }

  async createLabel(name: string, kind: MailLabel['kind']): Promise<MailLabel> {
    if (kind === 'folder') {
      const f = await this.send_<{ id: string; displayName: string }>('POST', '/mailFolders', { displayName: name })
      return { id: f.id, name: f.displayName, color: null, kind: 'folder' }
    }
    if (!this.canSettings) throw mailError('scope', 409)
    const existing = (await this.labels()).find(l => l.kind === 'category' && l.name.toLowerCase() === name.toLowerCase())
    if (existing) return existing
    let h = 0
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
    const c = await this.send_<{ displayName: string; color?: string }>('POST', '/outlook/masterCategories', { displayName: name, color: PRESETS[h % PRESETS.length] })
    return { id: c.displayName, name: c.displayName, color: c.color ?? null, kind: 'category' }
  }

  async applyLabels(ids: string[], add: string[], remove: string[]): Promise<void> {
    if (!add.length && !remove.length) return
    await mapLimit(ids, 4, async id => {
      const m = await this.get<GMessage>(`/messages/${encodeURIComponent(id)}?$select=categories`)
      const next = [...new Set([...(m.categories ?? []).filter(c => !remove.includes(c)), ...add])]
      await this.send_('PATCH', `/messages/${encodeURIComponent(id)}`, { categories: next })
    })
  }

  async moveTo(ids: string[], folderId: string): Promise<void> {
    if (!/^[A-Za-z0-9_=+/-]{1,400}$/.test(folderId)) throw mailError('not_found', 404)
    await this.batch(ids, (id, i) => ({
      id: String(i), method: 'POST', url: `/me/messages/${encodeURIComponent(id)}/move`,
      headers: { 'Content-Type': 'application/json', Prefer: 'IdType="ImmutableId"' }, body: { destinationId: folderId },
    }))
  }

  /** Varias peticiones juntas ($batch de Graph, de 20 en 20). */
  private async batch(ids: string[], request: (id: string, i: number) => Record<string, unknown>): Promise<void> {
    for (let start = 0; start < ids.length; start += 20) {
      const chunk = ids.slice(start, start + 20)
      const res = await providerJson<{ responses?: { id: string; status: number }[] }>(this.account, `${ROOT}/$batch`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: chunk.map(request) }),
      })
      const failed = (res.responses ?? []).filter(r => r.status >= 400 && r.status !== 404)
      if (failed.length) throw mailError(failed.some(r => r.status === 429) ? 'rate' : 'provider', failed.some(r => r.status === 429) ? 429 : 502)
    }
  }

  // ─── Respuesta automática (MailboxSettings.ReadWrite) ──────────────────────

  async autoReply(tz: string): Promise<AutoReply> {
    if (!this.canSettings) throw mailError('scope', 409)
    type Stamp = { dateTime?: string; timeZone?: string }
    const r = await this.get<{ status?: string; externalAudience?: string; scheduledStartDateTime?: Stamp; scheduledEndDateTime?: Stamp; externalReplyMessage?: string; internalReplyMessage?: string }>(
      '/mailboxSettings/automaticRepliesSetting')
    const day = (s?: Stamp) => {
      if (!s?.dateTime) return null
      const d = new Date(/Z|[+-]\d\d:?\d\d$/.test(s.dateTime) || (s.timeZone ?? 'UTC') !== 'UTC' ? s.dateTime : `${s.dateTime}Z`)
      return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
    }
    const scheduled = r.status === 'scheduled'
    return {
      enabled: r.status === 'alwaysEnabled' || scheduled,
      start: scheduled ? day(r.scheduledStartDateTime) : null,
      end: scheduled ? day(r.scheduledEndDateTime) : null,
      subject: '',
      message: htmlToText(r.externalReplyMessage || r.internalReplyMessage || ''),
      contactsOnly: r.externalAudience === 'contactsOnly',
    }
  }

  async setAutoReply(r: AutoReply, timeZone: string): Promise<void> {
    if (!this.canSettings) throw mailError('scope', 409)
    const html = textToHtml(r.message)
    const dated = r.enabled && !!r.start && !!r.end && DAY_RE.test(r.start) && DAY_RE.test(r.end)
    const utc = (d: Date) => ({ dateTime: d.toISOString().slice(0, 19), timeZone: 'UTC' })
    await this.send_('PATCH', '/mailboxSettings', {
      automaticRepliesSetting: {
        status: !r.enabled ? 'disabled' : dated ? 'scheduled' : 'alwaysEnabled',
        externalAudience: r.contactsOnly ? 'contactsOnly' : 'all',
        internalReplyMessage: html,
        externalReplyMessage: html,
        ...(dated ? { scheduledStartDateTime: utc(zonedDayBoundary(r.start!, timeZone)), scheduledEndDateTime: utc(zonedDayBoundary(r.end!, timeZone, true)) } : {}),
      },
    })
  }

  // ─── Correo nuevo (avisos) ─────────────────────────────────────────────────

  async newMail(cursor: string | null): Promise<NewMail> {
    const since = cursor && !Number.isNaN(Date.parse(cursor)) ? new Date(cursor) : null
    if (!since) return { cursor: new Date().toISOString(), items: [] }
    // Microsoft filtra con fracciones de segundo pero devuelve la hora sin ellas: «después de las
    // 14:30:15» incluye otra vez al de las 14:30:15.48. Se busca desde el segundo siguiente
    const from = new Date((Math.floor(since.getTime() / 1000) + 1) * 1000)
    const focused = this.tabsOn ? " and inferenceClassification eq 'focused'" : ''
    const params = new URLSearchParams({
      $filter: `receivedDateTime ge ${from.toISOString()} and isRead eq false${focused}`,
      $orderby: 'receivedDateTime desc', $top: '5', $select: 'id,from,subject,receivedDateTime',
    })
    const r = await this.get<{ value?: GMessage[] }>(`/mailFolders/inbox/messages?${params}`)
    const list = r.value ?? []
    const newest = list.reduce((max, m) => (m.receivedDateTime ?? '') > max ? m.receivedDateTime ?? max : max, since.toISOString())
    return {
      cursor: newest,
      items: list.slice(0, 3).reverse().map(m => ({ id: m.id, from: addr(m.from) ?? { name: '', email: '' }, subject: m.subject ?? '' })),
    }
  }

  // ─── Ficha del contacto ────────────────────────────────────────────────────

  async withPerson(email: string, page: string | null): Promise<MailListPage> {
    return this.list('all', { q: `participants:${email}`, page })
  }
}
