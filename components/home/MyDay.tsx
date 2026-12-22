'use client'

import { useState } from 'react'
import { AlarmClock, PartyPopper, Phone } from 'lucide-react'
import Link from '@/components/CachedLink'
import { WhatsAppIcon } from '@/components/icons'
import { SkText } from '@/components/Skeleton'
import { reminderSubject, reminderTitle, type Reminder } from '@/lib/crm'
import { openQuickCreate } from '@/lib/crmEvents'
import { dayItems, dueReminders, type DashboardData, type DayItem, type DayKind } from '@/lib/dashboard'
import { fmtAgo, fmtDue } from '@/lib/datetime'
import { count, plural } from '@/lib/monthlyNumbers'
import { fmtPhone } from '@/lib/phone'
import { DayRowsSkeleton } from './DayRowsSkeleton'
import s from './home.module.css'

const ROWS = 8

/** Lo que toca hoy, junto: a quién llamar, los recordatorios y los chats de WhatsApp sin leer. */
export function MyDay({ data, reminders, now, readonly, onComplete }: {
  data: DashboardData
  /** null: todavía no llegan. */
  reminders: Reminder[] | null
  now: Date
  readonly: boolean
  /** Regresa false si no se pudo. */
  onComplete: (id: string) => Promise<boolean>
}) {
  const [only, setOnly] = useState<DayKind | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const { calls, chats, base } = data
  const due = dueReminders(reminders ?? [], now)
  const counts: Record<DayKind, number> = { call: calls.count, reminder: due.length, chat: chats?.unread ?? 0 }
  const pending = counts.call + counts.reminder + counts.chat
  const items = dayItems({ calls: calls.next, chats: chats?.latest ?? [], reminders: due }, now, only, ROWS)

  const complete = async (id: string) => {
    setSaving(id); setFailed(false)
    const ok = await onComplete(id)
    setSaving(null); setFailed(!ok)
  }
  const kinds: { kind: DayKind; label: string }[] = [
    { kind: 'call', label: 'por llamar' },
    { kind: 'reminder', label: 'en agenda' },
    ...(chats ? [{ kind: 'chat' as const, label: 'sin leer' }] : []),
  ]

  return (
    <section className={`${s.card} ${s.day}`} aria-label="Mi día">
      <div className={s.dayHead}>
        <h3>Mi día</h3>
        <span className={s.note} aria-live="polite">{reminders === null ? <SkText w={86} inline /> : pending ? plural(pending, 'pendiente', 'pendientes') : 'Todo al día'}</span>
      </div>
      <div className={s.kinds} role="group" aria-label="Ver solo">
        {kinds.map(k => (
          <button key={k.kind} type="button" aria-pressed={only === k.kind} onClick={() => setOnly(v => v === k.kind ? null : k.kind)}>
            <strong>{k.kind === 'reminder' && reminders === null ? <SkText w={18} /> : count(counts[k.kind])}</strong>
            <span>{k.label}</span>
          </button>
        ))}
      </div>
      {failed && <p className={s.failed} role="alert">No se pudo completar el recordatorio. Inténtalo de nuevo.</p>}
      {reminders === null ? <DayRowsSkeleton />
        : items.length === 0 ? <Clear only={only} noContacts={base.total === 0} readonly={readonly} />
        : (
          <ul className={s.items}>
            {items.map(item => <Row key={item.key} item={item} now={now} readonly={readonly} busy={item.kind === 'reminder' && saving === item.reminder.id} onComplete={complete} />)}
          </ul>
        )}
      {reminders !== null && <More only={only} counts={counts} fresh={calls.fresh} shown={items} />}
      <div className={s.foot}>
        {base.total === 0
          ? <Link href="/contactos" className="btn btn-primary">Agregar contactos</Link>
          : calls.count + calls.fresh > 0 && !readonly
            ? <Link href="/comercial" className="btn btn-primary"><Phone size={16} aria-hidden="true" />Empezar a llamar</Link>
            : <Link href="/comercial" className="btn btn-ghost">Abrir Sistema Comercial</Link>}
      </div>
    </section>
  )
}

function Row({ item, now, readonly, busy, onComplete }: { item: DayItem; now: Date; readonly: boolean; busy: boolean; onComplete: (id: string) => void }) {
  if (item.kind === 'call') {
    const { call } = item
    return (
      <li className={`${s.item} ${s.call}`}>
        <span className={s.icon} aria-hidden="true"><Phone /></span>
        <span className={s.what}>
          <strong title={call.name}>{call.name}</strong>
          <small><b className={item.late ? s.late : undefined}>{item.late ? 'Vencida' : call.when === 'new' ? 'Nuevo' : 'Hoy'}</b> · {call.when === 'new' ? 'Sin llamar' : call.action || 'Dar seguimiento'}</small>
        </span>
        <Link href={`/contactos?id=${call.id}&from=inicio`} className={`${s.act} ${s.whole}`} aria-label={`${readonly ? 'Ver' : 'Llamar'}: ${call.name}`}>{readonly ? 'Ver' : 'Llamar'}</Link>
      </li>
    )
  }
  if (item.kind === 'chat') {
    const { chat } = item
    const name = chat.name ?? fmtPhone(chat.phone)
    return (
      <li className={`${s.item} ${s.chat}`}>
        <span className={s.icon}><WhatsAppIcon /></span>
        <span className={s.what}>
          <strong title={name}>{name}</strong>
          <small><b>{fmtAgo(chat.at, now)}</b> · {chat.text || 'Mensaje sin leer'}</small>
        </span>
        <Link href={`/whatsapp?phone=${chat.phone}`} className={`${s.act} ${s.whole}`} aria-label={`Abrir el chat: ${name}`}>Abrir</Link>
      </li>
    )
  }
  const { reminder } = item
  const title = reminderTitle(reminder), subject = reminderSubject(reminder)
  return (
    <li className={`${s.item} ${s.reminder}`}>
      <span className={s.icon} aria-hidden="true"><AlarmClock /></span>
      <span className={s.what}>
        <strong title={title}>{title}</strong>
        <small>
          <b className={item.late ? s.late : undefined}>{item.late ? fmtDue(reminder.fecha_recordatorio, now) : reminder.fecha_recordatorio.slice(11, 16)}</b>
          {subject && <> · {reminder.contact_id ? <Link href={`/contactos?id=${reminder.contact_id}&from=inicio`}>{subject}</Link> : subject}</>}
        </small>
      </span>
      {!readonly && <button type="button" className={s.act} disabled={busy} aria-label={`Listo: ${title}`} onClick={() => onComplete(reminder.id)}>Listo</button>}
    </li>
  )
}

/** Lo que no cabe en la lista, con el enlace a donde está completo. */
function More({ only, counts, fresh, shown }: { only: DayKind | null; counts: Record<DayKind, number>; fresh: number; shown: DayItem[] }) {
  if (only === 'chat') return counts.chat > shown.length ? <Link href="/whatsapp" className={s.more}>Ver los {count(counts.chat)} chats en WhatsApp →</Link> : null
  if (only === 'reminder') return counts.reminder > shown.length ? <Link href="/recordatorios" className={s.more}>Ver los {count(counts.reminder)} en la Agenda →</Link> : null
  if (only === 'call' && counts.call > shown.length) return <Link href="/comercial" className={s.more}>Ver las {count(counts.call)} en Sistema Comercial →</Link>
  // Los prospectos sin trabajar no son pendientes de hoy: se cuentan aparte, como en Comercial › Hoy
  return fresh > 0 ? <Link href="/comercial" className={s.more}>{plural(fresh, 'contacto nuevo', 'contactos nuevos')} sin llamar →</Link> : null
}

function Clear({ only, noContacts, readonly }: { only: DayKind | null; noContacts: boolean; readonly: boolean }) {
  if (noContacts && only !== 'reminder' && only !== 'chat') return (
    <div className={s.clear}><strong>Empieza por tus contactos</strong><p>Agrega a tus clientes y aquí verás a quién llamar cada día.</p></div>
  )
  return (
    <div className={s.clear}>
      <PartyPopper aria-hidden="true" />
      <strong>{only === 'call' ? 'Sin llamadas pendientes' : only === 'chat' ? 'Sin chats por leer' : only === 'reminder' ? 'Nada en tu agenda para hoy' : 'Todo al día'}</strong>
      {!readonly && only !== 'call' && only !== 'chat' && <button type="button" className="link-btn" onClick={() => openQuickCreate({ kind: 'reminder' })}>Programar un recordatorio</button>}
    </div>
  )
}
