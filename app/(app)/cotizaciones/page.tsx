'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Download, FileText, SlidersHorizontal } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { usePagedList } from '@/lib/usePagedList'
import { moneyText } from '@/lib/commercialChanges'
import { QUOTE_ORDERS, QUOTE_PERIOD_OPTIONS, QUOTE_VIEWS, type QuotesSummary } from '@/lib/quoteList'
import type { QuoteDisplayStatus } from '@/lib/quotes'
import { downloadQuotesWorkbook } from '@/lib/exportData'
import { LoadFailed } from '@/components/LoadFailed'
import { PageCount } from '@/components/PageCount'
import { SkText } from '@/components/Skeleton'
import { MoreMenu, PageTools } from '@/components/list/PageTools'
import { ListEmpty, ListFoot, ListSearch, OrderPicker, PickFilter, ViewTabs } from '@/components/list/parts'
import { QuoteTableSkeleton } from './Skeletons'
import { QuoteTable } from './QuoteTable'
import type { Quote } from './ui'
import l from '@/components/list/list.module.css'

type ListData = { quotes: Quote[]; total: number; today: string }
type Member = { user_id: string; display_name: string; status: string }

/**
 * Cotizaciones: por estado, con buscador y filtros. Junto al título, lo del
 * mes. El vendedor ve las suyas; un administrador, las de todos.
 */
export default function CotizacionesPage() {
  const router = useRouter()
  const session = useSession()
  const isAdmin = !!session?.isAdmin
  const readonly = session?.store?.access === 'readonly'
  const [status, setStatus] = useState<QuoteDisplayStatus | ''>('')
  const [seller, setSeller] = useState('')
  const [period, setPeriod] = useState('')
  const [order, setOrder] = useState('recientes')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  // Busca cuando dejas de escribir (no una petición por letra)
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 280)
    return () => clearTimeout(t)
  }, [q])

  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (seller) params.set('user', seller)
  if (period) params.set('period', period)
  if (query) params.set('q', query)
  if (order !== 'recientes') params.set('order', order)
  const list = usePagedList<Quote, ListData>(`/api/data/quotes${params.size ? `?${params}` : ''}`, d => d.quotes)
  const { data: summary, error: summaryError } = useCachedQuery<QuotesSummary>(`/api/data/quotes/summary${seller ? `?user=${seller}` : ''}`, { keep: true })
  // Ver las de una persona es del equipo de ventas: en Litro trabaja una sola
  const team = isAdmin && !!session?.store?.salesTeam
  const { data: members } = useCachedQuery<{ members: Member[] }>(team ? '/api/store/members' : null)
  const sellers = useMemo(() => (members?.members ?? []).filter(m => m.status === 'active'), [members])

  const { data } = list
  const filtered = !!(status || seller || period || query)
  const noneYet = !filtered && data?.total === 0
  const clear = () => { setStatus(''); setSeller(''); setPeriod(''); setQ(''); setQuery('') }

  // Baja todas las que coinciden, no solo las que ya se ven
  async function download() {
    setExporting(true); setExportError('')
    try { await downloadQuotesWorkbook(params.toString()) } catch (e) { setExportError((e as Error).message) } finally { setExporting(false) }
  }

  const month = summary?.month
  const monthText = month
    ? month.sentCount
      ? `Este mes: ${moneyText(month.quoted)} cotizado · ${moneyText(month.accepted)} aceptado (${Math.round((month.acceptedCount / month.sentCount) * 100)} %)`
      : summary.total ? 'Este mes todavía no envías ninguna' : ''
    : summaryError ? '' : null
  const menu = (
    <MoreMenu actions={[
      isAdmin && !!data?.total && { label: 'Descargar Excel', icon: Download, onSelect: download, disabled: exporting },
      isAdmin && !readonly && { label: 'Ajustes de cotizaciones', icon: SlidersHorizontal, href: '/configuracion?tab=cotizaciones' },
    ]} />
  )

  return (
    <>
      <PageCount>{monthText ?? <SkText w={220} inline />}</PageCount>
      <PageTools>{menu}</PageTools>
      {/* Celular: el título con su menú y lo del mes. En computadora van en el renglón del título */}
      <div className={l.head}>
        <h2>Cotizaciones</h2>
        <div className={l.headTools}>{menu}</div>
      </div>
      {monthText !== '' && <p className={l.headNote}>{monthText ?? <SkText w={220} inline />}</p>}

      <section className={l.card} aria-label="Lista de cotizaciones">
        <ViewTabs value={status} onChange={setStatus} views={QUOTE_VIEWS.map(v => ({
          ...v, count: summary ? (v.key ? summary.counts[v.key] : summary.total) : summaryError ? null : undefined,
        }))} />
        {!noneYet && (
          <div className={l.bar}>
            <ListSearch value={q} onChange={setQ} placeholder="Buscar cliente o folio" />
            <div className={l.filters}>
              <PickFilter value={period} onChange={setPeriod} options={QUOTE_PERIOD_OPTIONS} label="Fecha" />
              {team && sellers.length > 1 && (
                <PickFilter value={seller} onChange={setSeller} label="Responsable"
                  options={[{ value: '', label: 'Todo el equipo' }, ...sellers.map(m => ({ value: m.user_id, label: m.display_name }))]} />
              )}
              {(seller || period || query) && <button type="button" className={l.clear} onClick={() => { setSeller(''); setPeriod(''); setQ(''); setQuery('') }}>Limpiar</button>}
            </div>
            <OrderPicker value={order} onChange={setOrder} options={QUOTE_ORDERS} />
          </div>
        )}

        {list.loading ? (
          <QuoteTableSkeleton owner={team} />
        ) : !data ? (
          <LoadFailed message={list.error?.message || 'No se pudieron cargar las cotizaciones'} onRetry={list.reload} />
        ) : noneYet ? (
          <ListEmpty icon={<FileText />} title="Todavía no hay cotizaciones">
            Arma una con tus productos y precios, o sube una que ya hiciste, y mándala por WhatsApp o correo.
          </ListEmpty>
        ) : !list.rows.length ? (
          <div className="empty-state">Ninguna cotización coincide. <button type="button" className="link-btn" onClick={clear}>Quitar filtros</button></div>
        ) : (
          <QuoteTable list={list.rows} today={data.today} owner={team} onOpen={id => router.push(`/cotizaciones/${id}`)} />
        )}
        {exportError && <p className={l.failed} role="alert">{exportError}</p>}
        {!!list.rows.length && data && (
          <ListFoot shown={list.rows.length} total={data.total} more={list.more} full={list.full} busy={list.loadingMore} failed={list.moreFailed} onMore={list.loadMore}>
            {isAdmin && <button type="button" className="btn btn-ghost" onClick={download} disabled={exporting}><Download size={14} aria-hidden="true" /> {exporting ? 'Preparando…' : 'Exportar'}</button>}
          </ListFoot>
        )}
      </section>
    </>
  )
}
