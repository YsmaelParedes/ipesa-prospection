'use client'

/**
 * Correo como Gmail: Redactar y carpetas a la izquierda; a la derecha la lista
 * (con Principal, Promociones, Social y Notificaciones) o la conversación.
 * Colores y letras de Matices; la forma y los nombres, los de Gmail.
 */
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Archive, ArchiveRestore, ArrowLeft, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Clock, EllipsisVertical, File, FolderInput, Forward, Inbox,
  Info, Mail, MailOpen, Mails, Menu, OctagonAlert, Paperclip, Pencil, Plus, Reply, ReplyAll, RotateCw, Send, Settings, Star, Tag, Tags, Trash2, Users, type LucideIcon,
} from 'lucide-react'
import { SiGmail } from '@icons-pack/react-simple-icons'
import { PopMenu } from '@/components/mail/PopMenu'
import menu from '@/components/mail/menu.module.css'
import { Loading, SkText, Sk, skRows, skWidth } from '@/components/Skeleton'
import { createLabel, fullDate, laterHint, listDate, nameOf } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import { FOLDERS, FOLDER_LABEL, TAB_LABEL, type MailFolder, type MailListItem, type MailMessage, type MailTab, type MailThread } from '@/lib/mail/types'
import {
  Attachments, Avatar, Box, ContactBanner, ContactChip, CrmButtons, LabelChip, LabelMenu, MailLoadError, MessageFrame, MoveMenu, SearchBar, SnoozeMenu,
  canReplyAll, labelName, lastMessage, startReply, threadContact,
} from './parts'
import { focusRow, focusedRowId, useMailShortcuts } from './shortcuts'
import { MailRowsSkeleton } from './Skeletons'
import { OwnWindowButton } from './OwnWindow'
import type { Mailbox } from './useMailbox'
import s from './correo.module.css'

const FOLDER_ICON: Partial<Record<MailFolder, LucideIcon>> = {
  inbox: Inbox, starred: Star, snoozed: Clock, sent: Send, scheduled: CalendarClock, drafts: File, all: Mails, spam: OctagonAlert, trash: Trash2,
}
const TAB_ICON: Partial<Record<MailTab, LucideIcon>> = { primary: Inbox, promotions: Tag, social: Users, updates: Info }
const TAB_TONE: Partial<Record<MailTab, [string, string]>> = {
  promotions: ['var(--c-green-soft)', 'var(--c-green-ink)'], social: ['var(--c-blue-soft)', 'var(--c-blue-ink)'], updates: ['var(--warning-soft)', 'var(--warning)'],
}

const EMPTY: Partial<Record<MailFolder, string>> = {
  inbox: 'No hay conversaciones en Recibidos.', starred: 'No hay conversaciones destacadas. Pon una estrella a lo que quieras encontrar rápido.',
  snoozed: 'No hay conversaciones pospuestas.', sent: 'Todavía no hay mensajes enviados.', scheduled: 'No hay mensajes programados.',
  drafts: 'No tienes borradores guardados.', all: 'No hay correos.', spam: 'No hay mensajes en Spam.', trash: 'No hay conversaciones en la Papelera.',
  label: 'No hay conversaciones con esta etiqueta.',
}

const IB = ({ label, onClick, children, disabled, on }: { label: string; onClick?: () => void; children: ReactNode; disabled?: boolean; on?: boolean }) => (
  <button type="button" className={`${s.ib} ${on ? s.ibOn : ''}`} aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>
)

/** «Ana, yo (3)» o, en Enviados y Programados, «Para: Ana». */
function sendersOf(item: MailListItem, folder: MailFolder, me: string): string {
  if (folder === 'sent' || folder === 'scheduled' || folder === 'drafts') {
    const to = item.to.map(a => nameOf(a, me))
    return to.length ? `Para: ${to.slice(0, 2).join(', ')}${to.length > 2 ? '…' : ''}` : '(sin destinatarios)'
  }
  const names = item.from.map(a => nameOf(a, me)).filter((n, i, all) => all.indexOf(n) === i)
  if (names.length <= 1) return names[0] ?? '(desconocido)'
  return names.slice(0, 3).map(n => n === 'yo' ? n : n.split(/\s+/)[0]).join(', ')
}

export function GmailView({ box, settings }: { box: Mailbox; settings: ReactNode | null }) {
  const [navOpen, setNavOpen] = useState(false)
  const { account, folder, counts } = box
  const me = account.email

  // Cambió de carpeta en el celular: se cierra el menú
  useEffect(() => { setNavOpen(false) }, [folder, box.label, box.q])

  const countOf = (f: MailFolder) =>
    f === 'inbox' ? counts?.inbox : f === 'drafts' ? counts?.drafts : f === 'spam' ? counts?.spam : f === 'scheduled' ? counts?.scheduled : 0

  return (
    <div className={s.page}>
      <div className={s.bar}>
        <button type="button" className={`${s.ib} ${s.mobileOnly}`} aria-label="Carpetas" title="Carpetas" onClick={() => setNavOpen(true)}><Menu size={20} /></button>
        <SearchBar box={box} />
        <div className={s.barRight}>
          <OwnWindowButton />
          <IB label="Configuración" on={!!box.settingsTab} onClick={() => box.openSettings(box.settingsTab ? null : 'general')}><Settings size={20} /></IB>
          <button type="button" className={s.account} onClick={() => box.openSettings('cuenta')} title={`Conectado: ${me}`}>
            <span className={s.accountIcon}><SiGmail size={16} color="default" title="" aria-hidden /></span>
            <span>{me}</span>
          </button>
        </div>
      </div>
      <div className={s.body}>
        {navOpen && <div className={`${s.navScrim} ${s.mobileOnly}`} onClick={() => setNavOpen(false)} />}
        <nav className={`${s.nav} ${navOpen ? s.navOpen : ''}`} aria-label="Carpetas">
          <button type="button" className={s.compose} onClick={() => openCompose()}><Pencil size={20} aria-hidden="true" />Redactar</button>
          {FOLDERS.google.map(f => {
            const Icon = FOLDER_ICON[f] ?? Inbox
            const n = countOf(f) ?? 0
            const on = folder === f && !box.q
            const bold = n > 0 && (f === 'inbox' || f === 'spam')
            return (
              <button key={f} type="button" className={`${s.folder} ${on ? s.folderOn : ''} ${bold ? s.folderBold : ''}`}
                aria-current={on ? 'page' : undefined} onClick={() => box.openFolder(f)}>
                <Icon size={18} aria-hidden="true" />
                <span>{FOLDER_LABEL.google[f]}</span>
                {n > 0 && <span className={s.count}>{n.toLocaleString('es-MX')}</span>}
              </button>
            )
          })}
          <LabelsNav box={box} />
        </nav>
        <section className={`${s.panel} ${box.threadId ? s.hasThread : ''}`} aria-label={FOLDER_LABEL.google[folder] ?? 'Correo'}>
          {settings ?? (box.threadId ? <GmailThread box={box} /> : <GmailList box={box} />)}
        </section>
      </div>
    </div>
  )
}

/** Etiquetas debajo de las carpetas, con «+» para crear una. */
function LabelsNav({ box }: { box: Mailbox }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const list = box.labels.filter(l => l.kind === 'label')
  const create = async () => {
    if (!name.trim()) return
    setBusy(true); setError('')
    try {
      const { label } = await createLabel(name.trim(), 'label')
      void box.reloadLabels()
      setAdding(false); setName('')
      box.openFolder('label', label.id)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear') } finally { setBusy(false) }
  }
  return (
    <>
      <div className={s.navHead}>
        <span>Etiquetas</span>
        <IB label="Crear etiqueta" onClick={() => setAdding(v => !v)}><Plus size={18} /></IB>
      </div>
      {adding && (
        <form className={menu.custom} onSubmit={e => { e.preventDefault(); void create() }}>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Nombre de la etiqueta" aria-label="Nombre de la etiqueta" maxLength={100} autoFocus />
          {error && <span className={menu.err} role="alert">{error}</span>}
          <div className={menu.customRow}>
            <button type="button" className={`btn btn-ghost ${menu.small}`} onClick={() => { setAdding(false); setName('') }}>Cancelar</button>
            <button type="submit" className={`btn btn-primary ${menu.small}`} disabled={busy || !name.trim()}>Crear</button>
          </div>
        </form>
      )}
      {box.labelsLoading && !list.length && skRows(3, i => (
        <div key={i} className={s.folder} aria-hidden="true"><Sk w={18} h={18} r={4} /><SkText w={skWidth(i, 0.7)} /></div>
      ))}
      {list.map(l => {
        const on = box.folder === 'label' && box.label === l.id && !box.q
        return (
          <button key={l.id} type="button" className={`${s.folder} ${on ? s.folderOn : ''}`} aria-current={on ? 'page' : undefined}
            onClick={() => box.openFolder('label', l.id)}>
            <Tag size={18} aria-hidden="true" style={{ color: on ? undefined : 'var(--ink-3)' }} />
            <span>{l.name}</span>
          </button>
        )
      })}
    </>
  )
}

// ─── Lista ───────────────────────────────────────────────────────────────────

function GmailList({ box }: { box: Mailbox }) {
  const { folder, items, account, google } = box
  const me = account.email
  const [selMenu, setSelMenu] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [labelOpen, setLabelOpen] = useState(false)
  const [snoozeOpen, setSnoozeOpen] = useState<string | null>(null)
  const sel = box.selectedIds
  const selItems = items.filter(i => sel.includes(i.id))
  const all = items.length > 0 && sel.length === items.length
  const inTrash = folder === 'trash'
  const inSpam = folder === 'spam'
  const special = folder === 'scheduled' || folder === 'drafts'

  // Atajos: sobre lo seleccionado o, si no hay, sobre el renglón con el foco
  const targets = () => sel.length ? sel : [focusedRowId()].filter((x): x is string => !!x)
  useMailShortcuts(account.shortcuts, {
    c: () => openCompose(),
    '/': () => window.dispatchEvent(new Event('mail:focus-search')),
    j: () => focusRow(1), k: () => focusRow(-1),
    e: () => { if (!special && !inTrash && !inSpam) void box.act(targets(), 'archive') },
    '#': () => { if (!special && !inTrash) void box.act(targets(), 'trash') },
    s: () => { const ids = targets(); const it = items.find(i => i.id === ids[0]); if (it) void box.act(ids, it.starred ? 'unstar' : 'star') },
    I: () => void box.act(targets(), 'read'),
    U: () => void box.act(targets(), 'unread'),
  })

  const start = box.pageIndex * box.pageSize + 1
  const total = box.list.data?.total
  const pager = items.length > 0 && (
    <div className={s.pager}>
      <span className={s.pagerText}>{start.toLocaleString('es-MX')}–{(start + items.length - 1).toLocaleString('es-MX')}{total && total >= start + items.length - 1 ? ` de ${total.toLocaleString('es-MX')}` : ''}</span>
      <IB label="Más recientes" disabled={box.pageIndex === 0} onClick={box.prevPage}><ChevronLeft size={18} /></IB>
      <IB label="Más antiguos" disabled={!box.hasNext} onClick={box.nextPage}><ChevronRight size={18} /></IB>
    </div>
  )

  return (
    <>
      <div className={s.toolbar}>
        <PopMenu open={selMenu} onClose={() => setSelMenu(false)} label="Seleccionar" width={200} button={
          <span style={{ display: 'flex', alignItems: 'center' }}>
            <button type="button" className={s.selectBtn} aria-label={all ? 'No seleccionar ninguno' : 'Seleccionar todos'}
              onClick={() => all || sel.length ? box.clearSelection() : box.selectWhere(() => true)}>
              <Box on={all} some={sel.length > 0 && !all} />
            </button>
            <button type="button" className={s.selectBtn} style={{ padding: '0 4px' }} aria-label="Elegir cuáles" onClick={() => setSelMenu(v => !v)}><ChevronDown size={14} /></button>
          </span>
        }>
          {([['Todos', () => true], ['Ninguno', () => false], ['Leídos', (i: MailListItem) => !i.unread], ['No leídos', (i: MailListItem) => i.unread],
            ['Destacados', (i: MailListItem) => i.starred], ['Sin destacar', (i: MailListItem) => !i.starred]] as [string, (i: MailListItem) => boolean][]).map(([t, f]) => (
            <button key={t} type="button" role="menuitem" className={menu.item} onClick={() => { setSelMenu(false); box.selectWhere(f) }}>{t}</button>
          ))}
        </PopMenu>
        {!sel.length ? (
          <IB label="Actualizar" onClick={box.refresh}><RotateCw size={17} /></IB>
        ) : folder === 'scheduled' ? (
          <IB label="Cancelar envío" onClick={() => selItems.forEach(i => void box.cancelSend(i))}><Trash2 size={18} /></IB>
        ) : folder === 'drafts' ? (
          <button type="button" className="btn btn-ghost" style={{ marginLeft: 6 }} onClick={() => void box.discardDrafts(selItems)}>Descartar borradores</button>
        ) : (
          <>
            {inTrash ? <IB label="Mover a Recibidos" onClick={() => void box.act(sel, 'untrash')}><ArchiveRestore size={18} /></IB>
              : inSpam ? <button type="button" className="btn btn-ghost" style={{ margin: '0 4px' }} onClick={() => void box.act(sel, 'notspam')}>No es spam</button>
              : folder === 'inbox' || folder === 'snoozed' ? <IB label="Archivar" onClick={() => void box.act(sel, 'archive')}><Archive size={18} /></IB>
              : <IB label="Mover a Recibidos" onClick={() => void box.act(sel, 'inbox')}><ArchiveRestore size={18} /></IB>}
            {!inSpam && !inTrash && <IB label="Marcar como spam" onClick={() => void box.act(sel, 'spam')}><OctagonAlert size={18} /></IB>}
            {!inTrash && <IB label="Eliminar" onClick={() => void box.act(sel, 'trash')}><Trash2 size={18} /></IB>}
            <span className={s.divider} />
            {selItems.some(i => i.unread)
              ? <IB label="Marcar como leído" onClick={() => void box.act(sel, 'read')}><MailOpen size={18} /></IB>
              : <IB label="Marcar como no leído" onClick={() => void box.act(sel, 'unread')}><Mail size={18} /></IB>}
            {folder === 'snoozed' ? (
              <IB label="Quitar pospuesto" onClick={() => void box.unsnooze(sel)}><Clock size={18} /></IB>
            ) : !inTrash && !inSpam && (
              <SnoozeMenu open={snoozeOpen === 'bar'} onClose={() => setSnoozeOpen(null)} onPick={at => void box.snooze(sel, at)}
                button={<IB label="Posponer" on={snoozeOpen === 'bar'} onClick={() => setSnoozeOpen(v => v ? null : 'bar')}><Clock size={18} /></IB>} />
            )}
            <MoveMenu open={moveOpen} onClose={() => setMoveOpen(false)} labels={box.labels} kind="label" onMove={to => void box.move(sel, to)}
              button={<IB label="Mover a" on={moveOpen} onClick={() => setMoveOpen(v => !v)}><FolderInput size={18} /></IB>} />
            <LabelMenu open={labelOpen} onClose={() => setLabelOpen(false)} labels={box.labels} kind="label" title="Etiquetar como:"
              current={selItems.map(i => i.labels)} onApply={(add, remove) => void box.setLabels(sel, add, remove)} onCreated={() => void box.reloadLabels()}
              button={<IB label="Etiquetas" on={labelOpen} onClick={() => setLabelOpen(v => !v)}><Tags size={18} /></IB>} />
            <span className={s.selCount}>{sel.length === 1 ? '1 seleccionada' : `${sel.length} seleccionadas`}</span>
          </>
        )}
        {pager}
      </div>
      {box.tab && (
        <div className={s.tabs} role="tablist" aria-label="Pestañas de Recibidos">
          {box.tabList.map(t => {
            const Icon = TAB_ICON[t] ?? Inbox
            const n = t === 'primary' ? 0 : box.counts?.tabs[t] ?? 0
            const tone = TAB_TONE[t]
            return (
              <button key={t} type="button" role="tab" aria-selected={box.tab === t} className={`${s.tab} ${box.tab === t ? s.tabOn : ''}`} onClick={() => box.openTab(t)}>
                <Icon size={19} aria-hidden="true" />
                <span>{TAB_LABEL.google[t]}</span>
                {n > 0 && tone && <span className={s.tabBadge} style={{ background: tone[0], color: tone[1] }}>{n} {n === 1 ? 'nuevo' : 'nuevos'}</span>}
              </button>
            )
          })}
        </div>
      )}
      {box.list.error && !box.list.data ? (
        <MailLoadError error={box.list.error} provider="google" onRetry={() => void box.list.reload()} />
      ) : box.list.loading ? (
        <MailRowsSkeleton />
      ) : !items.length ? (
        <div className={s.empty}>
          <span className={s.emptyIcon}><Inbox size={28} /></span>
          <span>{box.q || box.onlyContacts ? 'No hay mensajes que coincidan con tu búsqueda.' : box.tab && box.tab !== 'primary' ? `No hay conversaciones en ${TAB_LABEL.google[box.tab]}.` : EMPTY[folder]}</span>
        </div>
      ) : (
        <ul className={s.rows} aria-label="Conversaciones">
          {items.map(item => (
            <Row key={item.id} box={box} item={item} me={me} snoozeOpen={snoozeOpen === item.id}
              setSnoozeOpen={v => setSnoozeOpen(v ? item.id : null)} google={google} />
          ))}
        </ul>
      )}
    </>
  )
}

function Row({ box, item, me, snoozeOpen, setSnoozeOpen, google }: {
  box: Mailbox; item: MailListItem; me: string; snoozeOpen: boolean; setSnoozeOpen: (v: boolean) => void; google: boolean
}) {
  const { folder } = box
  const on = box.selected.has(item.id)
  const fromContact = item.from.some(a => a.email !== me && box.contacts[a.email])
  const chips = item.labels.filter(id => !(folder === 'label' && id === box.label)).map(id => labelName(box.labels, id)).filter((n): n is string => !!n).slice(0, 3)
  const unread = item.unread
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  // En la parte de abajo de la pantalla, el menú de posponer se abre hacia arriba
  const [up, setUp] = useState(false)
  const when = folder === 'scheduled' || folder === 'snoozed'
    ? (item.failed ? 'No se envió' : item.at ? laterHint(new Date(item.at)) : listDate(item.date, 'google'))
    : listDate(item.date, 'google')
  return (
    <li className={`${s.row} ${unread ? s.rowUnread : ''} ${on ? s.rowSel : ''}`} data-mail-row={item.id} tabIndex={0}
      onClick={() => box.open(item)}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === 'o') { e.preventDefault(); box.open(item) }
        else if (e.key === 'x') { e.preventDefault(); box.toggle(item.id) }
      }}>
      <span className={s.rowCell}>
        <button type="button" className={s.star} aria-label={on ? 'Quitar de la selección' : 'Seleccionar'} aria-pressed={on}
          onClick={e => { stop(e); box.toggle(item.id) }}><Box on={on} /></button>
      </span>
      <span className={s.rowCell}>
        <button type="button" className={`${s.star} ${item.starred ? s.starOn : ''}`} aria-label={item.starred ? 'Quitar estrella' : 'Destacar'} aria-pressed={item.starred}
          onClick={e => { stop(e); void box.act([item.id], item.starred ? 'unstar' : 'star', { quiet: true }) }}><Star size={17} /></button>
      </span>
      <span className={`${s.sender} ${unread ? s.unreadText : ''}`}>
        {folder === 'drafts' ? <span className={s.draftTag}>Borrador</span> : <span>{sendersOf(item, folder, me)}</span>}
        {item.draft && folder !== 'drafts' && <span className={s.draftAfter}>, <span className={s.draftTag}>Borrador</span></span>}
        {item.count > 1 && <span className={s.n}>{item.count}</span>}
      </span>
      <div className={s.mid}>
        <div className={s.line}>
          {fromContact && <ContactChip />}
          {chips.map(n => <LabelChip key={n} name={n} />)}
          <span className={s.subjectLine} data-private>
            <span className={unread ? s.unreadText : undefined}>{item.subject || '(sin asunto)'}</span>
            {item.snippet && <span className={s.snippet}> - {item.snippet}</span>}
          </span>
        </div>
      </div>
      <span className={`${s.end} ${unread ? s.endUnread : ''}`} style={item.failed ? { color: 'var(--danger-ink)' } : folder === 'snoozed' ? { color: 'var(--warning)' } : undefined}>
        {item.hasAttachments && <Paperclip size={13} aria-label="Con adjuntos" style={{ marginRight: 6, verticalAlign: -2 }} />}
        {when}
      </span>
      <div className={`${s.hoverActions} ${snoozeOpen ? s.hoverOn : ''}`} onClick={stop}>
        {folder === 'scheduled' ? (
          <>
            <IB label="Enviar ahora" onClick={() => void box.sendNow(item)}><Send size={17} /></IB>
            <IB label="Cancelar envío" onClick={() => void box.cancelSend(item)}><Trash2 size={17} /></IB>
          </>
        ) : folder === 'drafts' ? (
          <IB label="Descartar borrador" onClick={() => void box.discardDrafts([item])}><Trash2 size={17} /></IB>
        ) : (
          <>
            {folder === 'trash' ? <IB label="Mover a Recibidos" onClick={() => void box.act([item.id], 'untrash')}><ArchiveRestore size={17} /></IB>
              : folder === 'inbox' || folder === 'snoozed' ? <IB label="Archivar" onClick={() => void box.act([item.id], 'archive')}><Archive size={17} /></IB>
              : folder === 'spam' ? <IB label="No es spam" onClick={() => void box.act([item.id], 'notspam')}><ArchiveRestore size={17} /></IB>
              : <IB label="Mover a Recibidos" onClick={() => void box.act([item.id], 'inbox')}><ArchiveRestore size={17} /></IB>}
            {folder !== 'trash' && <IB label="Eliminar" onClick={() => void box.act([item.id], 'trash')}><Trash2 size={17} /></IB>}
            {unread
              ? <IB label="Marcar como leído" onClick={() => void box.act([item.id], 'read', { quiet: true })}><MailOpen size={17} /></IB>
              : <IB label="Marcar como no leído" onClick={() => void box.act([item.id], 'unread', { quiet: true })}><Mail size={17} /></IB>}
            {folder !== 'trash' && folder !== 'spam' && folder !== 'snoozed' && google && (
              <SnoozeMenu open={snoozeOpen} onClose={() => setSnoozeOpen(false)} onPick={at => void box.snooze([item.id], at)} right up={up}
                button={<span onClickCapture={e => setUp(e.currentTarget.getBoundingClientRect().top > window.innerHeight * 0.55)}>
                  <IB label="Posponer" onClick={() => setSnoozeOpen(!snoozeOpen)}><Clock size={17} /></IB>
                </span>} />
            )}
          </>
        )}
      </div>
    </li>
  )
}

// ─── Conversación ────────────────────────────────────────────────────────────

function GmailThread({ box }: { box: Mailbox }) {
  const { account } = box
  const me = account.email
  const q = box.thread
  const thread = q.data && q.data.id === box.threadId ? q.data : null
  const [moveOpen, setMoveOpen] = useState(false)
  const [labelOpen, setLabelOpen] = useState(false)
  const [snoozeOpen, setSnoozeOpen] = useState(false)
  const id = box.threadId!
  const scheduled = box.folder === 'scheduled' ? box.items.find(i => i.id === id) ?? null : null

  // j / k: la conversación siguiente o anterior de la lista
  const step = (n: 1 | -1) => {
    const i = box.items.findIndex(x => x.id === id)
    const next = box.items[i + n]
    if (next) box.open(next)
  }
  useMailShortcuts(account.shortcuts, {
    c: () => openCompose(),
    '/': () => window.dispatchEvent(new Event('mail:focus-search')),
    u: box.closeThread,
    j: () => step(1), k: () => step(-1),
    r: () => thread && startReply(account, thread, 'reply'),
    a: () => thread && startReply(account, thread, canReplyAll(lastMessage(thread), me) ? 'replyAll' : 'reply'),
    f: () => thread && startReply(account, thread, 'forward'),
    e: () => thread?.inInbox && void box.act([id], 'archive'),
    '#': () => thread && !thread.inTrash && void box.act([id], 'trash'),
    s: () => thread && void box.act([id], thread.messages.some(m => m.starred) ? 'unstar' : 'star', { quiet: true }),
    I: () => void box.act([id], 'read', { quiet: true }),
    U: () => { void box.act([id], 'unread', { quiet: true }); box.closeThread() },
  })

  const crm = thread && (
    <CrmButtons thread={thread} me={me} render={b => b.href
      ? <Link key={b.label} href={b.href} className={s.ib} aria-label={b.label} title={b.label}>{b.icon}</Link>
      : <IB key={b.label} label={b.label} onClick={b.onClick}>{b.icon}</IB>} />
  )

  return (
    <>
      <div className={s.toolbar}>
        <IB label="Volver" onClick={box.closeThread}><ArrowLeft size={19} /></IB>
        {thread && !scheduled && (
          <>
            {thread.inTrash ? <IB label="Mover a Recibidos" onClick={() => void box.act([id], 'untrash')}><ArchiveRestore size={18} /></IB>
              : thread.inSpam ? <button type="button" className="btn btn-ghost" style={{ margin: '0 4px' }} onClick={() => void box.act([id], 'notspam')}>No es spam</button>
              : thread.inInbox ? <IB label="Archivar" onClick={() => void box.act([id], 'archive')}><Archive size={18} /></IB>
              : <IB label="Mover a Recibidos" onClick={() => void box.act([id], 'inbox')}><ArchiveRestore size={18} /></IB>}
            {!thread.inSpam && !thread.inTrash && <IB label="Marcar como spam" onClick={() => void box.act([id], 'spam')}><OctagonAlert size={18} /></IB>}
            {!thread.inTrash && <IB label="Eliminar" onClick={() => void box.act([id], 'trash')}><Trash2 size={18} /></IB>}
            <span className={s.divider} />
            <IB label="Marcar como no leído" onClick={() => { void box.act([id], 'unread', { quiet: true }); box.closeThread() }}><Mail size={18} /></IB>
            {!thread.inTrash && !thread.inSpam && !thread.snoozedUntil && (
              <SnoozeMenu open={snoozeOpen} onClose={() => setSnoozeOpen(false)} onPick={at => void box.snooze([id], at)}
                button={<IB label="Posponer" on={snoozeOpen} onClick={() => setSnoozeOpen(v => !v)}><Clock size={18} /></IB>} />
            )}
            <MoveMenu open={moveOpen} onClose={() => setMoveOpen(false)} labels={box.labels} kind="label" onMove={to => void box.move([id], to)}
              button={<IB label="Mover a" on={moveOpen} onClick={() => setMoveOpen(v => !v)}><FolderInput size={18} /></IB>} />
            <LabelMenu open={labelOpen} onClose={() => setLabelOpen(false)} labels={box.labels} kind="label" title="Etiquetar como:"
              current={[thread.labels]} onApply={(add, remove) => void box.setLabels([id], add, remove)} onCreated={() => void box.reloadLabels()}
              button={<IB label="Etiquetas" on={labelOpen} onClick={() => setLabelOpen(v => !v)}><Tags size={18} /></IB>} />
            <span className={s.divider} />
            {crm}
          </>
        )}
      </div>
      {q.error && !thread ? (
        <MailLoadError error={q.error} provider="google" onRetry={() => void q.reload()} />
      ) : !thread ? (
        <ThreadSkeleton />
      ) : (
        <div className={s.conv}>
          {scheduled && <ScheduledBanner box={box} item={scheduled} />}
          {thread.snoozedUntil && (
            <div className={s.laterBanner}>
              <Clock size={16} aria-hidden="true" />
              <span>Pospuesto hasta el {fullDate(thread.snoozedUntil)}</span>
              <button type="button" className="btn btn-ghost" onClick={() => void box.unsnooze([id])}>Quitar pospuesto</button>
            </div>
          )}
          <div className={s.convHead}>
            <h2 className={s.convTitle} data-private>{thread.subject || '(sin asunto)'}</h2>
            {thread.inInbox && <LabelChip name="Recibidos" big onRemove={() => void box.act([id], 'archive')} />}
            {thread.labels.map(l => ({ id: l, name: labelName(box.labels, l) })).filter(l => l.name).map(l => (
              <LabelChip key={l.id} name={l.name!} big onRemove={() => void box.setLabels([id], [], [l.id])} />
            ))}
          </div>
          <ContactBanner contact={threadContact(thread, me)} />
          <Messages thread={thread} box={box} />
          {!scheduled && <ReplyButtons thread={thread} box={box} />}
        </div>
      )}
    </>
  )
}

function ScheduledBanner({ box, item }: { box: Mailbox; item: MailListItem }) {
  return (
    <div className={s.laterBanner} style={item.failed ? { background: 'var(--danger-soft)', color: 'var(--danger-ink)' } : undefined}>
      <CalendarClock size={16} aria-hidden="true" />
      <span>{item.failed ? 'No se pudo enviar este mensaje.' : `Se enviará el ${item.at ? fullDate(item.at) : ''}`}</span>
      <button type="button" className="btn btn-ghost" onClick={() => void box.cancelSend(item)}>Cancelar envío</button>
      <button type="button" className="btn btn-primary" onClick={() => void box.sendNow(item)}>{item.failed ? 'Intentar de nuevo' : 'Enviar ahora'}</button>
    </div>
  )
}

function openAtStart(messages: MailMessage[], newest: string | undefined) {
  return new Set(messages.filter(m => m.unread || m.id === newest).map(m => m.id))
}

function Messages({ thread, box }: { thread: MailThread; box: Mailbox }) {
  const me = box.account.email
  const last = thread.messages.at(-1)?.id
  // Abiertos al entrar: el último y los no leídos (como Gmail), desde el primer cuadro
  const key = `${thread.id}:${thread.messages.length}`
  const [state, setState] = useState(() => ({ key, open: openAtStart(thread.messages, last) }))
  if (state.key !== key) setState({ key, open: openAtStart(thread.messages, last) })
  const open = state.open
  const setOpen = (fn: (p: Set<string>) => Set<string>) => setState(st => ({ ...st, open: fn(st.open) }))
  return (
    <>
      {thread.messages.map(m => open.has(m.id) ? (
        <GmailMessage key={m.id} m={m} thread={thread} box={box} onCollapse={m.id === last ? undefined : () => setOpen(p => { const n = new Set(p); n.delete(m.id); return n })} />
      ) : (
        <button key={m.id} type="button" className={s.msgCollapsed} onClick={() => setOpen(p => new Set(p).add(m.id))}>
          <Avatar who={m.from} />
          <span style={{ minWidth: 0 }}>
            <span className={s.msgName}>{m.draft ? <span className={s.draftTag}>Borrador</span> : nameOf(m.from, me)}</span>
            <span className={s.msgSnippet} data-private style={{ display: 'block' }}>{m.snippet}</span>
          </span>
          <span className={s.msgDate}>{listDate(m.date, 'google')}</span>
        </button>
      ))}
    </>
  )
}

function GmailMessage({ m, thread, box, onCollapse }: { m: MailMessage; thread: MailThread; box: Mailbox; onCollapse?: () => void }) {
  const me = box.account.email
  const [details, setDetails] = useState(false)
  const [more, setMore] = useState(false)
  const toText = [...m.to, ...m.cc].map(a => nameOf(a, me)).join(', ')
  return (
    <div className={s.msg}>
      <Avatar who={m.from} />
      <div className={s.msgMain}>
        <div className={s.msgTop}>
          <div style={{ minWidth: 0, flex: 1, cursor: onCollapse ? 'pointer' : undefined }} onClick={onCollapse}>
            <div className={s.msgFrom}>
              {m.draft && <span className={s.draftTag}>Borrador </span>}
              <b>{m.from.name || m.from.email}</b> {m.from.name && <small>&lt;{m.from.email}&gt;</small>}
            </div>
            <button type="button" className={s.msgTo} onClick={e => { e.stopPropagation(); setDetails(v => !v) }} aria-expanded={details}>
              para {toText || '(sin destinatarios)'} <ChevronDown size={13} aria-hidden="true" />
            </button>
          </div>
          <span className={s.msgWhen}>{fullDate(m.date)}</span>
          {!m.draft && <IB label="Responder" onClick={() => startReply(box.account, thread, 'reply', m)}><Reply size={18} /></IB>}
          <PopMenu open={more} onClose={() => setMore(false)} label="Más" right width={220}
            button={<IB label="Más" on={more} onClick={() => setMore(v => !v)}><EllipsisVertical size={18} /></IB>}>
            <button type="button" role="menuitem" className={menu.item} onClick={() => { setMore(false); startReply(box.account, thread, 'reply', m) }}><Reply size={16} aria-hidden="true" />Responder</button>
            {canReplyAll(m, me) && <button type="button" role="menuitem" className={menu.item} onClick={() => { setMore(false); startReply(box.account, thread, 'replyAll', m) }}><ReplyAll size={16} aria-hidden="true" />Responder a todos</button>}
            <button type="button" role="menuitem" className={menu.item} onClick={() => { setMore(false); startReply(box.account, thread, 'forward', m) }}><Forward size={16} aria-hidden="true" />Reenviar</button>
          </PopMenu>
        </div>
        {details && (
          <dl className={s.details}>
            <dt>De:</dt><dd>{m.from.name ? `${m.from.name} <${m.from.email}>` : m.from.email}</dd>
            {m.to.length > 0 && <><dt>Para:</dt><dd>{m.to.map(a => a.email).join(', ')}</dd></>}
            {m.cc.length > 0 && <><dt>Cc:</dt><dd>{m.cc.map(a => a.email).join(', ')}</dd></>}
            <dt>Fecha:</dt><dd>{fullDate(m.date)}</dd>
            <dt>Asunto:</dt><dd data-private>{m.subject || '(sin asunto)'}</dd>
          </dl>
        )}
        <MessageFrame id={m.id} />
        <Attachments messageId={m.id} list={m.attachments} />
      </div>
    </div>
  )
}

function ReplyButtons({ thread, box }: { thread: MailThread; box: Mailbox }) {
  const last = lastMessage(thread)
  return (
    <div className={s.replyBtns}>
      <button type="button" className={s.replyBtn} onClick={() => startReply(box.account, thread, 'reply')}><Reply size={17} aria-hidden="true" />Responder</button>
      {canReplyAll(last, box.account.email) && (
        <button type="button" className={s.replyBtn} onClick={() => startReply(box.account, thread, 'replyAll')}><ReplyAll size={17} aria-hidden="true" />Responder a todos</button>
      )}
      <button type="button" className={s.replyBtn} onClick={() => startReply(box.account, thread, 'forward')}><Forward size={17} aria-hidden="true" />Reenviar</button>
    </div>
  )
}

export function ThreadSkeleton() {
  return (
    <Loading label="Cargando conversación…" className={s.conv}>
      <div className={s.convHead}><h2 className={s.convTitle} style={{ flex: 1 }}><SkText w="55%" /></h2></div>
      {skRows(2, i => (
        <div key={i} className={s.msg}>
          <Sk w={40} h={40} r={20} />
          <div className={s.msgMain}>
            <div className={s.msgFrom}><SkText w={skWidth(i, 0.5)} /></div>
            <div style={{ fontSize: 14 }}><SkText w="82%" /><SkText w="64%" /><SkText w="71%" /></div>
          </div>
        </div>
      ))}
    </Loading>
  )
}
