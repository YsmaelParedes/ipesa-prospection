'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight, FileText, MessageCircle, Package, Target, Users } from 'lucide-react'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { Select } from '@/components/Select'
import { Sk, SkText } from '@/components/Skeleton'
import { templateTitle } from '@/lib/campaignWizard'
import { PRESETS, PRESET_LABELS, filtersQuery, rangeLabel, type GroupBy, type Preset, type ReportFilters as Filters } from '@/lib/reports'
import { Delta, money, pct } from './charts'
import type { PerfData } from './types'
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
const HUB_PRESETS = PRESETS.filter(p => p !== 'custom')

/**
 * Portada de Reportes (como la de Pulpos): los reportes agrupados por tema,
 * cada uno en una tarjeta con su número principal y «Ver reporte». El periodo
 * de arriba vale para todas. El administrador ve a su equipo; el vendedor,
 * solo lo suyo. Lo del Sistema Comercial abre Desempeño, Equipo hoy o Mi
 * avance; lo demás, su sección (Campañas, Contactos, Cotizaciones…).
 */
export function ReportsHub({ filters, onFilters, isAdmin, teamOpen }: { filters: Filters; onFilters: (f: Filters) => void; isAdmin: boolean; teamOpen: boolean }) {
  // La portada solo usa el periodo; los demás filtros se ponen dentro de cada reporte
  const base: Filters = { ...filters, period: filters.period === 'custom' ? 'month' : filters.period, sellers: [], zone: '', segment: '', group: '', bucket: '' }
  const query = filtersQuery(base)
  const qs = query ? `?${query}` : ''
  const { data: perf, error: perfError } = useCachedQuery<PerfData>(`/api/data/commercial/summary${qs}`)
  const { data: ov, error: ovError } = useCachedQuery<Overview>(`/api/data/reports/overview${qs}`)
  // `ver` abre en Desempeño la lista de lo cotizado o lo vendido, no solo el reporte general
  const report = (tab: 'desempeno' | 'equipo' | 'avance', { group, ver }: { group?: GroupBy; ver?: 'cotizado' | 'vendido' } = {}) =>
    `/reportes?${new URLSearchParams([...new URLSearchParams(query), ['tab', tab], ...(group ? [['group', group]] : []), ...(ver ? [['ver', ver]] : [])])}`

  const sections: { id: string; title: string; show: boolean }[] = [
    { id: 'comercial', title: 'Sistema Comercial', show: true },
    { id: 'cotizaciones', title: 'Cotizaciones', show: true },
    { id: 'whatsapp', title: 'WhatsApp', show: !ov || !!ov.whatsapp },
    { id: 'clientes', title: 'Clientes', show: true },
    { id: 'productos', title: 'Productos', show: true },
  ]

  return (
    <div className={h.hub}>
      <div className={h.top}>
        <Select value={base.period} onChange={v => onFilters({ ...base, period: v as Preset })} aria-label="Periodo" className={h.period}
          options={HUB_PRESETS.map(p => ({ value: p, label: PRESET_LABELS[p] }))} />
        {perf && <span className={h.span}>{rangeLabel(perf.period, { from: perf.from, end: perf.end }, perf.today)}</span>}
        <nav className={h.jump} aria-label="Ir a un tema">
          {sections.filter(x => x.show).map(x => <a key={x.id} href={`#rep-${x.id}`}>{x.title}</a>)}
        </nav>
      </div>

      {/* ── Sistema Comercial ── */}
      <Section id="comercial" icon={<Target />} tone={h.tBrand} title="Sistema Comercial" desc="Llamadas, metas y lo que vende cada quien">
        {perfError && !perf ? <Failed /> : !perf ? <CardsSkeleton n={6} /> : (
          <>
            <Card title="Llamadas" href={report('desempeno')}>
              <Big value={fmt(perf.totals.calls)} delta={<Delta now={perf.totals.calls} before={perf.prev.calls} />} />
              <Spark values={perf.series.activity.map(a => a.count)} label="Contactos registrados por día" />
            </Card>
            <Card title="Contactos efectivos" href={report('desempeno')}>
              <Big value={fmt(perf.totals.effective)} delta={<Delta now={perf.totals.effective} before={perf.prev.effective} />} />
              <Note>Contestaron o se avanzó con el cliente. {perf.totals.calls ? `${pct(perf.totals.effective / Math.max(1, perf.totals.calls))} de las llamadas.` : ''}</Note>
            </Card>
            <Card title="Vendido" href={report('desempeno')}>
              <Big value={money(perf.totals.sold)} delta={<Delta now={perf.totals.sold} before={perf.prev.sold} money />} />
              <Spark values={dailyFromCumulative(perf.series.sold)} label="Vendido por día" money />
            </Card>
            {isAdmin ? (
              <Card title="Avance de cada vendedor" href={teamOpen ? report('equipo') : report('desempeno')} link={teamOpen ? 'Equipo hoy y metas' : undefined}>
                <Rows head={['Vendedor', 'De su meta']} empty="Aún no hay vendedores con actividad en este periodo."
                  rows={perf.people.slice(0, 4).map(p => ({ key: p.user_id, label: p.name, value: pct(p.compliance) }))} />
              </Card>
            ) : (
              <Card title="Tu avance" href={report('avance')}>
                <Big value={pct(perf.compliance)} delta={<Delta now={perf.compliance} before={perf.prevCompliance} points />} />
                <Note>De tu meta en este periodo.</Note>
              </Card>
            )}
            <Card title="De llamada a venta" href={report('desempeno')}>
              <Steps steps={[
                ['Llamadas', perf.totals.calls], ['Efectivos', perf.totals.effective],
                ['Cotización', perf.totals.quotes], ['Venta', perf.totals.sales],
              ]} />
            </Card>
            <Card title="Vendido por zona" href={report('desempeno', { group: 'zona' })}>
              <Rows head={['Zona', 'Vendido']} empty="Aún no hay ventas registradas en este periodo."
                rows={perf.byZone.slice(0, 4).map(z => ({ key: z.name, label: z.name, value: money(z.value) }))} />
            </Card>
          </>
        )}
      </Section>

      {/* ── Cotizaciones ── */}
      <Section id="cotizaciones" icon={<FileText />} tone={h.tMagenta} title="Cotizaciones" desc="Lo que cotizas y cuánto se cierra">
        {perfError && !perf ? <Failed /> : !perf || !ov ? <CardsSkeleton n={3} /> : (
          <>
            <Card title="Cotizado" href={report('desempeno', { ver: 'cotizado' })}>
              <Big value={money(perf.totals.quoted)} delta={<Delta now={perf.totals.quoted} before={perf.prev.quoted} money />} />
              <Note>{perf.totals.quotes === 1 ? '1 cotización registrada' : `${fmt(perf.totals.quotes)} cotizaciones registradas`} en el Sistema Comercial.</Note>
            </Card>
            <Card title="Cómo terminó lo cotizado" href={report('desempeno', { ver: 'cotizado' })}>
              <Steps money steps={[
                ['Se vendió', perf.quotedOutcome.won], ['Sigue abierto', perf.quotedOutcome.open], ['No se vendió', perf.quotedOutcome.lost],
              ]} />
            </Card>
            <Card title="Hechas en Matices" href="/cotizaciones" link="Ver cotizaciones">
              <Big value={fmt(ov.products.quotes)} />
              <Note>Cotizaciones armadas y enviadas desde Ventas › Cotizaciones en este periodo.</Note>
            </Card>
          </>
        )}
      </Section>

      {/* ── WhatsApp ── */}
      {(!ov || ov.whatsapp) && (
        <Section id="whatsapp" icon={<MessageCircle />} tone={h.tWa} title="WhatsApp" desc="Conversaciones y campañas">
          {ovError && !ov ? <Failed /> : !ov?.whatsapp ? <CardsSkeleton n={3} /> : (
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
          )}
        </Section>
      )}

      {/* ── Clientes ── */}
      <Section id="clientes" icon={<Users />} tone={h.tCyan} title="Clientes" desc="Tu base de contactos">
        {ovError && !ov ? <Failed /> : !ov || !perf ? <CardsSkeleton n={4} /> : (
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
              <Rows head={['Segmento', 'Contactos']} empty="Tus contactos aún no tienen segmento."
                rows={ov.clients.bySegment.map(x => ({ key: x.name, label: x.name, value: fmt(x.value) }))} />
            </Card>
            <Card title="Teléfonos" href="/contactos" link="Ver contactos">
              <Steps steps={[
                ['Con WhatsApp', ov.clients.lines.whatsapp], ['Fijo', ov.clients.lines.fijo],
                ['Sin verificar', ov.clients.lines.unverified], ['Sin teléfono', ov.clients.lines.noPhone],
              ]} />
            </Card>
          </>
        )}
      </Section>

      {/* ── Productos ── */}
      <Section id="productos" icon={<Package />} tone={h.tTeal} title="Productos" desc="Lo que más cotizas">
        {ovError && !ov ? <Failed /> : !ov ? <CardsSkeleton n={1} /> : (
          <Card title="Más cotizados" href="/productos" link="Ver productos" wide>
            <Rows head={['Producto', 'Cotizado']} empty="Aún no hay cotizaciones con productos en este periodo."
              rows={ov.products.top.map(p => ({ key: p.name, label: p.name, sub: p.times === 1 ? '1 vez' : `${fmt(p.times)} veces`, value: money(p.amount) }))} />
          </Card>
        )}
      </Section>
    </div>
  )
}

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

function Section({ id, icon, tone, title, desc, children }: { id: string; icon: ReactNode; tone: string; title: string; desc: string; children: ReactNode }) {
  return (
    <section id={`rep-${id}`} className={h.section} aria-labelledby={`rep-${id}-t`}>
      <div className={h.sectionHead}>
        <span className={`${h.sectionIcon} ${tone}`} aria-hidden="true">{icon}</span>
        <div><h2 id={`rep-${id}-t`}>{title}</h2><p>{desc}</p></div>
      </div>
      <div className={h.cards}>{children}</div>
    </section>
  )
}

function Card({ title, href, link = 'Ver reporte', wide, children }: { title: string; href: string; link?: string; wide?: boolean; children: ReactNode }) {
  return (
    <article className={`${h.card} ${wide ? h.wide : ''}`}>
      <div className={h.cardHead}>
        <h3>{title}</h3>
        <Link href={href} className={h.go}>{link}<ChevronRight aria-hidden="true" /></Link>
      </div>
      {children}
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
      {values.map((v, i) => <i key={i} style={{ height: `${Math.max(3, (v / max) * 100)}%` }} />)}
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

/** Barras que bajan de una etapa a la siguiente (o partes de un total). */
function Steps({ steps, money: isMoney }: { steps: [string, number][]; money?: boolean }) {
  const max = Math.max(1, ...steps.map(([, n]) => n))
  if (steps.every(([, n]) => !n)) return <p className={h.empty}>Sin actividad en este periodo.</p>
  return (
    <div className={h.steps}>
      {steps.map(([label, n], i) => (
        <div key={label} className={h.step}>
          <span>{label}</span>
          <span className={h.track} aria-hidden="true"><i className={h[`s${i}`]} style={{ width: `${(n / max) * 100}%` }} /></span>
          <b>{isMoney ? money(n) : fmt(n)}</b>
        </div>
      ))}
    </div>
  )
}

function Failed() {
  return <p className={`${h.card} ${h.empty}`} role="alert">No se pudo cargar esta parte. Recarga la página para intentarlo de nuevo.</p>
}

/** Mientras carga: tarjetas con la misma forma. */
function CardsSkeleton({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={h.card} aria-hidden="true">
          <div className={h.cardHead}><SkText w={110} /><SkText w={70} /></div>
          <div className={h.big}><Sk w={96} h={28} /></div>
          <Sk h={56} />
        </div>
      ))}
    </>
  )
}

/** La portada completa mientras se decide qué mostrar. */
export function ReportsHubSkeleton() {
  return (
    <div className={h.hub} aria-hidden="true">
      <div className={h.top}><Sk w={160} h={36} /></div>
      {[6, 3].map((n, i) => (
        <section key={i} className={h.section}>
          <div className={h.sectionHead}><Sk w={34} h={34} /><div><SkText w={160} /><SkText w={240} /></div></div>
          <div className={h.cards}><CardsSkeleton n={n} /></div>
        </section>
      ))}
    </div>
  )
}
