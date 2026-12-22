'use client'

/* Recordatorios pendientes de quien está usando la app con este cliente. */

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { notifyDataChanged, openQuickCreate } from '@/lib/crmEvents'
import { reminderTitle, type Reminder } from '@/lib/crm'
import { fmtDue, isOverdue } from '@/lib/datetime'
import { SkText } from '@/components/Skeleton'
import s from './ContactPage.module.css'

export function ContactReminders({ contactId, readonly, className, onAdd }: { contactId: string; readonly: boolean; className: string; onAdd: () => void }) {
  const q = useCachedQuery<{ reminders: Reminder[] }>('/api/data/reminders')
  // Al marcarlo se queda tachado aquí mismo (por si fue sin querer) hasta salir de la ficha
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const [error, setError] = useState('')
  const list = q.data?.reminders.filter(r => r.contact_id === contactId && (!r.completado || done.has(r.id)))
  const pending = list?.filter(r => !done.has(r.id)).length ?? 0

  const mark = (id: string, on: boolean) => setDone(prev => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next })
  const toggle = async (r: Reminder) => {
    const completado = !done.has(r.id)
    mark(r.id, completado); setError('')
    const ok = await apiFetch(`/api/data/reminders/${r.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ completado }),
    }).then(res => res.ok).catch(() => false)
    if (ok) notifyDataChanged('reminder')
    else { mark(r.id, !completado); setError('No se pudo guardar. Intenta de nuevo.') }
  }

  return (
    <section className={className} aria-label="Recordatorios">
      <div className={s.sideHead}>
        <h3>Recordatorios {pending > 0 && <em>{pending}</em>}</h3>
        {!readonly && <button type="button" className={s.add} onClick={onAdd}><Plus size={14} aria-hidden="true" />Agregar</button>}
      </div>
      <div className={s.sideBody}>
        {!list ? (q.error ? <p className={s.none}>No se pudieron cargar.</p> : <SkText w="70%" />)
          : list.length === 0 ? <p className={s.none}>Sin recordatorios pendientes.</p>
          : list.map(r => (
            <div key={r.id} className={`${s.reminder} ${done.has(r.id) ? s.isDone : ''}`}>
              <input type="checkbox" checked={done.has(r.id)} disabled={readonly} onChange={() => toggle(r)} aria-label={`Completar: ${reminderTitle(r)}`} />
              <button type="button" disabled={readonly} onClick={() => openQuickCreate({ kind: 'reminder', reminder: r })}>
                <b>{reminderTitle(r)}</b>
                <small className={isOverdue(r.fecha_recordatorio) ? s.late : undefined}>{fmtDue(r.fecha_recordatorio)}</small>
              </button>
            </div>
          ))}
        {error && <p className={s.alert} role="alert">{error}</p>}
      </div>
    </section>
  )
}
