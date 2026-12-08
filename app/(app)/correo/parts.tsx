'use client'

/**
 * Piezas que comparten la vista como Gmail y la vista como Outlook: el cuerpo
 * de un mensaje (en un recuadro aislado), los adjuntos, la franja «está en tus
 * Contactos», Agenda y Cotizar, los menús de etiquetas, mover y posponer, y la
 * búsqueda (con la avanzada).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  CalendarPlus, Check, ChevronDown, Clock, Contact, FileText, FolderInput, Image as ImageIcon, Minus, Paperclip, Plus, Search, SlidersHorizontal, Tag, X,
} from 'lucide-react'
import { PopMenu } from '@/components/mail/PopMenu'
import { LaterOptions } from '@/components/mail/LaterMenu'
import menu from '@/components/mail/menu.module.css'
import { newQuoteHref } from '@/components/ClientQuotes'
import { openQuickCreate } from '@/lib/crmEvents'
import { createLabel, fileSize, initials, labelTone, prefixSubject, replyRecipients, snoozeOptions, toneOf } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import { buildSearch, parseSearch, EMPTY_SEARCH, type SearchFields } from '@/lib/mail/search'
import type { MailAccountInfo, MailAddress, MailAttachment, MailContactMatch, MailLabel, MailMessage, MailProvider, MailThread } from '@/lib/mail/types'
import type { Mailbox } from './useMailbox'
import s from './correo.module.css'

const enc = encodeURIComponent

// ─── Personas y etiquetas ────────────────────────────────────────────────────

export function Avatar({ who, small }: { who: MailAddress; small?: boolean }) {
  const [bg, fg] = toneOf(who.email || who.name)
  return (
    <span className={`${s.avatar} ${small ? s.avatarSm : ''}`} style={{ background: bg, color: fg }} aria-hidden="true">
      {initials(who.name || who.email)}
    </span>
  )
}

export function LabelChip({ name, big, onRemove }: { name: string; big?: boolean; onRemove?: () => void }) {
  const [bg, fg] = labelTone(name)
  return (
    <span className={`${s.chip} ${big ? s.chipBig : ''}`} style={{ background: bg, color: fg }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
      {onRemove && (
        <button type="button" className={s.chipX} aria-label={`Quitar «${name}»`} onClick={e => { e.stopPropagation(); onRemove() }}>
          <X size={12} />
        </button>
      )}
    </span>
  )
}

export const ContactChip = () => <span className={`${s.chip} ${s.chipContact}`}><Contact size={11} aria-hidden="true" />Contacto</span>

/** Nombre de una etiqueta por su id (Gmail: Label_…; Outlook: la categoría es su nombre). */
export function labelName(labels: MailLabel[], id: string): string | null {
  return labels.find(l => l.id === id)?.name ?? null
}

// ─── Cuerpo del mensaje ──────────────────────────────────────────────────────

/**
 * El cuerpo de un mensaje en un recuadro aislado (/api/email/frame): ahí nunca
 * corre código. Crece a la altura de su contenido; si trae texto citado, se
 * esconde y aparece «···» para verlo (como Gmail).
 */
export function MessageFrame({ id }: { id: string }) {
  const [full, setFull] = useState(false)
  const [height, setHeight] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [quoted, setQuoted] = useState(false)
  const ref = useRef<HTMLIFrameElement>(null)
  const src = `/api/email/frame/${enc(id)}${full ? '?full=1' : ''}`

  useEffect(() => {
    if (!loaded) return
    const doc = ref.current?.contentDocument
    if (!doc?.documentElement) return
    const measure = () => setHeight(Math.max(40, doc.documentElement.scrollHeight))
    measure()
    if (!full) setQuoted(!!doc.querySelector('.gmail_quote:has(> blockquote), blockquote[type="cite"]'))
    // Las fotos llegan después: se vuelve a medir
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (doc.body) ro?.observe(doc.body)
    const timers = [300, 1200, 3000].map(ms => setTimeout(measure, ms))
    return () => { ro?.disconnect(); timers.forEach(clearTimeout) }
  }, [loaded, full])

  return (
    <>
      {!loaded && (
        <div className={s.frameSk} aria-hidden="true">
          <span className="sk sk-text" style={{ width: '82%' }} />
          <span className="sk sk-text" style={{ width: '64%' }} />
          <span className="sk sk-text" style={{ width: '71%' }} />
        </div>
      )}
      <iframe
        ref={ref}
        key={src}
        src={src}
        title="Contenido del correo"
        className={s.frame}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        style={{ height: loaded ? height : 0, visibility: loaded ? 'visible' : 'hidden' }}
        onLoad={() => setLoaded(true)}
      />
      {quoted && !full && (
        <button type="button" className={s.quoteToggle} title="Mostrar texto citado" aria-label="Mostrar texto citado"
          onClick={() => { setLoaded(false); setFull(true) }}>···</button>
      )}
    </>
  )
}

const PREVIEW = /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/i
const attHref = (messageId: string, a: MailAttachment) =>
  `/api/email/attachments/${enc(messageId)}/${enc(a.id)}?name=${enc(a.name)}${PREVIEW.test(a.mime) ? '&inline=1' : ''}`

/** Adjuntos de un mensaje: tarjetas (Gmail) o renglones con ícono (Outlook). */
export function Attachments({ messageId, list, outlook }: { messageId: string; list: MailAttachment[]; outlook?: boolean }) {
  if (!list.length) return null
  const icon = (a: MailAttachment, size: number) => a.mime.startsWith('image/') ? <ImageIcon size={size} aria-hidden="true" /> : <FileText size={size} aria-hidden="true" />
  if (outlook) {
    return (
      <div className={s.attGrid}>
        {list.map(a => (
          <a key={a.id} className={s.oatt} href={attHref(messageId, a)} target="_blank" rel="noopener noreferrer" title={`Abrir ${a.name}`}>
            <span className={s.oattIcon}>{icon(a, 17)}</span>
            <span className={s.oattText}><strong>{a.name}</strong><span>{fileSize(a.size)}</span></span>
          </a>
        ))}
      </div>
    )
  }
  return (
    <div className={s.attSection}>
      <div className={s.attTitle}>{list.length === 1 ? 'Un archivo adjunto' : `${list.length} archivos adjuntos`}</div>
      <div className={s.attGrid}>
        {list.map(a => (
          <a key={a.id} className={s.attCard} href={attHref(messageId, a)} target="_blank" rel="noopener noreferrer" title={`Abrir ${a.name}`}>
            <span className={s.attThumb}>{icon(a, 26)}</span>
            <span className={s.attName}>{icon(a, 14)}<span>{a.name}</span><small>{fileSize(a.size)}</small></span>
          </a>
        ))}
      </div>
    </div>
  )
}

/** Chips de adjuntos en el renglón de la lista (Gmail). */
export function AttachmentChips({ names }: { names: string[] }) {
  if (!names.length) return null
  return (
    <div className={s.atts}>
      {names.slice(0, 3).map(n => <span key={n} className={s.attChip}><Paperclip size={13} aria-hidden="true" /><span>{n}</span></span>)}
    </div>
  )
}

// ─── Matices: Contactos, Agenda y Cotizar ────────────────────────────────────

/** La persona de Contactos con quien es la conversación (la primera que no soy yo). */
export function threadContact(thread: MailThread, me: string): MailContactMatch | null {
  for (const m of thread.messages) {
    for (const a of [m.from, ...m.to, ...m.cc]) {
      if (a.email !== me && thread.contacts[a.email]) return thread.contacts[a.email]
    }
  }
  return null
}

/** Quién escribió primero (sin contarme): para Agenda cuando no está en Contactos. */
export function threadPerson(thread: MailThread, me: string): MailAddress | null {
  for (const m of thread.messages) {
    if (m.from.email !== me) return m.from
    const other = m.to.find(a => a.email !== me)
    if (other) return other
  }
  return null
}

export function ContactBanner({ contact }: { contact: MailContactMatch | null }) {
  if (!contact) return null
  return (
    <div className={s.banner}>
      <Contact size={16} aria-hidden="true" />
      <span><b>{contact.name}</b> está en tus Contactos</span>
      <Link href={`/contactos?id=${enc(contact.id)}`}>Abrir ficha</Link>
    </div>
  )
}

/** Agenda: un recordatorio para dar seguimiento a este correo. */
export function remindFromMail(thread: MailThread, me: string) {
  const contact = threadContact(thread, me)
  const person = threadPerson(thread, me)
  openQuickCreate({
    kind: 'reminder',
    defaults: {
      contact_id: contact?.id ?? null,
      lead_name: contact?.name ?? person?.name ?? person?.email ?? '',
      nota: `Correo: ${thread.subject || '(sin asunto)'}`.slice(0, 500),
      type: 'email',
    },
  })
}

/** Botones de Matices en la conversación: Agenda y, si está en Contactos, Cotizar. */
export function CrmButtons({ thread, me, render }: {
  thread: MailThread
  me: string
  render: (b: { label: string; icon: ReactNode; onClick?: () => void; href?: string }) => ReactNode
}) {
  const contact = threadContact(thread, me)
  return (
    <>
      {render({ label: 'Agenda', icon: <CalendarPlus size={17} aria-hidden="true" />, onClick: () => remindFromMail(thread, me) })}
      {contact && render({ label: 'Cotizar', icon: <FileText size={17} aria-hidden="true" />, href: newQuoteHref(contact.id) })}
    </>
  )
}

// ─── Menús ───────────────────────────────────────────────────────────────────

type Check = 'all' | 'some' | 'none'

/**
 * Etiquetar (Gmail) o Categorizar (Outlook): casillas con las etiquetas de lo
 * seleccionado (llena, a medias o vacía), buscar y crear una nueva.
 */
export function LabelMenu({ open, onClose, button, labels, current, onApply, onCreated, kind, title, up, right }: {
  open: boolean
  onClose: () => void
  button: ReactNode
  labels: MailLabel[]
  /** Etiquetas de cada renglón seleccionado. */
  current: string[][]
  onApply: (add: string[], remove: string[]) => void
  onCreated: () => void
  kind: 'label' | 'category'
  title: string
  up?: boolean
  right?: boolean
}) {
  const [filter, setFilter] = useState('')
  const [picked, setPicked] = useState<Map<string, Check>>(new Map())
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const options = labels.filter(l => l.kind === kind)
  const initial = useMemo(() => {
    const m = new Map<string, Check>()
    for (const l of options) {
      const n = current.filter(c => c.includes(l.id)).length
      m.set(l.id, n === 0 ? 'none' : n === current.length ? 'all' : 'some')
    }
    return m
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, labels, current])
  useEffect(() => { if (open) { setPicked(new Map(initial)); setFilter(''); setError('') } }, [open, initial])

  const shown = options.filter(l => l.name.toLowerCase().includes(filter.trim().toLowerCase()))
  const changed = options.filter(l => picked.get(l.id) !== initial.get(l.id))
  const exact = options.some(l => l.name.toLowerCase() === filter.trim().toLowerCase())

  const apply = () => {
    const add = changed.filter(l => picked.get(l.id) === 'all').map(l => l.id)
    const remove = changed.filter(l => picked.get(l.id) === 'none').map(l => l.id)
    onClose()
    onApply(add, remove)
  }
  const create = async () => {
    const name = filter.trim()
    if (!name) return
    setCreating(true); setError('')
    try {
      const { label } = await createLabel(name, kind)
      onCreated()
      onClose()
      onApply([label.id], [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear')
    } finally { setCreating(false) }
  }

  return (
    <PopMenu open={open} onClose={onClose} label={title} button={button} up={up} right={right} width={280}>
      <div className={menu.title}>{title}</div>
      <label className={menu.search}>
        <Search size={15} aria-hidden="true" />
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Buscar" aria-label="Buscar" maxLength={100} autoFocus
          onKeyDown={e => { if (e.key === 'Enter' && !exact && filter.trim()) void create() }} />
      </label>
      <div className={menu.list}>
        {shown.map(l => {
          const v = picked.get(l.id) ?? 'none'
          return (
            <button key={l.id} type="button" role="menuitemcheckbox" aria-checked={v === 'all' ? true : v === 'some' ? 'mixed' : false} className={menu.item}
              onClick={() => setPicked(p => new Map(p).set(l.id, v === 'all' ? 'none' : 'all'))}>
              <span className={`${menu.check} ${v !== 'none' ? menu.checkOn : ''}`} aria-hidden="true">
                {v === 'all' ? <Check size={12} strokeWidth={3} /> : v === 'some' ? <Minus size={12} strokeWidth={3} /> : null}
              </span>
              {kind === 'category' && <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: labelTone(l.name)[1], flexShrink: 0 }} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
            </button>
          )
        })}
        {!shown.length && !filter.trim() && <div className={menu.empty}>{kind === 'label' ? 'Todavía no tienes etiquetas.' : 'Todavía no tienes categorías.'}</div>}
      </div>
      {error && <div className={menu.empty} role="alert" style={{ color: 'var(--danger-ink)' }}>{error}</div>}
      <div className={menu.sep} />
      {changed.length > 0 ? (
        <button type="button" role="menuitem" className={`${menu.item} ${menu.apply}`} onClick={apply}>Aplicar</button>
      ) : (
        <button type="button" role="menuitem" className={menu.item} disabled={creating || exact || !filter.trim()} onClick={() => void create()}
          style={exact || !filter.trim() ? { opacity: 0.55, cursor: 'default' } : undefined}>
          <Plus size={16} aria-hidden="true" />
          {filter.trim() && !exact ? `Crear «${filter.trim().slice(0, 40)}»` : kind === 'label' ? 'Escribe el nombre de una etiqueta nueva' : 'Escribe el nombre de una categoría nueva'}
        </button>
      )}
    </PopMenu>
  )
}

/** Mover a: etiquetas de Gmail (y sale de Recibidos) o carpetas de Outlook. */
export function MoveMenu({ open, onClose, button, labels, kind, onMove, right }: {
  open: boolean
  onClose: () => void
  button: ReactNode
  labels: MailLabel[]
  kind: 'label' | 'folder'
  onMove: (to: MailLabel) => void
  right?: boolean
}) {
  const [filter, setFilter] = useState('')
  useEffect(() => { if (open) setFilter('') }, [open])
  const options = labels.filter(l => l.kind === kind && l.name.toLowerCase().includes(filter.trim().toLowerCase()))
  return (
    <PopMenu open={open} onClose={onClose} label="Mover a" button={button} right={right} width={280}>
      <div className={menu.title}>Mover a</div>
      <label className={menu.search}>
        <Search size={15} aria-hidden="true" />
        <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Buscar" aria-label="Buscar" maxLength={100} autoFocus />
      </label>
      <div className={menu.list}>
        {options.map(l => (
          <button key={l.id} type="button" role="menuitem" className={menu.item} onClick={() => { onClose(); onMove(l) }}>
            {kind === 'label' ? <Tag size={16} aria-hidden="true" /> : <FolderInput size={16} aria-hidden="true" />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
          </button>
        ))}
        {!options.length && (
          <div className={menu.empty}>{filter.trim() ? 'Sin resultados.' : kind === 'label' ? 'Crea una etiqueta para mover aquí.' : 'Crea una carpeta para mover aquí.'}</div>
        )}
      </div>
    </PopMenu>
  )
}

/** Posponer hasta…: botón con su menú. */
export function SnoozeMenu({ open, onClose, button, onPick, right, up }: {
  open: boolean
  onClose: () => void
  button: ReactNode
  onPick: (at: Date) => void
  right?: boolean
  up?: boolean
}) {
  const options = useMemo(() => open ? snoozeOptions() : [], [open])
  return (
    <PopMenu open={open} onClose={onClose} label="Posponer hasta" button={button} right={right} up={up} width={280}>
      <LaterOptions title="Posponer hasta…" options={options} onPick={at => { onClose(); onPick(at) }} />
    </PopMenu>
  )
}

export const SnoozeIcon = Clock

// ─── Búsqueda ────────────────────────────────────────────────────────────────

/**
 * La barra de búsqueda con su búsqueda avanzada (el botón de la derecha):
 * De, Para, Asunto, Contiene, No contiene, fechas, con adjuntos y «Solo de mis
 * Contactos» (lo de Matices).
 */
export function SearchBar({ box, outlook }: { box: Mailbox; outlook?: boolean }) {
  const provider: MailProvider = box.account.provider
  const [text, setText] = useState(box.q)
  const [adv, setAdv] = useState(false)
  const [fields, setFields] = useState<SearchFields>(EMPTY_SEARCH)
  const [onlyContacts, setOnlyContacts] = useState(box.onlyContacts)
  const wrap = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { setText(box.q) }, [box.q])

  useEffect(() => {
    if (!adv) return
    const down = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setAdv(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setAdv(false) }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [adv])

  // «/» lleva a la búsqueda (atajo de Gmail)
  useEffect(() => {
    const h = () => input.current?.focus()
    window.addEventListener('mail:focus-search', h)
    return () => window.removeEventListener('mail:focus-search', h)
  }, [])

  const openAdv = () => { setFields(parseSearch(text)); setOnlyContacts(box.onlyContacts); setAdv(v => !v) }
  const run = () => { setAdv(false); box.search(buildSearch(fields, provider), { onlyContacts }) }
  const set = (k: keyof SearchFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  return (
    <div className={s.searchWrap} ref={wrap}>
      <form role="search" className={`${s.search} ${outlook ? s.searchOutlook : ''} ${adv ? s.searchOpen : ''}`}
        onSubmit={e => { e.preventDefault(); box.search(text, { onlyContacts: box.onlyContacts }) }}>
        <button type="submit" className={`${s.ib} ${outlook ? s.ibSm : ''}`} aria-label="Buscar"><Search size={outlook ? 17 : 20} /></button>
        <input ref={input} value={text} onChange={e => setText(e.target.value)} maxLength={400}
          placeholder={outlook ? 'Buscar' : 'Buscar correo'} aria-label={outlook ? 'Buscar' : 'Buscar correo'} />
        {(text || box.q) && (
          <button type="button" className={`${s.ib} ${outlook ? s.ibSm : ''}`} aria-label="Borrar búsqueda" title="Borrar búsqueda"
            onClick={() => { setText(''); if (box.q || box.onlyContacts) box.search('') }}><X size={18} /></button>
        )}
        <button type="button" className={`${s.ib} ${outlook ? s.ibSm : ''} ${adv || box.onlyContacts ? s.ibOn : ''}`} aria-expanded={adv}
          aria-label="Opciones de búsqueda" title="Opciones de búsqueda" onClick={openAdv}><SlidersHorizontal size={18} /></button>
      </form>
      {adv && (
        <form className={s.adv} onSubmit={e => { e.preventDefault(); run() }} aria-label="Búsqueda avanzada">
          <div className={s.advGrid}>
            <label htmlFor="adv-from">De</label>
            <div className={s.advRow}><input id="adv-from" type="text" value={fields.from} onChange={set('from')} maxLength={200} autoFocus /></div>
            <label htmlFor="adv-to">Para</label>
            <div className={s.advRow}><input id="adv-to" type="text" value={fields.to} onChange={set('to')} maxLength={200} /></div>
            <label htmlFor="adv-subject">Asunto</label>
            <div className={s.advRow}><input id="adv-subject" type="text" value={fields.subject} onChange={set('subject')} maxLength={200} /></div>
            <label htmlFor="adv-words">Contiene las palabras</label>
            <div className={s.advRow}><input id="adv-words" type="text" value={fields.words} onChange={set('words')} maxLength={200} /></div>
            <label htmlFor="adv-without">No contiene</label>
            <div className={s.advRow}><input id="adv-without" type="text" value={fields.without} onChange={set('without')} maxLength={200} /></div>
            <span className={s.advLabel}>Fecha</span>
            <div className={s.advRow}>
              <input type="date" value={fields.after} onChange={set('after')} aria-label="Desde" title="Desde" />
              <span className={s.advLabel}>a</span>
              <input type="date" value={fields.before} onChange={set('before')} aria-label="Hasta" title="Hasta" />
            </div>
          </div>
          <div className={s.advChecks}>
            <label><input type="checkbox" checked={fields.attachment} onChange={set('attachment')} style={{ accentColor: 'var(--brand)' }} />Con archivos adjuntos</label>
            <label><input type="checkbox" checked={onlyContacts} onChange={e => setOnlyContacts(e.target.checked)} style={{ accentColor: 'var(--brand)' }} />Solo de mis Contactos</label>
          </div>
          <div className={s.advFoot}>
            <button type="button" className="btn btn-ghost" onClick={() => { setFields(EMPTY_SEARCH); setOnlyContacts(false) }}>Borrar filtros</button>
            <button type="submit" className="btn btn-primary">Buscar</button>
          </div>
        </form>
      )}
    </div>
  )
}

// ─── Responder ───────────────────────────────────────────────────────────────

/** El último mensaje de verdad (no un borrador). */
export const lastMessage = (thread: MailThread): MailMessage | undefined =>
  [...thread.messages].reverse().find(m => !m.draft) ?? thread.messages.at(-1)

/** Responder, responder a todos o reenviar: abre una ventana de redactar. */
export function startReply(account: MailAccountInfo, thread: MailThread, mode: 'reply' | 'replyAll' | 'forward', msg?: MailMessage) {
  const m = msg ?? lastMessage(thread)
  if (!m) return
  const { to, cc } = replyRecipients(m, mode, account.email)
  openCompose({
    mode, refId: m.id, to, cc,
    subject: prefixSubject(m.subject || thread.subject, mode, account.provider),
    files: mode === 'forward' ? m.attachments : undefined,
    focus: mode === 'forward' ? 'to' : 'text',
  })
}

/** ¿Tiene sentido «Responder a todos»? (hay más de una persona además de mí) */
export function canReplyAll(msg: MailMessage | undefined, me: string): boolean {
  if (!msg) return false
  const people = new Set([msg.from, ...msg.to, ...msg.cc].map(a => a.email).filter(e => e && e !== me))
  return people.size > 1
}

// ─── Otras ───────────────────────────────────────────────────────────────────

/** El error de una lista: con un botón para volver a conectar si se desconectó. */
export function MailLoadError({ error, provider, onRetry }: { error: unknown; provider: MailProvider; onRetry: () => void }) {
  const e = error as { message?: string; status?: number } | undefined
  if (e?.status === 409) {
    return (
      <div className={s.errorBox} role="alert">
        <span style={{ flex: 1 }}>{e.message || 'Tu correo se desconectó. Vuelve a conectarlo para seguir.'}</span>
        <a className="btn btn-primary" href={`/api/email/connect?provider=${provider}`}>Volver a conectar</a>
      </div>
    )
  }
  return <ListError message={e?.message || 'No se pudieron cargar tus correos.'} onRetry={onRetry} />
}

/** Casilla de selección dibujada (la lista entera es un botón grande). */
export function Box({ on, some }: { on: boolean; some?: boolean }) {
  return (
    <span className={`${s.cbox} ${on || some ? s.cboxOn : ''}`} aria-hidden="true">
      {on ? <Check size={11} strokeWidth={3.2} /> : some ? <Minus size={11} strokeWidth={3.2} /> : null}
    </span>
  )
}

export const Caret = () => <ChevronDown size={14} aria-hidden="true" />

/** Lo que trae el error de una lista: «vuelve a conectar» o el mensaje. */
export function ListError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={s.errorBox} role="alert">
      <span style={{ flex: 1 }}>{message}</span>
      <button type="button" className="btn btn-ghost" onClick={onRetry}>Reintentar</button>
    </div>
  )
}
