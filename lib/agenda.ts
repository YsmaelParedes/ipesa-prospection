/**
 * La Agenda: junta los recordatorios (día y hora) y los seguimientos del
 * Sistema Comercial (solo día) en una lista, los reparte en grupos (Vencidos,
 * Hoy, Mañana, Esta semana, Más adelante) y arma el calendario del mes.
 * Funciones puras, sin React.
 */
import type { CommercialContact } from './commercial'
import type { Reminder } from './crm'
import { MESES, MESES_LARGOS, pad } from './datetime'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

// ─── Días (AAAA-MM-DD) ───────────────────────────────────────────────────────

/** Un Date → su día local. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const noon = (day: string) => new Date(`${day}T12:00:00`)

/** Días de `today` a `day`: negativo si ya pasó. */
export const gapDays = (day: string, today: string) => Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000)

/** «16 dic», con el año si no es el de hoy. */
export function fmtDayShort(day: string, today: string): string {
  const d = noon(day)
  return `${d.getDate()} ${MESES[d.getMonth()]}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${d.getFullYear()}`}`
}
/** «lunes 14 de diciembre». */
export function fmtDayLong(day: string): string {
  const d = noon(day)
  return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES_LARGOS[d.getMonth()]}`
}

// ─── Renglones ───────────────────────────────────────────────────────────────

/** Un renglón: recordatorio o seguimiento comercial, con su día y si ya se venció. */
export type AgendaItem = {
  key: string
  day: string
  /** «09:30»; null en un seguimiento, que solo tiene día. */
  time: string | null
  late: boolean
  done: boolean
  /** Tipo de recordatorio, o COMMERCIAL_TYPE. */
  type: string
} & ({ kind: 'rem'; r: Reminder } | { kind: 'com'; c: CommercialContact })

/** Los seguimientos del Sistema Comercial, como un tipo más en «Por tipo». */
export const COMMERCIAL_TYPE = 'commercial'

export function reminderItem(r: Reminder, now: Date): AgendaItem {
  return {
    kind: 'rem', r, key: `r-${r.id}`, day: r.fecha_recordatorio.slice(0, 10), time: r.fecha_recordatorio.slice(11, 16),
    late: new Date(r.fecha_recordatorio).getTime() < now.getTime(), done: r.completado, type: r.type || 'task',
  }
}
/** `today`: el de la tienda (los seguimientos vencen al terminar su día). */
export function followupItem(c: CommercialContact, today: string): AgendaItem {
  const day = c.next_action_at ?? today
  return { kind: 'com', c, key: `c-${c.id}`, day, time: null, late: day < today, done: false, type: COMMERCIAL_TYPE }
}

/** Por día y hora; un seguimiento (sin hora) abre su día. */
export const byDate = (a: AgendaItem, b: AgendaItem) =>
  a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '') || a.key.localeCompare(b.key)

export type AgendaGroupId = 'late' | 'today' | 'tomorrow' | 'week' | 'later'
export type AgendaGroup = { id: AgendaGroupId; label: string; sub: string; items: AgendaItem[] }

/** En qué grupo va: lo vencido aparte (aunque sea de hoy), y «Esta semana» llega al domingo. */
export function groupOf(item: Pick<AgendaItem, 'day' | 'late'>, today: string): AgendaGroupId {
  if (item.late) return 'late'
  const gap = gapDays(item.day, today)
  if (gap <= 0) return 'today'
  if (gap === 1) return 'tomorrow'
  return gap <= daysToSunday(today) ? 'week' : 'later'
}
const daysToSunday = (today: string) => (7 - noon(today).getDay()) % 7
const shift = (day: string, n: number) => { const d = noon(day); d.setDate(d.getDate() + n); return dayOf(d) }

/** Los grupos que sí tienen algo, en orden, con sus renglones por fecha. */
export function agendaGroups(items: AgendaItem[], today: string): AgendaGroup[] {
  const sunday = noon(shift(today, daysToSunday(today)))
  const heads: Omit<AgendaGroup, 'items'>[] = [
    { id: 'late',     label: 'Vencidos',     sub: '' },
    { id: 'today',    label: 'Hoy',          sub: fmtDayLong(today) },
    { id: 'tomorrow', label: 'Mañana',       sub: fmtDayLong(shift(today, 1)) },
    { id: 'week',     label: 'Esta semana',  sub: `hasta el domingo ${sunday.getDate()}` },
    { id: 'later',    label: 'Más adelante', sub: '' },
  ]
  const sorted = [...items].sort(byDate)
  return heads.map(h => ({ ...h, items: sorted.filter(i => groupOf(i, today) === h.id) })).filter(g => g.items.length > 0)
}

/** Las vistas de la Agenda: lo pendiente, completo o por cuándo toca, y lo que ya se hizo. */
export type AgendaView = 'pendientes' | 'vencidos' | 'hoy' | 'proximos' | 'completados'
export const AGENDA_VIEWS: { key: AgendaView; label: string }[] = [
  { key: 'pendientes', label: 'Pendientes' }, { key: 'vencidos', label: 'Vencidos' }, { key: 'hoy', label: 'Hoy' },
  { key: 'proximos', label: 'Próximos' }, { key: 'completados', label: 'Completados' },
]
/** Si un pendiente va en esa vista. */
export function inAgendaView(item: Pick<AgendaItem, 'day' | 'late'>, view: AgendaView, today: string): boolean {
  const g = groupOf(item, today)
  return view === 'vencidos' ? g === 'late' : view === 'hoy' ? g === 'today' : view === 'proximos' ? g !== 'late' && g !== 'today' : true
}

/** Cuándo toca, junto al renglón. Con `sameDay` (un día elegido en el calendario) basta la hora. */
export function itemWhen(item: Pick<AgendaItem, 'day' | 'time' | 'late'>, today: string, sameDay = false): string {
  const gap = gapDays(item.day, today)
  if (sameDay) return item.time ?? ''
  if (item.late) {
    if (gap >= 0) return item.time ? `Hoy, ${item.time}` : 'Hoy'
    return gap === -1 ? 'Ayer' : gap > -31 ? `Hace ${-gap} días` : fmtDayShort(item.day, today)
  }
  if (gap <= 1) return item.time ?? ''
  const d = noon(item.day)
  const day = `${DIAS[d.getDay()].slice(0, 3)} ${item.day.slice(0, 7) === today.slice(0, 7) ? d.getDate() : fmtDayShort(item.day, today)}`
  return item.time ? `${day}, ${item.time}` : day
}

// ─── Calendario ──────────────────────────────────────────────────────────────

export const WEEK_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
/** `offset` meses desde el de `today`: su primer día. */
export function monthStart(today: string, offset: number): Date {
  const d = noon(today)
  return new Date(d.getFullYear(), d.getMonth() + offset, 1, 12)
}
export const monthLabel = (first: Date) => {
  const m = MESES_LARGOS[first.getMonth()]
  return `${m[0].toUpperCase()}${m.slice(1)} ${first.getFullYear()}`
}
/** Las semanas completas del mes, de lunes a domingo (con los días de junto que las completan). */
export function monthCells(first: Date): { day: string; date: number; outside: boolean }[] {
  const before = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0, 12).getDate()
  return Array.from({ length: Math.ceil((before + days) / 7) * 7 }, (_, i) => {
    const d = new Date(first.getFullYear(), first.getMonth(), 1 - before + i, 12)
    return { day: dayOf(d), date: d.getDate(), outside: d.getMonth() !== first.getMonth() }
  })
}
