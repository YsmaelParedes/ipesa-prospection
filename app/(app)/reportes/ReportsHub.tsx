'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Download } from 'lucide-react'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { PageCount } from '@/components/PageCount'
import { PickFilter, ViewTabs } from '@/components/list/parts'
import { Sk, SkText } from '@/components/Skeleton'
import { templateTitle } from '@/lib/campaignWizard'
import { downloadPerformanceWorkbook } from '@/lib/exportData'
import {
  DEFAULT_FILTERS, PRESETS, PRESET_LABELS, REPORT_THEMES, filtersQuery, rangeSpan,
  type GroupBy, type Preset, type ReportFilters as Filters, type ReportTheme,
} from '@/lib/reports'
import { Delta, money, pct } from './charts'
import type { PerfData } from './types'
import l from '@/components/list/list.module.css'
import h from './hub.module.css'

/** Respuesta de /api/data/reports/overview. */
export type Overview = {
  from: string; end: string; today: string
  clients: {
    total: number; created: number; prevCreated: number
    bySegment: { name: string; value: number }[]
    lines: { whatsapp: number; fijo: number; unverified: number; noPhone: number }
  }
  whatsapp: null | {
    chats: number; prevChats: number; optOut: number
    campaigns: null | {
      count: number; sent: number; seen: number; replied: number
      latest: { id: string; template: string; label: string | null; startedAt: string; sent: number; seen: number; replied: number }[]
    }
  }
  products: { quotes: number; top: { name: string; times: number; amount: number }[] }
}

const fmt = (n: number) => n.toLocaleString('es-MX')
/** El periodo de la portada; «Elegir fechas» vive dentro de cada reporte. */
const PERIODS = PRESETS.filter(p => p !== 'custom').map(p => ({ value: p === DEFAULT_FILTERS.period ? '' : p, label: PRESET_LABELS[p] }))
/** En una tarjeta caben los primeros; los demás, en el detalle. */
const TOP = 4

/**
 * Portada de Reportes: un tema a la vez (pestañas) y cada reporte en su
 * tarjeta, con su número principal y «Ver detalle». El periodo vale para
 * todos los temas; vendedor, zona y segmento, solo para el Sistema Comercial.
 * El administrador ve a su equipo; el vendedor, solo lo suyo. Lo del Sistema
 * Comercial abre Desempeño, Equipo hoy o Mi avance; lo demás, su sección
 * (Campañas, Contactos, Cotizaciones…).
 */
export function ReportsHub({ theme, onTheme, filters, onFilters, isAdmin, teamOpen, whatsapp }: {
  theme: ReportTheme; onTheme: (t: ReportTheme) => void
  filters: Filters; onFilters: (f: Filters) => void
  isAdmin: boolean; teamOpen: boolean
  /** La tienda tiene WhatsApp: si no, no sale su pestaña. */
  whatsapp: boolean
}) {
  const themes = REPORT_THEMES.filter(t => t.key !== 'whatsapp' || whatsapp)
  const shown = themes.some(t => t.key === theme) ? theme : themes[0].key
  const own = shown === 'comercial'
  const period: Preset = filters.period === 'custom' ? DEFAULT_FILTERS.period : filters.period
  const base: Filters = { ...DEFAULT_FILTERS, compare: filters.compare, period, ...(own ? { sellers: isAdmin ? filters.sellers : [], zone: filters.zone, segment: filters.segment } : {}) }
  const query = filtersQuery(base)
  // Los números de WhatsApp, clientes y productos solo dependen del periodo
  const byPeriod = filtersQuery({ ...DEFAULT_FILTERS, compare: filters.compare, period })
  const { data: perf, error: perfError } = useCachedQuery<PerfData>(`/api/data/commercial/summary${query ? `?${query}` : ''}`)
  const { data: ov, error: ovError } = useCachedQuery<Overview>(own ? null : `/api/data/reports/overview${byPeriod ? `?${byPeriod}` : ''}`)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  // `ver` abre en Desempeño la lista de lo cotizado o lo vendido, no solo el reporte general
  const report = (tab: 'desempeno' | 'equipo' | 'avance', { group, ver }: { group?: GroupBy; ver?: 'cotizado' | 'vendido' } = {}) =>
    `/reportes?${new URLSearchParams([...new URLSearchParams(query), ...(own ? [] : [['tema', shown]]), ['tab', tab], ...(group ? [['group', group]] : []), ...(ver ? [['ver', ver]] : [])])}`
  const download = async () => {
    if (!perf) return
    setExporting(true); setExportError('')
    try { await downloadPerformanceWorkbook(perf, query) } catch { setExportError('No se pudo descargar el reporte. Inténtalo de nuevo.') } finally { setExporting(false) }
  }

  const exportBtn = own && (
    <button type="button" className="btn btn-ghost" disabled={!perf || exporting} onClick={download}><Download size={15} aria-hidden="true" /> {exporting ? 'Preparando…' : 'Exportar'}</button>
  )

  const span = perf ? rangeSpan({ from: perf.from, end: perf.end }, perf.today) : ov ? rangeSpan({ from: ov.from, end: ov.end }, ov.today) : perfError || ovError ? '' : null
  const opts = perf?.options
  const pick = (all: string, list: readonly string[], chosen: string) =>
    [{ value: '', label: all }, ...[...(chosen && !list.includes(chosen) ? [chosen] : []), ...list].map(v => ({ value: v, label: v }))]
  const many = base.sellers.length > 1
  const sellers = opts?.sellers ?? []
  const filtered = !!(base.sellers.length || base.zone || base.segment)
  const ratio = (n: number, of: number) => pct(n / Math.max(1, of))

  return (
    <>
      <PageCount>{span ?? <SkText w={96} inline />}</PageCount>
      <div className={l.head}>
        <h2>Reportes</h2>
        <span className={l.headCount}>{span ?? <SkText w={96} inline />}</span>
        <div className={l.headTools}>{exportBtn}</div>
      </div>

      <section className={l.card} aria-label="Reportes">
        <ViewTabs views={themes.map(t => ({ ...t, count: null }))} value={shown} onChange={onTheme} />
        <div className={`${l.bar} ${h.bar}`}>
          <div className={l.filters}>
            <PickFilter label="Periodo" value={period === DEFAULT_FILTERS.period ? '' : period} options={PERIODS}
              onChange={v => onFilters({ ...filters, period: (v || DEFAULT_FILTERS.period) as Preset, from: '', to: '' })} />
            {own && isAdmin && (sellers.length > 1 || base.sellers.length > 0) && (
              <PickFilter label="Vendedor" value={many ? 'varios' : base.sellers[0] ?? ''} onChange={v => { if (v !== 'varios') onFilters({ ...filters, sellers: v ? [v] : [] }) }}
                options={[{ value: '', label: 'Todo el equipo' }, ...(many ? [{ value: 'varios', label: `${base.sellers.length} vendedores` }] : []), ...sellers.map(x => ({ value: x.id, label: x.name }))]} />
            )}
            {own && (opts?.zones.length || base.zone) ? (
              <PickFilter label="Zona" value={base.zone} options={pick('Todas las zonas', opts?.zones ?? [], base.zone)} onChange={zone => onFilters({ ...filters, zone })} />
            ) : null}
            {own && (opts?.segments.length || base.segment) ? (
              <PickFilter label="Segmento" value={base.segment} options={pick('Todos los segmentos', opts?.segments ?? [], base.segment)} onChange={segment => onFilters({ ...filters, segment })} />
            ) : null}
            {filtered && <button type="button" className={l.clear} onClick={() => onFilters({ ...filters, sellers: [], zone: '', segment: '' })}>Limpiar</button>}
          </div>
          <div className={`${l.tools} ${h.wideTools}`}>{exportBtn}</div>
        </div>
        {exportError && <p className={l.failed} role="alert">{exportError}</p>}

        <div className={h.cards}>
          {shown === 'comercial' && (perfError && !perf ? <Failed /> : !perf ? <CardsSkeleton n={6} /> : (
            <>
              <Card title="Vendido" href={report('desempeno', { ver: 'vendido' })}>
                <Big value={money(perf.totals.sold)} delta={<Delta now={perf.totals.sold} before={perf.prev.sold} money />} />
                <Spark values={dailyFromCumulative(perf.series.sold)} label="Vendido por día" money />
              </Card>
              <Card title="Cotizado" href={report('desempeno', { ver: 'cotizado' })}>
                <Big value={money(perf.totals.quoted)} delta={<Delta now={perf.totals.quoted} before={perf.prev.quoted} money />} />
                <Bars money empty="Aún no hay cotizaciones registradas en este periodo." rows={outcome(perf)} />
              </Card>
              <Card title="Contactos efectivos" href={report('desempeno')}>
                <Big value={fmt(perf.totals.effective)} delta={<Delta now={perf.totals.effective} before={perf.prev.effective} />} />
                {isAdmin && perf.people.length > 1
                  ? <Bars empty="Sin actividad en este periodo." rows={[...perf.people].sort((a, b) => b.counts.effective - a.counts.effective).slice(0, 3).map(p => [p.name, p.counts.effective])} />
                  : <Spark values={perf.series.activity.map(a => a.count)} label="Contactos registrados por día" />}
              </Card>
              <Card title="De llamada a venta" href={report('desempeno')}>
                <Bars empty="Sin actividad en este periodo." rows={[
                  ['Llamadas', perf.totals.calls], ['Efectivos', perf.totals.effective], ['Cotizados', perf.totals.quotes], ['Ventas', perf.totals.sales],
                ]} />
                {perf.totals.calls > 0 && <Note>{ratio(perf.totals.effective, perf.totals.calls)} de las llamadas fueron efectivas.</Note>}
              </Card>
              <Card title="Vendido por zona" href={report('desempeno', { group: 'zona' })}>
                <Bars money empty="Aún no hay ventas registradas en este periodo." rows={perf.byZone.slice(0, TOP).map(z => [z.name, z.value])} />
              </Card>
              {isAdmin ? (
                <Card title="Meta cumplida" href={teamOpen ? report('equipo') : report('desempeno')} link={teamOpen ? 'Equipo hoy' : undefined}>
                  <Bars percent empty="Aún no hay vendedores con actividad en este periodo." rows={perf.people.slice(0, TOP).map(p => [p.name, p.compliance])} />
                </Card>
              ) : (
                <Card title="Meta cumplida" href={report('avance')} link="Mi avance">
                  <Big value={pct(perf.compliance)} delta={<Delta now={perf.compliance} before={perf.prevCompliance} points />} />
                  <Note>De tu meta en este periodo.</Note>
                </Card>
              )}
            </>
          ))}

          {shown === 'cotizaciones' && ((perfError && !perf) || (ovError && !ov) ? <Failed /> : !perf || !ov ? <CardsSkeleton n={3} /> : (
            <>
              <Card title="Cotizado" href={report('desempeno', { ver: 'cotizado' })}>
                <Big value={money(perf.totals.quoted)} delta={<Delta now={perf.totals.quoted} before={perf.prev.quoted} money />} />
                <Note>{perf.totals.quotes === 1 ? '1 cotización registrada' : `${fmt(perf.totals.quotes)} cotizaciones registradas`} en el Sistema Comercial.</Note>
              </Card>
              <Card title="Cómo terminó lo cotizado" href={report('desempeno', { ver: 'cotizado' })}>
                <Bars money empty="Aún no hay cotizaciones registradas en este periodo." rows={outcome(perf)} />
              </Card>
              <Card title="Hechas en Matices" href="/cotizaciones" link="Ver cotizaciones">
                <Big value={fmt(ov.products.quotes)} />
                <Note>Cotizaciones armadas y enviadas desde Cotizaciones en este periodo.</Note>
              </Card>
            </>
          ))}

          {shown === 'whatsapp' && (ovError && !ov ? <Failed /> : !ov?.whatsapp ? <CardsSkeleton n={3} /> : (
            <>
              <Card title="Clientes que escribieron" href="/whatsapp" link="Ver conversaciones">
                <Big value={fmt(ov.whatsapp.chats)} delta={<Delta now={ov.whatsapp.chats} before={ov.whatsapp.prevChats} />} />
                <Note>Números distintos que te mandaron mensaje en este periodo.</Note>
              </Card>
              {ov.whatsapp.campaigns && (
                <Card title="Campañas" href="/campanas" link="Ver campañas">
                  <Rows head={['Campaña', 'Respondieron']} empty="No mandaste campañas en este periodo."
                    rows={ov.whatsapp.campaigns.latest.map(c => ({
                      key: c.id, label: c.label ? `${templateTitle(c.template)} · ${c.label}` : templateTitle(c.template),
                      sub: `${fmt(c.sent)} enviadas · ${fmt(c.seen)} leídas`, value: fmt(c.replied),
                    }))} />
                </Card>
              )}
              <Card title="No quieren promociones" href="/campanas" link="Ver campañas">
                <Big value={fmt(ov.whatsapp.optOut)} />
                <Note>Contactos que respondieron BAJA: ya no reciben campañas.</Note>
              </Card>
            </>
          ))}

          {shown === 'clientes' && ((perfError && !perf) || (ovError && !ov) ? <Failed /> : !ov || !perf ? <CardsSkeleton n={4} /> : (
            <>
              <Card title="Contactos nuevos" href="/contactos" link="Ver contactos">
                <Big value={fmt(ov.clients.created)} delta={<Delta now={ov.clients.created} before={ov.clients.prevCreated} />} />
                <Note>De {fmt(ov.clients.total)} contactos en total.</Note>
              </Card>
              <Card title="Compraron por primera vez" href={report('desempeno')}>
                <Big value={fmt(perf.newClients)} delta={<Delta now={perf.newClients} before={perf.prevNewClients} unit />} />
                <Note>Clientes con su primera venta registrada en este periodo.</Note>
              </Card>
              <Card title="Por segmento" href="/contactos" link="Ver contactos">
                <Bars empty="Tus contactos aún no tienen segmento." rows={ov.clients.bySegment.map(x => [x.name, x.value])} />
              </Card>
              <Card title="Teléfonos" href="/contactos" link="Ver contactos">
                <Bars empty="Aún no tienes contactos." rows={[
                  ['Con WhatsApp', ov.clients.lines.whatsapp], ['Fijo', ov.clients.lines.fijo],
                  ['Sin verificar', ov.clients.lines.unverified], ['Sin teléfono', ov.clients.lines.noPhone],
                ]} />
              </Card>
            </>
          ))}

          {shown === 'productos' && (ovError && !ov ? <Failed /> : !ov ? <CardsSkeleton n={1} wide /> : (
            <Card title="Más cotizados" href="/productos" link="Ver productos" wide>
              <Rows head={['Producto', 'Cotizado']} empty="Aún no hay cotizaciones con productos en este periodo."
                rows={ov.products.top.map(p => ({ key: p.name, label: p.name, sub: p.times === 1 ? '1 vez' : `${fmt(p.times)} veces`, value: money(p.amount) }))} />
            </Card>
          ))}
        </div>
      </section>
    </>
  )
}

/** En qué va lo cotizado del periodo, en dinero. */
const outcome = (p: PerfData): [string, number][] => [['Se vendió', p.quotedOutcome.won], ['Sigue abierto', p.quotedOutcome.open], ['No se vendió', p.quotedOutcome.lost]]

/** Lo vendido acumulado día por día → lo de cada día (sin los días que no han llegado). */
function dailyFromCumulative(values: (number | null)[]): number[] {
  const out: number[] = []
  let prev = 0
  for (const v of values) {
    if (v === null) break
    out.push(Math.max(0, v - prev))
    prev = v
  }
  return out
}

function Card({ title, href, link = 'Ver detalle', wide, children }: { title: string; href: string; link?: string; wide?: boolean; children: ReactNode }) {
  return (
    <article className={`${h.card} ${wide ? h.wide : ''}`}>
      <h3>{title}</h3>
      {children}
      <Link href={href} className={h.go} aria-label={`${link}: ${title}`}>{link}</Link>
    </article>
  )
}

function Big({ value, delta }: { value: string; delta?: ReactNode }) {
  return <div className={h.big}><b>{value}</b>{delta}</div>
}

const Note = ({ children }: { children: ReactNode }) => <p className={h.note}>{children}</p>

/** Columnas chicas: cómo se reparte el periodo (no se lee número por número). */
function Spark({ values, label, money: isMoney }: { values: number[]; label: string; money?: boolean }) {
  const max = Math.max(1, ...values)
  const total = values.reduce((a, b) => a + b, 0)
  return (
    <div className={h.spark} role="img" aria-label={`${label}: ${isMoney ? money(total) : fmt(total)} en ${values.length} ${values.length === 1 ? 'columna' : 'columnas'}`}>
      {values.map((v, i) => <i key={i} className={v ? undefined : h.none} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />)}
    </div>
  )
}

function Rows({ head, rows, empty }: { head: [string, string]; rows: { key: string; label: string; sub?: string; value: string }[]; empty: string }) {
  if (!rows.length) return <p className={h.empty}>{empty}</p>
  return (
    <div className={h.rows}>
      <div className={h.rowsHead}><span>{head[0]}</span><span>{head[1]}</span></div>
      {rows.map(r => (
        <div key={r.key} className={h.rowItem}>
          <span className={h.rowLabel}>{r.label}{r.sub && <small>{r.sub}</small>}</span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  )
}

/** Barras con su número: etapas que bajan, partes de un total o quién lleva cuánto. */
function Bars({ rows, empty, money: isMoney, percent }: { rows: [string, number][]; empty: string; money?: boolean; percent?: boolean }) {
  if (!rows.length || (!percent && rows.every(([, n]) => !n))) return <p className={h.empty}>{empty}</p>
  const max = percent ? 1 : Math.max(1, ...rows.map(([, n]) => n))
  return (
    <div className={h.bars}>
      {rows.map(([label, n], i) => (
        <div key={`${label}-${i}`} className={h.barRow}>
          <span title={label}>{label}</span>
          <span className={h.track} aria-hidden="true">{n > 0 && <i style={{ width: `${Math.min(1, n / max) * 100}%` }} />}</span>
          <b>{percent ? pct(n) : isMoney ? money(n) : fmt(n)}</b>
        </div>
      ))}
    </div>
  )
}

function Failed() {
  return <p className={h.failed} role="alert">No se pudo cargar esta parte. Recarga la página para intentarlo de nuevo.</p>
}

/** Mientras carga: tarjetas con la misma forma. */
function CardsSkeleton({ n, wide }: { n: number; wide?: boolean }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`${h.card} ${wide ? h.wide : ''}`} aria-hidden="true">
          <h3><SkText w={110} /></h3>
          <div className={h.big}><b><SkText w={104} /></b></div>
          <Sk h={78} r={6} />
          <span className={h.go}><SkText w={68} /></span>
        </div>
      ))}
    </>
  )
}

/** La portada completa mientras se decide qué mostrar. */
export function ReportsHubSkeleton() {
  return (
    <div aria-hidden="true">
      <div className={l.head}><h2>Reportes</h2><span className={l.headCount}><SkText w={96} inline /></span></div>
      <section className={l.card}>
        <div className={`status-tabs ${l.tabs}`}>
          {REPORT_THEMES.map((t, i) => <span key={t.key} className={`status-tab ${i ? '' : 'active'}`}>{t.label}</span>)}
        </div>
        <div className={`${l.bar} ${h.bar}`}>
          <div className={l.filters}>{[96, 134, 138].map(w => <Sk key={w} w={w} h={32} r={6} />)}</div>
          <div className={`${l.tools} ${h.wideTools}`}><Sk w={94} h={32} r={6} /></div>
        </div>
        <div className={h.cards}><CardsSkeleton n={6} /></div>
      </section>
    </div>
  )
}
