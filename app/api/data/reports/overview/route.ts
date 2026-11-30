import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase, requireStore } from '@/lib/supabase-server'
import { storeDays } from '@/lib/storeActivity'
import { fetchPaged } from '@/lib/paged'
import { loadCampaignSummaries } from '@/lib/campaignHistory'
import { parseFilters, rangeDays, resolveRange } from '@/lib/reports'
import { rank } from '@/lib/reportsServer'
import { jsonError, serverError } from '@/lib/validation'
import type { QuoteItem } from '@/lib/quotes'

/**
 * GET /api/data/reports/overview?period=&from=&to= — lo que la portada de
 * Reportes enseña de Clientes, WhatsApp y Productos en el periodo (lo del
 * Sistema Comercial y las cotizaciones registradas sale de
 * /api/data/commercial/summary). Solo cuentas: el detalle vive en cada sección.
 *
 *  · Clientes: toda la base (contact_facets) y los contactos nuevos del periodo
 *    contra los mismos días del anterior.
 *  · WhatsApp (con el módulo): conversaciones que escribieron en el periodo,
 *    quién pidió no recibir promociones y, para administradores con Campañas,
 *    las campañas del periodo.
 *  · Productos: lo más cotizado en Cotizaciones (sin borradores). El vendedor,
 *    solo lo suyo.
 */
type QuoteRow = { items: QuoteItem[] | null }

export async function GET(req: NextRequest) {
  const ctx = await requireStore({ feature: 'reports' })
  if (ctx instanceof Response) return ctx

  const f = parseFilters(req.nextUrl.searchParams)
  const calendar = storeDays(ctx)
  const range = resolveRange(f, calendar.today)
  if (!range) return jsonError('Elige un rango de fechas válido, de hasta un año')
  const { from, end, prevFrom, prevEnd } = range
  const now = calendar.days(from, end)
  const before = calendar.days(prevFrom, prevEnd)
  const supabase = getServerSupabase()
  const store = ctx.storeId
  const wa = ctx.modules.whatsapp
  const campaigns = wa && ctx.modules.campaigns && ctx.isAdmin

  const countNew = async (r: { from: string; to: string }) => {
    const { count, error } = await supabase.from('contacts').select('id', { count: 'exact', head: true })
      .eq('store_id', store).gte('created_at', r.from).lt('created_at', r.to)
    if (error) throw error
    return count ?? 0
  }
  /** Números distintos que escribieron por WhatsApp en un rango. */
  const inboundPhones = async (r: { from: string; to: string }) => {
    const rows = await fetchPaged<{ phone: string }>((a, b) => supabase.from('whatsapp_messages').select('phone')
      .eq('store_id', store).eq('direction', 'inbound').gte('created_at', r.from).lt('created_at', r.to)
      .order('created_at', { ascending: true }).order('id', { ascending: true }).range(a, b), 50000)
    return new Set(rows.map(m => m.phone)).size
  }
  /** Contactos que pidieron no recibir promociones (BAJA). */
  const optedOut = async () => {
    const { count, error } = await supabase.from('contacts').select('id', { count: 'exact', head: true })
      .eq('store_id', store).eq('wa_opt_out', true)
    if (error) throw error
    return count ?? 0
  }

  try {
    const [facets, created, prevCreated, chats, prevChats, optOut, quotes, sent] = await Promise.all([
      supabase.rpc('contact_facets', { p_store: store }),
      countNew(now),
      countNew(before),
      wa ? inboundPhones(now) : Promise.resolve(0),
      wa ? inboundPhones(before) : Promise.resolve(0),
      wa ? optedOut() : Promise.resolve(0),
      fetchPaged<QuoteRow>((a, b) => {
        let q = supabase.from('quotes').select('items').eq('store_id', store).neq('status', 'draft')
          .gte('created_at', now.from).lt('created_at', now.to)
        if (!ctx.isAdmin) q = q.eq('created_by', ctx.uid)
        return q.order('created_at', { ascending: true }).order('id', { ascending: true }).range(a, b)
      }, 20000),
      // Las campañas que empezaron en el periodo (se piden los días desde su inicio)
      campaigns ? loadCampaignSummaries(store, rangeDays(from, calendar.today) + 1) : Promise.resolve([]),
    ])
    if (facets.error) throw facets.error

    // Lo más cotizado: por producto del catálogo, o por descripción si se escribió a mano
    const byProduct = new Map<string, { name: string; times: number; amount: number }>()
    for (const q of quotes) {
      for (const it of q.items ?? []) {
        const name = String(it.description ?? '').trim()
        if (!name) continue
        const key = it.product_id || name.toLowerCase()
        const cur = byProduct.get(key) ?? { name, times: 0, amount: 0 }
        cur.times += 1
        cur.amount += (Number(it.quantity) || 0) * (Number(it.price) || 0)
        byProduct.set(key, cur)
      }
    }
    const topProducts = [...byProduct.values()].sort((a, b) => b.amount - a.amount).slice(0, 5)

    const fc = (facets.data ?? {}) as { total?: number; segment?: Record<string, number>; line?: Record<string, number> }
    const periodCampaigns = sent.filter(c => c.startedAt >= now.from && c.startedAt < now.to)

    return NextResponse.json({
      from, end, prevFrom, prevEnd, today: calendar.today,
      clients: {
        total: fc.total ?? 0,
        created, prevCreated,
        bySegment: rank(Object.entries(fc.segment ?? {}), 4),
        lines: {
          whatsapp: fc.line?.whatsapp ?? 0, fijo: fc.line?.fijo ?? 0,
          unverified: fc.line?.sin_verificar ?? 0, noPhone: fc.line?.sin_telefono ?? 0,
        },
      },
      whatsapp: wa ? {
        chats, prevChats,
        optOut,
        campaigns: campaigns ? {
          count: periodCampaigns.length,
          sent: periodCampaigns.reduce((s, c) => s + c.total - c.failed, 0),
          seen: periodCampaigns.reduce((s, c) => s + c.seen, 0),
          replied: periodCampaigns.reduce((s, c) => s + c.replied, 0),
          latest: periodCampaigns.slice(0, 3).map(c => ({ id: c.id, template: c.template, label: c.label, startedAt: c.startedAt, sent: c.total - c.failed, seen: c.seen, replied: c.replied })),
        } : null,
      } : null,
      products: { quotes: quotes.length, top: topProducts },
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return serverError('GET /api/data/reports/overview', error, 'Error al obtener los reportes')
  }
}
