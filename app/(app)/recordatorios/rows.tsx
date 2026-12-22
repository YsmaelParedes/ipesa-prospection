'use client'

/* Los renglones de la Agenda: recordatorios (se marcan aquí mismo) y seguimientos
   del Sistema Comercial (se registran allá; aquí solo se les cambia la fecha). */

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Activity, AlarmClock, CalendarClock, Check, Trash2, UserRound } from 'lucide-react'
import { StatusChip, fmtDay } from '@/components/CommercialUI'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FollowupDateDialog } from '@/components/FollowupDateDialog'
import { itemWhen, type AgendaItem } from '@/lib/agenda'
import { remTypeInfo, reminderSubject, reminderTitle, type Reminder } from '@/lib/crm'
import { openQuickCreate } from '@/lib/crmEvents'
import { MESES, QUICK_WHEN, type QuickWhen } from '@/lib/datetime'
import s from './agenda.module.css'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')
const fmtDoneAt = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`
}

/* ── Posponer ── */
function SnoozeMenu({ onPick }: { onPick: (when: QuickWhen) => void }) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const toggle = () => {
    // Cerca del borde de abajo (o de la barra del celular) se abre hacia arriba
    const r = ref.current?.getBoundingClientRect()
    setUp(!!r && window.innerHeight - r.bottom < 280)
    setOpen(o => !o)
  }
  useEffect(() => {
    if (!open) return
    const click = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', click)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div className={s.snooze} ref={ref}>
      <button type="button" onClick={toggle} title="Posponer" aria-label="Posponer" aria-haspopup="menu" aria-expanded={open}
        className={cx(s.icon, s.press, !open && s.quiet)}><AlarmClock /></button>
      {open && (
        <div className={cx(s.snoozeMenu, up && s.up)} role="menu">
          <div className={s.snoozeTitle}>Posponer a…</div>
          {QUICK_WHEN.map(w => (
            <button key={w.key} type="button" role="menuitem" className={s.press} onClick={() => { setOpen(false); onPick(w.key) }}>{w.label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export type RowActions = {
  readonly: boolean
  today: string
  onToggle: (r: Reminder) => void
  onDelete: (r: Reminder) => void
  onSnooze: (r: Reminder, when: QuickWhen) => void
  onDateSaved: (msg: string) => void
}

/** `sameDay`: la lista es de un solo día (elegido en el calendario), así que basta la hora. */
export function AgendaRow({ item, sameDay = false, ...actions }: { item: AgendaItem; sameDay?: boolean } & RowActions) {
  return item.kind === 'com'
    ? <FollowRow item={item} sameDay={sameDay} {...actions} />
    : <ReminderRow item={item} sameDay={sameDay} {...actions} />
}

function ReminderRow({ item, sameDay, readonly, today, onToggle, onDelete, onSnooze }: { item: AgendaItem & { kind: 'rem' }; sameDay: boolean } & RowActions) {
  const { r } = item
  const [confirmDel, setConfirmDel] = useState(false)
  const info = remTypeInfo(r.type)
  const subject = reminderSubject(r)
  const title = reminderTitle(r)
  const canEdit = !readonly && !r.completado
  const body = (
    <>
      <span className={s.title}>{title}</span>
      <span className={s.meta}>
        <i className={s.dot} style={{ background: info.color }} />
        <span>{info.label}{subject && ` · ${subject}`}{r.completado && r.completado_at && ` · Completado el ${fmtDoneAt(r.completado_at)}`}</span>
        {r.priority === 'high' && !r.completado && <span className={s.flag}>Alta</span>}
      </span>
    </>
  )
  return (
    <article className={cx(s.row, r.completado && s.done)}>
      <button type="button" className={cx(s.check, s.press)} disabled={readonly} aria-pressed={r.completado} onClick={() => onToggle(r)}
        title={r.completado ? 'Regresar a pendientes' : 'Marcar como listo'} aria-label={`${r.completado ? 'Regresar a pendientes' : 'Marcar como listo'}: ${title}`}>
        <span><Check strokeWidth={3} /></span>
      </button>
      {canEdit
        ? <button type="button" className={s.main} title="Editar" onClick={() => openQuickCreate({ kind: 'reminder', reminder: r })}>{body}</button>
        : <div className={s.main}>{body}</div>}
      <div className={s.actions}>
        {/* Recordatorio ligado a un contacto: su ficha comercial, para registrar la llamada o la visita */}
        {r.contact_id && (
          <Link href={`/contactos?id=${r.contact_id}&from=agenda`} title={`Abrir la ficha de ${subject ?? 'su cliente'}`} aria-label={`Abrir la ficha de ${subject ?? 'su cliente'}`}
            className={cx(s.icon, s.quiet, s.press)}><UserRound /></Link>
        )}
        {canEdit && <SnoozeMenu onPick={when => onSnooze(r, when)} />}
        {!readonly && (
          <button type="button" onClick={() => setConfirmDel(true)} title="Eliminar" aria-label={`Eliminar: ${title}`} className={cx(s.icon, s.danger, s.quiet, s.press)}><Trash2 /></button>
        )}
      </div>
      {!r.completado && <span className={cx(s.when, item.late && s.late)}>{itemWhen(item, today, sameDay)}</span>}
      <ConfirmDialog open={confirmDel} title="¿Eliminar este recordatorio?" confirmLabel="Eliminar"
        onConfirm={() => { onDelete(r); setConfirmDel(false) }} onCancel={() => setConfirmDel(false)}>
        «{title}» se borra de tu agenda. Esta acción no se puede deshacer.
      </ConfirmDialog>
    </article>
  )
}

function FollowRow({ item, sameDay, readonly, today, onDateSaved }: { item: AgendaItem & { kind: 'com' }; sameDay: boolean } & RowActions) {
  const { c } = item
  const [changing, setChanging] = useState(false)
  const name = c.company?.trim() || c.name
  const when = itemWhen(item, today, sameDay)
  return (
    <article className={s.row}>
      <span className={s.mark} title="Sistema Comercial"><Activity aria-hidden="true" /></span>
      <Link href={`/contactos?id=${c.id}&from=agenda`} className={s.main}>
        <span className={s.title}>{c.next_action || 'Dar seguimiento'}</span>
        <span className={s.meta}><span>{name}</span><StatusChip value={c.commercial_status} /></span>
      </Link>
      {!readonly && (
        // Siempre a la vista (no solo al pasar el mouse): es lo único que se hace aquí con un seguimiento
        <div className={s.actions}>
          <button type="button" onClick={() => setChanging(true)} title="Cambiar fecha" aria-label={`Cambiar la fecha del seguimiento de ${name}`}
            className={cx(s.icon, s.press)}><CalendarClock /></button>
        </div>
      )}
      {when && <span className={cx(s.when, item.late && s.late)}>{when}</span>}
      {!readonly && <Link href={`/contactos?id=${c.id}&from=agenda`} className={cx(s.register, s.press)} aria-label={`Registrar el seguimiento de ${name}`}>Registrar</Link>}
      {!readonly && (
        <FollowupDateDialog open={changing} today={today} onClose={() => setChanging(false)}
          onSaved={nc => onDateSaved(nc.next_action_at ? `${name}: ahora el ${fmtDay(nc.next_action_at)}` : `${name}: fecha cambiada`)}
          contact={{ id: c.id, name, next_action: c.next_action, next_action_at: c.next_action_at }} />
      )}
    </article>
  )
}
