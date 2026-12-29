'use client'

/* Actividades de un cliente: lo registrado (llamadas, WhatsApp, correos y visitas) y
   los cambios a su seguimiento, por mes y lo más nuevo arriba. */

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Banknote, CalendarClock, FileText, FileX, Mail, MapPin, MessageCircle, Phone, PhoneMissed, PhoneOff, Plus, RotateCcw, Search, StickyNote, ThumbsDown, X, type LucideIcon,
} from 'lucide-react'
import { KIND_LABELS, resultLabel, type ActivityKind } from '@/lib/commercial'
import type { CommercialEvent } from '@/lib/commercialChanges'
import { fmtDayShort } from '@/lib/agenda'
import { MESES_LARGOS } from '@/lib/datetime'
import { plainText } from '@/components/CrmUI'
import { SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { activityLabel, type Activity, type ClientWork } from '../comercial/clientWork'
import { localDay, money } from '../comercial/ui'
import s from './ContactPage.module.css'

export type Line = { at: string; act?: Activity; ev?: CommercialEvent }

/** Actividades y cambios juntos (undefined: todavía no llegan). */
export function timelineOf(history: Activity[] | null, events: CommercialEvent[]): Line[] | undefined {
  if (!history) return undefined
  return [...history.map(act => ({ at: act.created_at, act })), ...events.map(ev => ({ at: ev.created_at, ev }))]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

/** Un solo color por lo que pasó; si solo fue un contacto, el de su tipo. */
const RESULT_LOOK: Record<string, [LucideIcon, string]> = {
  no_contesta: [PhoneMissed, 'x'], cotizacion: [FileText, 'q'], venta: [Banknote, 'k'], cotizacion_perdida: [FileX, 'x'], no_interesado: [ThumbsDown, 'x'],
  numero_equivocado: [PhoneOff, 'd'], correo_incorrecto: [Mail, 'd'],
}
const KIND_LOOK: Record<ActivityKind, [LucideIcon, string]> = {
  llamada: [Phone, 'c'], whatsapp: [MessageCircle, 'w'], visita: [MapPin, 'n'], correo: [Mail, 'n'], nota: [StickyNote, 'x'],
}
/** Cómo se llama lo que pasó: «Cotización enviada», «Venta» o «Llamada · Contactado». */
const titleOf = (a: Activity) => (a.result === 'cotizacion' || a.result === 'venta' || a.result === 'cotizacion_perdida' ? resultLabel(a.result) : activityLabel(a))

const two = (n: number) => String(n).padStart(2, '0')
function whenOf(iso: string): string {
  const d = new Date(iso)
  return `${fmtDayShort(localDay(iso), localDay(new Date().toISOString()))}, ${d.getHours()}:${two(d.getMinutes())}`
}

export function TimelineSkeleton() {
  return <>{skRows(3, i => (
    <div key={i} className={s.item} aria-hidden="true"><SkCircle size={32} /><div><b><SkText w={skWidth(i, 0.6)} /></b><p><SkText w={skWidth(i + 3, 0.9)} /></p></div></div>
  ))}</>
}

export function TimelineItems({ lines, w, readonly }: { lines: Line[] | undefined; w: ClientWork; readonly: boolean }) {
  if (!lines) return <TimelineSkeleton />
  if (!lines.length) return <p className={s.none}>Todavía no hay actividades con este cliente.</p>
  return (
    <>
      {lines.map(({ act: a, ev, at }) => {
        const [Icon, tone] = !a ? [ev?.kind === 'reabierta' ? RotateCcw : CalendarClock, 'x'] as const : RESULT_LOOK[a.result ?? ''] ?? KIND_LOOK[a.kind] ?? KIND_LOOK.nota
        const quoteId = a && w.quoteOf.get(a.id)
        const amount = a ? a.sale_amount ?? a.quote_amount : null
        const title = a ? <>{titleOf(a)}{amount ? ` · ${money(amount)}` : ''}</> : null
        const who = a?.user_name ?? ev?.user_name
        return (
          <article key={a?.id ?? ev!.id} className={s.item}>
            <span className={`${s.dot} ${s[tone]}`}><Icon size={16} aria-hidden="true" /></span>
            <div>
              <div className={s.itemTop}>
                {ev ? <span>{ev.detail}</span> : quoteId ? <Link href={`/cotizaciones/${quoteId}`}><b>{title}</b></Link> : <b>{title}</b>}
                <time dateTime={at}>{whenOf(at)}</time>
              </div>
              {a?.note && <p>{a.note}</p>}
              {who && <small>{who}</small>}
              {a && w.isAdmin && !readonly && (amount || a.id === w.latestId) && (
                <span className={s.fixes}>
                  {!!amount && (w.amountFolio(a)
                    ? <Link href={`/cotizaciones/${quoteId}`}>Cambiar el monto en la cotización</Link>
                    : <button type="button" onClick={() => w.fix(a)}>Corregir monto</button>)}
                  {a.id === w.latestId && <button type="button" onClick={() => w.remove(a)}>Borrar</button>}
                </span>
              )}
            </div>
          </article>
        )
      })}
    </>
  )
}

const FILTERS: [ActivityKind | 'todas', string][] = [
  ['todas', 'Todas'], ['llamada', 'Llamadas'], ['whatsapp', 'WhatsApp'], ['correo', 'Correos'], ['visita', 'Visitas'], ['nota', 'Notas'],
]

export function Timeline({ lines, w, readonly, onRegister }: { lines: Line[] | undefined; w: ClientWork; readonly: boolean; onRegister: () => void }) {
  const [kind, setKind] = useState<ActivityKind | 'todas'>('todas')
  const [query, setQuery] = useState('')
  const count = (k: ActivityKind | 'todas') => w.history?.filter(a => k === 'todas' || a.kind === k).length ?? 0
  const months = useMemo(() => {
    const words = plainText(query.trim())
    const shown = (lines ?? []).filter(({ act: a, ev }) => {
      if (kind !== 'todas' && a?.kind !== kind) return false
      if (!words) return true
      const text = a ? [KIND_LABELS[a.kind], titleOf(a), a.note, a.user_name, a.sale_amount ?? a.quote_amount].join(' ') : `${ev!.detail} ${ev!.user_name ?? ''}`
      return plainText(text).includes(words)
    })
    const out: { key: string; label: string; lines: Line[] }[] = []
    for (const line of shown) {
      const key = localDay(line.at).slice(0, 7)
      if (out.at(-1)?.key !== key) {
        const month = MESES_LARGOS[Number(key.slice(5)) - 1]
        out.push({ key, label: `${month[0].toUpperCase()}${month.slice(1)} ${key.slice(0, 4)}`, lines: [] })
      }
      out.at(-1)!.lines.push(line)
    }
    return out
  }, [lines, kind, query])

  return (
    <div className={s.timeline}>
      <section className={s.card} aria-label="Filtrar actividades">
        <div className={`status-tabs ${s.kinds}`} role="group" aria-label="Tipo de actividad">
          {/* Notas ya no se registran: solo sale si este cliente tiene alguna */}
          {FILTERS.filter(([k]) => k !== 'nota' || count('nota') > 0).map(([k, label]) => (
            <button key={k} type="button" className={`status-tab ${kind === k ? 'active' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {label}{k === 'todas' && !!w.history && <span className="status-tab-count">{count(k)}</span>}
            </button>
          ))}
        </div>
        <div className={s.findRow}>
          <label className={`list-search ${s.find}`}>
            <Search size={16} aria-hidden="true" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar en actividades" aria-label="Buscar en actividades" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda"><X size={15} /></button>}
          </label>
          {!readonly && <button type="button" className={`btn btn-primary ${s.deskOnly}`} onClick={onRegister}><Plus size={15} strokeWidth={2.4} aria-hidden="true" />Registrar</button>}
        </div>
      </section>
      {!lines || !lines.length ? <section className={s.card}><TimelineItems lines={lines} w={w} readonly={readonly} /></section>
        : !months.length ? <section className={s.card}><p className={s.none}>Ninguna actividad coincide.</p></section>
        : months.map(m => (
          <div key={m.key} className={s.month}>
            <h3>{m.label}</h3>
            <section className={s.card}><TimelineItems lines={m.lines} w={w} readonly={readonly} /></section>
          </div>
        ))}
    </div>
  )
}
