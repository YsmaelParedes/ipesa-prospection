/**
 * Lo que Matices entiende de un correo, igual para Gmail y Outlook. Los dos
 * adaptadores del servidor (lib/mail/gmail.ts y lib/mail/outlook.ts) traducen
 * a esto, y las dos pantallas (como Gmail y como Outlook) lo dibujan.
 */
import type { MailProvider } from '../mailAccess'

export type { MailProvider }

/**
 * Carpetas. Gmail: Recibidos, Destacados, Enviados, Borradores, Todos, Spam y
 * Papelera. Outlook: Bandeja de entrada, Marcados, Elementos enviados,
 * Borradores, Archivo, Correo no deseado y Elementos eliminados.
 */
export type MailFolder = 'inbox' | 'starred' | 'snoozed' | 'sent' | 'scheduled' | 'drafts' | 'all' | 'archive' | 'spam' | 'trash' | 'label'

/** Carpetas en el orden de cada proveedor (las etiquetas y carpetas propias van aparte). */
export const FOLDERS: Record<MailProvider, MailFolder[]> = {
  google: ['inbox', 'starred', 'snoozed', 'sent', 'scheduled', 'drafts', 'all', 'spam', 'trash'],
  microsoft: ['inbox', 'drafts', 'sent', 'scheduled', 'snoozed', 'spam', 'trash', 'archive', 'starred'],
}

export const FOLDER_LABEL: Record<MailProvider, Partial<Record<MailFolder, string>>> = {
  google: { inbox: 'Recibidos', starred: 'Destacados', snoozed: 'Pospuestos', sent: 'Enviados', scheduled: 'Programados', drafts: 'Borradores', all: 'Todos', spam: 'Spam', trash: 'Papelera' },
  microsoft: { inbox: 'Bandeja de entrada', starred: 'Marcados', snoozed: 'Pospuesto', sent: 'Elementos enviados', scheduled: 'Programado', drafts: 'Borradores', archive: 'Archivo', spam: 'Correo no deseado', trash: 'Elementos eliminados' },
}

export const isMailFolder = (v: unknown): v is MailFolder =>
  typeof v === 'string' && ['inbox', 'starred', 'snoozed', 'sent', 'scheduled', 'drafts', 'all', 'archive', 'spam', 'trash', 'label'].includes(v)

/**
 * Pestañas de Recibidos. Gmail: Principal, Promociones, Social y
 * Notificaciones. Outlook: Prioritarios y Otros. «primary» es la principal de
 * los dos y siempre está.
 */
export type MailTab = 'primary' | 'promotions' | 'social' | 'updates' | 'other'
export const TABS: Record<MailProvider, MailTab[]> = {
  google: ['primary', 'promotions', 'social', 'updates'],
  microsoft: ['primary', 'other'],
}
export const TAB_LABEL: Record<MailProvider, Partial<Record<MailTab, string>>> = {
  google: { primary: 'Principal', promotions: 'Promociones', social: 'Social', updates: 'Notificaciones' },
  microsoft: { primary: 'Prioritarios', other: 'Otros' },
}
export const isMailTab = (v: unknown): v is MailTab => typeof v === 'string' && ['primary', 'promotions', 'social', 'updates', 'other'].includes(v)

/**
 * Etiqueta de Gmail, categoría de Outlook o carpeta propia de Outlook.
 * Gmail: id = Label_…; categoría de Outlook: id = su nombre (así la guardan
 * los mensajes); carpeta de Outlook: id de la carpeta.
 */
export type MailLabel = { id: string; name: string; color: string | null; kind: 'label' | 'category' | 'folder' }

/** Colores de las etiquetas, de la paleta de Matices (fondo, texto; también en modo oscuro). */
export const LABEL_COLORS = [
  ['var(--brand-soft)', 'var(--brand-strong)'], ['var(--c-magenta-soft)', 'var(--c-magenta-ink)'], ['var(--c-yellow-soft)', 'var(--c-yellow-ink)'],
  ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], ['var(--c-green-soft)', 'var(--c-green-ink)'], ['var(--warning-soft)', 'var(--warning)'],
  ['var(--paper-2)', 'var(--ink-2)'], ['var(--c-blue-soft)', 'var(--c-blue-ink)'],
] as const

export type MailAddress = { name: string; email: string }

/** Un renglón de la lista: en Gmail es una conversación, en Outlook un mensaje. */
export type MailListItem = {
  /** Gmail: id de la conversación. Outlook: id del mensaje. */
  id: string
  /** Gmail: id de la conversación. Outlook: id de la conversación (conversationId). */
  threadId: string
  /** Quienes escribieron (en Gmail, todos los de la conversación). */
  from: MailAddress[]
  to: MailAddress[]
  subject: string
  snippet: string
  date: string
  unread: boolean
  /** Gmail: estrella. Outlook: marca. */
  starred: boolean
  hasAttachments: boolean
  /** Mensajes en la conversación (sin borradores). */
  count: number
  /** Tiene un borrador sin enviar. */
  draft: boolean
  /** Id del borrador para seguir escribiéndolo (solo en Borradores). */
  draftId?: string | null
  /** Etiquetas de Gmail (ids) o categorías de Outlook (nombres). */
  labels: string[]
  /** Programados: cuándo sale. Pospuestos: cuándo vuelve a Recibidos. */
  at?: string | null
  /** Programados: no se pudo enviar. */
  failed?: boolean
}

export type MailListPage = {
  items: MailListItem[]
  next: string | null
  total: number | null
  /** Correo (en minúsculas) → contacto de la tienda: la etiqueta «Contacto» de la lista. */
  contacts?: Record<string, MailContactMatch>
}

export type MailAttachment = {
  id: string
  name: string
  mime: string
  size: number
}

export type MailMessage = {
  id: string
  from: MailAddress
  to: MailAddress[]
  cc: MailAddress[]
  replyTo: MailAddress[]
  subject: string
  date: string
  snippet: string
  unread: boolean
  starred: boolean
  draft: boolean
  attachments: MailAttachment[]
}

/** Persona de Contactos que escribió en la conversación. */
export type MailContactMatch = { id: string; name: string; email: string }

export type MailThread = {
  id: string
  subject: string
  messages: MailMessage[]
  /** Correo (en minúsculas) → contacto de la tienda con ese correo. */
  contacts: Record<string, MailContactMatch>
  /** Gmail: está en Recibidos / Spam / Papelera. Outlook: en qué carpeta está el mensaje. */
  inInbox: boolean
  inSpam: boolean
  inTrash: boolean
  /** Etiquetas de Gmail (ids) o categorías de Outlook (nombres) de la conversación. */
  labels: string[]
  /** Está pospuesto hasta esta hora. */
  snoozedUntil?: string | null
}

/** Sin leer por carpeta y pestaña (y programados). */
export type MailCounts = { inbox: number; drafts: number; spam: number; scheduled: number; tabs: Partial<Record<MailTab, number>> }

/** Lo que se puede hacer con uno o varios renglones. */
export type MailAction = 'read' | 'unread' | 'star' | 'unstar' | 'archive' | 'inbox' | 'trash' | 'untrash' | 'spam' | 'notspam'

export const MAIL_ACTIONS: MailAction[] = ['read', 'unread', 'star', 'unstar', 'archive', 'inbox', 'trash', 'untrash', 'spam', 'notspam']

export type ComposeMode = 'new' | 'reply' | 'replyAll' | 'forward'

/** Adjunto que el navegador subió al almacenamiento temporal (lib/mail/files.ts). */
export type UploadedAttachment = { path: string; name: string; mime: string; size: number }

/** Lo que se guarda como borrador o se envía. */
export type ComposeInput = {
  mode: ComposeMode
  /** Mensaje al que se responde o que se reenvía. */
  refId: string | null
  /** Borrador ya guardado en Gmail u Outlook (se actualiza o se envía). */
  draftId: string | null
  to: MailAddress[]
  cc: MailAddress[]
  bcc: MailAddress[]
  subject: string
  text: string
  attachments: UploadedAttachment[]
}

/** Cuenta conectada, como la ve el navegador. */
export type MailAccountInfo = {
  provider: MailProvider
  email: string
  name: string
  signature: string
  undoSeconds: number
  /** Pestañas de Recibidos que se ven (además de la principal). */
  tabs: MailTab[]
  shortcuts: boolean
  notify: boolean
  /** Dio el permiso para respuestas automáticas (y en Outlook, para las categorías). */
  canSettings: boolean
}

/** Respuesta automática (vacaciones). Fechas en AAAA-MM-DD; sin fechas, hasta que se apague. */
export type AutoReply = {
  enabled: boolean
  start: string | null
  end: string | null
  subject: string
  message: string
  /** Solo a mis contactos de Google / de Outlook (no a todos). */
  contactsOnly: boolean
}

export const UNDO_SECONDS = [5, 10, 20, 30] as const

/** Gmail deja mandar hasta 25 MB de adjuntos; Outlook, alrededor de 20 MB. */
export const MAX_ATTACHMENTS_BYTES: Record<MailProvider, number> = { google: 24 * 1024 * 1024, microsoft: 20 * 1024 * 1024 }

export const MAX_RECIPIENTS = 100
