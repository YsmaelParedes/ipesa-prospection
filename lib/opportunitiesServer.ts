/**
 * Quién va en cada etapa de Oportunidades (solo servidor; las etapas, sus
 * filtros y sus números: lib/opportunities.ts).
 */
import { getDb, getTestUserIds, getUserNameMap, type StoreContext } from './storeContext'
import { byList, fetchPaged } from './paged'
import { LOST_STATUSES, daysSince } from './commercial'
import { liveContactIds } from './commercialServer'
import { isQuoteLoss, lostQuoteOf, openQuoteOf, unsoldQuoteOf } from './openQuote'
import { openQuoteContactIds, quoteEventsOf } from './openQuoteServer'
import { resolveRange } from './reports'
import type { StoreDays } from './storeActivity'
import { sortStage, type OppPeriod, type Opportunity, type Stage } from './opportunities'

const CONTACT = 'id, name, company, phone, segment, zone, owner_id, commercial_status, next_action, next_action_at, last_activity_at'
type Contact = {
  id: string; name: string; company: string | null; phone: string | null; segment: string | null; zone: string | null
  owner_id: string | null; commercial_status: string; next_action: string | null; next_action_at: string | null; last_activity_at: string | null
}
type Sale = {
  id: string; contact_id: string | null; contact_name: string | null; user_id: string | null
  sale_amount: number | string | null; note: string | null; created_at: string
}
type Loss = { contact_id: string; result: string; created_at: string; note: string | null }

/** Contactados que se traen como máximo (los de seguimiento más próximo). */
const MAX_CONTACTED = 5000
const LOSS_RESULTS = ['cotizacion_perdida', 'no_interesado', 'numero_equivocado']

/** Al enviar, aceptar o rechazar una cotización hecha en Matices, su actividad se anota sola con su folio (send_quote y decide_quote). */
const QUOTE_NOTE = /^Cotización (?:#(\d+)|subida)(?: aceptada| rechazada)?$/
const folioOf = (note: string | null | undefined) => Number(note?.match(QUOTE_NOTE)?.[1]) || null
/** Lo que escribió una persona, no lo que se anotó solo. */
const ownNote = (note: string | null | undefined) => (note && !QUOTE_NOTE.test(note) ? note : null)

/**
 * Las oportunidades de la tienda, cada etapa en su orden. `owner`: solo las de
 * esa persona (sus clientes y las ventas que registró). Con todo el equipo no
 * salen las de las cuentas de prueba, que no cuentan en sus números.
 */
export async function loadOpportunities(
  ctx: StoreContext, { owner, days, period }: { owner: string | null; days: StoreDays; period: OppPeriod },
): Promise<Opportunity[]> {
  const db = getDb()
  const range = resolveRange({ period, from: '', to: '' }, days.today)!
  const { from: since, to: until } = days.days(range.from, range.end)

  const contactsOf = (ids: readonly string[], of: string | null = null) => byList<Contact>(ids, part => fetchPaged<Contact>((from, to) => {
    let q = db.from('contacts').select(CONTACT).eq('store_id', ctx.storeId).in('id', part)
    if (of) q = q.eq('owner_id', of)
    return q.order('id', { ascending: true }).range(from, to)
  }, 5000))

  const quoted = async () => {
    const contacts = await contactsOf(await openQuoteContactIds(ctx, owner))
    return { contacts, events: await quoteEventsOf(ctx, contacts.map(c => c.id), { notes: true }) }
  }
  const contacted = () => fetchPaged<Contact>((from, to) => {
    let q = db.from('contacts').select(CONTACT).eq('store_id', ctx.storeId).in('commercial_status', ['contactado', 'interes'])
    if (owner) q = q.eq('owner_id', owner)
    return q.order('next_action_at', { ascending: true, nullsFirst: false }).order('id', { ascending: true }).range(from, to)
  }, MAX_CONTACTED)
  const won = async () => {
    const sales = await fetchPaged<Sale>((from, to) => {
      let q = db.from('commercial_activities').select('id, contact_id, contact_name, user_id, sale_amount, note, created_at')
        .eq('store_id', ctx.storeId).or('result.eq.venta,sale_amount.gt.0').gte('created_at', since).lt('created_at', until)
      if (owner) q = q.eq('user_id', owner)
      return q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to)
    }, 200000)
    return { sales, contacts: new Map((await contactsOf(liveContactIds(sales))).map(c => [c.id, c])) }
  }
  const lost = async () => {
    // Qué se perdió en el periodo: el cliente, o solo su cotización (él sigue en su camino). De ellos, quienes no la compraron
    const recent = await fetchPaged<{ contact_id: string | null; result: string }>((from, to) =>
      db.from('commercial_activities').select('contact_id, result').eq('store_id', ctx.storeId).not('contact_id', 'is', null)
        .in('result', LOSS_RESULTS).gte('created_at', since).lt('created_at', until)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, to), 200000)
    const quoteLost = new Set(recent.filter(isQuoteLoss).map(r => r.contact_id))
    const contacts = await contactsOf(liveContactIds(recent), owner)
    const events = await quoteEventsOf(ctx, contacts.map(c => c.id), { notes: true })
    // Quien dijo que no y volvió tiene otra vez su cotización abierta, salvo que esté marcada como rechazada
    const outright = (c: Contact) => LOST_STATUSES.has(c.commercial_status) || !!unsoldQuoteOf(events.get(c.id) ?? [])?.rejected
    const candidates = contacts.filter(c => (outright(c) || quoteLost.has(c.id)) && unsoldQuoteOf(events.get(c.id) ?? []))
    const losses = await byList<Loss>(candidates.map(c => c.id), part => fetchPaged<Loss>((from, to) =>
      db.from('commercial_activities').select('contact_id, result, created_at, note').eq('store_id', ctx.storeId).in('contact_id', part)
        .in('result', LOSS_RESULTS).order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 200000))
    const lossesOf = new Map<string, Loss[]>()
    for (const l of losses) lossesOf.set(l.contact_id, [...(lossesOf.get(l.contact_id) ?? []), l])
    return candidates.flatMap(contact => {
      const history = events.get(contact.id) ?? []
      // A quien la tiene abierta otra vez solo se la cierra «Cotización perdida»
      const losses = (lossesOf.get(contact.id) ?? []).filter(l => outright(contact) || isQuoteLoss(l))
      const quote = lostQuoteOf(history, losses)
      // Los instantes se comparan como fechas: la base los escribe con otro formato que el rango
      const at = quote ? Date.parse(quote.lostAt) : NaN
      return quote && at >= Date.parse(since) && at < Date.parse(until) ? [{ contact, quote, events: history }] : []
    })
  }

  const [names, tests, open, talked, sold, gone] = await Promise.all([
    getUserNameMap(ctx.storeId).catch(() => new Map<string, string>()),
    owner ? Promise.resolve(new Set<string>()) : getTestUserIds(ctx.storeId),
    quoted(), contacted(), won(), lost(),
  ])

  const base = (stage: Stage, c: Contact) => ({
    key: c.id, stage, id: c.id as string | null,
    name: c.name, company: c.company, phone: c.phone, segment: c.segment, zone: c.zone,
    owner_id: c.owner_id, owner_name: c.owner_id ? (names.get(c.owner_id) ?? 'Usuario') : null,
    amount: null as number | null, folio: null as number | null, note: null as string | null,
    next_action: c.next_action, next_action_at: c.next_action_at,
    days_idle: daysSince(c.last_activity_at && days.dayOf(c.last_activity_at), days.today),
    quoted_on: null as string | null, closed_on: null as string | null,
  })
  const noteAt = (events: { created_at: string; note?: string | null }[], at: string | null) => events.find(e => e.created_at === at)?.note

  const quoting = new Set(open.contacts.map(c => c.id))
  const list: Opportunity[] = [
    ...talked.filter(c => !quoting.has(c.id)).map(c => base('contactado', c)),
    ...open.contacts.map(c => {
      const events = open.events.get(c.id) ?? []
      const quote = openQuoteOf(c.commercial_status, events)
      const note = noteAt(events, quote.quotedAt)
      return { ...base('cotizacion', c), amount: quote.amount, folio: folioOf(note), note: ownNote(note), quoted_on: quote.quotedAt && days.dayOf(quote.quotedAt) }
    }),
    ...sold.sales.map(sale => {
      const c = sale.contact_id ? sold.contacts.get(sale.contact_id) : undefined
      const client: Contact = c ?? {
        id: '', name: sale.contact_name || 'Cliente borrado', company: null, phone: null, segment: null, zone: null,
        owner_id: null, commercial_status: 'cliente', next_action: null, next_action_at: null, last_activity_at: null,
      }
      return {
        ...base('ganada', { ...client, owner_id: sale.user_id }), key: sale.id, id: c?.id ?? null,
        amount: Number(sale.sale_amount) || null, folio: folioOf(sale.note), note: ownNote(sale.note), closed_on: days.dayOf(sale.created_at),
      }
    }),
    ...gone.map(({ contact, quote, events }) => ({
      // El cliente puede estar también en Contactados: cada renglón lleva su llave
      ...base('perdida', contact), key: `${contact.id}-perdida`, amount: quote.amount, folio: folioOf(noteAt(events, quote.quotedAt)), note: ownNote(quote.note),
      quoted_on: days.dayOf(quote.quotedAt), closed_on: days.dayOf(quote.lostAt),
    })),
  ]
  // Quien usa una cuenta de prueba sí ve lo suyo
  return sortStage(list.filter(o => !o.owner_id || o.owner_id === ctx.uid || !tests.has(o.owner_id)))
}
