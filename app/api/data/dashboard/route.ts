import { withServerTiming } from '@/lib/serverTiming'
import { NextResponse } from 'next/server'
import { getDb, getStoreMembers, getTestUserIds, requireStore, type StoreContext } from '@/lib/storeContext'
import { serverError } from '@/lib/validation'
import { monthlyActivity, storeDays } from '@/lib/storeActivity'
import { hasSalesTeam } from '@/lib/commercialServer'
import { contactsForPhones } from '@/lib/whatsappInbox'
import { stripMessagePrefixes } from '@/lib/messagePrefix'
import { dueWhen } from '@/lib/todayList'
import { NO_ANSWER_LIMIT, previousSameDays, startOfMonth } from '@/lib/commercial'
import { MONTHS_SHOWN, lastMonths, type MonthRow } from '@/lib/monthlyNumbers'
import type { DashboardData, DayCall, DayChat } from '@/lib/dashboard'

/** Cuántas llamadas y chats se mandan para «Mi día» (los que caben en la lista). */
const DAY_ROWS = 8

type QueueRow = {
  id: string; name: string; company: string | null
  next_action: string | null; next_action_at: string | null; last_activity_at: string | null
}
type QueueSummary = { count: number; overdue: number; fresh: number; top: QueueRow[] }
type Facets = { total: number; segment: Record<string, number> }
type ThreadRow = {
  phone: string; contact_id: string | null; profile_name: string | null
  last_body: string | null; last_direction: string; last_inbound_at: string | null; last_at: string
}

/** Los chats sin leer: cuántos son y los más recientes, con el nombre del contacto. */
async function unreadChats(ctx: StoreContext): Promise<{ unread: number; latest: DayChat[] }> {
  const { data, count, error } = await getDb().from('whatsapp_threads')
    .select('phone, contact_id, profile_name, last_body, last_direction, last_inbound_at, last_at', { count: 'exact' })
    .eq('store_id', ctx.storeId).gt('unread', 0)
    .order('last_at', { ascending: false }).limit(DAY_ROWS)
  if (error) throw error
  const rows = (data ?? []) as ThreadRow[]
  const contacts = rows.length
    ? await contactsForPhones(ctx.storeId, rows.map(r => r.phone), rows.map(r => r.contact_id).filter((id): id is string => !!id))
    : new Map<string, { name: string }>()
  return {
    unread: count ?? rows.length,
    latest: rows.map(r => ({
      phone: r.phone,
      name: contacts.get(r.phone)?.name ?? (r.profile_name ? `~ ${r.profile_name}` : null),
      // Lo que escribió el cliente; si lo último es nuestro (una plantilla), solo que hay algo sin leer
      text: r.last_direction === 'inbound' && r.last_body ? stripMessagePrefixes(r.last_body).split('\n')[0].slice(0, 120) : '',
      at: r.last_inbound_at ?? r.last_at,
    })),
  }
}

/** Para elegir de quién son los números: el equipo de ventas y quien tenga algo registrado. */
async function sellersOf(ctx: StoreContext, rows: readonly MonthRow[]): Promise<{ id: string; name: string }[]> {
  // En Litro no hay equipo, aunque queden actividades de cuando había más personas
  if (!ctx.isAdmin || !hasSalesTeam(ctx)) return []
  const [members, tests] = await Promise.all([getStoreMembers(ctx.storeId).catch(() => []), getTestUserIds(ctx.storeId)])
  const active = new Set(rows.map(r => r.user))
  const list = members
    .filter(m => !tests.has(m.user_id) && (active.has(m.user_id) || (m.status === 'active' && m.role === 'employee')))
    .map(m => ({ id: m.user_id, name: m.display_name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  return list.length > 1 ? list : []
}

/**
 * GET /api/data/dashboard — el Inicio: los números de cada mes, la base de
 * contactos por segmento y lo pendiente de hoy (los recordatorios los pide la
 * pantalla en /api/data/reminders).
 *
 * El administrador recibe los números de toda la tienda, por persona y sin
 * cuentas de prueba; el vendedor, solo los suyos. La base de contactos es
 * siempre la de toda la tienda.
 */
async function GETImpl() {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  const { storeId } = ctx

  try {
    const db = getDb()
    // Días de la tienda. Los instantes sirven también para las columnas `timestamp`
    // sin zona que guardan hora UTC (contacts.created_at): Postgres ignora la "Z".
    const calendar = storeDays(ctx)
    const { today, timeZone } = calendar
    // El mes en curso se compara contra los MISMOS días del mes pasado, igual que Reportes ›
    // Desempeño; los cerrados, contra el mes anterior completo (por eso se pide uno más)
    const sameDays = previousSameDays('month', startOfMonth(today), today)
    const months = lastMonths(today, MONTHS_SHOWN + 1)
    const scope = ctx.isAdmin ? 'store' as const : 'mine' as const

    const [rows, sameDaysRows, facetsRes, created, queueRes, chats] = await Promise.all([
      monthlyActivity(ctx, { range: calendar.days(`${months[0]}-01`, today), timeZone, scope }),
      monthlyActivity(ctx, { range: calendar.days(sameDays.from, sameDays.to), timeZone, scope }),
      // Total y conteo por segmento de toda la base, en una pasada dentro de la base
      db.rpc('contact_facets', { p_store: storeId }),
      db.from('contacts').select('id', { count: 'exact', head: true }).eq('store_id', storeId).gte('created_at', calendar.monthStart(0)),
      // Mi cola con la regla de Comercial › Hoy (míos y sin asignar); la base cuenta y elige las filas
      db.rpc('dashboard_queue', {
        p_store: storeId, p_uid: ctx.uid, p_unowned: true, p_today: today, p_no_answer_limit: NO_ANSWER_LIMIT, p_top: DAY_ROWS, p_upcoming: 0,
      }),
      // Sin WhatsApp en el plan no se cuentan los chats guardados de cuando lo tenía
      ctx.modules.whatsapp ? unreadChats(ctx) : Promise.resolve(null),
    ])
    if (facetsRes.error) throw facetsRes.error
    if (created.error) throw created.error
    if (queueRes.error) throw queueRes.error
    const facets = facetsRes.data as Facets | null
    const queue = (queueRes.data ?? { count: 0, overdue: 0, fresh: 0, top: [] }) as QueueSummary

    const body: DashboardData = {
      today,
      numbers: { months, rows, sameDays: { ...sameDays, rows: sameDaysRows } },
      sellers: await sellersOf(ctx, rows),
      base: {
        total: facets?.total ?? 0,
        newThisMonth: created.count ?? 0,
        segments: Object.entries(facets?.segment ?? {}).map(([name, n]) => ({ name, count: Number(n) }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es')),
      },
      calls: {
        count: queue.count,
        overdue: queue.overdue,
        // Prospectos sin trabajar (Comercial › Hoy › Nuevos): aparte, no son «por llamar» hoy
        fresh: queue.fresh,
        next: queue.top.map((c): DayCall => ({
          id: c.id, name: c.company?.trim() || c.name, action: c.next_action,
          when: !c.next_action_at ? 'new' : dueWhen(c.next_action_at, today) === 'late' ? 'late' : 'today',
        })),
      },
      chats,
    }
    return NextResponse.json(body)
  } catch (error) {
    return serverError('GET /api/data/dashboard', error, 'Error al obtener tus números')
  }
}

export const GET = withServerTiming(GETImpl)
