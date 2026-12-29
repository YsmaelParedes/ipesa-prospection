/**
 * Oportunidades (navegador y servidor): los clientes por etapa, del primer
 * contacto a la venta, en tablero o en lista.
 *
 *  · Contactados: ya se habló con ellos y todavía no se les cotiza.
 *  · Cotización enviada: su cotización sigue abierta (lib/openQuote).
 *  · Ganadas: cada venta registrada en el periodo; suman lo mismo que «Vendido» en Reportes.
 *  · Perdidas: cotizaciones que terminaron en Cotización perdida (el cliente sigue en
 *    su camino), No interesado o Número incorrecto en el periodo.
 *
 * Quién va en cada etapa lo decide lib/opportunitiesServer.ts.
 */
import { MESES_LARGOS } from './datetime'
import { STAGE_PROBABILITY, STATUS_INFO } from './commercial'
import { NO_OWNER } from './contactList'
import { searchWords } from './contactSearch'
import { PRESET_LABELS, type Preset } from './reports'

export const STAGES = ['contactado', 'cotizacion', 'ganada', 'perdida'] as const
export type Stage = typeof STAGES[number]
/** title: su columna; tab: su pestaña en el celular; one: la etiqueta de una sola. */
export const STAGE_INFO: Record<Stage, { title: string; tab: string; one: string; color: string; bg: string }> = {
  contactado: { ...STATUS_INFO.contactado,    title: 'Contactados',        tab: 'Contactados', one: 'Contactado' },
  cotizacion: { ...STATUS_INFO.cotizacion,    title: 'Cotización enviada', tab: 'Cotización',  one: 'Cotización' },
  ganada:     { ...STATUS_INFO.cliente,       title: 'Ganadas',            tab: 'Ganadas',     one: 'Ganada' },
  perdida:    { ...STATUS_INFO.no_interesado, title: 'Perdidas',           tab: 'Perdidas',    one: 'Perdida' },
}
export const isClosed = (s: Stage) => s === 'ganada' || s === 'perdida'

export type Opportunity = {
  /** El cliente o, si se ganó, esa venta (un cliente puede comprar dos veces en el mes). */
  key: string
  stage: Stage
  /** El cliente (null si ya se borró). */
  id: string | null
  name: string; company: string | null; phone: string | null; segment: string | null; zone: string | null
  /** Quién lo lleva o, si se ganó, quién registró la venta. */
  owner_id: string | null; owner_name: string | null
  /** Lo cotizado o, si se ganó, lo vendido (null: sin monto). */
  amount: number | null
  /** Folio de la cotización hecha en Matices. */
  folio: number | null
  /** Lo que se anotó al cotizarla, ganarla o perderla. */
  note: string | null
  next_action: string | null; next_action_at: string | null
  /** Días completos sin contacto (null si nunca lo hubo). */
  days_idle: number | null
  /** Día en que se cotizó y en que se ganó o se perdió (AAAA-MM-DD). */
  quoted_on: string | null; closed_on: string | null
}

/** GET /api/data/commercial/opportunities. */
export type OpportunitiesData = {
  today: string
  /** Vienen las de todo el equipo (administrador de una tienda con vendedores). */
  team: boolean
  /** La tienda reparte a sus clientes entre varios. */
  salesTeam: boolean
  /** Su plan incluye bajar a Excel. */
  reports: boolean
  period: OppPeriod
  opportunities: Opportunity[]
}

// ─── De cuándo son las ganadas y las perdidas ────────────────────────────────
export const OPP_PERIODS = ['month', 'last_month', 'year'] as const satisfies readonly Preset[]
export type OppPeriod = typeof OPP_PERIODS[number]
export const isOppPeriod = (v: unknown): v is OppPeriod => (OPP_PERIODS as readonly unknown[]).includes(v)
export const periodOptions = OPP_PERIODS.map(value => ({ value, label: PRESET_LABELS[value] }))
/** «Diciembre» o «2026»: al pie de Ganadas y Perdidas. */
export function periodName(period: OppPeriod, today: string): string {
  const [year, month] = today.split('-').map(Number)
  if (period === 'year') return String(year)
  const name = MESES_LARGOS[(month - 1 + (period === 'last_month' ? 11 : 0)) % 12]
  return name[0].toUpperCase() + name.slice(1)
}

// ─── Vistas y filtros ────────────────────────────────────────────────────────
/** Una cotización con más días que estos sin contacto se marca en rojo. */
export const STALE_DAYS = 7
export const isStale = (o: Pick<Opportunity, 'stage' | 'days_idle'>) => o.stage === 'cotizacion' && (o.days_idle ?? 0) > STALE_DAYS
/** Su seguimiento se cerró sin decir cómo terminó: alguien tiene que decidir. */
export const noFollowup = (o: Pick<Opportunity, 'stage' | 'next_action_at'>) => o.stage === 'cotizacion' && !o.next_action_at

export type OppView = 'todas' | 'mias' | 'sin_contacto' | 'ganadas' | 'perdidas'
/** Las pestañas: quien ve a todo el equipo también puede ver solo las suyas. */
export const oppViews = ({ team, salesTeam }: Pick<OpportunitiesData, 'team' | 'salesTeam'>): { key: OppView; label: string }[] => [
  { key: 'todas', label: team ? 'De todo el equipo' : salesTeam ? 'Mías' : 'Abiertas' },
  ...(team ? [{ key: 'mias' as const, label: 'Mías' }] : []),
  { key: 'sin_contacto', label: `Más de ${STALE_DAYS} días sin contacto` },
  { key: 'ganadas', label: 'Ganadas' },
  { key: 'perdidas', label: 'Perdidas' },
]
/** Las vistas de una sola etapa (las otras las muestran todas). */
export const viewStage = (v: OppView): Stage | null =>
  v === 'sin_contacto' ? 'cotizacion' : v === 'ganadas' ? 'ganada' : v === 'perdidas' ? 'perdida' : null

/** Lo que se ve en una vista, antes de los filtros. */
export function inView(list: readonly Opportunity[], view: OppView, uid: string): Opportunity[] {
  if (view === 'mias') return list.filter(o => o.owner_id === uid)
  if (view === 'sin_contacto') return list.filter(isStale)
  const stage = viewStage(view)
  return stage ? list.filter(o => o.stage === stage) : [...list]
}
/** El número de una pestaña: en las de varias etapas, las cotizaciones abiertas. */
export const viewTotal = (list: readonly Opportunity[], view: OppView, uid: string) =>
  inView(list, view, uid).filter(o => viewStage(view) || o.stage === 'cotizacion').length

export type OppFilters = { owner: string[]; zone: string[]; segment: string[]; q: string }
export const NO_FILTERS: OppFilters = { owner: [], zone: [], segment: [], q: '' }
/** Sin acentos ni mayúsculas. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
export function filterOpportunities(list: readonly Opportunity[], f: OppFilters): Opportunity[] {
  const words = searchWords(f.q)
  return list.filter(o =>
    (!f.owner.length || f.owner.includes(o.owner_id ?? NO_OWNER))
    && (!f.zone.length || f.zone.includes(o.zone ?? ''))
    && (!f.segment.length || f.segment.includes(o.segment ?? ''))
    && (!words.length || matches(plain([o.company, o.name, o.phone, o.folio].filter(Boolean).join(' ')), words)))
}
const matches = (text: string, words: string[]) => words.every(w => text.includes(w))

/**
 * El renglón debajo del cliente: el folio y lo que se anotó (qué pidió o por qué
 * se perdió); sin eso, de qué tipo es y de dónde.
 */
export const opportunityDetail = (o: Pick<Opportunity, 'folio' | 'note' | 'segment' | 'zone'>): string =>
  (o.folio || o.note ? [o.folio && `#${o.folio}`, o.note ?? o.segment] : [o.segment, o.zone]).filter(Boolean).join(' · ')

// ─── Números ─────────────────────────────────────────────────────────────────
/** Se suma en centavos para que no salgan montos como 0.30000000000000004. */
export const amountOf = (list: readonly Pick<Opportunity, 'amount'>[]) =>
  list.reduce((sum, o) => sum + Math.round((o.amount ?? 0) * 100), 0) / 100
/** Probabilidad de que se venda, según su etapa. */
export const probabilityOf = (stage: Stage): number => (stage === 'ganada' ? 1 : stage === 'perdida' ? 0 : STAGE_PROBABILITY[stage])
/** Lo que se espera vender: el monto por su probabilidad. */
export const expectedOf = (list: readonly Pick<Opportunity, 'amount' | 'stage'>[]) =>
  Math.round(list.reduce((sum, o) => sum + (o.amount ?? 0) * probabilityOf(o.stage), 0))

/**
 * En qué orden van en su etapa: lo que ya urge, primero. Contactados por su
 * siguiente paso (sin fecha, al final); las cotizaciones sin seguimiento y luego
 * las que llevan más sin contacto; ganadas y perdidas, las más recientes.
 */
export function sortStage(list: readonly Opportunity[]): Opportunity[] {
  const rank = (o: Opportunity) => (o.stage === 'cotizacion' && !noFollowup(o) ? 1 : 0)
  return [...list].sort((a, b) =>
    STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage)
    || (isClosed(a.stage) ? (b.closed_on ?? '').localeCompare(a.closed_on ?? '')
      : a.stage === 'contactado' ? (a.next_action_at ?? '9999').localeCompare(b.next_action_at ?? '9999')
      : rank(a) - rank(b) || (b.days_idle ?? 99999) - (a.days_idle ?? 99999))
    || a.name.localeCompare(b.name, 'es'))
}
