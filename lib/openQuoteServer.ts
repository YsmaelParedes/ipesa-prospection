/**
 * Cotizaciones abiertas en la base (solo servidor): trae las actividades de
 * cotización y venta de los clientes y aplica la regla de lib/openQuote.ts.
 * La usan Oportunidades, la lista de Hoy y Reportes.
 */
import { getDb, type StoreContext } from './storeContext'
import { byList, fetchPaged } from './paged'
import { LOST_STATUSES } from './commercial'
import { liveContactIds } from './commercialServer'
import {
  QUOTE_EVENT_COLUMNS, QUOTE_EVENT_FILTER, isQuote, isQuoteLoss, openQuoteOf, quoteOutcome,
  type OpenQuote, type QuoteClosing, type QuoteEvent, type QuoteMark, type QuoteOutcome,
} from './openQuote'

/**
 * Lo que Cotizaciones sabe de la cotización de cada actividad: si está rechazada
 * o si se rechazó y se reabrió. Son las de toda la tienda, aunque quien pregunta
 * no pueda abrirlas: la oportunidad de un cliente es la misma para todos.
 */
export async function quoteMarksOf(ctx: StoreContext, contactIds: readonly string[]): Promise<Map<string, QuoteMark>> {
  type Row = { activity_id: string; status: string; reopened_at: string | null }
  const db = getDb()
  const rows = await byList<Row>(contactIds, part => fetchPaged<Row>((from, to) =>
    db.from('quotes').select('activity_id, status, reopened_at').eq('store_id', ctx.storeId)
      .in('contact_id', part).not('activity_id', 'is', null).or('status.eq.rejected,reopened_at.not.is.null')
      .order('id', { ascending: true }).range(from, to), 200000))
  return new Map(rows.map(r => [r.activity_id, { rejected: r.status === 'rejected', reopened_at: r.reopened_at }]))
}

/** Actividades de cotización y venta de esos clientes, agrupadas por cliente. `notes`: también lo que se anotó en cada una. */
export async function quoteEventsOf(
  ctx: StoreContext, contactIds: readonly string[], { notes = false }: { notes?: boolean } = {},
): Promise<Map<string, (QuoteEvent & { note?: string | null })[]>> {
  type Row = QuoteEvent & { id: string; contact_id: string; note?: string | null }
  const db = getDb()
  const byContact = new Map<string, Row[]>()
  // Todas las páginas: un bloque puede juntar más de 1,000 actividades
  const [rows, marks] = await Promise.all([
    byList<Row>(contactIds, part => fetchPaged<Row>((from, to) =>
      db.from('commercial_activities').select(notes ? `${QUOTE_EVENT_COLUMNS}, note` : QUOTE_EVENT_COLUMNS)
        .eq('store_id', ctx.storeId).in('contact_id', part).or(QUOTE_EVENT_FILTER)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to), 200000)),
    quoteMarksOf(ctx, contactIds),
  ])
  for (const r of rows) {
    Object.assign(r, marks.get(r.id))
    const list = byContact.get(r.contact_id)
    if (list) list.push(r); else byContact.set(r.contact_id, [r])
  }
  return byContact
}

/**
 * La cotización de cada cliente (abierta o no, con su último monto). Solo
 * consulta la base por los que pueden tenerla: los perdidos nunca la tienen
 * abierta, y quien está en Cotización la tiene aunque no haya monto.
 */
export async function openQuotesOf(
  ctx: StoreContext, contacts: readonly { id: string; commercial_status: string }[],
): Promise<Map<string, OpenQuote>> {
  const events = await quoteEventsOf(ctx, contacts.filter(c => !LOST_STATUSES.has(c.commercial_status)).map(c => c.id))
  return new Map(contacts.map(c => [c.id, openQuoteOf(c.commercial_status, events.get(c.id) ?? [])]))
}

/**
 * Ids de los clientes con cotización abierta (Oportunidades): los que están en
 * Cotización y los que, sin estarlo (un Cliente que pidió otra cotización),
 * tienen una registrada después de su última venta y no se perdieron.
 * `owner`: solo los de esa persona.
 */
export async function openQuoteContactIds(ctx: StoreContext, owner: string | null): Promise<string[]> {
  const db = getDb()
  const [quoting, quoted] = await Promise.all([
    fetchPaged<{ id: string }>((from, to) => {
      let q = db.from('contacts').select('id').eq('store_id', ctx.storeId).eq('commercial_status', 'cotizacion')
      if (owner) q = q.eq('owner_id', owner)
      return q.order('id', { ascending: true }).range(from, to)
    }, 5000),
    // Todas las cotizaciones registradas de la tienda (solo quién y cuándo)
    fetchPaged<{ contact_id: string | null; result: string | null; quote_amount: number | string | null }>((from, to) =>
      db.from('commercial_activities').select('contact_id, result, quote_amount')
        .eq('store_id', ctx.storeId).not('contact_id', 'is', null).or('result.eq.cotizacion,quote_amount.not.is.null')
        .order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 200000),
  ])
  const ids = new Set(quoting.map(c => c.id))
  const others = liveContactIds(quoted.filter(isQuote)).filter(id => !ids.has(id))
  const rows = await byList<{ id: string; commercial_status: string }>(others, part => fetchPaged((from, to) => {
    let q = db.from('contacts').select('id, commercial_status').eq('store_id', ctx.storeId)
      .in('id', part).not('commercial_status', 'in', `(${[...LOST_STATUSES].join(',')})`)
    if (owner) q = q.eq('owner_id', owner)
    return q.order('id', { ascending: true }).range(from, to)
  }, 5000))
  for (const [id, q] of await openQuotesOf(ctx, rows)) if (q.open) ids.add(id)
  return [...ids]
}

type QuotedRow = { id: string; contact_id: string | null; created_at: string }
type OutcomeContact = { id: string; name: string; company: string | null; commercial_status: string }

/**
 * Cómo terminó cada cotización registrada (Reportes › Desempeño: tarjeta y
 * detalle), con quoteOutcome; la que está marcada como rechazada no se vendió,
 * aunque el cliente se haya quedado con otra. `since`: inicio del periodo (una
 * venta anterior no la gana). Devuelve también los contactos que siguen existiendo, para no
 * volver a pedirlos.
 */
export async function quoteOutcomes(ctx: StoreContext, rows: QuotedRow[], since: string) {
  const db = getDb()
  const ids = liveContactIds(rows)
  const contacts = new Map<string, OutcomeContact>()
  const closings = new Map<string, QuoteClosing[]>()
  const [found, closers, marks] = await Promise.all([
    byList<OutcomeContact>(ids, part =>
      fetchPaged<OutcomeContact>((f, t) => db.from('contacts').select('id, name, company, commercial_status')
        .eq('store_id', ctx.storeId).in('id', part).order('id', { ascending: true }).range(f, t), 5000)),
    byList<{ contact_id: string; result: string | null; created_at: string }>(ids, part =>
      fetchPaged<{ contact_id: string; result: string | null; created_at: string }>((f, t) => db.from('commercial_activities')
        .select('contact_id, result, created_at').eq('store_id', ctx.storeId).in('contact_id', part)
        .or('result.eq.venta,sale_amount.gt.0,result.eq.cotizacion_perdida').gte('created_at', since)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(f, t), 200000)),
    quoteMarksOf(ctx, ids),
  ])
  for (const c of found) contacts.set(c.id, c)
  for (const a of closers) {
    const closing = { at: a.created_at, won: !isQuoteLoss(a) }
    const list = closings.get(a.contact_id)
    if (list) list.push(closing); else closings.set(a.contact_id, [closing])
  }
  const outcome = new Map<string, QuoteOutcome>()
  for (const r of rows) {
    const c = r.contact_id ? contacts.get(r.contact_id) : undefined
    const mark = marks.get(r.id)
    outcome.set(r.id, mark?.rejected ? 'perdida'
      : quoteOutcome(r.created_at, c?.commercial_status, (r.contact_id && closings.get(r.contact_id)) || [], mark?.reopened_at))
  }
  return { outcome, contacts }
}
