/**
 * Lo que manda /api/data/dashboard y dibuja el Inicio. La ruta arma su
 * respuesta con estos tipos, así que un campo que cambie en el servidor lo
 * detecta el compilador en la pantalla.
 */
import type { Reminder } from './crm'
import { isDueToday, isOverdue } from './datetime'
import type { MonthRow } from './monthlyNumbers'

/** Un contacto por llamar. `new`: sin trabajar, aún sin fecha. */
export type DayCall = { id: string; name: string; action: string | null; when: 'late' | 'today' | 'new' }
/** Un chat de WhatsApp sin leer. `text` vacío: lo último no lo escribió el cliente. */
export type DayChat = { phone: string; name: string | null; text: string; at: string }

export type DashboardData = {
  /** «Hoy» en la tienda (AAAA-MM-DD), no en el reloj del dispositivo. */
  today: string
  numbers: {
    /** Del más viejo al de hoy; el primero solo sirve para comparar. */
    months: string[]
    rows: MonthRow[]
    /** Los mismos días del mes pasado, contra los que se mide el mes en curso. */
    sameDays: { from: string; to: string; rows: MonthRow[] }
  }
  /** De quién se pueden ver los números (vacío: solo hay de una persona). */
  sellers: { id: string; name: string }[]
  /** La base de contactos de toda la tienda. */
  base: { total: number; newThisMonth: number; segments: { name: string; count: number }[] }
  calls: { count: number; overdue: number; fresh: number; next: DayCall[] }
  /** null: la tienda no tiene WhatsApp. */
  chats: { unread: number; latest: DayChat[] } | null
}

export type DayKind = 'call' | 'chat' | 'reminder'
export type DayItem =
  | { kind: 'call'; key: string; late: boolean; call: DayCall }
  | { kind: 'chat'; key: string; late: false; chat: DayChat }
  | { kind: 'reminder'; key: string; late: boolean; reminder: Reminder }

/** Los recordatorios que tocan hoy o ya vencieron, del más viejo al más nuevo. */
export const dueReminders = (list: readonly Reminder[], now: Date): Reminder[] =>
  list.filter(r => !r.completado && isDueToday(r.fecha_recordatorio, now))
    .sort((a, b) => a.fecha_recordatorio.localeCompare(b.fecha_recordatorio))

/**
 * La lista de «Mi día»: con `only`, lo de un tipo; sin él, uno y uno (llamada,
 * chat, recordatorio…), para que cuarenta llamadas vencidas no tapen al cliente
 * que está esperando en WhatsApp. Cada tipo ya viene en su orden de urgencia.
 * Los contactos nuevos sin llamar solo salen si no queda nada pendiente antes.
 */
export function dayItems(
  { calls, chats, reminders }: { calls: readonly DayCall[]; chats: readonly DayChat[]; reminders: readonly Reminder[] },
  now: Date, only: DayKind | null, limit: number,
): DayItem[] {
  const call = (c: DayCall): DayItem => ({ kind: 'call', key: `c-${c.id}`, late: c.when === 'late', call: c })
  const queues: Record<DayKind, DayItem[]> = {
    call: calls.filter(c => c.when !== 'new').map(call),
    chat: chats.map(c => ({ kind: 'chat', key: `w-${c.phone}`, late: false, chat: c })),
    reminder: reminders.map(r => ({ kind: 'reminder', key: `r-${r.id}`, late: isOverdue(r.fecha_recordatorio, now), reminder: r })),
  }
  const fresh = calls.filter(c => c.when === 'new').map(call)
  if (only) return [...queues[only], ...(only === 'call' ? fresh : [])].slice(0, limit)
  const out: DayItem[] = []
  for (let i = 0; out.length < limit; i++) {
    const turn = [queues.call[i], queues.chat[i], queues.reminder[i]].filter(x => x !== undefined)
    if (!turn.length) break
    out.push(...turn)
  }
  return [...out, ...fresh].slice(0, limit)
}
