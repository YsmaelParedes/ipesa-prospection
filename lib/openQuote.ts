/**
 * La cotización abierta de un cliente y su monto: una sola regla para
 * Oportunidades, la lista de Hoy, la ficha del cliente y Reportes.
 *
 * Una cotización sigue abierta mientras no se vende ni se pierde: el cliente
 * está en Cotización, o tiene una cotización registrada después de su última
 * venta y no quedó como No interesado ni Número incorrecto. Un monto cuenta
 * solo si es mayor que cero.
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
}

/** Columnas y filtro (PostgREST) de las actividades que son cotización o venta. */
export const QUOTE_EVENT_COLUMNS = 'contact_id, result, quote_amount, sale_amount, created_at'
export const QUOTE_EVENT_FILTER = 'result.eq.cotizacion,result.eq.venta,quote_amount.not.is.null,sale_amount.not.is.null'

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

const latest = <T extends { created_at: string }>(list: readonly T[], pick: (a: T) => boolean): T | null => {
  let found: T | null = null
  for (const a of list) if (pick(a) && (!found || a.created_at > found.created_at)) found = a
  return found
}

/** Fecha de la última venta del historial (null si nunca compró). */
export const lastSaleAt = (history: readonly QuoteEvent[]): string | null => latest(history, isSale)?.created_at ?? null

export type OpenQuote = {
  /** Sigue abierta: ni se vendió ni se perdió. */
  open: boolean
  /** Monto de la última cotización con monto (null si ninguna lo tiene). */
  amount: number | null
  /** Cuándo se registró esa cotización (o la última, si ninguna tiene monto). */
  quotedAt: string | null
}

/**
 * La cotización abierta de un cliente según su avance y su historial (en
 * cualquier orden). Sin cotización abierta, open es false y amount sigue
 * diciendo cuánto fue la última (para quien la quiera mostrar).
 */
export function openQuoteOf(status: string | null | undefined, history: readonly QuoteEvent[]): OpenQuote {
  const last = latest(history, isQuote)
  const priced = latest(history, a => quoteAmountOf(a) !== null)
  const sale = lastSaleAt(history)
  const open = status === 'cotizacion'
    || (!!last && !LOST_STATUSES.has(status ?? '') && !(sale && sale >= last.created_at))
  return { open, amount: priced ? quoteAmountOf(priced) : null, quotedAt: (priced ?? last)?.created_at ?? null }
}

/** Actividad que da por perdida una cotización: No interesado o Número incorrecto. */
export type LossEvent = { created_at: string; note?: string | null }

/**
 * La cotización que un cliente perdido dejó sin comprar y cuándo se perdió: la
 * primera vez que dijo que no (o su número resultó malo) después de su última
 * cotización. Volver a llamarle meses después y que diga otra vez que no no la
 * cambia de mes. null si nunca se le cotizó o ya había comprado.
 */
export function lostQuoteOf(history: readonly QuoteEvent[], losses: readonly LossEvent[]): { amount: number | null; quotedAt: string; lostAt: string; note: string | null } | null {
  const last = latest(history, isQuote)
  const quote = openQuoteOf(null, history)
  if (!last || !quote.open) return null
  let loss: LossEvent | null = null
  for (const l of losses) if (l.created_at >= last.created_at && (!loss || l.created_at < loss.created_at)) loss = l
  return loss && { amount: quote.amount, quotedAt: quote.quotedAt ?? last.created_at, lostAt: loss.created_at, note: loss.note ?? null }
}

export type QuoteOutcome = 'abierta' | 'ganada' | 'perdida'

/**
 * Cómo terminó una cotización registrada (Reportes › Desempeño): «ganada» si
 * el cliente compró ese día o después, «perdida» si quedó como No interesado o
 * Número incorrecto, y si no, «abierta». `status` es el avance del cliente hoy
 * (undefined si se borró).
 */
export function quoteOutcome(quotedAt: string, status: string | null | undefined, saleAt: string | null | undefined): QuoteOutcome {
  if (saleAt && saleAt >= quotedAt) return 'ganada'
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

/** Por qué no se puede cerrar el seguimiento de quien tiene una cotización abierta. */
export const OPEN_QUOTE_CLOSE_ERROR = 'Tiene una cotización sin resultado. Para cerrarla, di cómo terminó.'
