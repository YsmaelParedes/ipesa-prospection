'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { Select } from '@/components/Select'
import type { DashboardData } from '@/lib/dashboard'
import {
  METRICS, METRIC_INFO, addUp, byMonth, changeOf, daysLabel, metricText, monthName, monthShort, monthTitle, shownMonths,
  type Metric, type MonthNumbers,
} from '@/lib/monthlyNumbers'
import s from './home.module.css'

const EVERYONE = 'todos'

/**
 * Lo que se está viendo de los números: de quién, qué mes y qué cifra. Todo
 * sale de lo que ya llegó, así que cambiar de persona o de mes es inmediato.
 */
export function useNumbers(data: DashboardData | null) {
  const [metric, setMetric] = useState<Metric>('sold')
  const [chosenMonth, setMonth] = useState<string | null>(null)
  const [chosenSeller, setSeller] = useState(EVERYONE)

  const view = useMemo(() => {
    if (!data) return null
    const { rows, sameDays } = data.numbers
    // El primer mes que llega es solo para comparar; no se dibuja
    const all = data.numbers.months
    const months = shownMonths(rows, all.slice(1))
    const seller = data.sellers.some(p => p.id === chosenSeller) ? chosenSeller : EVERYONE
    const who = seller === EVERYONE ? null : seller
    const series = byMonth(rows, months, who)
    const started = months.findIndex(m => rows.some(r => r.month === m))
    // Antes del primer mes con algo registrado no hay nada que elegir
    const first = started < 0 ? months.length - 1 : started
    const last = months.length - 1
    const picked = chosenMonth ? months.indexOf(chosenMonth) : -1
    const index = picked < first ? last : picked
    const current = index === last
    const previousMonth = all[all.indexOf(months[index]) - 1]
    return {
      months, series, seller, first, last, index, current,
      before: current ? addUp(sameDays.rows, who) : addUp(rows.filter(r => r.month === previousMonth), who),
      versus: current ? daysLabel(sameDays.from, sameDays.to) : monthName(previousMonth),
      nothing: current ? `Sin datos del ${daysLabel(sameDays.from, sameDays.to)}` : `Sin datos en ${monthName(previousMonth)}`,
      day: Number(data.today.slice(8, 10)),
    }
  }, [data, chosenMonth, chosenSeller])

  return { ...view, ready: view !== null, view, metric, setMetric, setMonth, setSeller }
}
type View = NonNullable<ReturnType<typeof useNumbers>['view']>

/** De quién (solo el administrador con equipo) y de qué mes son los números. */
export function NumbersFilters({ view, sellers, onSeller, onMonth }: {
  view: View; sellers: DashboardData['sellers']; onSeller: (id: string) => void; onMonth: (month: string) => void
}) {
  const { months, index, first, last } = view
  return (
    <div className={s.filters}>
      {sellers.length > 0 && (
        <div className={s.seller}>
          <Users aria-hidden="true" />
          <Select className={s.sellerSelect} value={view.seller} onChange={onSeller} aria-label="De quién son los números"
            options={[{ value: EVERYONE, label: 'Todo el equipo' }, ...sellers.map(p => ({ value: p.id, label: p.name }))]} />
        </div>
      )}
      <div className={s.stepper} role="group" aria-label="Mes">
        <button type="button" aria-label="Mes anterior" disabled={index <= first} onClick={() => onMonth(months[index - 1])}><ChevronLeft aria-hidden="true" /></button>
        <span aria-live="polite">{monthTitle(months[index])}</span>
        <button type="button" aria-label="Mes siguiente" disabled={index >= last} onClick={() => onMonth(months[index + 1])}><ChevronRight aria-hidden="true" /></button>
      </div>
    </div>
  )
}

function Versus({ now, before, versus, nothing }: { now: number; before: number; versus: string; nothing: string }) {
  const { dir, pct } = changeOf(now, before)
  if (pct === null) return <span className={s.versus}>{nothing}</span>
  if (dir === 'same') return <span className={s.versus}><span className={s.delta}>Igual</span> que {versus}</span>
  const Icon = dir === 'up' ? TrendingUp : TrendingDown
  return (
    <span className={s.versus}>
      <span className={`${s.delta} ${dir === 'up' ? s.up : s.down}`}>
        <Icon aria-hidden="true" /><span className="sr-only">{dir === 'up' ? 'Subió' : 'Bajó'}</span>{pct.toLocaleString('es-MX')} %
      </span>
      <span>vs {versus}</span>
    </span>
  )
}

/** Las cuatro cifras del mes. Al tocar una, la gráfica enseña esa. */
export function NumberCards({ view, metric, onMetric }: { view: View; metric: Metric; onMetric: (m: Metric) => void }) {
  const { series, index, before, versus, nothing } = view
  const now = series[index]
  return (
    <section className={s.kpis} aria-label={`Números de ${monthTitle(view.months[index]).toLowerCase()}`}>
      {METRICS.map(m => {
        const text = metricText(m, now)
        const top = Math.max(1, ...series.map(n => n[m]))
        return (
          <button key={m} type="button" className={`${s.card} ${s.kpi}`} aria-pressed={metric === m} onClick={() => onMetric(m)}>
            <span className={s.label}>{METRIC_INFO[m].label}</span>
            {/* Un millón o más no cabe completo en la tarjeta */}
            <span className={s.value} title={text.full}>{m === 'sold' && now.sold >= 1_000_000 ? text.short : text.full}</span>
            <span className={s.sub}>{text.sub}</span>
            <span className={s.mini} aria-hidden="true">
              {series.map((n, i) => (
                <span key={view.months[i]} className={i === index ? s.on : undefined} style={{ height: n[m] > 0 ? Math.max(3, Math.round((n[m] / top) * 34)) : 2 }} />
              ))}
            </span>
            <Versus now={now[m]} before={before[m]} versus={versus} nothing={nothing} />
          </button>
        )
      })}
    </section>
  )
}

const BAR_MAX = 160
/** Los meses que caben en el celular. */
const NEAR = 6

/** La cifra elegida, mes por mes. Al tocar una columna, las tarjetas pasan a ese mes. */
export function MonthChart({ view, metric, onMetric, onMonth }: {
  view: View; metric: Metric; onMetric: (m: Metric) => void; onMonth: (month: string) => void
}) {
  const [hover, setHover] = useState<string | null>(null)
  const { months, series, index, first, last, day } = view
  const top = Math.max(1, ...series.map(n => n[metric]))
  const twoYears = months[0].slice(0, 4) !== months[last].slice(0, 4)
  // En el celular se ven los últimos meses, o los que siguen al elegido si es más viejo
  const near = Math.max(0, Math.min(index, months.length - NEAR))
  const partial = `${monthName(months[last])} va al día ${day}`

  return (
    <section className={`${s.card} ${s.chart}`} aria-label="Mes por mes">
      <div className={s.chartHead}>
        <h3>{METRIC_INFO[metric].label} por mes</h3>
        <span className={s.note}>{METRIC_INFO[metric].noun}, {partial}</span>
      </div>
      <div className={s.tabs} role="group" aria-label="Qué ver">
        {METRICS.map(m => <button key={m} type="button" aria-pressed={metric === m} onClick={() => onMetric(m)}>{METRIC_INFO[m].short}</button>)}
      </div>
      <div className={s.columns}>
        {months.map((month, i) => (
          <Column key={month} month={month} numbers={series[i]} metric={metric} top={top} on={i === index} started={i >= first}
            year={twoYears ? (i === 0 || month.endsWith('-01') ? month.slice(0, 4) : '') : null}
            until={i === last ? day : null} far={i < near || i >= near + NEAR}
            side={i < 2 || i === near || i === near + 1 ? 'start' : i > last - 2 || i === near + 4 || i === near + 5 ? 'end' : 'middle'}
            tip={hover === month} onTip={open => setHover(open ? month : null)} onPick={() => onMonth(month)} />
        ))}
      </div>
      {series.every(n => !n[metric]) && <p className={s.nothing}>Aquí verás tus {METRIC_INFO[metric].label.toLowerCase()} de cada mes.</p>}
    </section>
  )
}

function Column({ month, numbers, metric, top, on, started, year, until, far, side, tip, onTip, onPick }: {
  month: string; numbers: MonthNumbers; metric: Metric
  /** El valor de la columna más alta. */
  top: number
  on: boolean
  /** false: la tienda aún no registraba nada. */
  started: boolean
  /** El año debajo del mes; null si todos son del mismo. */
  year: string | null
  /** Hasta qué día va (solo el mes en curso). */
  until: number | null
  /** No cabe en el celular. */
  far: boolean
  side: 'start' | 'middle' | 'end'
  tip: boolean; onTip: (open: boolean) => void; onPick: () => void
}) {
  const value = numbers[metric]
  const text = metricText(metric, numbers)
  const height = value > 0 ? Math.max(2, Math.round((value / top) * BAR_MAX)) : 0
  const title = `${monthTitle(month)}${until ? `, del 1 al ${until}` : ''}`
  return (
    <button type="button" className={far ? `${s.column} ${s.far}` : s.column} disabled={!started} aria-pressed={on} onClick={onPick}
      aria-label={started ? `${title}: ${text.full}, ${text.more}` : `${title}: sin datos`}
      onMouseEnter={() => onTip(true)} onMouseLeave={() => onTip(false)} onFocus={() => onTip(true)} onBlur={() => onTip(false)}
      onKeyDown={e => { if (e.key === 'Escape') onTip(false) }}>
      <span className={s.plot}>
        {started && <span className={s.amount}>{text.short}</span>}
        <span className={s.bar} style={{ height }} />
      </span>
      <span className={s.month}>{monthShort(month)}{year !== null && <small>{year}</small>}</span>
      {tip && started && (
        <span className={`${s.tip} ${side === 'start' ? s.atStart : side === 'end' ? s.atEnd : ''}`} style={{ bottom: height + (year === null ? 56 : 70) }}>
          <strong>{text.full}</strong><span>{text.more}</span><span>{title}</span>
        </span>
      )}
    </button>
  )
}
