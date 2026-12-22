'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Plus, RefreshCw } from 'lucide-react'
import { SiWhatsapp } from '@icons-pack/react-simple-icons'
import { LoadFailed } from '@/components/LoadFailed'
import { PageCount } from '@/components/PageCount'
import { SkText } from '@/components/Skeleton'
import { PageTools } from '@/components/list/PageTools'
import { ListFoot, ListSearch, ViewTabs } from '@/components/list/parts'
import { templateTitle } from '@/lib/campaignWizard'
import { templateState, type ManagedTemplate, type TemplateState } from '@/lib/whatsappTemplates'
import { TemplateTable } from './TemplateTable'
import { fmt, type TemplateStats } from './ui'
import { TemplateTableSkeleton } from './Skeletons'
import l from '@/components/list/list.module.css'
import s from './plantillas.module.css'

const FILTERS: { key: '' | TemplateState; label: string }[] = [
  { key: '', label: 'Todas' }, { key: 'ok', label: 'Aprobadas' }, { key: 'review', label: 'En revisión' },
  { key: 'rejected', label: 'Rechazadas' }, { key: 'paused', label: 'Pausadas' }, { key: 'off', label: 'Desactivadas' },
]

const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Plantillas de la tienda por su estado en WhatsApp (al tocar una, su
 * detalle). Los números son de las campañas de los últimos 90 días.
 */
export function TemplateList({ templates, error, loading, refreshing, onReload, stats, onNew, onOpen }: {
  templates: ManagedTemplate[] | undefined
  error: string
  loading: boolean
  refreshing: boolean
  onReload: () => void
  stats: Map<string, TemplateStats> | null
  onNew: () => void
  onOpen: (key: string) => void
}) {
  const [filter, setFilter] = useState<'' | TemplateState>('')
  const [q, setQ] = useState('')

  const counts = useMemo(() => {
    const m = new Map<TemplateState, number>()
    for (const t of templates ?? []) { const st = templateState(t.status); m.set(st, (m.get(st) ?? 0) + 1) }
    return m
  }, [templates])
  const term = plain(q.trim())
  const shown = (templates ?? [])
    .filter(t => !filter || templateState(t.status) === filter)
    .filter(t => !term || plain(`${t.name} ${t.bodyPreview}`).includes(term) || plain(templateTitle(t.name)).includes(term))
    .sort((a, b) => templateTitle(a.name).localeCompare(templateTitle(b.name), 'es'))

  const empty = !loading && !error && !templates?.length
  const newButton = (
    <button type="button" className={`btn btn-primary ${s.press}`} onClick={onNew}><Plus aria-hidden="true" /> Nueva plantilla</button>
  )

  const tools = (
    <>
      <button type="button" className={`btn btn-ghost ${s.press}`} onClick={onReload} disabled={refreshing} title="Ver si WhatsApp ya las revisó">
        <RefreshCw aria-hidden="true" /> <span className={s.lb}>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
      </button>
      {newButton}
    </>
  )
  const countText = loading ? null : templates?.length ? `${fmt(templates.length)} ${templates.length === 1 ? 'plantilla' : 'plantillas'}` : ''
  const notice = error && !loading && (
    <div className={`${s.banner} ${s.warn} ${s.flat}`} role="alert"><AlertTriangle aria-hidden="true" /><div className={s.g}>{error}</div></div>
  )

  if (empty) {
    return (
      <>
        <div className={l.head}><h2>Plantillas</h2></div>
        <div className={s.zero}>
          <span className={s.wi}><SiWhatsapp aria-hidden="true" /></span>
          <h3>Tus mensajes, aprobados por WhatsApp</h3>
          <p>Para escribirle a muchos clientes a la vez, WhatsApp pide usar plantillas que revisa antes. Crea una aquí: normalmente la revisa en minutos.</p>
          {newButton}
        </div>
      </>
    )
  }

  return (
    <>
      <PageCount>{countText ?? <SkText w={84} inline />}</PageCount>
      <PageTools>{tools}</PageTools>
      <div className={l.head}>
        <h2>Plantillas</h2>
        <div className={`${l.headTools} ${s.headTools}`}>{tools}</div>
      </div>

      <section className={l.card} aria-label="Lista de plantillas">
        <ViewTabs value={filter} onChange={setFilter} views={FILTERS.filter(f => !f.key || counts.get(f.key) || filter === f.key)
          .map(f => ({ ...f, count: loading ? undefined : !templates ? null : f.key ? counts.get(f.key) ?? 0 : templates.length }))} />
        <div className={l.bar}><ListSearch value={q} onChange={setQ} placeholder="Buscar plantilla" /></div>
        {notice && <div className={l.notices}>{notice}</div>}

        {loading ? (
          <TemplateTableSkeleton />
        ) : !templates?.length ? (
          error ? null : <LoadFailed message="No se pudieron cargar tus plantillas" onRetry={onReload} />
        ) : !shown.length ? (
          <div className="empty-state">Ninguna plantilla coincide. <button type="button" className="link-btn" onClick={() => { setFilter(''); setQ('') }}>Quitar filtros</button></div>
        ) : (
          <TemplateTable list={shown} stats={stats} onOpen={onOpen} />
        )}
        {!!templates?.length && shown.length > 0 && (
          <ListFoot shown={shown.length} total={templates.length} note={stats && 'Resultados de las campañas de los últimos 90 días'} />
        )}
      </section>
    </>
  )
}
