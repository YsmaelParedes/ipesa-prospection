/** La lista de Cotizaciones: sus vistas, sus órdenes y sus fechas (la pantalla y la API usan lo mismo). */
import { PRESETS, PRESET_LABELS, type Preset } from './reports'
import type { QuoteDisplayStatus } from './quotes'

export const QUOTES_PAGE = 50

export const QUOTE_VIEWS: { key: QuoteDisplayStatus | ''; label: string }[] = [
  { key: '', label: 'Todas' },
  { key: 'draft', label: 'Borradores' },
  { key: 'sent', label: 'Enviadas' },
  { key: 'accepted', label: 'Aceptadas' },
  { key: 'rejected', label: 'Rechazadas' },
  { key: 'expired', label: 'Vencidas' },
]
export const QUOTE_STATUSES = QUOTE_VIEWS.map(v => v.key).filter((k): k is QuoteDisplayStatus => k !== '')

export const QUOTE_ORDERS = [
  { value: 'recientes', label: 'Recientes' },
  { value: 'antiguas', label: 'Más antiguas' },
  { value: 'total', label: 'Mayor total' },
  { value: 'vence', label: 'Vencen primero' },
] as const
export type QuoteOrder = (typeof QUOTE_ORDERS)[number]['value']

export type QuotePeriod = Exclude<Preset, 'custom'>
export const QUOTE_PERIODS = PRESETS.filter((p): p is QuotePeriod => p !== 'custom')
export const QUOTE_PERIOD_OPTIONS = [{ value: '', label: 'Cualquier fecha' }, ...QUOTE_PERIODS.map(p => ({ value: p, label: PRESET_LABELS[p] }))]

/** Lo que devuelve GET /api/data/quotes/summary. */
export type QuotesSummary = {
  total: number
  counts: Record<QuoteDisplayStatus, number>
  /** De las enviadas este mes. */
  month: { quoted: number; accepted: number; sentCount: number; acceptedCount: number }
}
