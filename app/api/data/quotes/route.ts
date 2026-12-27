import { NextRequest, NextResponse } from 'next/server'
import { getDb, getUserNameMap, requireStore } from '@/lib/storeContext'
import { getVisibleContact } from '@/lib/commercialServer'
import { randomToken } from '@/lib/crypto'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'
import { addDaysIso, type QuoteDisplayStatus } from '@/lib/quotes'
import { fetchPaged, listLimit } from '@/lib/paged'
import { resolveRange } from '@/lib/reports'
import { QUOTES_PAGE, QUOTE_ORDERS, QUOTE_PERIODS, QUOTE_STATUSES, type QuoteOrder, type QuotePeriod } from '@/lib/quoteList'
import {
  QUOTE_COLUMNS, clientFromContact, getQuoteSettings, ofQuoteStatus, parseQuoteInput, priceListBelongs, quoteToClient, storeToday, totalsFor,
  type QuoteRow,
} from '@/lib/quotesServer'

const CONTACT_LIMIT = 300
const EXPORT_LIMIT = 20_000

/**
 * GET /api/data/quotes[?status=&user=&q=&period=&order=&limit=]
 * Las primeras cotizaciones visibles (vendedor: las suyas; administrador: todas
 * o las de una persona), 50 o las de ?limit=, y cuántas coinciden. Los totales
 * por estado y las cifras del mes van aparte, en /api/data/quotes/summary.
 *  · ?contact= todas las de un cliente (su ficha), sin páginas.
 *  · ?all=1 todas las que coinciden, para Exportar (administrador).
 */
export async function GET(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx

  const sp = req.nextUrl.searchParams
  const status = sp.get('status')
  if (status && !(QUOTE_STATUSES as string[]).includes(status)) return jsonError('Estado inválido')
  const user = sp.get('user')
  if (user && !isUUID(user)) return jsonError('Persona inválida')
  const contact = sp.get('contact')
  if (contact && !isUUID(contact)) return jsonError('Cliente inválido')
  const period = sp.get('period')
  if (period && !(QUOTE_PERIODS as string[]).includes(period)) return jsonError('Fecha inválida')
  const order = (sp.get('order') ?? 'recientes') as QuoteOrder
  if (!QUOTE_ORDERS.some(o => o.value === order)) return jsonError('Orden inválido')
  // ?page= lo piden las pestañas abiertas desde antes de ?limit=
  const page = Number(sp.get('page') ?? 0)
  if (!Number.isInteger(page) || page < 0 || page > 10_000) return jsonError('Página inválida')
  const everything = sp.get('all') === '1'
  if (everything && !ctx.isAdmin) return jsonError('Solo un administrador puede exportar las cotizaciones', 403)
  const q = (sp.get('q') ?? '').trim().slice(0, 80)
  const only = ctx.isAdmin ? user : ctx.uid
  const today = storeToday(ctx)
  const range = period ? resolveRange({ period: period as QuotePeriod, from: '', to: '' }, today) : null

  try {
    const list = () => {
      let r = getDb().from('quotes').select(QUOTE_COLUMNS, { count: 'exact' }).eq('store_id', ctx.storeId)
      if (only) r = r.eq('created_by', only)
      if (contact) r = r.eq('contact_id', contact)
      if (range) r = r.gte('issued_on', range.from).lte('issued_on', range.to)
      if (status) r = ofQuoteStatus(r, status as QuoteDisplayStatus, today)
      const folio = /^#?\s*(\d{1,9})$/.exec(q)
      if (folio) r = r.eq('folio', Number(folio[1]))
      else if (q) r = r.ilike('client_name', `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`)
      if (order === 'total') r = r.order('total', { ascending: false })
      if (order === 'vence') r = r.order('valid_until', { ascending: true })
      return r.order('created_at', { ascending: order === 'antiguas' }).order('id', { ascending: true })
    }
    const names = getUserNameMap(ctx.storeId).catch(() => new Map<string, string>())
    const client = async (rows: unknown) => {
      const by = await names
      return ((rows ?? []) as QuoteRow[]).map(r => quoteToClient(r, by, today))
    }
    if (everything) {
      const quotes = await client(await fetchPaged((from, to) => list().range(from, to), EXPORT_LIMIT))
      return NextResponse.json({ quotes, total: quotes.length, today })
    }
    const from = contact ? 0 : page * QUOTES_PAGE
    const { data, error, count } = await list().range(from, from + (contact ? CONTACT_LIMIT : listLimit(sp, QUOTES_PAGE)) - 1)
    if (error) throw error
    return NextResponse.json({ quotes: await client(data), total: count ?? 0, today })
  } catch (error) {
    return serverError('GET /api/data/quotes', error, 'Error al obtener las cotizaciones')
  }
}

/**
 * POST /api/data/quotes — crea una cotización (borrador) con su folio. Con
 * contact_id copia los datos del contacto; validez, IVA y condiciones salen
 * de los ajustes de la tienda si no vienen.
 */
export async function POST(req: NextRequest) {
  const ctx = await requireStore({ write: true })
  if (ctx instanceof Response) return ctx

  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const parsed = parseQuoteInput(body)
  if (!parsed.ok) return jsonError(parsed.error)
  const input = parsed.data

  try {
    const db = getDb()
    const settings = await getQuoteSettings(ctx.storeId)
    const today = storeToday(ctx)
    let client = { contact_id: null as string | null, client_name: '', client_phone: '', client_email: '' }
    if (input.contact_id) {
      if (!(await getVisibleContact(ctx, input.contact_id))) return jsonError('Cliente no encontrado', 404)
      client = (await clientFromContact(ctx.storeId, input.contact_id)) ?? client
    }
    if (input.price_list_id && !(await priceListBelongs(ctx.storeId, input.price_list_id))) return jsonError('Esa lista de precios ya no existe', 404)
    const row = {
      ...client,
      ...Object.fromEntries(Object.entries({
        client_name: input.client_name, client_phone: input.client_phone, client_email: input.client_email,
      }).filter(([, v]) => v !== undefined && v !== '')),
      items: input.items ?? [],
      discount_kind: input.discount_kind ?? 'percent',
      discount_value: input.discount_value ?? 0,
      tax_rate: input.tax_rate ?? (settings.taxDefault ? settings.taxRate : 0),
      notes: input.notes ?? settings.terms,
      issued_on: today,
      valid_until: input.valid_until && input.valid_until >= today ? input.valid_until : addDaysIso(today, settings.validDays),
      price_list_id: input.price_list_id ?? null,
    }
    const totals = totalsFor(row)
    if (!totals) return jsonError('El total es demasiado grande')

    const { data: folio, error: folioError } = await db.rpc('next_quote_folio', { p_store: ctx.storeId })
    if (folioError) throw folioError
    const { data, error } = await db.from('quotes').insert([{
      ...row, ...totals, store_id: ctx.storeId, folio, created_by: ctx.uid, share_token: randomToken(16),
    }]).select(QUOTE_COLUMNS).single()
    if (error) throw error
    const names = await getUserNameMap(ctx.storeId).catch(() => new Map<string, string>())
    return NextResponse.json({ quote: quoteToClient(data as unknown as QuoteRow, names, today) })
  } catch (error) {
    return serverError('POST /api/data/quotes', error, 'No se pudo crear la cotización')
  }
}
