'use client'

/* Captura de la Agenda (computadora): en una línea se escribe el pendiente y se
   elige cuándo, de quién y de qué tipo, sin abrir una ventana. En el celular, el botón + abre el formulario. */

import { useState } from 'react'
import { Plus, UserRound, X } from 'lucide-react'
import { ClientPicker } from '@/components/ClientPicker'
import { AGENDA_CAPTURE_ID } from '@/components/QuickCreate'
import { Select } from '@/components/Select'
import { REMINDER_TYPES, REMINDER_TYPE_INFO, type ReminderType } from '@/lib/crm'
import { QUICK_WHEN, localNow, quickDate, toDbLocal, type QuickWhen } from '@/lib/datetime'
import { fmtDayLong } from '@/lib/agenda'
import s from './agenda.module.css'

const WHEN_OPTIONS = [...QUICK_WHEN.map(w => ({ value: w.key as string, label: w.label })), { value: 'other', label: 'Otra fecha' }]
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

  const pickWhen = (v: string) => {
    if (v === 'other' && !other) setOther(quickDate('tomorrow'))
    setWhen(v as QuickWhen | 'other'); setError('')
  }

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
      <label className={s.capField}>
        <Plus aria-hidden="true" />
        <input id={AGENDA_CAPTURE_ID} value={text} onChange={e => setText(e.target.value)} maxLength={1000} placeholder="¿Qué hay que hacer?" aria-label="¿Qué hay que hacer?" autoComplete="off" />
      </label>
      <Select className={s.capPick} value={when} onChange={pickWhen} options={WHEN_OPTIONS} aria-label="Cuándo" title="Cuándo" />
      {when === 'other' && (
        <input type="datetime-local" className={s.capDate} value={other} min={localNow()} autoFocus aria-label="Fecha y hora"
          onChange={e => { setOther(e.target.value); setError('') }} />
      )}
      {client ? (
        <button type="button" className={`${s.chip} ${s.press}`} aria-pressed onClick={() => setClient(null)} aria-label={`Quitar a ${client.name}`}>
          <span className={s.chipText}>{client.name}</span><X aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className={`${s.chip} ${s.press}`} aria-expanded={picking} onClick={() => setPicking(p => !p)}><UserRound aria-hidden="true" /> Contacto</button>
      )}
      <Select className={s.capPick} value={type} onChange={v => setType(v as ReminderType)} options={TYPE_OPTIONS} aria-label="Tipo" title="Tipo" />
      <button type="submit" className={`btn ${s.capAdd} ${s.press}`} disabled={!text.trim() || busy}>{busy ? 'Guardando…' : 'Agregar'}</button>
      {picking && !client && (
        <div className={s.capPicker}>
          <ClientPicker autoFocus onEscape={() => setPicking(false)} onPick={c => { setClient({ id: c.id, name: c.name }); setPicking(false) }} />
        </div>
      )}
      {error && <div className="field-error" role="alert" style={{ flexBasis: '100%', margin: 0 }}>{error}</div>}
    </form>
  )
}
