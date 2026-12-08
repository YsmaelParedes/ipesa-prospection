/**
 * Lo que sabe hacer cada proveedor (Gmail y Outlook implementan lo mismo) y
 * cómo se arma un correo saliente: el texto de la persona más la cita del
 * correo al que responde o que reenvía (solo servidor).
 */
import type { AutoReply, ComposeInput, ComposeMode, MailAction, MailAddress, MailAttachment, MailCounts, MailFolder, MailLabel, MailListItem, MailListPage, MailTab, MailThread } from './types'
import { forwardQuote, replyQuote, textToHtml, type MimeAttachment } from './mime'

/** El correo al que se responde o que se reenvía. */
export type OriginalMessage = {
  id: string
  threadId: string
  from: MailAddress
  to: MailAddress[]
  cc: MailAddress[]
  replyTo: MailAddress[]
  subject: string
  date: string
  html: string
  /** Encabezados Message-ID y References: para que la respuesta quede en la misma conversación. */
  messageIdHeader: string | null
  references: string | null
  attachments: MailAttachment[]
}

/** Un borrador guardado, para seguir escribiéndolo. */
export type DraftContent = {
  draftId: string
  mode: ComposeMode
  refId: string | null
  to: MailAddress[]
  cc: MailAddress[]
  bcc: MailAddress[]
  subject: string
  text: string
  /** Adjuntos que ya tiene el borrador (los de un reenvío en Outlook). */
  attachments: MailAttachment[]
}

/** El correo listo para guardarse o enviarse. */
export type OutgoingMessage = {
  original: OriginalMessage | null
  /** Texto de la persona + la cita, en HTML y sin formato. */
  html: string
  plain: string
}

export type MessageBody = { html: string | null; text: string | null; inline: Record<string, string> }

export type ListOptions = {
  q?: string | null
  page?: string | null
  /** Pestaña de Recibidos (sin ella, toda la bandeja). */
  tab?: MailTab | null
  /** Etiqueta de Gmail o carpeta propia de Outlook (con folder = 'label'). */
  label?: string | null
}

/** Correo nuevo en Recibidos desde la última revisión (para el aviso push). */
export type NewMail = { cursor: string; items: { id: string; from: MailAddress; subject: string }[] }

export interface MailClient {
  list(folder: MailFolder, opts: ListOptions): Promise<MailListPage>
  /** Renglones sueltos por id (los pospuestos). */
  items(ids: string[]): Promise<MailListItem[]>
  /** Renglones de borradores por id (los programados). */
  draftItems(draftIds: string[]): Promise<MailListItem[]>
  counts(): Promise<Omit<MailCounts, 'scheduled'>>
  thread(id: string): Promise<Omit<MailThread, 'contacts'>>
  /** Cuerpo de un mensaje y sus imágenes incrustadas (cid → id del adjunto). `full`: con el texto citado. */
  body(messageId: string, full: boolean): Promise<MessageBody>
  attachment(messageId: string, attachmentId: string): Promise<Buffer>
  act(ids: string[], action: MailAction): Promise<void>
  original(messageId: string): Promise<OriginalMessage>
  draft(draftId: string): Promise<DraftContent>
  saveDraft(input: ComposeInput, out: OutgoingMessage): Promise<string>
  deleteDraft(draftId: string): Promise<void>
  send(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<void>
  /** Deja el correo completo (con adjuntos) como borrador, listo para enviarse a su hora. */
  prepareScheduled(input: ComposeInput, out: OutgoingMessage, files: MimeAttachment[]): Promise<string>
  sendDraft(draftId: string): Promise<void>
  labels(): Promise<MailLabel[]>
  createLabel(name: string, kind: MailLabel['kind']): Promise<MailLabel>
  /** Poner y quitar etiquetas (Gmail) o categorías (Outlook). */
  applyLabels(ids: string[], add: string[], remove: string[]): Promise<void>
  /** «Mover a»: a una etiqueta (sale de Recibidos) o a una carpeta propia de Outlook. */
  moveTo(ids: string[], labelId: string): Promise<void>
  autoReply(timeZone: string): Promise<AutoReply>
  setAutoReply(reply: AutoReply, timeZone: string): Promise<void>
  newMail(cursor: string | null): Promise<NewMail>
  /** Búsqueda de todo lo que se cruzó con un correo (para la ficha del contacto). */
  withPerson(email: string, page: string | null): Promise<MailListPage>
}

/** Arma el HTML y el texto: lo que escribió la persona y, si responde o reenvía, la cita. */
export async function buildOutgoing(client: MailClient, input: ComposeInput, timeZone: string): Promise<OutgoingMessage> {
  const original = input.mode !== 'new' && input.refId ? await client.original(input.refId) : null
  const own = { html: textToHtml(input.text), text: input.text }
  if (!original) return { original: null, html: own.html, plain: own.text }
  const quote = input.mode === 'forward' ? forwardQuote(original, timeZone) : replyQuote(original, timeZone)
  return { original, html: own.html + quote.html, plain: `${own.text}\n\n${quote.text}` }
}
