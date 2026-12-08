'use client'

import { useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { laterHint, type LaterOption } from '@/lib/mail/client'
import { toLocalInput } from '@/lib/datetime'
import s from './menu.module.css'

/**
 * Opciones de «Programar envío» o «Posponer hasta…» (dentro de un PopMenu):
 * las de siempre y «Elegir fecha y hora».
 */
export function LaterOptions({ title, options, onPick }: {
  title: string
  options: LaterOption[]
  onPick: (at: Date) => void
}) {
  const [custom, setCustom] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const min = useMemo(() => toLocalInput(new Date(Date.now() + 60_000)), [])
  const pickCustom = () => {
    const at = new Date(value)
    if (!value || Number.isNaN(at.getTime())) return setError('Elige la fecha y la hora')
    if (at.getTime() < Date.now() + 55_000) return setError('Elige una hora más adelante')
    if (at.getTime() > Date.now() + 365 * 86_400_000) return setError('Elige una fecha dentro del próximo año')
    onPick(at)
  }
  return (
    <>
      <div className={s.title}>{title}</div>
      {options.map(o => (
        <button key={o.label} type="button" role="menuitem" className={s.item} onClick={() => onPick(o.at)}>
          {o.label}<span className={s.hint}>{laterHint(o.at)}</span>
        </button>
      ))}
      <div className={s.sep} />
      {!custom ? (
        <button type="button" role="menuitem" className={s.item} onClick={() => { setCustom(true); setValue(toLocalInput(options[0]?.at ?? new Date(Date.now() + 3600_000))) }}>
          <CalendarClock size={17} aria-hidden="true" />Elegir fecha y hora
        </button>
      ) : (
        <div className={s.custom}>
          <input type="datetime-local" value={value} min={min} onChange={e => { setValue(e.target.value); setError('') }} aria-label="Fecha y hora" autoFocus />
          {error && <span className={s.err} role="alert">{error}</span>}
          <div className={s.customRow}>
            <button type="button" className={`btn btn-ghost ${s.small}`} onClick={() => setCustom(false)}>Cancelar</button>
            <button type="button" className={`btn btn-primary ${s.small}`} onClick={pickCustom}>Guardar</button>
          </div>
        </div>
      )}
    </>
  )
}
