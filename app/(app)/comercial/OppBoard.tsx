'use client'

/* El tablero de Oportunidades: una columna por etapa y una tarjeta por cliente
   (en Ganadas, por venta). En el celular se ve una etapa a la vez. */

import { useState, type ReactNode } from 'react'
import { CalendarClock, Check, Clock, PartyPopper, TriangleAlert, X } from 'lucide-react'
import { initials } from '@/components/CrmUI'
import { Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { fmtDayShort } from '@/lib/agenda'
import type { ResultChoice } from '@/lib/commercial'
import { nextStepWhen } from '@/lib/contactList'
import {
  STAGE_INFO, amountOf, isClosed, isStale, noFollowup, opportunityDetail, periodName,
  type OppPeriod, type Opportunity, type Stage,
} from '@/lib/opportunities'
import { bizName, money } from './ui'
import o from './oportunidades.module.css'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')
/** Tarjetas que se dibujan de una vez en cada columna. */
const PAGE = 30

export type OpenOpportunity = (x: Opportunity, result?: ResultChoice) => void
/** La ficha del cliente (vive en Contactos y su «‹» regresa aquí). */
export const fichaHref = (id: string) => `/contactos?id=${encodeURIComponent(id)}&from=oportunidades`

/** El nombre es un enlace de verdad: con Ctrl o clic de en medio se abre en otra pestaña. */
export function ClientLink({ x, onOpen, className }: { x: Opportunity; onOpen: OpenOpportunity; className?: string }) {
  if (!x.id) return <span className={className}>{bizName(x)}</span>
  return (
    <a href={fichaHref(x.id)} className={className}
      onClick={e => { e.stopPropagation(); if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); onOpen(x) }}>{bizName(x)}</a>
  )
}

export const idleText = (days: number | null) => (days === null ? 'Sin contacto' : days === 0 ? 'Contacto hoy' : `${days} ${days === 1 ? 'día' : 'días'} sin contacto`)

/** Al pie de la tarjeta: qué sigue, cuánto lleva sin contacto o cuándo se cerró. */
function footOf(x: Opportunity, today: string): { icon: ReactNode; text: string; tone?: 'late' | 'today' } {
  if (isClosed(x.stage)) return { icon: x.stage === 'ganada' ? <PartyPopper /> : <X />, text: x.closed_on ? fmtDayShort(x.closed_on, today) : '' }
  if (x.stage === 'cotizacion') {
    const stale = isStale(x)
    if (noFollowup(x)) return { icon: <TriangleAlert />, text: x.days_idle ? `Sin seguimiento, ${x.days_idle} ${x.days_idle === 1 ? 'día' : 'días'}` : 'Sin seguimiento', tone: stale ? 'late' : 'today' }
    return { icon: stale ? <TriangleAlert /> : <Clock />, text: idleText(x.days_idle), tone: stale ? 'late' : undefined }
  }
  if (!x.next_action_at) return { icon: <CalendarClock />, text: 'Sin programar' }
  const when = nextStepWhen(x.next_action_at, today)
  if (when.tone === 'late') return { icon: <CalendarClock />, text: when.label, tone: 'late' }
  return { icon: <CalendarClock />, text: `${x.next_action || 'Dar seguimiento'}, ${when.label.toLowerCase()}`, tone: when.tone === 'today' ? 'today' : undefined }
}

function OppCard({ x, today, owner, actions, onOpen }: { x: Opportunity; today: string; owner: boolean; actions: boolean; onOpen: OpenOpportunity }) {
  const detail = opportunityDetail(x)
  const foot = footOf(x, today)
  return (
    <li className={cx(o.card, x.id && o.tap)}>
      <h3 className={o.name}><ClientLink x={x} onOpen={onOpen} /></h3>
      {x.stage !== 'contactado' && <b className={o.amount}>{x.amount ? money(x.amount) : <small>Sin monto</small>}</b>}
      {detail && <p className={o.detail} title={detail}>{detail}</p>}
      <div className={cx(o.foot, foot.tone && o[foot.tone])}>
        {foot.icon}<span title={foot.text}>{foot.text}</span>
        {owner && x.owner_name && <span className={o.ava} title={x.owner_name}><span aria-hidden="true">{initials(x.owner_name)}</span><span className="sr-only">{x.owner_name}</span></span>}
      </div>
      {/* Con el mouse encima (o con el teclado): cómo terminó, sin pasar por la ficha a buscarlo */}
      {actions && x.stage === 'cotizacion' && (
        <div className={o.acts}>
          <button type="button" className={o.win} onClick={() => onOpen(x, 'venta')}><Check aria-hidden="true" />Ganada</button>
          <button type="button" className={o.lose} onClick={() => onOpen(x, 'cotizacion_perdida')}><X aria-hidden="true" />Perdida</button>
        </div>
      )}
    </li>
  )
}

/** Cuándo, para «Sin ventas este mes». */
const WHEN: Record<OppPeriod, string> = { month: 'este mes', last_month: 'el mes pasado', year: 'este año' }
export const emptyText = (stage: Stage, period: OppPeriod, filtered: boolean): string =>
  filtered ? 'Nada con estos filtros.'
  : stage === 'contactado' ? 'Los clientes que contactes y todavía no cotices salen aquí.'
  : stage === 'cotizacion' ? 'No hay cotizaciones abiertas. Al enviar una, sale aquí para darle seguimiento.'
  : stage === 'ganada' ? `Sin ventas ${WHEN[period]}.` : `Ninguna perdida ${WHEN[period]}.`

export type StageListProps = {
  stage: Stage
  list: readonly Opportunity[]
  today: string
  period: OppPeriod
  /** Se ve quién lleva a cada cliente. */
  owner: boolean
  actions: boolean
  filtered: boolean
  /** Llegan las de otro periodo. */
  pending: boolean
  onOpen: OpenOpportunity
}

/** Las tarjetas de una etapa, de treinta en treinta. */
function useCards({ stage, list, today, period, owner, actions, filtered, pending, onOpen }: StageListProps) {
  const [shown, setShown] = useState(PAGE)
  const rest = Math.max(0, list.length - shown)
  return {
    cards: pending ? <CardsSkeleton stage={stage} rows={3} />
      : list.length === 0 ? <p className={o.empty}>{emptyText(stage, period, filtered)}</p>
      : <ul className={o.cards}>{list.slice(0, shown).map(x => <OppCard key={x.key} x={x} today={today} owner={owner} actions={actions} onOpen={onOpen} />)}</ul>,
    more: !pending && rest > 0 && <button type="button" className={o.more} onClick={() => setShown(n => n + PAGE)}>Ver {Math.min(PAGE, rest)} más</button>,
  }
}

/** Una columna del tablero: la etapa con cuántas hay, sus tarjetas y lo que suman. */
export function StageColumn(props: StageListProps) {
  const { stage, list, period, today, pending } = props
  const info = STAGE_INFO[stage]
  const { cards, more } = useCards(props)
  return (
    <section className={o.col} aria-label={info.title}>
      <header className={o.colHead}>
        <h2 className={o.chip} style={{ background: info.bg, color: info.color }}>{info.title}</h2>
        <span>{pending ? <SkText w={18} inline /> : list.length.toLocaleString('es-MX')}</span>
      </header>
      <div className={o.scroll}>{cards}</div>
      <footer className={o.colFoot}>
        <span>{stage === 'contactado' ? 'Sin cotizar' : stage === 'cotizacion' ? 'Total' : periodName(period, today)}</span>
        {more}
        {stage !== 'contactado' && <b>{pending ? <SkText w={64} inline /> : money(amountOf(list))}</b>}
      </footer>
    </section>
  )
}

/** En el celular: la etapa elegida, a lo ancho. */
export function StageCards(props: StageListProps) {
  const { cards, more } = useCards(props)
  return <>{cards}{more && <div className={o.phoneMore}>{more}</div>}</>
}

/** Tarjetas mientras cargan. */
export function CardsSkeleton({ stage, rows }: { stage: Stage; rows: number }) {
  return (
    <ul className={o.cards} aria-hidden="true">
      {skRows(rows, i => (
        <li key={i} className={o.card}>
          <span className={o.name}><SkText w={skWidth(i, 0.9)} /></span>
          {stage !== 'contactado' && <b className={o.amount}><SkText w={74} /></b>}
          <span className={o.detail}><SkText w={skWidth(i + 3, 0.7)} /></span>
          <div className={o.foot}><SkText w={skWidth(i + 1, 0.6)} /><span className={o.ava} style={{ background: 'none' }}><Sk w={24} h={24} r={12} /></span></div>
        </li>
      ))}
    </ul>
  )
}
