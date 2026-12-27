'use client'

import type { ReactNode } from 'react'
import { ArrowUpDown, Search, X } from 'lucide-react'
import { Select, type SelectOption } from '@/components/Select'
import { Sk } from '@/components/Skeleton'
import s from './list.module.css'

const count = (n: number) => n.toLocaleString('es-MX')

/** Las vistas de una lista, con su total. `count` sin definir: todavía no se sabe. */
export function ViewTabs<K extends string>({ views, value, onChange }: {
  views: readonly { key: K; label: string; count?: number | null }[]
  value: K
  onChange: (key: K) => void
}) {
  return (
    <div className={`status-tabs ${s.tabs}`} role="group" aria-label="Vistas">
      {views.map(v => (
        <button key={v.key} type="button" className={`status-tab ${value === v.key ? 'active' : ''}`} aria-pressed={value === v.key} onClick={() => onChange(v.key)}>
          {v.label}
          {v.count === undefined ? <Sk w={24} h={18} r={4} /> : v.count !== null && <span className="status-tab-count">{count(v.count)}</span>}
        </button>
      ))}
    </div>
  )
}

/** Las mismas vistas mientras carga la pantalla. */
export function ViewTabsSkeleton({ labels }: { labels: readonly string[] }) {
  return (
    <div className={`status-tabs ${s.tabs}`} aria-hidden="true">
      {labels.map((l, i) => <span key={l} className={`status-tab ${i ? '' : 'active'}`}>{l}<Sk w={24} h={18} r={4} /></span>)}
    </div>
  )
}

/** El buscador de la barra. Escape o la ✕ lo limpian. */
export function ListSearch({ value, onChange, placeholder, label = placeholder }: { value: string; onChange: (v: string) => void; placeholder: string; label?: string }) {
  return (
    <label className={`list-search ${s.search}`}>
      <Search size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} aria-hidden="true" />
      <input placeholder={placeholder} aria-label={label} value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') onChange('') }} />
      {value && <button type="button" onClick={() => onChange('')} aria-label="Limpiar búsqueda"><X size={15} /></button>}
    </label>
  )
}

/** Un filtro de una sola opción: la primera (valor vacío) es «todo» y no se marca. */
export function PickFilter({ value, options, onChange, label }: { value: string; options: SelectOption[]; onChange: (v: string) => void; label: string }) {
  return <Select className={`${s.pick} ${value ? s.pickOn : ''}`} value={value} options={options} onChange={onChange} aria-label={label} title={label} />
}

/** En qué orden va la lista, al final de la barra. */
export function OrderPicker({ value, options, onChange }: { value: string; options: readonly SelectOption[]; onChange: (v: string) => void }) {
  return (
    <div className={s.order}>
      <ArrowUpDown aria-hidden="true" />
      <Select className={s.orderSel} value={value} options={[...options]} onChange={onChange} aria-label="Ordenar" title="Ordenar" />
    </div>
  )
}

/** Lo de la barra mientras carga: el buscador ya se ve y los filtros van en gris. */
export function BarSkeleton({ placeholder, filters }: { placeholder: string; filters: readonly number[] }) {
  return (
    <div className={s.bar} aria-hidden="true">
      <label className={`list-search ${s.search}`}>
        <Search size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} />
        <input placeholder={placeholder} disabled aria-label={placeholder} />
      </label>
      <div className={s.filters}>{filters.map((w, i) => <Sk key={i} w={w} h={32} r={6} />)}</div>
    </div>
  )
}

/** Hay más, pero la lista ya no crece (lib/usePagedList). */
export const LIST_FULL = 'Elige un filtro o busca para ver otros'

/** «Mostrando 50 de 326 · Ver más» y, a la derecha, lo que se hace con toda la lista. */
export function ListFoot({ shown, total, more, full, busy, failed, onMore, note, children }: {
  shown: number; total: number
  more?: boolean; full?: boolean; busy?: boolean; failed?: boolean; onMore?: () => void
  note?: ReactNode; children?: ReactNode
}) {
  return (
    <div className={s.foot}>
      <span aria-live="polite">
        Mostrando {count(shown)} de {count(total)}
        {more && <button type="button" className={s.more} onClick={onMore} disabled={busy}>{busy ? 'Cargando…' : failed ? 'Reintentar' : 'Ver más'}</button>}
        {(full || note) && <span className={s.footNote}> · {full ? LIST_FULL : note}</span>}
      </span>
      {children && <div className={s.tools}>{children}</div>}
    </div>
  )
}

export type Tone = 'muted' | 'info' | 'ok' | 'danger' | 'warn'

/** En qué quedó: Aceptada, En revisión, Enviada… */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`${s.badge} ${s[`tone-${tone}`]}`}><i aria-hidden="true" />{children}</span>
}

/** Sin nada que mostrar: para qué sirve la sección (primera vez) o cómo volver a ver algo. */
export function ListEmpty({ icon, title, children, actions }: { icon?: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={s.empty}>
      {icon && <div className={s.mark} aria-hidden="true">{icon}</div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {actions && <div className={s.emptyActions}>{actions}</div>}
    </div>
  )
}
