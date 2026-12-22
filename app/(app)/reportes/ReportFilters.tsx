'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MapPin, SlidersHorizontal, Tag, Trash2, TrendingUp, User, X } from 'lucide-react'
import { Select } from '@/components/Select'
import {
  BUCKET_LABELS, COMPARE_LABELS, DEFAULT_FILTERS, GROUP_LABELS, PRESETS, PRESET_LABELS, activeFilterCount, rangeSpan,
  type Bucket, type GroupBy, type Preset, type ReportFilters, type ReportRange,
} from '@/lib/reports'
import s from './reportes.module.css'

export type FilterOptions = { sellers: { id: string; name: string }[]; zones: string[]; segments: string[] }

type Props = {
  filters: ReportFilters
  onChange: (next: ReportFilters) => void
  options?: FilterOptions
  /** Sin periodo ni comparar (Equipo hoy siempre es hoy). */
  noPeriod?: boolean
  /** El vendedor no elige vendedor: siempre ve lo suyo. */
  noSellers?: boolean
  /** El periodo que resolvió el servidor, para decir sus fechas. */
  range?: Pick<ReportRange, 'from' | 'end'> & { today: string }
  /** En el celular: el panel sale desde abajo. */
  compact?: boolean
  /** «Agrupado por» (Desempeño): lo que se puede elegir y lo que se ve. */
  groups?: { options: GroupBy[]; current: GroupBy }
  /** Columnas por día, semana o mes: lo que cabe en el periodo y lo que se ve. */
  buckets?: { options: Bucket[]; current: Bucket }
  /** Lo que se ve al principio de la barra (Equipo hoy: el día). */
  lead?: ReactNode
  /** Los botones del reporte, al final: Exportar, Editar metas. */
  tools?: ReactNode
}

const ALL_ZONES = 'Todas las zonas'
const ALL_SEGMENTS = 'Todos los segmentos'

/** Filtros puestos en el panel (los de «Filtrar»), contando «sin comparar». */
const panelCount = (f: ReportFilters, p: Pick<Props, 'noSellers' | 'noPeriod'>) =>
  activeFilterCount({ ...f, sellers: p.noSellers ? [] : f.sellers }) + (!p.noPeriod && !f.compare ? 1 : 0)

/**
 * Barra de filtros de Reportes, como la de Pulpos: a la vista solo lo que más
 * se cambia (por día, semana o mes · el periodo · agrupado por) y «Filtrar»,
 * que abre el panel con lo demás (vendedor, zona, segmento y comparar), junto a
 * los botones del reporte. Debajo,
 * lo que está puesto, para quitarlo con un toque.
 */
export function ReportFilters(props: Props) {
  const { filters: f, onChange, noPeriod, groups, buckets, options } = props
  const [panel, setPanel] = useState(false)
  const n = panelCount(f, props)
  const sellers = options?.sellers ?? []
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(!props.noSellers ? f.sellers.map(id => ({
      key: `v-${id}`, label: `Vendedor: ${sellers.find(x => x.id === id)?.name ?? '…'}`,
      clear: () => onChange({ ...f, sellers: f.sellers.filter(x => x !== id) }),
    })) : []),
    ...(f.zone ? [{ key: 'z', label: `Zona: ${f.zone}`, clear: () => onChange({ ...f, zone: '' }) }] : []),
    ...(f.segment ? [{ key: 's', label: `Segmento: ${f.segment}`, clear: () => onChange({ ...f, segment: '' }) }] : []),
    ...(!noPeriod && !f.compare ? [{ key: 'c', label: 'Sin comparar', clear: () => onChange({ ...f, compare: true }) }] : []),
  ]

  return (
    <div className={s.filterArea}>
      <div className={s.toolbar}>
        {props.lead}
        {buckets && buckets.options.length > 1 && (
          <Select value={buckets.current} onChange={v => onChange({ ...f, bucket: v as Bucket })} aria-label="Columnas" className={`${s.sel} ${s.press}`}
            options={buckets.options.map(b => ({ value: b, label: BUCKET_LABELS[b] }))} />
        )}
        {!noPeriod && <PeriodPicker {...props} />}
        {groups && groups.options.length > 1 && (
          <Select value={groups.current} onChange={v => onChange({ ...f, group: v as GroupBy })} aria-label="Agrupado por" className={`${s.sel} ${s.press}`}
            options={groups.options.map(g => ({ value: g, label: `Agrupado por ${GROUP_LABELS[g].toLowerCase()}` }))} />
        )}
        <span className={s.spacer} />
        <button type="button" className={`${s.fb} ${n ? s.fbSet : ''} ${s.press}`} onClick={() => setPanel(true)} aria-haspopup="dialog">
          <SlidersHorizontal aria-hidden="true" />Filtrar{n > 0 && <span className={s.count}>{n}</span>}
        </button>
        {props.tools}
      </div>
      {chips.length > 0 && (
        <div className={s.chips} aria-label="Filtros puestos">
          {chips.map(c => (
            <button key={c.key} type="button" className={`${s.chipOn} ${s.press}`} onClick={c.clear} aria-label={`Quitar ${c.label}`}>
              {c.label}<X aria-hidden="true" />
            </button>
          ))}
          {chips.length > 1 && (
            <button type="button" className={`${s.linkBtn} ${s.press}`}
              onClick={() => onChange({ ...f, sellers: [], zone: '', segment: '', compare: DEFAULT_FILTERS.compare })}>Quitar todos</button>
          )}
        </div>
      )}
      {panel && <FilterPanel {...props} onClose={() => setPanel(false)} />}
    </div>
  )
}

function PeriodPicker({ filters: f, onChange, range }: Props) {
  const today = range?.today ?? ''
  const [from, setFrom] = useState(f.from)
  const [to, setTo] = useState(f.to)
  useEffect(() => { setFrom(f.from); setTo(f.to) }, [f.from, f.to])
  const pick = (p: string) => {
    const period = p as Preset
    if (period === 'custom') {
      // Arranca con lo que se está viendo, para solo mover un extremo
      onChange({ ...f, period, from: f.from || range?.from || today, to: f.to || range?.end || today })
    } else onChange({ ...f, period, from: '', to: '' })
  }
  const apply = (a: string, b: string) => { if (a && b && a <= b) onChange({ ...f, period: 'custom', from: a, to: b }) }
  return (
    <>
      <Select value={f.period} onChange={pick} aria-label="Periodo" className={`${s.sel} ${s.press}`}
        options={PRESETS.map(p => ({ value: p, label: PRESET_LABELS[p] }))} />
      {f.period === 'custom' ? (
        <span className={s.dates}>
          <input type="date" aria-label="Desde" value={from} max={to || today} onChange={e => { setFrom(e.target.value); apply(e.target.value, to) }} />
          <span>al</span>
          <input type="date" aria-label="Hasta" value={to} min={from} max={today} onChange={e => { setTo(e.target.value); apply(from, e.target.value) }} />
        </span>
      ) : range && (
        <span className={s.span}>{rangeSpan(range, range.today)}</span>
      )}
    </>
  )
}

/**
 * Panel «Filtros»: en la computadora sale por la derecha y en el celular desde
 * abajo. Se aplica al tocar «Ver resultados».
 */
function FilterPanel(props: Props & { onClose: () => void }) {
  const { filters, onChange, onClose, options, noSellers, noPeriod, compact } = props
  const [draft, setDraft] = useState(filters)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', key) }
  }, [onClose])
  const sellers = options?.sellers ?? []
  const zones = options?.zones ?? []
  const segments = options?.segments ?? []
  // Lo elegido se queda en la lista aunque ya no esté en el catálogo
  const zoneList = draft.zone && !zones.includes(draft.zone) ? [draft.zone, ...zones] : zones
  const segList = draft.segment && !segments.includes(draft.segment) ? [draft.segment, ...segments] : segments
  const toggle = (id: string) => setDraft(d => ({ ...d, sellers: d.sellers.includes(id) ? d.sellers.filter(x => x !== id) : [...d.sellers, id] }))
  const n = panelCount(draft, props)

  return (
    <div className={`${s.layer} ${compact ? '' : s.layerSide}`}>
      <div className={s.scrim} onClick={onClose} aria-hidden="true" />
      <div className={compact ? s.sheet : s.drawer} role="dialog" aria-modal="true" aria-labelledby="report-filters-title">
        {compact && <div className={s.grab} aria-hidden="true" />}
        <div className={s.sheetHead}>
          <h2 id="report-filters-title">Filtros</h2>
          <button ref={closeRef} type="button" className={s.close} onClick={onClose} aria-label="Cerrar"><X aria-hidden="true" /></button>
        </div>
        <div className={s.sheetBody}>
          {!noSellers && sellers.length > 1 && (
            <section className={s.fgroup}>
              <h3><User aria-hidden="true" />Vendedor{draft.sellers.length ? ` · ${draft.sellers.length} ${draft.sellers.length === 1 ? 'elegido' : 'elegidos'}` : ''}</h3>
              <div className={s.checks}>
                {sellers.map(x => (
                  <label key={x.id} className={s.check}>
                    <input type="checkbox" checked={draft.sellers.includes(x.id)} onChange={() => toggle(x.id)} />{x.name}
                  </label>
                ))}
              </div>
            </section>
          )}
          {(zoneList.length > 0 || segList.length > 0) && (
            <section className={s.fgroup}>
              {zoneList.length > 0 && (
                <div className={s.frow}>
                  <span><MapPin aria-hidden="true" />Zona</span>
                  <Select value={draft.zone} onChange={zone => setDraft(d => ({ ...d, zone }))} aria-label="Zona" className={`${s.sel} ${draft.zone ? s.selSet : ''}`}
                    options={[{ value: '', label: ALL_ZONES }, ...zoneList.map(z => ({ value: z, label: z }))]} />
                </div>
              )}
              {segList.length > 0 && (
                <div className={s.frow}>
                  <span><Tag aria-hidden="true" />Segmento</span>
                  <Select value={draft.segment} onChange={segment => setDraft(d => ({ ...d, segment }))} aria-label="Segmento" className={`${s.sel} ${draft.segment ? s.selSet : ''}`}
                    options={[{ value: '', label: ALL_SEGMENTS }, ...segList.map(z => ({ value: z, label: z }))]} />
                </div>
              )}
            </section>
          )}
          {!noPeriod && (
            <section className={s.fgroup}>
              <label className={s.check}>
                <input type="checkbox" checked={draft.compare} onChange={e => setDraft(d => ({ ...d, compare: e.target.checked }))} />
                <TrendingUp aria-hidden="true" className={s.checkIcon} />{COMPARE_LABELS[draft.period]}
              </label>
            </section>
          )}
        </div>
        <div className={s.sheetFoot}>
          <button type="button" className="btn btn-ghost" style={{ flex: '0 0 auto' }}
            onClick={() => setDraft(d => ({ ...d, sellers: [], zone: '', segment: '', compare: DEFAULT_FILTERS.compare }))}>
            <Trash2 style={{ width: 15, height: 15 }} aria-hidden="true" />Limpiar filtros ({n})
          </button>
          <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => { onChange(draft); onClose() }}>Ver resultados</button>
        </div>
      </div>
    </div>
  )
}
