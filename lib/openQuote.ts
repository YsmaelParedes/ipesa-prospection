/**
 * La cotización abierta de un cliente y su monto: una sola regla para
 * Oportunidades, la lista de Hoy, la ficha del cliente y Reportes.
 *
 * Una cotización sigue abierta mientras no se vende ni se pierde: el cliente
 * está en Cotización, o tiene una cotización registrada (o vuelta a abrir)
 * después de su última venta o «Cotización perdida», no está marcada como
 * rechazada y él no quedó como No interesado ni Número incorrecto. Un monto
 * cuenta solo si es mayor que cero.
 *
 * Perder la cotización no es perder al cliente: con «Cotización perdida» sigue
 * en su camino; con No interesado o Número incorrecto sale de él.
 *
 * Funciones puras (navegador y servidor). El servidor trae las actividades con
 * QUOTE_EVENT_COLUMNS y QUOTE_EVENT_FILTER (lib/openQuoteServer.ts).
 */
import { LOST_STATUSES } from './commercial'

/** Lo que hace falta de una actividad para saber de cotizaciones y ventas. */
export type QuoteEvent = {
  result: string | null
  quote_amount: number | string | null
  sale_amount: number | string | null
  created_at: string
} & QuoteMark

/** Lo que se sabe de su cotización en Cotizaciones (hecha en Matices o subida). Sin ella, nada. */
export type QuoteMark = {
  /** Está marcada como rechazada: ya no cuenta como abierta. */
  rejected?: boolean
  /** Se rechazó y se volvió a abrir: lo que la había cerrado antes ya no cuenta. */
  reopened_at?: string | null
}

/** Columnas y filtro (PostgREST) de las actividades que son cotización, venta o cotización perdida. */
export const QUOTE_EVENT_COLUMNS = 'id, contact_id, result, quote_amount, sale_amount, created_at'
export const QUOTE_EVENT_FILTER = 'result.eq.cotizacion,result.eq.venta,result.eq.cotizacion_perdida,quote_amount.not.is.null,sale_amount.not.is.null'

const positive = (n: number | string | null | undefined): number | null => {
  const v = Number(n)
  return Number.isFinite(v) && v > 0 ? v : null
}

/** Monto cotizado de una actividad (null si no tiene o es cero). */
export const quoteAmountOf = (a: Pick<QuoteEvent, 'quote_amount'>): number | null => positive(a.quote_amount)

/** La actividad registró una cotización (con o sin monto). */
export const isQuote = (a: Pick<QuoteEvent, 'result' | 'quote_amount'>) => a.result === 'cotizacion' || quoteAmountOf(a) !== null

/** La actividad registró una venta (con o sin monto). */
export const isSale = (a: Pick<QuoteEvent, 'result' | 'sale_amount'>) => a.result === 'venta' || positive(a.sale_amount) !== null

/** Se perdió la cotización, no el cliente. */
export const isQuoteLoss = (a: Pick<QuoteEvent, 'result'>) => a.result === 'cotizacion_perdida'

const latest = <T extends { created_at: string }>(list: readonly T[], pick: (a: T) => boolean): T | null => {
  let found: T | null = null
  for (const a of list) if (pick(a) && (!found || a.created_at > found.created_at)) found = a
  return found
}

/** Fecha de la última venta del historial (null si nunca compró). */
export const lastSaleAt = (history: readonly QuoteEvent[]): string | null => latest(history, isSale)?.created_at ?? null

/** Desde cuándo está en juego una cotización: cuando se registró o, si se rechazó y se reabrió, desde entonces. */
const openSince = (a: Pick<QuoteEvent, 'created_at' | 'reopened_at'>): string =>
  a.reopened_at && a.reopened_at > a.created_at ? a.reopened_at : a.created_at

export type OpenQuote = {
  /** Sigue abierta: ni se vendió ni se perdió. */
  open: boolean
  /** Monto de la última cotización abierta con monto (null si ninguna lo tiene). */
  amount: number | null
  /** Cuándo se registró esa cotización (o la última, si ninguna tiene monto). */
  quotedAt: string | null
}

/**
 * La cotización abierta de un cliente según su avance y su historial (en
 * cualquier orden). Si le cotizaron varias veces, cuentan las que siguen
 * abiertas: ni rechazadas ni cerradas por una venta o una pérdida posterior.
 * Sin ninguna abierta, amount sigue diciendo cuánto fue la última (para quien la
 * quiera mostrar).
 */
export function openQuoteOf(status: string | null | undefined, history: readonly QuoteEvent[]): OpenQuote {
  const closed = latest(history, a => isSale(a) || isQuoteLoss(a))
  const quotes = history.filter(isQuote)
  const alive = quotes.filter(q => !q.rejected)
  const pending = alive.filter(q => !(closed && closed.created_at >= openSince(q)))
  const shown = pending.length ? pending : alive.length ? alive : quotes
  const priced = latest(shown, a => quoteAmountOf(a) !== null)
  return {
    open: status === 'cotizacion' || (pending.length > 0 && !LOST_STATUSES.has(status ?? '')),
    amount: priced ? quoteAmountOf(priced) : null,
    quotedAt: (priced ?? latest(shown, () => true))?.created_at ?? null,
  }
}

/** La última cotización del cliente, si no compró nada desde entonces (null: nunca se le cotizó o ya compró). */
export function unsoldQuoteOf<T extends QuoteEvent>(history: readonly T[]): T | null {
  const last = latest(history, isQuote), sale = lastSaleAt(history)
  return last && !(sale && sale >= openSince(last)) ? last : null
}

/** Actividad que da por perdida una cotización: Cotización perdida, No interesado o Número incorrecto. */
export type LossEvent = { created_at: string; note?: string | null }

/**
 * La cotización que un cliente dejó sin comprar y cuándo se perdió: la primera
 * vez que dijo que no (o su número resultó malo) después de su última
 * cotización. Volver a llamarle meses después y que diga otra vez que no no la
 * cambia de mes. null si nunca se le cotizó, ya había comprado, se le volvió a
 * cotizar (la nueva es la que cuenta) o se reabrió la que había perdido.
 */
export function lostQuoteOf(history: readonly QuoteEvent[], losses: readonly LossEvent[]): { amount: number | null; quotedAt: string; lostAt: string; note: string | null } | null {
  const last = unsoldQuoteOf(history)
  if (!last) return null
  const priced = latest(history, a => quoteAmountOf(a) !== null)
  let loss: LossEvent | null = null
  for (const l of losses) if (l.created_at >= openSince(last) && (!loss || l.created_at < loss.created_at)) loss = l
  return loss && { amount: priced && quoteAmountOf(priced), quotedAt: (priced ?? last).created_at, lostAt: loss.created_at, note: loss.note ?? null }
}

export type QuoteOutcome = 'abierta' | 'ganada' | 'perdida'

/** Lo que cierra las cotizaciones de un cliente: una venta (won) o «Cotización perdida». */
export type QuoteClosing = { at: string; won: boolean }

/**
 * Cómo terminó una cotización registrada (Reportes › Desempeño), según lo
 * primero que la cerró ese día o después: «ganada» si el cliente compró,
 * «perdida» si se perdió. Si nada la cerró, «perdida» si el cliente quedó como No
 * interesado o Número incorrecto y si no, «abierta». `status` es el avance del
 * cliente hoy (undefined si se borró). Una marcada como rechazada es «perdida»
 * aunque el cliente haya comprado otra (lib/openQuoteServer.ts) y una que se
 * reabrió cuenta desde ese momento.
 */
export function quoteOutcome(quotedAt: string, status: string | null | undefined, closings: readonly QuoteClosing[], reopenedAt?: string | null): QuoteOutcome {
  const since = openSince({ created_at: quotedAt, reopened_at: reopenedAt })
  let first: QuoteClosing | null = null
  for (const c of closings) if (c.at >= since && (!first || c.at < first.at)) first = c
  if (first) return first.won ? 'ganada' : 'perdida'
  return status && LOST_STATUSES.has(status) ? 'perdida' : 'abierta'
}

/** Días en los que otra cotización con el mismo monto se toma como la misma. */
export const REPEATED_QUOTE_DAYS = 7

type QuoteLike = { quote_amount: number | string | null; created_at: string }
const cents = (n: number | string | null) => Math.round((Number(n) || 0) * 100)

/**
 * La cotización con ese mismo monto que el cliente ya tiene registrada en los
 * últimos días (la más reciente), o null. Al enviar una cotización desde
 * Cotizaciones se registra sola: si el vendedor la vuelve a registrar al
 * llamar, Reportes la cuenta dos veces. Sirve para avisarle antes de guardar
 * (solo es un aviso: el servidor no lo revisa).
 */
export function repeatedQuote<T extends QuoteLike>(history: readonly T[], amount: number, now = Date.now(), days = REPEATED_QUOTE_DAYS): T | null {
  const target = cents(amount)
  if (target <= 0) return null
  const since = now - days * 86_400_000
  let found: T | null = null
  for (const a of history) {
    if (cents(a.quote_amount) !== target || Date.parse(a.created_at) < since) continue
    if (!found || Date.parse(a.created_at) > Date.parse(found.created_at)) found = a
  }
  return found
}
