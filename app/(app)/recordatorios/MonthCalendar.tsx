'use client'

/* El mes con un punto por pendiente (hasta 3): rojo si ya se venció. Al tocar un
   día, la lista muestra solo lo de ese día; al tocarlo otra vez, todo. */

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { WEEK_LETTERS, fmtDayLong, monthCells, monthLabel, monthStart, type AgendaItem } from '@/lib/agenda'
import s from './agenda.module.css'

export function MonthCalendar({ items, today, day, onPick }: {
  items: AgendaItem[]
  today: string
  /** El día elegido, o null. */
  day: string | null
  onPick: (day: string | null) => void
}) {
  const [offset, setOffset] = useState(0)
  const first = monthStart(today, offset)
  const byDay = new Map<string, AgendaItem[]>()
  for (const i of items) { const l = byDay.get(i.day); if (l) l.push(i); else byDay.set(i.day, [i]) }

  return (
    <section className={`${s.panel} ${s.month}`} aria-label="Calendario">
      <div className={s.monthHead}>
        <h3 aria-live="polite">{monthLabel(first)}</h3>
        <button type="button" className={`${s.icon} ${s.press}`} onClick={() => setOffset(o => o - 1)} aria-label="Mes anterior" title="Mes anterior"><ChevronLeft /></button>
        <button type="button" className={`${s.icon} ${s.press}`} onClick={() => setOffset(o => o + 1)} aria-label="Mes siguiente" title="Mes siguiente"><ChevronRight /></button>
      </div>
      <div className={s.week} aria-hidden="true">{WEEK_LETTERS.map((l, i) => <span key={i}>{l}</span>)}</div>
      <div className={s.days}>
        {monthCells(first).map(c => {
          const list = byDay.get(c.day) ?? []
          const on = day === c.day
          return (
            <button key={c.day} type="button" aria-pressed={on} aria-current={c.day === today ? 'date' : undefined}
              className={`${s.day} ${c.outside ? s.outside : ''}`} onClick={() => onPick(on ? null : c.day)}
              aria-label={`${fmtDayLong(c.day)}, ${list.length ? `${list.length} pendiente${list.length !== 1 ? 's' : ''}` : 'sin pendientes'}`}>
              {c.date}
              <span className={s.dots}>{list.slice(0, 3).map(i => <i key={i.key} className={i.late ? s.dotLate : undefined} />)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
