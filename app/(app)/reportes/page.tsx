'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { screenAccess, viewerOf } from '@/lib/screenAccess'
import { LockedPanel } from '@/components/LockedPanel'
import { REPORT_THEMES, filtersQuery, parseFilters, parseTheme, type ReportFilters, type ReportTab, type ReportTheme } from '@/lib/reports'
import { useWide } from '../comercial/ui'
import { EquipoHoyView } from './EquipoHoyView'
import { DesempenoView } from './DesempenoView'
import { MiAvanceView } from './MiAvanceView'
import { ReportsHub, ReportsHubSkeleton } from './ReportsHub'
import { ReportesPageSkeleton } from './Skeletons'
import l from '@/components/list/list.module.css'
import s from './reportes.module.css'

export default function ReportesPage() {
  // ?tab= y los filtros viven en la dirección: un enlace abre el reporte tal cual
  return <Suspense fallback={<ReportesPageSkeleton />}><Reportes /></Suspense>
}

/**
 * Reportes (plan Cubeta). Sin ?tab=, la portada con los reportes de cada
 * tema (?tema=, ReportsHub). Con ?tab=, un reporte del Sistema Comercial: el
 * administrador, Equipo hoy y Desempeño de todo el equipo; el vendedor, Mi
 * avance y Desempeño solo con lo suyo. En Litro se ve con candado y un ejemplo.
 */
function Reportes() {
  const router = useRouter()
  const params = useSearchParams()
  const session = useSession()
  const compact = !useWide(761)
  const isAdmin = !!session?.isAdmin
  const viewer = session ? viewerOf(session) : null
  // El administrador ve a su equipo (si su plan lo incluye); el vendedor, su avance
  const tabs: { key: ReportTab; label: string }[] = isAdmin
    ? [...(viewer && screenAccess('equipoHoy', viewer).verdict === 'open' ? [{ key: 'equipo' as const, label: 'Equipo hoy' }] : []), { key: 'desempeno', label: 'Desempeño' }]
    : [{ key: 'avance', label: 'Mi avance' }, { key: 'desempeno', label: 'Desempeño' }]
  const wanted = params.get('tab')
  // Un ?tab= de la otra persona (enlace de un vendedor a un administrador) abre su equivalente
  const tab = !wanted ? null : tabs.find(t => t.key === wanted)?.key ?? tabs[0].key
  const filters = parseFilters(params)
  const theme = parseTheme(params.get('tema'))

  // El tema va también dentro de un reporte: «‹ Reportes» regresa a donde estabas
  const urlOf = (next: ReportTab | null, f: ReportFilters, t: ReportTheme = theme) => {
    const qs = new URLSearchParams(filtersQuery(f))
    if (t !== REPORT_THEMES[0].key) qs.set('tema', t)
    if (next) qs.set('tab', next)
    const str = qs.toString()
    return str ? `/reportes?${str}` : '/reportes'
  }
  const go = (next: ReportTab | null, f: ReportFilters, t?: ReportTheme) => router.replace(urlOf(next, f, t), { scroll: false })

  if (!session) return wanted ? <ReportesPageSkeleton /> : <ReportsHubSkeleton />
  if (!session.store || screenAccess('reportes', viewerOf(session)).verdict !== 'open') return <LockedPanel feature="reportes" />
  const readonly = session.store.access === 'readonly'

  if (!tab) {
    return (
      <ReportsHub theme={theme} onTheme={t => go(null, filters, t)} filters={filters} onFilters={f => go(null, f)}
        isAdmin={isAdmin} teamOpen={tabs.some(t => t.key === 'equipo')} whatsapp={session.store.modules.whatsapp} />
    )
  }

  const onFilters = (f: ReportFilters) => go(tab, f)
  // Arriba de cada reporte: volver a la portada y cambiar entre los dos reportes del Sistema Comercial
  const tabBar = (
    <div className={`status-tabs ${l.tabs} ${s.tabs}`} role="group" aria-label="Reporte">
      <Link href={urlOf(null, filters)} className={`status-tab ${s.back}`}><ChevronLeft aria-hidden="true" />Reportes</Link>
      {tabs.map(t => (
        <button key={t.key} type="button" aria-pressed={tab === t.key} className={`status-tab ${tab === t.key ? 'active' : ''}`} onClick={() => go(t.key, filters)}>
          {t.label}
        </button>
      ))}
    </div>
  )

  return (
    <div className={s.page}>
      {tab === 'equipo' ? <EquipoHoyView tabs={tabBar} filters={filters} onFilters={onFilters} compact={compact} readonly={readonly} />
        : tab === 'avance' ? <MiAvanceView tabs={tabBar} filters={filters} onFilters={onFilters} compact={compact} />
        : <DesempenoView tabs={tabBar} filters={filters} onFilters={onFilters} compact={compact} isAdmin={isAdmin} />}
    </div>
  )
}
