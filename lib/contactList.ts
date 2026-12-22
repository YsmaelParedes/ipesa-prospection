/**
 * La lista de Contactos (navegador y servidor): sus vistas y filtros, en qué
 * orden se puede ver y cómo se dice cuándo toca el siguiente paso de cada uno.
 */
import { fmtDayShort, gapDays } from './agenda'
import { STATUS_CHOICES, statusInfo } from './commercial'
import type { PhoneFilter } from './lineType'

export type ContactOrder = 'recientes' | 'seguimiento' | 'nombre'
export const CONTACT_ORDERS: { key: ContactOrder; label: string }[] = [
  { key: 'recientes',   label: 'Más recientes' },
  { key: 'seguimiento', label: 'Siguiente paso' },
  { key: 'nombre',      label: 'Nombre A–Z' },
]

/** Conteos de toda la base para las vistas y los filtros (función contact_facets de la base). */
export type ContactFacets = {
  total: number
  segment: Record<string, number>; channel: Record<string, number>; zone: Record<string, number>
  status?: Record<string, number>
  line: Record<PhoneFilter, number>
  /** Por responsable (su id, o 'none' sin asignar). */
  owner?: Record<string, number>
  no_contestan?: number
  sin_seguimiento?: number
}

export type ContactView = 'todos' | 'whatsapp' | 'cotizacion' | 'clientes' | 'no_contestan' | 'sin_telefono'
/** Las vistas (pestañas): un filtro ya puesto. Las de Avance eran las cajas de la Cartera. */
export const CONTACT_VIEWS: { key: ContactView; label: string; line?: PhoneFilter; status?: string }[] = [
  { key: 'todos',        label: 'Todos' },
  { key: 'whatsapp',     label: 'Con WhatsApp',  line: 'whatsapp' },
  { key: 'cotizacion',   label: 'En cotización', status: 'cotizacion' },
  { key: 'clientes',     label: 'Clientes',      status: 'cliente' },
  { key: 'no_contestan', label: 'No contestan' },
  { key: 'sin_telefono', label: 'Sin teléfono',  line: 'sin_telefono' },
]
export const contactView = (key: ContactView) => CONTACT_VIEWS.find(v => v.key === key) ?? CONTACT_VIEWS[0]

/** Cuántos hay en una vista (undefined: la base todavía no lo cuenta). */
export function viewCount(key: ContactView, facets: ContactFacets): number | undefined {
  const v = contactView(key)
  if (v.line) return facets.line[v.line] ?? 0
  if (v.status) return facets.status && (facets.status[v.status] ?? 0)
  return key === 'no_contestan' ? facets.no_contestan : facets.total
}

/** Ya se trabajaron pero no tienen próxima fecha: no salen en Hoy, y se eligen junto con los avances. */
export const NO_FOLLOWUP = 'sin_seguimiento'
/** Opciones del filtro Avance. */
export const STAGE_OPTIONS: string[] = [...STATUS_CHOICES, NO_FOLLOWUP]
export const stageLabel = (v: string) => (v === NO_FOLLOWUP ? 'Sin seguimiento' : statusInfo(v).label)
export const stageCount = (v: string, facets: ContactFacets) => (v === NO_FOLLOWUP ? facets.sin_seguimiento : facets.status?.[v]) ?? 0

/** Sin asignar, en el filtro Responsable. */
export const NO_OWNER = 'none'

export type ContactFilters = {
  view: ContactView
  segment: string[]; zone: string[]; status: string[]; line: string[]; owner: string[]; channel: string[]
  q: string
}

/**
 * Los filtros como parámetros de GET /api/data/contacts: uno repetido por cada
 * opción (?zone=Puebla&zone=Atlixco). La vista manda en lo suyo: «En
 * cotización» ya es un avance, así que ahí el filtro Avance no se usa.
 */
export function contactParams(f: ContactFilters): [string, string][] {
  const view = contactView(f.view)
  const p: [string, string][] = []
  for (const [key, list] of [
    ['segment', f.segment], ['zone', f.zone],
    ['status', view.status ? [view.status] : f.status],
    ['line', view.line ? [view.line] : f.line],
    ['owner', f.owner], ['channel', f.channel],
  ] as const) for (const v of list) p.push([key, v])
  if (view.key === 'no_contestan') p.push(['no_answer', '1'])
  if (f.q) p.push(['q', f.q])
  return p
}

/** Cuándo toca: «Vencido, 19 dic», «Hoy», «Mañana» o «12 ene». */
export function nextStepWhen(day: string, today: string): { tone: 'late' | 'today' | 'later'; label: string } {
  const gap = gapDays(day, today)
  if (gap < 0) return { tone: 'late', label: `Vencido, ${fmtDayShort(day, today)}` }
  if (gap === 0) return { tone: 'today', label: 'Hoy' }
  return { tone: 'later', label: gap === 1 ? 'Mañana' : fmtDayShort(day, today) }
}
