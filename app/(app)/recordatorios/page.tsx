'use client'

import { useCallback, useMemo, useState } from 'react'
import { CalendarDays, Check, X } from 'lucide-react'
import { LoadFailed } from '@/components/LoadFailed'
import { SkText } from '@/components/Skeleton'
import { PageCount } from '@/components/PageCount'
import { cachedQueryData, apiFetch } from '@/lib/apiClient'
import { ViewTabs } from '@/components/list/parts'
import { AGENDA_VIEWS, COMMERCIAL_TYPE, agendaGroups, byDate, dayOf, fmtDayLong, followupItem, inAgendaView, reminderItem, type AgendaItem, type AgendaView } from '@/lib/agenda'
import type { CommercialContact } from '@/lib/commercial'
import { REMINDER_TYPES, remTypeInfo, type Reminder } from '@/lib/crm'
import { notifyDataChanged, useDataChanged } from '@/lib/crmEvents'
import { QUICK_WHEN, quickDate, toDbLocal, type QuickWhen } from '@/lib/datetime'
import { useSession } from '@/lib/profile'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'
import { AgendaListSkeleton, AgendaSideSkeleton } from './AgendaSkeleton'
import { Capture } from './Capture'
import { MonthCalendar } from './MonthCalendar'
import { AgendaRow, type RowActions } from './rows'
import l from '@/components/list/list.module.css'
import s from './agenda.module.css'

/** GET /api/data/commercial/agenda: seguimientos del sistema comercial con su fecha. */
type CommercialData = { today: string; followUps: CommercialContact[]; total?: number }

/** Con muchos vencidos se ven los primeros y «Ver N más»: que no escondan lo de hoy. */
const LATE_MAX = 5, LATE_SHOWN = 3
const fmtN = (n: number) => n.toLocaleString('es-MX')
const plural = (n: number, one: string) => `${fmtN(n)} ${one}${n !== 1 ? 's' : ''}`
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
/** El seguimiento comercial lleva el rojo de la marca. */
const typeInfo = (t: string) => t === COMMERCIAL_TYPE ? { label: 'Sistema Comercial', color: 'var(--brand-ink)' } : remTypeInfo(t)

/* ══════════════ AGENDA ══════════════ */
export default function AgendaPage() {
  const session  = useSession()
  const readonly = session?.store?.access === 'readonly'
  const [reminders, setReminders] = useState<Reminder[]>(() => cachedQueryData('/api/data/reminders')?.reminders ?? [])
  const [commercial, setCommercial] = useState<CommercialData | null>(() => cachedQueryData('/api/data/commercial/agenda') ?? null)
  const [loading, setLoading] = useState(() => !cachedQueryData('/api/data/reminders'))
  useDataReady(loading, 'recordatorios')
  const [view, setView] = useState<AgendaView>('pendientes')
  const tab = view === 'completados' ? 'done' : 'pending'
  const [type, setType] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [allLate, setAllLate] = useState(false)
  const [showSide, setShowSide] = useState(false)   // celular: el calendario se abre con su botón
  // Los que se acaban de marcar siguen en su lugar, tachados, por si fue sin querer
  const [justDone, setJustDone] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState('')
  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2600) }

  const [loadError, setLoadError] = useState('')
  const load = useCallback(async () => {
    try {
      const [remRes, comRes] = await Promise.all([apiFetch('/api/data/reminders'), apiFetch('/api/data/commercial/agenda')])
      const remData = await remRes.json().catch(() => ({}))
      // Si falló, no se muestra «Todo al día»: se dice que no se pudo cargar
      if (!remRes.ok) throw new Error(remData.error || 'No se pudo cargar tu agenda')
      setReminders(remData.reminders || [])
      if (comRes.ok) setCommercial(await comRes.json())
      setLoadError('')
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setLoadError(e instanceof Error && e.message ? e.message : 'No se pudo cargar tu agenda')
    } finally { setLoading(false) }
  }, [])
  useQueryEffect(() => { load() }, [load])
  useDataChanged(['reminder', 'commercial'], load)

  const mutate = async (url: string, method: string, body: unknown, okMsg: string) => {
    const r = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }).catch(() => null)
    if (!r?.ok) {
      const d = await r?.json().catch(() => ({}))
      showToast(d?.error || 'No se pudo guardar. Intenta de nuevo.')
      return false
    }
    showToast(okMsg)
    notifyDataChanged('reminder')
    return true
  }
  const onToggle = async (r: Reminder) => {
    const completado = !r.completado
    const put = (v: Reminder) => setReminders(list => list.map(x => x.id === r.id ? v : x))
    put({ ...r, completado, completado_at: completado ? new Date().toISOString() : null })
    if (completado) setJustDone(prev => new Set(prev).add(r.id))
    if (!await mutate(`/api/data/reminders/${r.id}`, 'PATCH', { completado }, completado ? '¡Listo!' : 'Regresó a pendientes')) put(r)
  }
  const rowActions: RowActions = {
    readonly, today: commercial?.today ?? dayOf(new Date()), onToggle, onDateSaved: showToast,
    onDelete: r => { mutate(`/api/data/reminders/${r.id}`, 'DELETE', null, 'Recordatorio eliminado') },
    onSnooze: (r, when: QuickWhen) => { mutate(`/api/data/reminders/${r.id}`, 'PATCH', { fecha_recordatorio: toDbLocal(quickDate(when)) }, `Pospuesto: ${QUICK_WHEN.find(w => w.key === when)?.label.toLowerCase()}`) },
  }
  const onAdd = async (body: Record<string, unknown>, when: string) => {
    const ok = await mutate('/api/data/reminders', 'POST', body, `Agregado para el ${when}`)
    if (ok) { setView('pendientes'); setDay(null); setType(null) }
    return ok
  }

  /* Recordatorios y seguimientos juntos */
  const today = dayOf(new Date())
  const { pending, done } = useMemo(() => {
    const now = new Date()
    const rems = reminders.map(r => reminderItem(r, now))
    const follow = (commercial?.followUps ?? []).filter(c => c.next_action_at).map(c => followupItem(c, commercial!.today))
    return {
      pending: [...rems.filter(i => !i.done || justDone.has(i.key.slice(2))), ...follow],
      done: rems.filter(i => i.done).sort((a, b) => doneAt(b).localeCompare(doneAt(a))),
    }
  }, [reminders, commercial, justDone])
  const open = pending.filter(i => !i.done)
  // La lista de seguimientos llega recortada a los más próximos; el contador usa el total real
  const followShown = commercial?.followUps.length ?? 0
  const followTotal = Math.max(commercial?.total ?? 0, followShown)
  const openCount = open.length - followShown + followTotal
  const lateCount = open.filter(i => i.late).length
  const todayCount = open.filter(i => inAgendaView(i, 'hoy', today)).length
  const counts: Record<AgendaView, number> = {
    pendientes: openCount, vencidos: lateCount, hoy: todayCount, proximos: openCount - lateCount - todayCount, completados: done.length,
  }

  const ofType = (list: AgendaItem[]) => type ? list.filter(i => i.type === type) : list
  const shown = ofType(tab === 'pending' ? pending : done).filter(i => tab === 'done' || (day ? i.day === day : inAgendaView(i, view, today)))
  const groups = tab === 'done' || day ? [] : agendaGroups(shown, today)

  const typeCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of tab === 'pending' ? open : done) m.set(i.type, (m.get(i.type) ?? 0) + 1)
    if (tab === 'pending' && followTotal) m.set(COMMERCIAL_TYPE, followTotal)
    return [COMMERCIAL_TYPE, ...REMINDER_TYPES].filter(t => m.has(t) || type === t).map(t => ({ type: t, n: m.get(t) ?? 0 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, pending, done, followTotal, type])

  const pickView = (v: AgendaView) => { setView(v); setDay(null); setJustDone(new Set()) }
  // En el celular, al elegir se cierra el calendario para ver la lista
  const pickDay = (d: string | null) => { setDay(d); if (d) { setView('pendientes'); setShowSide(false) } }

  const countText = loading ? null : openCount === 0 ? 'Sin pendientes'
    : <>{plural(openCount, 'pendiente')}{lateCount > 0 && <span className={s.wide}>, <b>{plural(lateCount, 'vencido')}</b></span>}</>
  const failed = !!loadError && reminders.length === 0 && !commercial

  return (
    <>
      <PageCount>{countText ?? <SkText w={96} inline />}</PageCount>
      <div className={s.agenda}>
      <div className={l.head}>
        <h2>Agenda</h2>
        <span className={`${l.headCount} ${s.headCount}`}>{countText ?? <SkText w={110} inline />}</span>
        <div className={l.headTools}>
          <button type="button" className={`${s.chip} ${s.sideBtn} ${s.press}`} aria-expanded={showSide} aria-pressed={showSide} onClick={() => setShowSide(o => !o)}><CalendarDays aria-hidden="true" /> Calendario</button>
        </div>
      </div>

      <section className={l.card} aria-label="Agenda">
      <ViewTabs value={view} onChange={pickView} views={AGENDA_VIEWS.map(v => ({ ...v, count: loading ? undefined : failed ? null : counts[v.key] }))} />
      <div className={s.layout}>
        <div className={s.top}>
          {!readonly && <Capture onAdd={onAdd} />}
          {(day || type) && (
            <div className={s.controls}>
              {day && <button type="button" className={`${s.chip} ${s.press}`} aria-pressed onClick={() => setDay(null)} aria-label={`Quitar el filtro: ${fmtDayLong(day)}`}>{cap(fmtDayLong(day))}<X aria-hidden="true" /></button>}
              {type && <button type="button" className={`${s.chip} ${s.press}`} aria-pressed onClick={() => setType(null)} aria-label={`Quitar el filtro: ${typeInfo(type).label}`}>{typeInfo(type).label}<X aria-hidden="true" /></button>}
            </div>
          )}
        </div>

        <aside className={`${s.side} ${showSide ? s.sideOpen : ''}`} aria-label="Calendario y tipos">
          <div className={s.sideIn}>
          {loading ? <AgendaSideSkeleton /> : (
            <>
              <MonthCalendar items={ofType(open)} today={today} day={day} onPick={pickDay} />
              {typeCounts.length > 0 && (
                <section className={s.types} aria-labelledby="agenda-types">
                  <h3 id="agenda-types">Por tipo</h3>
                  {typeCounts.map(t => (
                    <button key={t.type} type="button" aria-pressed={type === t.type} onClick={() => { setType(type === t.type ? null : t.type); setShowSide(false) }}>
                      <i className={s.dot} style={{ background: typeInfo(t.type).color }} /><span>{typeInfo(t.type).label}</span><small>{fmtN(t.n)}</small>
                    </button>
                  ))}
                </section>
              )}
            </>
          )}
          </div>
        </aside>

        <div className={s.lists}>
          {loading ? (
            <AgendaListSkeleton />
          ) : failed ? (
            <LoadFailed message={loadError} onRetry={() => { setLoading(true); load() }} />
          ) : shown.length === 0 ? (
            <Empty view={view} day={!!day} type={type} readonly={readonly} />
          ) : tab === 'done' ? (
            <section className={s.list} aria-label="Completados">{shown.map(i => <AgendaRow key={i.key} item={i} {...rowActions} />)}</section>
          ) : day ? (
            <Group label={cap(fmtDayLong(day))} items={[...shown].sort(byDate)} sameDay actions={rowActions} />
          ) : (
            <>
              {groups.map(g => {
                const long = view === 'pendientes' && g.id === 'late' && g.items.length > LATE_MAX
                const short = long && !allLate
                return (
                  <Group key={g.id} label={g.label} sub={g.sub} late={g.id === 'late'} items={short ? g.items.slice(0, LATE_SHOWN) : g.items} total={g.items.filter(i => !i.done).length} actions={rowActions}
                    more={long && (
                      <button type="button" className={s.more} onClick={() => setAllLate(a => !a)}>{short ? `Ver ${fmtN(g.items.length - LATE_SHOWN)} más` : 'Ver menos'}</button>
                    )} />
                )
              })}
              {(view === 'pendientes' || view === 'proximos') && (!type || type === COMMERCIAL_TYPE) && followShown < followTotal && (
                <p className={s.capNote}>Se muestran los {fmtN(followShown)} seguimientos más próximos de {fmtN(followTotal)}. Los demás aparecen conforme se acerque su fecha.</p>
              )}
            </>
          )}
        </div>
      </div>
      </section>
      </div>

      {toast && (
        <div className="toast-fixed" role="status">
          <Check size={14} strokeWidth={2.4} style={{ color: 'var(--warning-fill)' }} />
          {toast}
        </div>
      )}
    </>
  )
}

const doneAt = (i: AgendaItem) => i.kind === 'rem' ? String(i.r.completado_at || i.r.created_at || '') : ''

/* ── Un grupo: su nombre, de cuándo es, cuántos y sus renglones ── */
function Group({ label, sub, late, items, total, sameDay, more, actions }: {
  label: string; sub?: string; late?: boolean; items: AgendaItem[]; total?: number; sameDay?: boolean; more?: React.ReactNode; actions: RowActions
}) {
  return (
    <section className={s.group} aria-label={label}>
      <div className={s.groupHead}>
        <h3 className={late ? s.late : undefined}>{label} <small>{fmtN(total ?? items.filter(i => !i.done).length)}</small></h3>
        {sub && <span>{sub}</span>}
      </div>
      <div className={s.list}>
        {items.map(i => <AgendaRow key={i.key} item={i} sameDay={sameDay} {...actions} />)}
        {more}
      </div>
    </section>
  )
}

function Empty({ view, day, type, readonly }: { view: AgendaView; day: boolean; type: string | null; readonly: boolean }) {
  const done = view === 'completados'
  const title = done ? (type ? `Ninguno de ${typeInfo(type).label} completado` : 'Todavía no completas ninguno')
    : day ? 'Nada para este día' : type ? `Sin pendientes de ${typeInfo(type).label}`
      : view === 'vencidos' ? 'Nada vencido' : view === 'hoy' ? 'Nada para hoy' : view === 'proximos' ? 'Nada próximo' : 'Todo al día'
  return (
    <div className={s.empty}>
      <span className={s.emptyMark}><Check aria-hidden="true" /></span>
      <div>
        <h3>{title}</h3>
        {done ? <p>Aquí quedan los que marques como listos.</p> : !readonly && (
          <p><span className={s.wide}>Escribe arriba lo que sigue y elige cuándo.</span><span className={s.narrow}>Toca el botón + para programar una llamada, una visita o una tarea.</span></p>
        )}
      </div>
    </div>
  )
}
