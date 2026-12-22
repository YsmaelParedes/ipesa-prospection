import { NextRequest, NextResponse } from 'next/server'
import { getDb, getTestUserIds, requireStore } from '@/lib/storeContext'
import { zonedDayStart } from '@/lib/commercialServer'
import { isUUID, jsonError, serverError } from '@/lib/validation'
import { ofQuoteStatus, storeToday } from '@/lib/quotesServer'
import { QUOTE_STATUSES, type QuotesSummary } from '@/lib/quoteList'

/**
 * GET /api/data/quotes/summary[?user=]
 * Cuántas cotizaciones hay en cada estado y lo cotizado y aceptado este mes
 * (por fecha de envío). El vendedor, las suyas; el administrador, las de todos
 * o las de una persona.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  const user = req.nextUrl.searchParams.get('user')
  if (user && !isUUID(user)) return jsonError('Persona inválida')
  const only = ctx.isAdmin ? user : ctx.uid
  const today = storeToday(ctx)
  const monthStart = zonedDayStart(`${today.slice(0, 7)}-01`, ctx.store.timezone || 'America/Mexico_City').toISOString()

  try {
    const db = getDb()
    let month = db.from('quotes').select('status, total, created_by').eq('store_id', ctx.storeId).gte('sent_at', monthStart)
    if (only) month = month.eq('created_by', only)
    const [monthRes, testers, ...byStatus] = await Promise.all([
      month,
      // Las cuentas de prueba no cuentan en las cifras del equipo
      only ? Promise.resolve(new Set<string>()) : getTestUserIds(ctx.storeId),
      ...QUOTE_STATUSES.map(status => {
        let n = db.from('quotes').select('id', { count: 'exact', head: true }).eq('store_id', ctx.storeId)
        if (only) n = n.eq('created_by', only)
        return ofQuoteStatus(n, status, today)
      }),
    ])
    if (monthRes.error) throw monthRes.error
    const counts = {} as QuotesSummary['counts']
    byStatus.forEach((r, i) => {
      if (r.error) throw r.error
      counts[QUOTE_STATUSES[i]] = r.count ?? 0
    })
    const sent = ((monthRes.data ?? []) as { status: string; total: number | string; created_by: string | null }[])
      .filter(r => !r.created_by || !testers.has(r.created_by))
    const accepted = sent.filter(r => r.status === 'accepted')
    const sum = (rows: typeof sent) => rows.reduce((s, r) => s + Number(r.total), 0)
    const summary: QuotesSummary = {
      total: Object.values(counts).reduce((s, n) => s + n, 0),
      counts,
      month: { quoted: sum(sent), accepted: sum(accepted), sentCount: sent.length, acceptedCount: accepted.length },
    }
    return NextResponse.json(summary)
  } catch (error) {
    return serverError('GET /api/data/quotes/summary', error, 'Error al obtener las cotizaciones')
  }
}
