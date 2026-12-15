import { NextRequest, NextResponse } from 'next/server'
import { storeDays } from '@/lib/storeActivity'
import { getServerSupabase, getTestUserIds, getUserNameMap, requireStore } from '@/lib/supabase-server'
import { serverError } from '@/lib/validation'
import { fetchPaged } from '@/lib/paged'
import { COMMERCIAL_COLUMNS, hasSalesTeam } from '@/lib/commercialServer'
import { openQuoteContactIds, openQuotesOf } from '@/lib/openQuoteServer'
import { STAGE_PROBABILITY, daysSince } from '@/lib/commercial'

type Row = Record<string, unknown> & { id: string; owner_id: string | null; commercial_status: string; last_activity_at: string | null }

/**
 * GET /api/data/commercial/opportunities[?scope=team] — cotizaciones abiertas
 * (lib/openQuote: en Cotización, o un Cliente que pidió otra), la más vieja
 * primero, con el monto y la fecha de la última cotización.
 * Vendedor: las suyas. administrador: las suyas o, con scope=team, las
 * de todo el equipo. En Litro trabaja una sola persona: ve todas las de la
 * tienda, también las de vendedores que quedaron en espera al bajar de Cubeta.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  const alone = ctx.isAdmin && !hasSalesTeam(ctx)
  const team = ctx.isAdmin && !alone && req.nextUrl.searchParams.get('scope') === 'team'
  const today = storeDays(ctx).today
  const supabase = getServerSupabase()

  try {
    const [ids, names, tests] = await Promise.all([
      openQuoteContactIds(ctx, team || alone ? null : ctx.uid),
      getUserNameMap(ctx.storeId).catch(() => new Map<string, string>()),
      team ? getTestUserIds(ctx.storeId) : Promise.resolve(new Set<string>()),
    ])
    const allRows: Row[] = []
    for (let i = 0; i < ids.length; i += 200) {
      allRows.push(...await fetchPaged<Row>((from, to) => supabase.from('contacts').select(COMMERCIAL_COLUMNS)
        .eq('store_id', ctx.storeId).in('id', ids.slice(i, i + 200)).order('id', { ascending: true }).range(from, to), 5000))
    }
    // La más vieja primero (sin actividad, arriba)
    allRows.sort((a, b) => (a.last_activity_at ?? '').localeCompare(b.last_activity_at ?? '') || a.id.localeCompare(b.id))
    // Vista del equipo: sin las oportunidades de las cuentas de prueba
    const rows = allRows.filter(r => !r.owner_id || !tests.has(r.owner_id as string))
    const quotes = await openQuotesOf(ctx, rows)

    const probability = STAGE_PROBABILITY.cotizacion
    const opportunities = rows.map(r => {
      const q = quotes.get(r.id)
      return {
        ...r,
        owner_name: r.owner_id ? (names.get(r.owner_id) ?? 'Usuario') : null,
        quote_amount: q?.amount ?? 0,
        quoted_at: q?.quotedAt ?? null,
        probability,
        days_idle: daysSince(r.last_activity_at, today),
        // Se cerró su seguimiento sin decir cómo terminó: va arriba para que alguien decida
        no_followup: !r.next_action_at,
      }
    }).sort((a, b) => Number(b.no_followup) - Number(a.no_followup))
    const quoted = opportunities.reduce((s, o) => s + o.quote_amount, 0)
    return NextResponse.json({
      today,
      team,
      opportunities,
      totals: {
        open: opportunities.length,
        quoted,
        expected: Math.round(quoted * probability),
        stale: opportunities.filter(o => (o.days_idle ?? 0) > 7).length,
      },
    })
  } catch (error) {
    return serverError('GET /api/data/commercial/opportunities', error, 'Error al obtener las oportunidades')
  }
}
