/**
 * La lista de Hoy en la base (solo servidor): las consultas que siguen la
 * regla de lib/todayList.ts. La usan la lista de Hoy, su número en el menú y
 * la Agenda, para que siempre cuenten lo mismo.
 */
import { getServerSupabase, type StoreContext } from './supabase-server'
import { withContactSearch } from './contactSearch'
import { COMMERCIAL_COLUMNS } from './commercialServer'

type Row = Record<string, unknown>
export type TodayFilters = { zone?: string | null; segment?: string | null; q?: string }

type Filterable = { eq: (column: string, value: string) => Filterable }
/** Zona, segmento y búsqueda (sin acentos ni mayúsculas). */
function narrowed<Q>(query: Q, f: TodayFilters): Q {
  let r = query as unknown as Filterable
  if (f.zone) r = r.eq('zone', f.zone)
  if (f.segment) r = r.eq('segment', f.segment)
  return (f.q ? withContactSearch(r, f.q) : r) as unknown as Q
}

/**
 * Pendientes de quien consulta: sus seguimientos con fecha de hoy o vencida y
 * los que no tienen responsable (isDue y mineOrFree). `head`: solo contar.
 */
export function dueToday(ctx: StoreContext, today: string, columns: string, head = false) {
  return getServerSupabase().from('contacts').select(columns, { count: 'exact', head }).eq('store_id', ctx.storeId)
    .or(`owner_id.eq.${ctx.uid},owner_id.is.null`)
    .not('next_action_at', 'is', null).lte('next_action_at', today).neq('commercial_status', 'depurar')
}

/**
 * Las tres partes de Hoy, con filtros. Pendientes: por fecha, hasta maxDue.
 * Nuevos: primero los míos (los más recientes) y luego los sin asignar (menos
 * intentos sin respuesta, los más antiguos), desde `offset`. Para visita:
 * primero los míos (los más recientes) y luego los sin asignar (los más
 * antiguos). Los totales son los reales.
 */
export async function loadTodayList(ctx: StoreContext, today: string, f: TodayFilters & {
  offset: number; freshLimit: number; visitLimit: number; maxDue: number
}) {
  const supabase = getServerSupabase()
  // Sin trabajar: nadie ha registrado nada
  const untouched = () => narrowed(supabase.from('contacts').select(COMMERCIAL_COLUMNS, { count: 'exact' })
    .eq('store_id', ctx.storeId).is('last_activity_at', null), f)
  const freshOf = () => untouched().is('next_action_at', null).eq('commercial_status', 'nuevo').not('phone', 'is', null)
  // Si ya le toca hoy (o antes) va en Pendientes, no en las dos listas
  const visitOf = () => untouched().is('phone', null).or(`next_action_at.is.null,next_action_at.gt.${today},commercial_status.eq.depurar`)

  const [due, fresh, freshMine, visit, visitMine] = await Promise.all([
    narrowed(dueToday(ctx, today, COMMERCIAL_COLUMNS), f)
      .order('next_action_at', { ascending: true }).order('id', { ascending: true }).limit(f.maxDue),
    freshOf().is('owner_id', null)
      .order('no_answer_streak', { ascending: true }).order('created_at', { ascending: true }).order('id', { ascending: true })
      .range(f.offset, f.offset + f.freshLimit - 1),
    freshOf().eq('owner_id', ctx.uid).order('created_at', { ascending: false }).order('id', { ascending: true }).limit(f.freshLimit),
    visitOf().is('owner_id', null).order('created_at', { ascending: true }).order('id', { ascending: true }).limit(f.visitLimit),
    visitOf().eq('owner_id', ctx.uid).order('created_at', { ascending: false }).order('id', { ascending: true }).limit(f.visitLimit),
  ])
  for (const r of [due, fresh, freshMine, visit, visitMine]) if (r.error) throw r.error

  const dueRows = (due.data ?? []) as unknown as Row[]
  return {
    due: dueRows,
    // La lista llega hasta maxDue; el contador es el total real
    dueTotal: due.count ?? dueRows.length,
    // Los míos van arriba; la lista se corta en lo que se pidió
    fresh: ([...(freshMine.data ?? []), ...(fresh.data ?? [])] as unknown as Row[]).slice(0, f.freshLimit),
    freshTotal: (freshMine.count ?? 0) + (fresh.count ?? 0),
    freshMineTotal: freshMine.count ?? 0,
    visit: ([...(visitMine.data ?? []), ...(visit.data ?? [])] as unknown as Row[]).slice(0, f.visitLimit),
    visitTotal: (visitMine.count ?? 0) + (visit.count ?? 0),
    visitMineTotal: visitMine.count ?? 0,
  }
}

/**
 * Seguimientos para la Agenda: los míos con cualquier fecha (vencidos, de hoy
 * y próximos) y los sin asignar que ya tocan hoy o antes, como en Hoy. Los
 * `limit` más próximos y el total real.
 */
export function agendaFollowups(ctx: StoreContext, today: string, limit: number) {
  return getServerSupabase().from('contacts').select(COMMERCIAL_COLUMNS, { count: 'exact' })
    .eq('store_id', ctx.storeId)
    .or(`owner_id.eq.${ctx.uid},and(owner_id.is.null,next_action_at.lte.${today})`)
    .not('next_action_at', 'is', null).neq('commercial_status', 'depurar')
    .order('next_action_at', { ascending: true }).order('id', { ascending: true })
    .limit(limit)
}
