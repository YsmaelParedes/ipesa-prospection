'use client'

/* Captura de la Agenda (computadora): se escribe el pendiente, se elige cuándo y
   listo, sin abrir una ventana. En el celular, el botón + abre el formulario. */

import { useState } from 'react'
import { CalendarDays, Plus, UserRound, X } from 'lucide-react'
import { ClientPicker } from '@/components/ClientPicker'
import { AGENDA_CAPTURE_ID } from '@/components/QuickCreate'
import { Select } from '@/components/Select'
import { REMINDER_TYPES, REMINDER_TYPE_INFO, type ReminderType } from '@/lib/crm'
import { QUICK_WHEN, localNow, quickDate, toDbLocal, type QuickWhen } from '@/lib/datetime'
import { fmtDayLong } from '@/lib/agenda'
import s from './agenda.module.css'

const TYPE_OPTIONS = REMINDER_TYPES.map(t => ({ value: t, label: REMINDER_TYPE_INFO[t].label, color: REMINDER_TYPE_INFO[t].color }))

export function Capture({ onAdd }: {
  /** Guarda el recordatorio; true si se pudo. `when`: «martes 15 de diciembre, 09:00». */
  onAdd: (body: Record<string, unknown>, when: string) => Promise<boolean>
}) {
  const [text, setText] = useState('')
  const [when, setWhen] = useState<QuickWhen | 'other'>('tomorrow')
  const [other, setOther] = useState('')
  const [type, setType] = useState<ReminderType>('task')
  const [client, setClient] = useState<{ id: string; name: string } | null>(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nota = text.trim()
    if (!nota || busy) return
    const at = when === 'other' ? other : quickDate(when)
    if (at.length < 16) { setError('Elige la fecha y la hora'); return }
    if (at < localNow()) { setError('Esa hora ya pasó: elige otra'); return }
    setBusy(true); setError('')
    const ok = await onAdd({
      nota, fecha_recordatorio: toDbLocal(at), type, priority: 'medium',
      contact_id: client?.id ?? null, lead_name: client?.name || nota,
    }, `${fmtDayLong(at.slice(0, 10))}, ${at.slice(11, 16)}`)
    setBusy(false)
    // Si falló, lo escrito se queda (el aviso dice por qué)
    if (ok) { setText(''); setClient(null); setPicking(false) }
  }

  return (
    <form className={s.capture} onSubmit={submit} noValidate aria-label="Agregar un recordatorio">
      <div className={s.capTop}>
        <label className={s.capField}>
          <Plus aria-hidden="true" />
          <input id={AGENDA_CAPTURE_ID} value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="¿Qué hay que hacer?" aria-label="¿Qué hay que hacer?" autoComplete="off" />
        </label>
        <button type="submit" className={`btn ${s.capAdd} ${s.press}`} disabled={!text.trim() || busy}>{busy ? 'Guardando…' : 'Agregar'}</button>
      </div>
      <div className={s.capRow}>
        {QUICK_WHEN.map(w => (
          <button key={w.key} type="button" className={`${s.chip} ${s.press}`} aria-pressed={when === w.key} onClick={() => { setWhen(w.key); setError('') }}>{w.label}</button>
        ))}
        {when === 'other' ? (
          <input type="datetime-local" className={s.capDate} value={other} min={localNow()} autoFocus aria-label="Fecha y hora"
            onChange={e => { setOther(e.target.value); setError('') }} />
        ) : (
          <button type="button" className={`${s.chip} ${s.press}`} aria-pressed={false} onClick={() => { setOther(quickDate('tomorrow')); setWhen('other') }}><CalendarDays aria-hidden="true" /> Otra fecha</button>
        )}
        <span className={s.capSide}>
          {client ? (
            <button type="button" className={`${s.chip} ${s.press}`} aria-pressed onClick={() => setClient(null)} aria-label={`Quitar a ${client.name}`}>
              <span className={s.chipText}>{client.name}</span><X aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className={`${s.chip} ${s.press}`} aria-expanded={picking} onClick={() => setPicking(p => !p)}><UserRound aria-hidden="true" /> Cliente</button>
          )}
          <Select className={s.capType} value={type} onChange={v => setType(v as ReminderType)} options={TYPE_OPTIONS} aria-label="Tipo" />
        </span>
      </div>
      {picking && !client && (
        <div className={s.capPicker}>
          <ClientPicker autoFocus onEscape={() => setPicking(false)} onPick={c => { setClient({ id: c.id, name: c.name }); setPicking(false) }} />
        </div>
      )}
      {error && <div className="field-error" role="alert" style={{ padding: '0 8px' }}>{error}</div>}
    </form>
  )
}
