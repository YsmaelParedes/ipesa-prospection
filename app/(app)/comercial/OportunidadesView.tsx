'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CircleHelp, Columns3, Download, EllipsisVertical, List, Search, X } from 'lucide-react'
import { apiFetch, cachedQueryData } from '@/lib/apiClient'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'
import { useDataChanged } from '@/lib/crmEvents'
import type { ResultChoice } from '@/lib/commercial'
import { NO_OWNER } from '@/lib/contactList'
import { downloadOpportunitiesWorkbook } from '@/lib/exportData'
import {
  NO_FILTERS, STAGES, STAGE_INFO, amountOf, expectedOf, filterOpportunities, inView, oppViews, periodName, periodOptions, viewStage, viewTotal,
  type OppFilters, type OppPeriod, type OppView, type OpportunitiesData, type Opportunity, type Stage,
} from '@/lib/opportunities'
import { FilterDropdown } from '@/components/CrmUI'
import { LoadFailed } from '@/components/LoadFailed'
import { PageCount } from '@/components/PageCount'
import { Select } from '@/components/Select'
import { Sk, SkText } from '@/components/Skeleton'
import { PopMenu } from '@/components/mail/PopMenu'
import menu from '@/components/mail/menu.module.css'
import type { Opened } from './HoyView'
import { StageCards, StageColumn, emptyText } from './OppBoard'
import { OppTable } from './OppTable'
import { OportunidadesSkeleton, OppTableSkeleton } from './Skeletons'
import { money, useWide } from './ui'
import l from '../contactos/contactos.module.css'
import o from './oportunidades.module.css'

type Mode = 'tablero' | 'lista'
/** Tablero o lista: se recuerda en cada dispositivo. */
const MODE_KEY = 'crm:oportunidades:vista'
const savedMode = (): Mode => { try { return localStorage.getItem(MODE_KEY) === 'lista' ? 'lista' : 'tablero' } catch { return 'tablero' } }
/** Renglones que se dibujan de una vez en la lista. */
const PAGE = 50

/** Lo elegido, para encontrarlo igual al regresar de la ficha de un cliente. */
const kept: { view: OppView; stage: Stage; period: OppPeriod; filters: OppFilters } = { view: 'todas', stage: 'cotizacion', period: 'month', filters: NO_FILTERS }
const urlFor = (period: OppPeriod) => `/api/data/commercial/opportunities${period === 'month' ? '' : `?period=${period}`}`
const cached = (period: OppPeriod) => cachedQueryData<OpportunitiesData>(urlFor(period)) ?? null
const count = (n: number) => n.toLocaleString('es-MX')
const distinct = (list: readonly Opportunity[], of: (x: Opportunity) => string | null) =>
  [...new Set(list.map(of).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'es'))

/**
 * Oportunidades: los clientes por etapa (contactados, con cotización abierta,
 * ganados y perdidos), en un tablero o en una lista con los mismos filtros. Un
 * clic abre la ficha; «Ganada» y «Perdida» la abren con el registro listo.
 * En el celular se ve una etapa a la vez. `menuSlot`: dónde va el menú ⋮.
 */
export function OportunidadesView({ uid, readonly, menuSlot, onOpen, onGuide }: {
  uid: string; readonly: boolean; menuSlot: HTMLElement | null
  onOpen: (o: Opened) => void; onGuide: () => void
}) {
  const wide = useWide(961)
  const [mode, setMode] = useState<Mode>(savedMode)
  const [view, setView] = useState<OppView>(kept.view)
  const [stage, setStage] = useState<Stage>(kept.stage)
  const [period, setPeriod] = useState<OppPeriod>(kept.period)
  const [filters, setFilters] = useState<OppFilters>(kept.filters)
  useEffect(() => { Object.assign(kept, { view, stage, period, filters }) }, [view, stage, period, filters])
  const set = (part: Partial<OppFilters>) => setFilters(f => ({ ...f, ...part }))

  const [data, setData] = useState<OpportunitiesData | null>(() => cached(period) ?? cached('month'))
  const [error, setError] = useState('')
  const wanted = useRef(period)
  useEffect(() => { wanted.current = period }, [period])
  const load = useCallback(async () => {
    try {
      const r = await apiFetch(urlFor(period))
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error)
      if (wanted.current !== period) return
      setData(d); setError('')
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError(e instanceof Error && e.message ? e.message : 'No se pudieron cargar las oportunidades')
    }
  }, [period])
  useQueryEffect(() => { load() }, [load])
  useDataChanged(['contact', 'commercial'], load)
  useDataReady(!data, 'oportunidades')
  const pickPeriod = (p: OppPeriod) => { setPeriod(p); setError(''); const hit = cached(p); if (hit) setData(hit) }

  const all = useMemo(() => data?.opportunities ?? [], [data])
  const views = data ? oppViews(data) : []
  // En el celular las etapas son las pestañas: de las vistas solo quedan todas o las mías
  const now: OppView = views.some(v => v.key === view) && (wide || view === 'mias') ? view : 'todas'
  const only = viewStage(now)
  // Al cambiar de periodo, lo ganado y lo perdido todavía es del anterior
  const pending = !!data && data.period !== period
  const waiting = (s: Stage | null) => pending && (s === 'ganada' || s === 'perdida')

  const scope = useMemo(() => inView(all, now, uid), [all, now, uid])
  const list = useMemo(() => filterOpportunities(scope, { ...filters, owner: data?.team && now !== 'mias' ? filters.owner : [] }), [scope, filters, data, now])
  const byStage = useMemo(() => Object.fromEntries(STAGES.map(s => [s, list.filter(x => x.stage === s)])) as Record<Stage, Opportunity[]>, [list])
  const filtered = !!(filters.zone.length || filters.segment.length || filters.q.trim() || (data?.team && now !== 'mias' && filters.owner.length))

  const owners = useMemo(() => new Map(all.map(x => [x.owner_id ?? NO_OWNER, x.owner_id ? x.owner_name ?? 'Usuario' : 'Sin asignar'])), [all])
  const ownerLabel = (v: string) => (v === uid ? 'Yo' : owners.get(v) ?? 'Usuario')
  const ownerOptions = useMemo(() => [...owners.keys()].sort((a, b) =>
    Number(b === uid) - Number(a === uid) || Number(a === NO_OWNER) - Number(b === NO_OWNER) || owners.get(a)!.localeCompare(owners.get(b)!, 'es')), [owners, uid])
  const zones = useMemo(() => distinct(all, x => x.zone), [all])
  const segments = useMemo(() => distinct(all, x => x.segment), [all])

  // La lista general es lo que sigue abierto: primero las cotizaciones
  const rows = only ? list : [...byStage.cotizacion, ...byStage.contactado]
  const board = !wide || mode === 'tablero'
  const [shown, setShown] = useState(PAGE)

  const open = (x: Opportunity, result?: ResultChoice) => {
    if (x.id) onOpen({ id: x.id, result, amount: result === 'venta' && x.amount ? x.amount : undefined })
  }

  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState(false)
  // Baja justo lo que se está viendo
  const download = async () => {
    if (!data) return
    setExporting(true); setExportError(false)
    try { await downloadOpportunitiesWorkbook(!wide ? byStage[stage] : board ? list : rows, data.today) } catch { setExportError(true) } finally { setExporting(false) }
  }

  const moreMenu = menuSlot && createPortal(<MoreMenu onGuide={onGuide} onExport={data?.reports && list.length > 0 && !pending ? download : undefined} busy={exporting} />, menuSlot)
  if (!data) return <>{moreMenu}{error ? <LoadFailed message={error} onRetry={() => { setError(''); load() }} /> : <OportunidadesSkeleton mode={mode} />}</>

  // Junto al título: lo abierto de quien se está viendo, sin los filtros
  const opened = (now === 'mias' ? scope : all).filter(x => x.stage === 'cotizacion')
  const abiertas = `${count(opened.length)} ${opened.length === 1 ? 'abierta' : 'abiertas'}`
  const shared = { today: data.today, period, owner: data.team, actions: !readonly, filtered, onOpen: open }

  const pickers = (
    <>
      {data.team && now !== 'mias' && ownerOptions.length > 1 && (
        <FilterDropdown values={filters.owner} options={ownerOptions} onChange={owner => set({ owner })} searchable={ownerOptions.length > 8}
          label={wide ? 'Responsable' : 'Todo el equipo'} allLabel="Todo el equipo" optionLabel={ownerLabel} searchPlaceholder="Buscar persona…" />
      )}
      {(zones.length > 0 || filters.zone.length > 0) && (
        <FilterDropdown values={filters.zone} options={zones} onChange={zone => set({ zone })} label="Zona" allLabel="Todas las zonas" searchPlaceholder="Buscar zona…" />
      )}
      {(segments.length > 0 || filters.segment.length > 0) && (
        <FilterDropdown values={filters.segment} options={segments} onChange={segment => set({ segment })} label="Segmento" allLabel="Todos los segmentos" searchPlaceholder="Buscar segmento…" />
      )}
      {/* Solo cambia lo ganado y lo perdido: no sale donde no se ven */}
      {(wide ? (only ? only !== 'cotizacion' : board) : stage === 'ganada' || stage === 'perdida') && (
        <Select className={o.period} value={period} onChange={v => pickPeriod(v as OppPeriod)} options={periodOptions} aria-label="Ganadas y perdidas de" title="Ganadas y perdidas de" />
      )}
      {filtered && <button type="button" className={l.clear} onClick={() => setFilters(NO_FILTERS)}>Limpiar</button>}
    </>
  )
  const failed = (error || exportError) && <p className={o.failed} role="alert">{exportError ? 'No se pudo descargar. Inténtalo de nuevo.' : error}</p>

  if (!wide) {
    const total = byStage[stage]
    return (
      <>
        {moreMenu}
        <div className={`status-tabs ${o.stages}`} role="group" aria-label="Etapas">
          {STAGES.map(s => (
            <button key={s} type="button" className={`status-tab ${stage === s ? 'active' : ''}`} aria-pressed={stage === s} onClick={() => setStage(s)}>
              {STAGE_INFO[s].tab}{waiting(s) ? <Sk w={22} h={18} r={4} /> : <span className="status-tab-count">{count(byStage[s].length)}</span>}
            </button>
          ))}
        </div>
        <div className={o.sum}>
          <div>
            <b>{waiting(stage) ? <SkText w={86} /> : stage === 'contactado' ? count(total.length) : money(amountOf(total))}</b>
            <span>{stage === 'contactado' ? 'Sin cotizar' : stage === 'cotizacion' ? `${count(total.length)} ${total.length === 1 ? 'abierta' : 'abiertas'}` : periodName(period, data.today)}</span>
          </div>
          <div className={o.pickers}>{pickers}</div>
        </div>
        {failed}
        <StageCards key={stage} {...shared} stage={stage} list={total} pending={waiting(stage)} />
      </>
    )
  }

  return (
    <>
      {moreMenu}
      <PageCount>{abiertas}{opened.length > 0 && ` · ${money(amountOf(opened))}`}</PageCount>
      <section className={board ? `${l.card} ${o.fill} fill-page` : l.card} aria-label="Oportunidades">
        <div className={`status-tabs ${l.tabs}`} role="group" aria-label="Vistas">
          {views.map(v => (
            <button key={v.key} type="button" className={`status-tab ${now === v.key ? 'active' : ''}`} aria-pressed={now === v.key} onClick={() => { setView(v.key); setShown(PAGE) }}>
              {v.label}{waiting(viewStage(v.key)) ? <Sk w={22} h={18} r={4} /> : <span className="status-tab-count">{count(viewTotal(all, v.key, uid))}</span>}
            </button>
          ))}
        </div>
        <div className={`${l.bar} ${board ? o.noLine : ''}`}>
          <label className={`list-search ${l.search}`}>
            <Search size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} aria-hidden="true" />
            <input placeholder="Buscar oportunidad" aria-label="Buscar oportunidad: cliente, teléfono o folio" value={filters.q} onChange={e => set({ q: e.target.value })}
              onKeyDown={e => { if (e.key === 'Escape') set({ q: '' }) }} />
            {filters.q && <button type="button" onClick={() => set({ q: '' })} aria-label="Limpiar búsqueda"><X size={15} /></button>}
          </label>
          <div className={l.filters}>{pickers}</div>
          <div className={o.seg} role="group" aria-label="Cómo verlas">
            {([['tablero', 'Tablero', Columns3], ['lista', 'Lista', List]] as const).map(([key, label, Icon]) => (
              <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); try { localStorage.setItem(MODE_KEY, key) } catch {} }}><Icon aria-hidden="true" />{label}</button>
            ))}
          </div>
        </div>
        {failed && <div className={o.failedRow}>{failed}</div>}

        {board ? (
          <div className={`${o.board} ${only ? o.solo : ''}`}>
            {STAGES.filter(s => !only || s === only).map(s => <StageColumn key={`${now}-${s}`} {...shared} stage={s} list={byStage[s]} pending={waiting(s)} />)}
          </div>
        ) : waiting(only) ? (
          <OppTableSkeleton closed={only === 'ganada' || only === 'perdida' ? only : null} owner={data.team} rows={5} />
        ) : rows.length === 0 ? (
          <div className="empty-state">{filtered
            ? <>Ninguna oportunidad coincide. <button type="button" className="link-btn" onClick={() => setFilters(NO_FILTERS)}>Quitar filtros</button></>
            : now === 'sin_contacto' ? 'Ninguna cotización lleva más de 7 días sin contacto.' : emptyText(only ?? 'cotizacion', period, false)}</div>
        ) : (
          <OppTable list={rows.slice(0, shown)} today={data.today} closed={only === 'ganada' || only === 'perdida' ? only : null} owner={data.team} actions={!readonly} onOpen={open} />
        )}
        {!board && (
          <div className={l.foot}>
            {waiting(only) ? <SkText w={220} inline /> : <span>
              {footText(rows, only, periodName(period, data.today))}
              {rows.length > shown && <button type="button" className={l.more} onClick={() => setShown(n => n + PAGE)}>Ver más</button>}
            </span>}
            {data.reports && rows.length > 0 && !waiting(only) && (
              <div className={l.tools}><button type="button" className="btn btn-ghost" onClick={download} disabled={exporting}><Download size={14} aria-hidden="true" /> {exporting ? 'Preparando…' : 'Exportar'}</button></div>
            )}
          </div>
        )}
      </section>
    </>
  )
}

/** «22 oportunidades · Cotizado $142,300 · Esperado $106,725», o «3 ganadas · Diciembre $48,650». */
function footText(rows: readonly Opportunity[], only: Stage | null, period: string): string {
  const n = count(rows.length)
  if (only === 'ganada' || only === 'perdida') return [`${n} ${only}${rows.length === 1 ? '' : 's'}`, `${period} ${money(amountOf(rows))}`].join(' · ')
  const total = amountOf(rows)
  return [`${n} ${rows.length === 1 ? 'oportunidad' : 'oportunidades'}`, ...(total ? [`Cotizado ${money(total)}`, `Esperado ${money(expectedOf(rows))}`] : [])].join(' · ')
}

/** El menú ⋮ junto al título: bajar a Excel lo que se ve y repetir el recorrido. */
export function MoreMenu({ onExport, busy, onGuide }: { onExport?: () => void; busy: boolean; onGuide: () => void }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <PopMenu open={open} onClose={close} label="Más opciones" right width={214} button={
      <button type="button" className={o.kebab} aria-haspopup="menu" aria-expanded={open} aria-label="Más opciones" title="Más opciones" onClick={() => setOpen(v => !v)}><EllipsisVertical size={18} aria-hidden="true" /></button>
    }>
      {onExport && <button type="button" role="menuitem" className={menu.item} disabled={busy} onClick={() => { close(); onExport() }}><Download size={16} aria-hidden="true" />Descargar Excel</button>}
      <button type="button" role="menuitem" className={menu.item} onClick={() => { close(); onGuide() }}><CircleHelp size={16} aria-hidden="true" />¿Cómo funciona?</button>
    </PopMenu>
  )
}
