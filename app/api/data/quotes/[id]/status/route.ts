import { NextRequest, NextResponse } from 'next/server'
import { getDb, getUserNameMap, requireStore } from '@/lib/storeContext'
import { isUUID, jsonError, readJson, rpcUserError, serverError } from '@/lib/validation'
import { activityKindFor } from '@/lib/quotes'
import { getQuote, quoteToClient, storeToday, type QuoteRow } from '@/lib/quotesServer'

type Ctx = { params: Promise<{ id: string }> }

/**
 * POST /api/data/quotes/[id]/status — { status: accepted | rejected | sent, registerSale?, closeOthers?, registerLost? }
 * Aceptada puede registrar la venta en el sistema comercial y rechazar las otras
 * que se le mandaron al cliente (closeOthers: sus ids). Rechazada puede
 * registrar que solo se perdió la cotización (registerLost: cotizacion_perdida,
 * el cliente sigue contigo) o al cliente (no_interesado, que también puede
 * rechazar las otras). «sent» la reabre y el cliente vuelve a Cotización.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const ctx = await requireStore({ write: true })
  if (ctx instanceof Response) return ctx
  const { id } = await params
  if (!isUUID(id)) return jsonError('Cotización no encontrada', 404)
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const status = body.status
  if (status !== 'accepted' && status !== 'rejected' && status !== 'sent') return jsonError('Estado inválido')
  const others: unknown[] = status !== 'sent' && Array.isArray(body.closeOthers) ? body.closeOthers : []
  if (others.length > 300 || !others.every(isUUID)) return jsonError('Cotizaciones inválidas')
  // Una pestaña abierta desde antes manda registerLost: true («No interesado», como era)
  const lost = status !== 'rejected' ? null
    : body.registerLost === 'cotizacion_perdida' ? 'cotizacion_perdida'
    : body.registerLost === 'no_interesado' || body.registerLost === true ? 'no_interesado' : null

  try {
    const q = await getQuote(ctx, id)
    if (!q) return jsonError('Cotización no encontrada', 404)
    const { data, error } = await getDb().rpc('decide_quote', {
      p_store: ctx.storeId, p_actor: ctx.uid, p_quote: q.id, p_status: status,
      p_sale: (status === 'accepted' && body.registerSale === true) || !!lost, p_kind: activityKindFor(q.sent_via), p_today: storeToday(ctx),
      p_lost: lost ?? 'no_interesado', p_others: others, p_creator: ctx.isAdmin ? null : ctx.uid,
    })
    if (error) {
      const known = rpcUserError(error)
      if (known) return jsonError(known.message, known.status)
      throw error
    }
    const names = await getUserNameMap(ctx.storeId).catch(() => new Map<string, string>())
    return NextResponse.json({ quote: quoteToClient(data as QuoteRow, names, storeToday(ctx)) })
  } catch (error) {
    return serverError('POST /api/data/quotes/[id]/status', error, 'No se pudo cambiar el estado')
  }
}
