'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ContactBase } from '@/components/home/ContactBase'
import { MonthChart, NumberCards, NumbersFilters, useNumbers } from '@/components/home/MonthNumbers'
import { MyDay } from '@/components/home/MyDay'
import s from '@/components/home/home.module.css'
import { LitroHints, TrialEndedDialog } from '@/components/LitroHome'
import { LoadFailed } from '@/components/LoadFailed'
import { DashboardSkeleton } from '@/components/skeletons/DashboardSkeleton'
import { apiFetch, cachedQueryData } from '@/lib/apiClient'
import type { Reminder } from '@/lib/crm'
import { notifyDataChanged, useDataChanged } from '@/lib/crmEvents'
import type { DashboardData } from '@/lib/dashboard'
import { greetingFor } from '@/lib/datetime'
import { useSession } from '@/lib/profile'
import { useCachedQuery, useDataReady, useQueryEffect } from '@/lib/useCachedQuery'

const DASHBOARD = '/api/data/dashboard'
const LOAD_ERROR = 'No se pudieron cargar tus números'

export default function DashboardPage() {
  const session = useSession()
  const [data, setData]           = useState<DashboardData | null>(() => cachedQueryData<DashboardData>(DASHBOARD) ?? null)
  const [error, setError]         = useState('')
  const [reminders, setReminders] = useState<Reminder[] | null>(null)
  const [now, setNow]             = useState(() => new Date())
  const [toast, setToast]         = useState('')
  const numbers = useNumbers(data)
  useDataReady(!data, 'dashboard')

  // Con un error se dice que no se pudo cargar (no se ponen las cifras en cero, como si no hubiera actividad)
  const loadDashboard = useCallback(() => {
    apiFetch(DASHBOARD)
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error || LOAD_ERROR)
        setData(d); setError('')
      })
      .catch(e => { if (e?.name !== 'AbortError') setError(e instanceof Error && e.message ? e.message : LOAD_ERROR) })
  }, [])
  const loadReminders = useCallback(() => {
    apiFetch('/api/data/reminders')
      .then(r => (r.ok ? r.json() : { reminders: [] }))
      .then(d => { setReminders((d.reminders ?? []).filter((r: Reminder) => !r.completado)); setNow(new Date()) })
      .catch(() => setReminders(list => list ?? []))
  }, [])
  useQueryEffect(() => { loadDashboard(); loadReminders() }, [loadDashboard, loadReminders])
  useDataChanged(['reminder', 'contact', 'commercial'], () => { loadDashboard(); loadReminders() })

  // El menú ya revisa cada poco cuántos chats hay sin leer; si cambia, se piden los de Mi día
  const unread = useCachedQuery<{ unread: number }>(session?.store?.modules.whatsapp ? '/api/whatsapp/unread' : null).data?.unread
  const lastUnread = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (unread === undefined) return
    if (lastUnread.current !== undefined && lastUnread.current !== unread) void apiFetch(DASHBOARD, { cache: 'reload' }).catch(() => {})
    lastUnread.current = unread
  }, [unread])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const completeReminder = async (id: string): Promise<boolean> => {
    const r = await apiFetch(`/api/data/reminders/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ completado: true }),
    }).catch(() => null)
    if (!r?.ok) return false
    setReminders(list => list?.filter(x => x.id !== id) ?? null)
    setToast('Recordatorio completado')
    notifyDataChanged('reminder')
    return true
  }

  if (!data || !numbers.view) {
    return error ? <LoadFailed message={error} onRetry={() => { setError(''); loadDashboard(); loadReminders() }} /> : <DashboardSkeleton />
  }

  const { view, metric, setMetric, setMonth, setSeller } = numbers
  const firstName = (session?.user.name || '').split(/\s+/)[0]

  return (
    <>
      <div className={s.home}>
        <header className={s.hello}>
          <div>
            <h2>{greetingFor(now)}{firstName ? `, ${firstName}` : ''}</h2>
            <p>{now.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })}{session?.store ? ` · ${session.store.name}` : ''}</p>
          </div>
          <NumbersFilters view={view} sellers={data.sellers} onSeller={setSeller} onMonth={setMonth} />
        </header>

        {/* Litro: chats de WhatsApp que esperan y equipo en espera (ofrecen Cubeta) */}
        <LitroHints />

        <div className={s.grid}>
          <NumberCards view={view} metric={metric} onMetric={setMetric} />
          <MyDay data={data} reminders={reminders} now={now} readonly={session?.store?.access === 'readonly'} onComplete={completeReminder} />
          <MonthChart view={view} metric={metric} onMetric={setMetric} onMonth={setMonth} />
          <ContactBase base={data.base} today={data.today} />
        </div>
      </div>

      {/* Al terminar la prueba de Cubeta, una sola vez, qué cambió */}
      <TrialEndedDialog />
      {toast && <div className="toast-fixed" role="status">{toast}</div>}
    </>
  )
}
