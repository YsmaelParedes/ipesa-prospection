'use client'

/**
 * Correo como Outlook: la cinta de comandos arriba; carpetas, lista (con
 * Prioritarios y Otros, agrupada por fecha) y panel de lectura. Los correos
 * nuevos se escriben dentro del panel de lectura (o en una ventana aparte).
 * Colores y letras de Matices; la forma y los nombres, los de Outlook.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Archive, ArchiveRestore, ArrowLeft, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Clock, File, Flag, FolderInput, FolderPlus, Forward, Inbox, Mail, MailOpen,
  Menu, Paperclip, Pencil, Reply, ReplyAll, RotateCw, Send, Settings, ShieldAlert, Tags, Trash2, type LucideIcon,
} from 'lucide-react'
import { ComposeForm } from '@/components/mail/ComposeForm'
import menu from '@/components/mail/menu.module.css'
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { createLabel, dateGroup, fullDate, laterHint, listDate, nameOf } from '@/lib/mail/client'
import { openCompose, setInlineCompose, setMaximized, useComposeState } from '@/lib/mail/composeStore'
import { FOLDERS, FOLDER_LABEL, TAB_LABEL, type MailFolder, type MailListItem, type MailMessage, type MailThread } from '@/lib/mail/types'
import {
  Attachments, Avatar, Box, ContactBanner, ContactChip, CrmButtons, LabelChip, LabelMenu, MailLoadError, MessageFrame, MoveMenu, SearchBar, SnoozeMenu,
  canReplyAll, lastMessage, startReply, threadContact,
} from './parts'
import { focusRow, focusedRowId, useMailShortcuts } from './shortcuts'
import { OwnWindowButton } from './OwnWindow'
import type { Mailbox } from './useMailbox'
import s from './correo.module.css'

const FOLDER_ICON: Partial<Record<MailFolder, LucideIcon>> = {
  inbox: Inbox, drafts: Pencil, sent: Send, scheduled: CalendarClock, snoozed: Clock, spam: ShieldAlert, trash: Trash2, archive: Archive, starred: Flag,
}
const FAVORITES: MailFolder[] = ['inbox', 'sent', 'drafts']

const EMPTY: Partial<Record<MailFolder, string>> = {
  inbox: 'No hay nada aquí.', drafts: 'No hay borradores.', sent: 'No hay elementos enviados.', scheduled: 'No hay mensajes programados.',
  snoozed: 'No hay elementos pospuestos.', spam: 'No hay correo no deseado.', trash: 'No hay elementos eliminados.', archive: 'No hay elementos archivados.',
  starred: 'No hay mensajes marcados.', label: 'Esta carpeta está vacía.',
}

function Cmd({ label, icon, onClick, disabled, on, text = true }: { label: string; icon: ReactNode; onClick?: () => void; disabled?: boolean; on?: boolean; text?: boolean }) {
  return (
    <button type="button" className={`${s.cmd} ${on ? s.ibOn : ''}`} onClick={onClick} disabled={disabled} title={label} aria-label={label}>
      {icon}{text && <span className={s.cmdText}>{label}</span>}
    </button>
  )
}

/** Escritorio ancho: el correo nuevo va dentro del panel de lectura. */
function useWideOutlook() {
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 761px)')
    const sync = () => setWide(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return wide
}

export function OutlookView({ box, settings }: { box: Mailbox; settings: ReactNode | null }) {
  const { account, folder, items } = box
  const me = account.email
  const [navOpen, setNavOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState<null | 'move' | 'cat' | 'snooze'>(null)
  const compose = useComposeState()
  const wide = useWideOutlook()
  useEffect(() => { setNavOpen(false) }, [folder, box.label, box.q])

  // En la pantalla de Correo (y en computadora) el correo nuevo se escribe en el panel de lectura
  useEffect(() => {
    setInlineCompose(wide && !settings)
    return () => setInlineCompose(false)
  }, [wide, settings])
  const inlineWin = wide && !settings ? compose.windows.find(w => w.key === compose.active && !w.minimized && !w.maximized) ?? null : null

  const thread = box.thread.data && box.thread.data.id === box.threadId ? box.thread.data : null
  const sel = box.selectedIds
  const targets = sel.length ? sel : box.threadId ? [box.threadId] : []
  const targetItems = items.filter(i => targets.includes(i.id))
  const one = !sel.length && thread ? thread : null
  const unread = targetItems.length ? targetItems.some(i => i.unread) : false
  const flagged = targetItems.length ? targetItems.every(i => i.starred) : !!thread?.messages.some(m => m.starred)
  const inTrash = folder === 'trash' || !!thread?.inTrash && !sel.length
  const inSpam = folder === 'spam' || !!thread?.inSpam && !sel.length
  const special = folder === 'scheduled' || folder === 'drafts'
  const none = !targets.length

  const keyTargets = () => targets.length ? targets : [focusedRowId()].filter((x): x is string => !!x)
  useMailShortcuts(account.shortcuts && !settings, {
    c: () => openCompose(),
    '/': () => window.dispatchEvent(new Event('mail:focus-search')),
    j: () => { if (box.threadId) step(1); else focusRow(1) },
    k: () => { if (box.threadId) step(-1); else focusRow(-1) },
    u: box.closeThread,
    r: () => one && startReply(account, one, 'reply'),
    a: () => one && startReply(account, one, canReplyAll(lastMessage(one), me) ? 'replyAll' : 'reply'),
    f: () => one && startReply(account, one, 'forward'),
    e: () => { if (!special && folder !== 'archive') void box.act(keyTargets(), 'archive') },
    '#': () => { if (!special && !inTrash) void box.act(keyTargets(), 'trash') },
    Delete: () => { if (!special && !inTrash) void box.act(keyTargets(), 'trash') },
    s: () => { const ids = keyTargets(); const it = items.find(i => i.id === ids[0]); if (it) void box.act(ids, it.starred ? 'unstar' : 'star', { quiet: true }) },
    I: () => void box.act(keyTargets(), 'read', { quiet: true }),
    U: () => void box.act(keyTargets(), 'unread', { quiet: true }),
  })
  function step(n: 1 | -1) {
    const i = items.findIndex(x => x.id === box.threadId)
    const next = items[i + n]
    if (next) box.open(next)
  }

  const currentCats = targetItems.length ? targetItems.map(i => i.labels) : thread ? [thread.labels] : []

  const ribbon = (
    <div className={s.ribbon} role="toolbar" aria-label="Comandos">
      <span className={s.newMail}>
        <button type="button" className="btn btn-primary" style={{ height: 36, borderRadius: 8, padding: '0 14px' }} onClick={() => openCompose()}>
          <Mail size={16} aria-hidden="true" /><span>Correo nuevo</span>
        </button>
      </span>
      {folder === 'scheduled' ? (
        <>
          <Cmd label="Enviar ahora" icon={<Send size={17} />} disabled={!targetItems.length} onClick={() => targetItems.forEach(i => void box.sendNow(i))} />
          <Cmd label="Cancelar envío" icon={<Trash2 size={17} />} disabled={!targetItems.length} onClick={() => targetItems.forEach(i => void box.cancelSend(i))} />
        </>
      ) : folder === 'drafts' ? (
        <Cmd label="Descartar" icon={<Trash2 size={17} />} disabled={!targetItems.length} onClick={() => void box.discardDrafts(targetItems)} />
      ) : (
        <>
          {inTrash
            ? <Cmd label="Restaurar" icon={<ArchiveRestore size={17} />} disabled={none} onClick={() => void box.act(targets, 'untrash')} />
            : <Cmd label="Eliminar" icon={<Trash2 size={17} />} disabled={none} onClick={() => void box.act(targets, 'trash')} />}
          {folder === 'archive' || folder === 'snoozed'
            ? <Cmd label="Mover a Bandeja de entrada" text={false} icon={<Inbox size={17} />} disabled={none} onClick={() => void box.act(targets, 'inbox')} />
            : <Cmd label="Archivar" icon={<Archive size={17} />} disabled={none || inTrash} onClick={() => void box.act(targets, 'archive')} />}
          <MoveMenu open={menuOpen === 'move'} onClose={() => setMenuOpen(null)} labels={box.labels} kind="folder" onMove={to => void box.move(targets, to)}
            button={<Cmd label="Mover a" icon={<FolderInput size={17} />} disabled={none} on={menuOpen === 'move'} onClick={() => setMenuOpen(v => v === 'move' ? null : 'move')} />} />
          {inSpam
            ? <Cmd label="No es correo no deseado" icon={<ShieldAlert size={17} />} disabled={none} onClick={() => void box.act(targets, 'notspam')} />
            : <Cmd label="Correo no deseado" icon={<ShieldAlert size={17} />} disabled={none} onClick={() => void box.act(targets, 'spam')} />}
          <span className={s.vdiv} />
          <Cmd label="Responder" icon={<Reply size={17} />} disabled={!one} onClick={() => one && startReply(account, one, 'reply')} />
          <Cmd label="Responder a todos" text={false} icon={<ReplyAll size={17} />} disabled={!one || !canReplyAll(lastMessage(one), me)} onClick={() => one && startReply(account, one, 'replyAll')} />
          <Cmd label="Reenviar" text={false} icon={<Forward size={17} />} disabled={!one} onClick={() => one && startReply(account, one, 'forward')} />
          <span className={s.vdiv} />
          {unread
            ? <Cmd label="Marcar como leído" icon={<MailOpen size={17} />} disabled={none} onClick={() => void box.act(targets, 'read', { quiet: true })} />
            : <Cmd label="Marcar como no leído" icon={<Mail size={17} />} disabled={none} onClick={() => void box.act(targets, 'unread', { quiet: true })} />}
          {account.canSettings && (
            <LabelMenu open={menuOpen === 'cat'} onClose={() => setMenuOpen(null)} labels={box.labels} kind="category" title="Categorizar"
              current={currentCats} onApply={(add, remove) => void box.setLabels(targets, add, remove)} onCreated={() => void box.reloadLabels()}
              button={<Cmd label="Categorizar" icon={<Tags size={17} />} disabled={none} on={menuOpen === 'cat'} onClick={() => setMenuOpen(v => v === 'cat' ? null : 'cat')} />} />
          )}
          <Cmd label={flagged ? 'Quitar marca' : 'Marcar'} icon={<Flag size={17} />} disabled={none} onClick={() => void box.act(targets, flagged ? 'unstar' : 'star', { quiet: true })} />
          {folder === 'snoozed'
            ? <Cmd label="Quitar pospuesto" icon={<Clock size={17} />} disabled={none} onClick={() => void box.unsnooze(targets)} />
            : !inTrash && !inSpam && (
              <SnoozeMenu open={menuOpen === 'snooze'} onClose={() => setMenuOpen(null)} onPick={at => void box.snooze(targets, at)}
                button={<Cmd label="Posponer" icon={<Clock size={17} />} disabled={none} on={menuOpen === 'snooze'} onClick={() => setMenuOpen(v => v === 'snooze' ? null : 'snooze')} />} />
            )}
          {one && (
            <>
              <span className={s.vdiv} />
              <CrmButtons thread={one} me={me} render={b => b.href
                ? <Link key={b.label} href={b.href} className={s.cmd} title={b.label}>{b.icon}<span className={s.cmdText}>{b.label}</span></Link>
                : <Cmd key={b.label} label={b.label} icon={b.icon} onClick={b.onClick} />} />
            </>
          )}
        </>
      )}
    </div>
  )

  return (
    <div className={`${s.page} ${compose.windows.length ? s.pageTabs : ''}`}>
      <div className={s.bar}>
        <button type="button" className={`${s.ib} ${s.mobileOnly}`} aria-label="Carpetas" title="Carpetas" onClick={() => setNavOpen(true)}><Menu size={20} /></button>
        <SearchBar box={box} outlook />
        <div className={s.barRight}>
          <OwnWindowButton />
          <button type="button" className={`${s.ib} ${box.settingsTab ? s.ibOn : ''}`} aria-label="Configuración" title="Configuración"
            onClick={() => box.openSettings(box.settingsTab ? null : 'general')}><Settings size={20} /></button>
          <button type="button" className={s.account} onClick={() => box.openSettings('cuenta')} title={`Conectado: ${me}`}>
            <span className={s.accountIcon} style={{ background: 'var(--c-blue-soft)', color: 'var(--c-blue-ink)' }}><Mail size={16} aria-hidden="true" /></span>
            <span>{me}</span>
          </button>
        </div>
      </div>
      {!settings && ribbon}
      <div className={`${s.oBody} ${box.threadId || inlineWin || settings ? s.hasThread : ''}`}>
        {navOpen && <div className={`${s.navScrim} ${s.mobileOnly}`} onClick={() => setNavOpen(false)} />}
        <FolderPane box={box} open={navOpen} />
        {settings ? (
          <section className={s.reading} aria-label="Configuración">{settings}</section>
        ) : (
          <>
            <OutlookList box={box} />
            <section className={s.reading} aria-label="Panel de lectura">
              {inlineWin ? (
                <div className={s.inlineCompose}>
                  <ComposeForm win={inlineWin} provider="microsoft" me={me} signature={account.signature} onPopOut={() => setMaximized(inlineWin.key, true)} />
                </div>
              ) : box.threadId ? (
                <Reading box={box} />
              ) : sel.length ? (
                <div className={s.selectedPane}>
                  <span className={s.emptyIcon}><Mail size={28} /></span>
                  <span className={s.emptyTitle}>{sel.length === 1 ? '1 elemento seleccionado' : `${sel.length} elementos seleccionados`}</span>
                  <button type="button" className={s.linkBtn} onClick={box.clearSelection}>Cancelar selección</button>
                </div>
              ) : (
                <div className={s.empty}>
                  <span className={s.emptyIcon}><Mail size={28} /></span>
                  <span className={s.emptyTitle}>Seleccione un elemento para leerlo</span>
                  <span>No hay nada seleccionado</span>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}

function FolderPane({ box, open }: { box: Mailbox; open: boolean }) {
  const { counts, folder } = box
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const folders = box.labels.filter(l => l.kind === 'folder')
  const countOf = (f: MailFolder) => f === 'inbox' ? counts?.inbox : f === 'drafts' ? counts?.drafts : f === 'spam' ? counts?.spam : f === 'scheduled' ? counts?.scheduled : 0
  const item = (f: MailFolder, key: string) => {
    const Icon = FOLDER_ICON[f] ?? Inbox
    const n = countOf(f) ?? 0
    const on = folder === f && !box.q
    return (
      <button key={key} type="button" className={`${s.folder} ${s.fitem} ${on ? s.folderOn : ''} ${n > 0 && f !== 'drafts' && f !== 'scheduled' ? s.folderBold : ''}`}
        aria-current={on ? 'page' : undefined} onClick={() => box.openFolder(f)}>
        <Icon size={17} aria-hidden="true" />
        <span>{FOLDER_LABEL.microsoft[f]}</span>
        {n > 0 && <span className={s.count} style={f === 'inbox' ? { color: 'var(--brand-strong)', fontWeight: 800 } : undefined}>{n.toLocaleString('es-MX')}</span>}
      </button>
    )
  }
  const create = async () => {
    if (!name.trim()) return
    setBusy(true); setError('')
    try {
      const { label } = await createLabel(name.trim(), 'folder')
      void box.reloadLabels()
      setAdding(false); setName('')
      box.openFolder('label', label.id)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear') } finally { setBusy(false) }
  }
  return (
    <nav className={`${s.fpane} ${open ? s.navOpen : ''}`} aria-label="Carpetas">
      <div className={s.fhead}><ChevronDown size={15} aria-hidden="true" /><span>Favoritos</span></div>
      {FAVORITES.map(f => item(f, `fav-${f}`))}
      <div className={s.fhead} style={{ marginTop: 10 }}><ChevronDown size={15} aria-hidden="true" /><span>{box.account.email}</span></div>
      {FOLDERS.microsoft.map(f => item(f, f))}
      {box.labelsLoading && !folders.length && skRows(2, i => (
        <div key={i} className={`${s.folder} ${s.fitem}`} aria-hidden="true"><Sk w={17} h={17} r={4} /><SkText w={skWidth(i, 0.6)} /></div>
      ))}
      {folders.map(l => {
        const on = folder === 'label' && box.label === l.id && !box.q
        return (
          <button key={l.id} type="button" className={`${s.folder} ${s.fitem} ${on ? s.folderOn : ''}`} aria-current={on ? 'page' : undefined}
            onClick={() => box.openFolder('label', l.id)}>
            <File size={17} aria-hidden="true" /><span>{l.name}</span>
          </button>
        )
      })}
      {adding ? (
        <form className={menu.custom} onSubmit={e => { e.preventDefault(); void create() }}>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Nombre de la carpeta" aria-label="Nombre de la carpeta" maxLength={100} autoFocus />
          {error && <span className={menu.err} role="alert">{error}</span>}
          <div className={menu.customRow}>
            <button type="button" className={`btn btn-ghost ${menu.small}`} onClick={() => { setAdding(false); setName('') }}>Cancelar</button>
            <button type="submit" className={`btn btn-primary ${menu.small}`} disabled={busy || !name.trim()}>Crear</button>
          </div>
        </form>
      ) : (
        <button type="button" className={`${s.folder} ${s.fitem}`} style={{ color: 'var(--brand-strong)' }} onClick={() => setAdding(true)}>
          <FolderPlus size={17} aria-hidden="true" /><span>Crear carpeta nueva</span>
        </button>
      )}
    </nav>
  )
}

function OutlookList({ box }: { box: Mailbox }) {
  const { items, folder, account } = box
  const me = account.email
  const title = box.q || box.onlyContacts ? 'Resultados de la búsqueda'
    : folder === 'label' ? box.labels.find(l => l.id === box.label)?.name ?? 'Carpeta' : FOLDER_LABEL.microsoft[folder] ?? 'Correo'
  const groups = useMemo(() => {
    const out: { name: string; items: MailListItem[] }[] = []
    for (const it of items) {
      const g = folder === 'scheduled' || folder === 'snoozed' ? (folder === 'scheduled' ? 'Programados' : 'Pospuestos') : dateGroup(it.date)
      const last = out.at(-1)
      if (last && last.name === g) last.items.push(it); else out.push({ name: g, items: [it] })
    }
    return out
  }, [items, folder])
  const all = items.length > 0 && box.selectedIds.length === items.length
  return (
    <section className={s.olist} aria-label={title}>
      <div className={s.olistHead}>
        <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label={all ? 'No seleccionar ninguno' : 'Seleccionar todos'} title={all ? 'No seleccionar ninguno' : 'Seleccionar todos'}
          onClick={() => all || box.selectedIds.length ? box.clearSelection() : box.selectWhere(() => true)}>
          <Box on={all} some={box.selectedIds.length > 0 && !all} />
        </button>
        <span className={s.olistTitle}>{title}</span>
        <span style={{ marginLeft: 'auto', display: 'flex' }}>
          <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Actualizar" title="Actualizar" onClick={box.refresh}><RotateCw size={16} /></button>
          <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Más recientes" title="Más recientes" disabled={box.pageIndex === 0} onClick={box.prevPage}><ChevronLeft size={17} /></button>
          <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Más antiguos" title="Más antiguos" disabled={!box.hasNext} onClick={box.nextPage}><ChevronRight size={17} /></button>
        </span>
      </div>
      {box.tab && (
        <div className={s.otabs} role="tablist" aria-label="Bandeja de entrada">
          {box.tabList.map(t => {
            const n = box.counts?.tabs[t] ?? 0
            return (
              <button key={t} type="button" role="tab" aria-selected={box.tab === t} className={`${s.otab} ${box.tab === t ? s.otabOn : ''}`} onClick={() => box.openTab(t)}>
                {TAB_LABEL.microsoft[t]}{n > 0 && t !== box.tab && <span className={s.otabCount}>{n}</span>}
              </button>
            )
          })}
        </div>
      )}
      {box.list.error && !box.list.data ? (
        <MailLoadError error={box.list.error} provider="microsoft" onRetry={() => void box.list.reload()} />
      ) : box.list.loading ? (
        <OutlookListSkeleton />
      ) : !items.length ? (
        <div className={s.empty}>
          <span className={s.emptyIcon}><Inbox size={28} /></span>
          <span>{box.q || box.onlyContacts ? 'No se encontraron resultados.' : EMPTY[folder]}</span>
        </div>
      ) : (
        <ul className={s.rows} aria-label="Mensajes">
          {groups.map(g => (
            <Fragment key={`${g.name}-${g.items[0].id}`}>
              <li className={s.group} aria-hidden="true">{g.name}</li>
              {g.items.map(it => <OutlookRow key={it.id} box={box} item={it} me={me} />)}
            </Fragment>
          ))}
        </ul>
      )}
    </section>
  )
}

function OutlookRow({ box, item, me }: { box: Mailbox; item: MailListItem; me: string }) {
  const { folder } = box
  const on = box.selected.has(item.id)
  const open = box.threadId === item.id
  const who = folder === 'sent' || folder === 'drafts' || folder === 'scheduled' ? item.to[0] ?? item.from[0] : item.from[0]
  const name = who ? nameOf(who, me) : '(desconocido)'
  const fromContact = item.from.some(a => a.email !== me && box.contacts[a.email])
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const when = folder === 'scheduled' || folder === 'snoozed'
    ? (item.failed ? 'No se envió' : item.at ? laterHint(new Date(item.at)) : listDate(item.date, 'microsoft'))
    : listDate(item.date, 'microsoft')
  return (
    <li className={`${s.oitem} ${item.unread ? s.oitemUnread : ''} ${item.starred ? s.oitemFlag : ''} ${on || open ? s.oitemSel : ''}`}
      data-mail-row={item.id} tabIndex={0} aria-current={open ? 'true' : undefined}
      onClick={() => box.open(item)}
      onKeyDown={e => {
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === 'o') { e.preventDefault(); box.open(item) }
        else if (e.key === 'x' || e.key === ' ') { e.preventDefault(); box.toggle(item.id) }
      }}>
      <button type="button" className={s.olead} style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer' }}
        aria-label={on ? 'Quitar de la selección' : 'Seleccionar'} aria-pressed={on} onClick={e => { stop(e); box.toggle(item.id) }}>
        {on || box.selectedIds.length ? <Box on={on} /> : who ? <Avatar who={who} small /> : <Box on={false} />}
      </button>
      <div style={{ minWidth: 0 }}>
        <div className={s.oline}>
          {folder === 'drafts' && <span className={s.draftTag}>[Borrador]</span>}
          <span className={s.ofrom} style={item.unread ? { fontWeight: 800 } : undefined}>{name}</span>
          <span className={s.oicons}>
            {item.hasAttachments && <Paperclip size={13} aria-label="Con adjuntos" />}
            {item.starred && <Flag size={13} aria-label="Marcado" style={{ color: 'var(--danger-ink)' }} />}
          </span>
        </div>
        <div className={s.oline}>
          <span className={`${s.osubject} ${item.unread ? s.osubjectUnread : ''}`} data-private>{item.subject || '(Sin asunto)'}</span>
          <span className={`${s.odate} ${item.unread ? s.odateUnread : ''}`} style={item.failed ? { color: 'var(--danger-ink)' } : undefined}>{when}</span>
        </div>
        <div className={s.osnippet} data-private>{item.snippet || ' '}</div>
        {(fromContact || item.labels.length > 0) && (
          <div className={s.oline} style={{ marginTop: 4, flexWrap: 'wrap' }}>
            {fromContact && <ContactChip />}
            {item.labels.slice(0, 3).map(n => <LabelChip key={n} name={n} />)}
          </div>
        )}
      </div>
      <div className={s.ohover} onClick={stop}>
        {folder === 'scheduled' ? (
          <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Cancelar envío" title="Cancelar envío" onClick={() => void box.cancelSend(item)}><Trash2 size={15} /></button>
        ) : folder === 'drafts' ? (
          <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Descartar" title="Descartar" onClick={() => void box.discardDrafts([item])}><Trash2 size={15} /></button>
        ) : (
          <>
            {folder !== 'trash' && <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Eliminar" title="Eliminar" onClick={() => void box.act([item.id], 'trash')}><Trash2 size={15} /></button>}
            <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label={item.unread ? 'Marcar como leído' : 'Marcar como no leído'} title={item.unread ? 'Marcar como leído' : 'Marcar como no leído'}
              onClick={() => void box.act([item.id], item.unread ? 'read' : 'unread', { quiet: true })}>{item.unread ? <MailOpen size={15} /> : <Mail size={15} />}</button>
            <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label={item.starred ? 'Quitar marca' : 'Marcar'} title={item.starred ? 'Quitar marca' : 'Marcar'}
              onClick={() => void box.act([item.id], item.starred ? 'unstar' : 'star', { quiet: true })}><Flag size={15} /></button>
          </>
        )}
      </div>
    </li>
  )
}

function OutlookListSkeleton() {
  return (
    <Loading label="Cargando correos…" as="div" className={s.rows}>
      <div className={s.group}><SkText w={60} /></div>
      {skRows(9, i => (
        <div key={i} className={s.oitem}>
          <span className={s.olead}><Sk w={32} h={32} r={16} /></span>
          <div style={{ minWidth: 0 }}>
            <div className={s.oline} style={{ fontSize: 14 }}><SkText w={skWidth(i, 0.6)} /></div>
            <div className={s.oline} style={{ fontSize: 13.5 }}><SkText w={skWidth(i + 2, 0.8)} /></div>
            <div className={s.osnippet}><SkText w={skWidth(i + 5)} /></div>
          </div>
        </div>
      ))}
    </Loading>
  )
}

// ─── Panel de lectura ────────────────────────────────────────────────────────

function Reading({ box }: { box: Mailbox }) {
  const q = box.thread
  const thread = q.data && q.data.id === box.threadId ? q.data : null
  const me = box.account.email
  const scheduled = box.folder === 'scheduled' ? box.items.find(i => i.id === box.threadId) ?? null : null
  const back = (
    <button type="button" className={`${s.ib} ${s.mobileOnly}`} aria-label="Volver" title="Volver" onClick={box.closeThread}><ArrowLeft size={19} /></button>
  )
  if (q.error && !thread) return <>{back}<MailLoadError error={q.error} provider="microsoft" onRetry={() => void q.reload()} /></>
  if (!thread) return <ReadingSkeleton />
  return (
    <>
      <div className={s.readingHead}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {back}
          <h2 className={s.readingTitle} data-private>{thread.subject || '(Sin asunto)'}</h2>
        </div>
        {thread.labels.length > 0 && (
          <div className={s.oline} style={{ marginTop: 8, flexWrap: 'wrap' }}>
            {thread.labels.map(n => <LabelChip key={n} name={n} big onRemove={box.account.canSettings ? () => void box.setLabels([thread.id], [], [n]) : undefined} />)}
          </div>
        )}
      </div>
      <div className={s.readingScroll}>
        {scheduled && (
          <div className={s.laterBanner} style={{ margin: 0, ...(scheduled.failed ? { background: 'var(--danger-soft)', color: 'var(--danger-ink)' } : {}) }}>
            <CalendarClock size={16} aria-hidden="true" />
            <span>{scheduled.failed ? 'No se pudo enviar este mensaje.' : `Se enviará el ${scheduled.at ? fullDate(scheduled.at) : ''}`}</span>
            <button type="button" className="btn btn-ghost" onClick={() => void box.cancelSend(scheduled)}>Cancelar envío</button>
            <button type="button" className="btn btn-primary" onClick={() => void box.sendNow(scheduled)}>{scheduled.failed ? 'Intentar de nuevo' : 'Enviar ahora'}</button>
          </div>
        )}
        {thread.snoozedUntil && (
          <div className={s.laterBanner} style={{ margin: 0 }}>
            <Clock size={16} aria-hidden="true" />
            <span>Pospuesto hasta el {fullDate(thread.snoozedUntil)}</span>
            <button type="button" className="btn btn-ghost" onClick={() => void box.unsnooze([thread.id])}>Quitar pospuesto</button>
          </div>
        )}
        <ContactBanner contact={threadContact(thread, me)} />
        <OutlookMessages thread={thread} box={box} scheduled={!!scheduled} />
      </div>
    </>
  )
}

/** Mensajes de la conversación, el más nuevo arriba (como Outlook). */
function OutlookMessages({ thread, box, scheduled }: { thread: MailThread; box: Mailbox; scheduled: boolean }) {
  const me = box.account.email
  const ordered = useMemo(() => [...thread.messages].reverse(), [thread.messages])
  const newest = ordered[0]?.id
  // Abiertos al entrar: el más nuevo y los no leídos, desde el primer cuadro
  const key = `${thread.id}:${ordered.length}`
  const atStart = () => new Set(ordered.filter(m => m.unread || m.id === newest).map(m => m.id))
  const [state, setState] = useState(() => ({ key, open: atStart() }))
  if (state.key !== key) setState({ key, open: atStart() })
  const open = state.open
  const setOpen = (fn: (p: Set<string>) => Set<string>) => setState(st => ({ ...st, open: fn(st.open) }))
  return (
    <>
      {ordered.map(m => open.has(m.id) ? (
        <OutlookMessage key={m.id} m={m} thread={thread} box={box} scheduled={scheduled}
          onCollapse={ordered.length > 1 ? () => setOpen(p => { const n = new Set(p); n.delete(m.id); return n }) : undefined} />
      ) : (
        <button key={m.id} type="button" className={`${s.card} ${s.ocoll}`} onClick={() => setOpen(p => new Set(p).add(m.id))}>
          <Avatar who={m.from} small />
          <span style={{ minWidth: 0 }}>
            <span className={s.msgName}>{m.draft ? <span className={s.draftTag}>[Borrador] </span> : null}{nameOf(m.from, me)}</span>
            <span className={s.msgSnippet} data-private style={{ display: 'block' }}>{m.snippet}</span>
          </span>
          <span className={s.msgDate}>{listDate(m.date, 'microsoft')}</span>
        </button>
      ))}
    </>
  )
}

function OutlookMessage({ m, thread, box, scheduled, onCollapse }: { m: MailMessage; thread: MailThread; box: Mailbox; scheduled: boolean; onCollapse?: () => void }) {
  const me = box.account.email
  const toText = m.to.map(a => a.name || a.email).join('; ')
  const ccText = m.cc.map(a => a.name || a.email).join('; ')
  return (
    <div className={`${s.card} ${s.ocard}`}>
      <div className={s.ocardTop}>
        <Avatar who={m.from} />
        <div style={{ minWidth: 0, flex: 1, cursor: onCollapse ? 'pointer' : undefined }} onClick={onCollapse}>
          <div className={s.msgFrom}>
            {m.draft && <span className={s.draftTag}>[Borrador] </span>}
            <b>{m.from.name || m.from.email}</b> {m.from.name && <small>&lt;{m.from.email}&gt;</small>}
          </div>
          <div className={s.msgSnippet} style={{ whiteSpace: 'normal' }}>Para: {toText || '(sin destinatarios)'}</div>
          {ccText && <div className={s.msgSnippet} style={{ whiteSpace: 'normal' }}>CC: {ccText}</div>}
        </div>
        <div className={s.ocardActs}>
          {!m.draft && !scheduled && (
            <span style={{ display: 'flex' }}>
              <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Responder" title="Responder" onClick={() => startReply(box.account, thread, 'reply', m)}><Reply size={16} /></button>
              {canReplyAll(m, me) && <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Responder a todos" title="Responder a todos" onClick={() => startReply(box.account, thread, 'replyAll', m)}><ReplyAll size={16} /></button>}
              <button type="button" className={`${s.ib} ${s.ibSm}`} aria-label="Reenviar" title="Reenviar" onClick={() => startReply(box.account, thread, 'forward', m)}><Forward size={16} /></button>
            </span>
          )}
          <span className={s.msgDate}>{fullDate(m.date)}</span>
        </div>
      </div>
      <Attachments messageId={m.id} list={m.attachments} outlook />
      <MessageFrame id={m.id} />
      {!m.draft && !scheduled && (
        <div className={s.ominiBtns}>
          <button type="button" className={`${s.replyBtn} ${s.ominiBtn}`} onClick={() => startReply(box.account, thread, 'reply', m)}><Reply size={16} aria-hidden="true" />Responder</button>
          <button type="button" className={`${s.replyBtn} ${s.ominiBtn}`} onClick={() => startReply(box.account, thread, 'forward', m)}><Forward size={16} aria-hidden="true" />Reenviar</button>
        </div>
      )}
    </div>
  )
}

function ReadingSkeleton() {
  return (
    <Loading label="Cargando mensaje…" className={s.readingScroll} style={{ paddingTop: 16 }}>
      <h2 className={s.readingTitle}><SkText w="60%" /></h2>
      <div className={`${s.card} ${s.ocard}`}>
        <div className={s.ocardTop}><Sk w={40} h={40} r={20} /><div style={{ flex: 1, fontSize: 14 }}><SkText w="40%" /><SkText w="55%" /></div></div>
        <div style={{ fontSize: 14 }}><SkText w="86%" /><SkText w="70%" /><SkText w="62%" /></div>
      </div>
    </Loading>
  )
}
