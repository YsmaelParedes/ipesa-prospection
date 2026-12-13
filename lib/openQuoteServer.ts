/**
 * Cotizaciones abiertas en la base (solo servidor): trae las actividades de
 * cotización y venta de los clientes y aplica la regla de lib/openQuote.ts.
 * La usan Oportunidades, la lista de Hoy, cerrar un seguimiento y Reportes.
 */
import { getServerSupabase, type StoreContext } from './supabase-server'
import { fetchPaged } from './paged'
import { LOST_STATUSES } from './commercial'
import { liveContactIds } from './commercialServer'
import {
  QUOTE_EVENT_COLUMNS, QUOTE_EVENT_FILTER, isQuote, openQuoteOf, quoteOutcome,
  type OpenQuote, type QuoteEvent, type QuoteOutcome,
} from './openQuote'

const CHUNK = 200

/** Actividades de cotización y venta de esos clientes, agrupadas por cliente. */
export async function quoteEventsOf(ctx: StoreContext, contactIds: readonly string[]): Promise<Map<string, QuoteEvent[]>> {
  const supabase = getServerSupabase()
  const ids = Array.from(new Set(contactIds))
  const byContact = new Map<string, QuoteEvent[]>()
  for (let i = 0; i < ids.length; i += CHUNK) {
    // Todas las páginas: un bloque puede juntar más de 1,000 actividades
    const rows = await fetchPaged<QuoteEvent & { contact_id: string }>((from, to) =>
      supabase.from('commercial_activities').select(QUOTE_EVENT_COLUMNS)
        .eq('store_id', ctx.storeId).in('contact_id', ids.slice(i, i + CHUNK)).or(QUOTE_EVENT_FILTER)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to), 200000)
    for (const r of rows) {
      const list = byContact.get(r.contact_id)
      if (list) list.push(r); else byContact.set(r.contact_id, [r])
    }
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
  const supabase = getServerSupabase()
  const [quoting, quoted] = await Promise.all([
    fetchPaged<{ id: string }>((from, to) => {
      let q = supabase.from('contacts').select('id').eq('store_id', ctx.storeId).eq('commercial_status', 'cotizacion')
      if (owner) q = q.eq('owner_id', owner)
      return q.order('id', { ascending: true }).range(from, to)
    }, 5000),
    // Todas las cotizaciones registradas de la tienda (solo quién y cuándo)
    fetchPaged<{ contact_id: string | null; result: string | null; quote_amount: number | string | null }>((from, to) =>
      supabase.from('commercial_activities').select('contact_id, result, quote_amount')
        .eq('store_id', ctx.storeId).not('contact_id', 'is', null).or('result.eq.cotizacion,quote_amount.not.is.null')
        .order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 200000),
  ])
  const ids = new Set(quoting.map(c => c.id))
  const others = liveContactIds(quoted.filter(isQuote)).filter(id => !ids.has(id))
  for (let i = 0; i < others.length; i += CHUNK) {
    const rows = await fetchPaged<{ id: string; commercial_status: string }>((from, to) => {
      let q = supabase.from('contacts').select('id, commercial_status').eq('store_id', ctx.storeId)
        .in('id', others.slice(i, i + CHUNK)).not('commercial_status', 'in', `(${[...LOST_STATUSES].join(',')})`)
      if (owner) q = q.eq('owner_id', owner)
      return q.order('id', { ascending: true }).range(from, to)
    }, 5000)
    const open = await openQuotesOf(ctx, rows)
    for (const [id, q] of open) if (q.open) ids.add(id)
  }
  return [...ids]
}

type QuotedRow = { id: string; contact_id: string | null; created_at: string }
type OutcomeContact = { id: string; name: string; company: string | null; commercial_status: string }

/**
 * Cómo terminó cada cotización registrada (Reportes › Desempeño: tarjeta y
 * detalle), con quoteOutcome. `since`: inicio del periodo (una venta anterior
 * no la gana). Devuelve también los contactos que siguen existiendo, para no
 * volver a pedirlos.
 */
export async function quoteOutcomes(ctx: StoreContext, rows: QuotedRow[], since: string) {
  const supabase = getServerSupabase()
  const ids = liveContactIds(rows)
  const contacts = new Map<string, OutcomeContact>()
  const lastSale = new Map<string, string>()
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK)
    const [found, sales] = await Promise.all([
      fetchPaged<OutcomeContact>((f, t) => supabase.from('contacts').select('id, name, company, commercial_status')
        .eq('store_id', ctx.storeId).in('id', part).order('id', { ascending: true }).range(f, t), 5000),
      fetchPaged<{ contact_id: string; created_at: string }>((f, t) => supabase.from('commercial_activities')
        .select('contact_id, created_at').eq('store_id', ctx.storeId).in('contact_id', part)
        .or('result.eq.venta,sale_amount.gt.0').gte('created_at', since)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(f, t), 200000),
    ])
    for (const c of found) contacts.set(c.id, c)
    for (const s of sales) if (!lastSale.has(s.contact_id)) lastSale.set(s.contact_id, s.created_at)
  }
  const outcome = new Map<string, QuoteOutcome>()
  for (const r of rows) {
    const c = r.contact_id ? contacts.get(r.contact_id) : undefined
    outcome.set(r.id, quoteOutcome(r.created_at, c?.commercial_status, r.contact_id ? lastSale.get(r.contact_id) : null))
  }
  return { outcome, contacts }
}
