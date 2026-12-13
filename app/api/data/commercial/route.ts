import { withServerTiming } from '@/lib/serverTiming'
import { storeDays } from '@/lib/storeActivity'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase, requireStore } from '@/lib/supabase-server'
import { jsonError, serverError } from '@/lib/validation'
import { COMMERCIAL_COLUMNS, hasReports, hasSalesTeam, storeGoals, withOwnerNames } from '@/lib/commercialServer'
import { loadTodayList } from '@/lib/todayListServer'
import { withContactSearch } from '@/lib/contactSearch'
import { openQuotesOf } from '@/lib/openQuoteServer'
import { countActivities, goalsFor, type ActivityForCount } from '@/lib/commercial'

const FRESH_PAGE = 30
/** Al refrescar se pide de una vez lo que ya se veía (hasta este tope). */
const MAX_FRESH = 300
const VISIT_PAGE = 30
const MAX_DUE = 500
const FOUND_LIMIT = 50


/**
 * GET /api/data/commercial[?zone=&segment=&q=&offset=&limit=&vlimit=] — la lista de "Hoy":
 *  · due: mis seguimientos con fecha de hoy o vencida (y los sin asignar con fecha)
 *  · fresh: prospectos con teléfono que nadie ha trabajado, de a 30, por zona o búsqueda: primero
 *    los míos (los que di de alta a mano quedan a mi nombre) y luego los sin asignar
 *  · visit: los que no tienen teléfono ("Para visita"), de a 30, igual: míos y sin asignar
 *    (si ya les toca hoy o antes van en Pendientes, no en las dos)
 * Quién va en cada parte: lib/todayList.ts; las consultas: lib/todayListServer.ts.
 *  · found: con búsqueda, coincidencias en toda la base (de cualquiera y con cualquier fecha)
 *  · counts/goals: lo que llevo hoy contra mi meta
 * Quien registra la primera actividad de un prospecto se queda con él.
 */
async function GETImpl(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx

  const sp = req.nextUrl.searchParams
  const zone = sp.get('zone')
  if (zone !== null && zone.length > 60) return jsonError('Zona inválida')
  const segment = sp.get('segment')
  if (segment !== null && segment.length > 100) return jsonError('Segmento inválido')
  const q = (sp.get('q') ?? '').trim().slice(0, 80)
  const offset = Math.max(0, Math.min(Number(sp.get('offset')) || 0, 100000))
  // Prospectos nuevos por página; al refrescar, los que ya se veían (sin acentos ni mayúsculas en la búsqueda)
  const freshLimit = Math.max(FRESH_PAGE, Math.min(Number(sp.get('limit')) || FRESH_PAGE, MAX_FRESH))
  const visitLimit = Math.max(VISIT_PAGE, Math.min(Number(sp.get('vlimit')) || VISIT_PAGE, MAX_FRESH))
  const calendar = storeDays(ctx)
  const today = calendar.today
  const todayRange = calendar.days(today, today)
  const supabase = getServerSupabase()

  try {
    // Búsqueda en toda la base: también lo que es de otros o toca otro día
    let found = q ? withContactSearch(supabase.from('contacts').select(COMMERCIAL_COLUMNS).eq('store_id', ctx.storeId), q) : null
    if (found && zone) found = found.eq('zone', zone)
    if (found && segment) found = found.eq('segment', segment)

    const [list, activities, store, catalogs, foundRes] = await Promise.all([
      // Pendientes, Nuevos y Para visita (lib/todayList): primero lo mío, luego lo sin asignar
      loadTodayList(ctx, today, { zone, segment, q, offset, freshLimit, visitLimit, maxDue: MAX_DUE }),
      supabase.from('commercial_activities').select('kind, result, is_followup, quote_amount, sale_amount')
        .eq('store_id', ctx.storeId).eq('user_id', ctx.uid)
        .gte('created_at', todayRange.from).lt('created_at', todayRange.to),
      supabase.from('stores').select('commercial_goals').eq('id', ctx.storeId).maybeSingle(),
      supabase.from('app_config').select('type, label').eq('store_id', ctx.storeId).in('type', ['zone', 'segment']).order('label'),
      found ? found.order('name', { ascending: true }).order('id', { ascending: true }).limit(FOUND_LIMIT) : Promise.resolve({ data: null, error: null }),
    ])
    for (const r of [activities, store, catalogs, foundRes]) if (r.error) throw r.error
    const foundRows = (foundRes.data ?? []) as unknown as Record<string, unknown>[]

    const dueRows = list.due

    // Monto de la cotización abierta (lib/openQuote: en Cotización, o un Cliente que pidió otra)
    const open = await openQuotesOf(ctx, [...dueRows, ...foundRows] as unknown as { id: string; commercial_status: string }[])
    const quotes = new Map<string, number | null>([...open].map(([id, q]) => [id, q.open ? q.amount : null]))

    return NextResponse.json({
      today,
      uid: ctx.uid,
      isAdmin: ctx.isAdmin,
      salesTeam: hasSalesTeam(ctx),
      reports: hasReports(ctx),
      zones: (catalogs.data ?? []).filter(c => c.type === 'zone').map(c => c.label as string),
      segments: (catalogs.data ?? []).filter(c => c.type === 'segment').map(c => c.label as string),
      goals: goalsFor(storeGoals(ctx, store.data?.commercial_goals), ctx.uid),
      counts: countActivities((activities.data ?? []) as ActivityForCount[]),
      ...list,
      due: dueRows.map(c => ({ ...c, quote_amount: quotes.get(c.id as string) ?? null })),
      found: q ? await withOwnerNames(ctx.storeId, foundRows.map(c => ({ ...c, quote_amount: quotes.get(c.id as string) ?? null }))) : null,
      offset,
    })
  } catch (error) {
    return serverError('GET /api/data/commercial', error, 'Error al obtener tu lista de hoy')
  }
}

export const GET = withServerTiming(GETImpl)

