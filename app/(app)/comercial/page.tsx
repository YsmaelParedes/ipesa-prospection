'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { todayPart } from '@/lib/todayList'
import { apiFetch, cachedQueryData } from '@/lib/apiClient'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'
import { useSession } from '@/lib/profile'
import { notifyDataChanged, useDataChanged } from '@/lib/crmEvents'
import type { CommercialContact } from '@/lib/commercial'
import { HoyView, type Opened, type Sub } from './HoyView'
import { OportunidadesView } from './OportunidadesView'
import { GuideButton, useGuide } from '@/components/GuideModal'
import { LoadFailed } from '@/components/LoadFailed'
import { CommercialTour } from './CommercialTour'
import { commercialTour, type CommercialStep } from './tourSteps'
import { Ico, bizName, useWide, whenPhrase, type TodayData } from './ui'
import s from './comercial.module.css'
import { HoySkeleton } from './Skeletons'

const PATH = '/api/data/commercial'
/** Prospectos nuevos por página y lo más que se pide de una vez (igual que el servidor). */
const FRESH_PAGE = 30
const MAX_FRESH = 300
type Tab = 'hoy' | 'oportunidades'
const tabHref = (t: Tab) => t === 'hoy' ? '/comercial' : `/comercial?tab=${t}`
/** La ficha de un cliente (vive en Contactos); from: a dónde regresa su «‹». */
const clientHref = (o: Opened, from?: Tab) => `/contactos?${new URLSearchParams({
  id: o.id, ...(from ? { from } : {}), ...(o.result ? { result: o.result } : {}), ...(o.amount ? { amount: String(o.amount) } : {}),
})}`
/** Pestañas que se mudaron (enlaces viejos y avisos): el equipo a Reportes y la Cartera a Contactos. */
const MOVED: Record<string, string> = {
  actividad: '/reportes?tab=equipo', equipo: '/reportes?tab=equipo', acumulado: '/reportes?tab=desempeno', cartera: '/contactos',
}

export default function ComercialPage() {
  // ?tab=oportunidades abre esa pestaña; ?id= (enlaces viejos) lleva a la ficha en Contactos
  return <Suspense fallback={null}><ComercialContent /></Suspense>
}

function ComercialContent() {
  const router = useRouter()
  const params = useSearchParams()
  const deepId = params.get('id')
  const session = useSession()
  const readonly = session?.store?.access === 'readonly'
  const waModule = !!session?.store?.modules.whatsapp
  const wide = useWide()

  const [data, setData] = useState<TodayData | null>(() => cachedQueryData<TodayData>(PATH) ?? null)
  const [loading, setLoading] = useState(() => !cachedQueryData(PATH))
  useDataReady(loading, 'comercial')
  // La pantalla (Hoy u Oportunidades) vive en la dirección: la cambian el menú y, en el celular, las pestañas
  const wanted = params.get('tab')
  const urlTab: Tab = wanted === 'oportunidades' ? wanted : 'hoy'
  const [tab, setTabState] = useState<Tab>(urlTab)
  const [seenTab, setSeenTab] = useState(urlTab)
  if (urlTab !== seenTab) { setSeenTab(urlTab); setTabState(urlTab) }
  const tabRef = useRef(tab)
  tabRef.current = tab
  const setTab = useCallback((t: Tab) => {
    if (t === tabRef.current) return
    setTabState(t)
    router.replace(tabHref(t), { scroll: false })
  }, [router])
  // Lo que se mudó: la Cartera y la ficha del cliente a Contactos; Actividad diaria y Acumulado a Reportes
  const moved = deepId ? clientHref({ id: deepId }) : wanted ? MOVED[wanted] : undefined
  useEffect(() => { if (moved) router.replace(moved) }, [moved, router])
  // Hoy abre en Nuevos (prospectos sin trabajar); Pendientes está a un toque
  const [sub, setSub] = useState<Sub>('nuevos')
  const [zone, setZone] = useState('')
  const [segment, setSegment] = useState('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 3600)
  }, [])

  // La búsqueda espera a que dejes de escribir
  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  // limit / vlimit: cuántos nuevos y "para visita" traer desde el principio (el servidor topa en 300)
  const url = useCallback((limit = 0, vlimit = 0) => {
    const qs = new URLSearchParams()
    if (zone) qs.set('zone', zone)
    if (segment) qs.set('segment', segment)
    if (search) qs.set('q', search)
    if (limit > FRESH_PAGE) qs.set('limit', String(Math.min(limit, MAX_FRESH)))
    if (vlimit > FRESH_PAGE) qs.set('vlimit', String(Math.min(vlimit, MAX_FRESH)))
    const str = qs.toString()
    return str ? `${PATH}?${str}` : PATH
  }, [zone, segment, search])

  // Cuántos se ven: al refrescar (por un guardado) se conservan los ya cargados
  const shown = useRef({ fresh: 0, visit: 0 })
  shown.current = { fresh: data?.fresh.length ?? 0, visit: data?.visit?.length ?? 0 }
  const [loadError, setLoadError] = useState('')
  const load = useCallback(async (keep = false) => {
    try {
      const r = await apiFetch(keep ? url(shown.current.fresh, shown.current.visit) : url())
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'No se pudo cargar tu lista de hoy')
      setData(d); setLoadError('')
    } catch (e) {
      // Sin datos se dice que falló (antes se quedaba cargando para siempre)
      if ((e as Error)?.name !== 'AbortError') setLoadError(e instanceof Error && e.message ? e.message : 'No se pudo cargar tu lista de hoy')
    } finally { setLoading(false) }
  }, [url])
  useQueryEffect(() => { load() }, [load])
  useDataChanged(['contact', 'commercial'], () => load(true))

  async function loadMore(which: 'fresh' | 'visit') {
    if (!data) return
    setLoadingMore(true)
    try {
      // Se vuelve a pedir desde el principio: si alguien ya tomó prospectos de la lista, no se salta ninguno
      const r = await apiFetch(which === 'fresh'
        ? url(data.fresh.length + FRESH_PAGE, data.visit.length)
        : url(data.fresh.length, data.visit.length + FRESH_PAGE))
      if (r.ok) {
        const more: TodayData = await r.json()
        setData(d => d ? (which === 'fresh'
          ? { ...d, fresh: more.fresh, freshTotal: more.freshTotal }
          : { ...d, visit: more.visit, visitTotal: more.visitTotal }) : d)
      }
    } finally { setLoadingMore(false) }
  }

  const today = data?.today
  // Al guardar: sale de la lista si ya no toca hoy; luego se recargan avance y lista
  // what: qué pasó (por omisión, se registró una actividad)
  const onSaved = useCallback((c: CommercialContact, what = 'guardado') => {
    setData(d => {
      if (!d) return d
      // Se queda en la parte de Hoy que le toca ahora (lib/todayList), o sale
      const part = todayPart(c, d.uid, d.today)
      const stays = part === 'pend'
      return {
        ...d,
        due: stays ? d.due.map(x => x.id === c.id ? { ...x, ...c } : x) : d.due.filter(x => x.id !== c.id),
        dueTotal: !stays && d.due.some(x => x.id === c.id) ? Math.max(0, d.dueTotal - 1) : d.dueTotal,
        fresh: d.fresh.filter(x => x.id !== c.id || part === 'fresh'),
        visit: d.visit.filter(x => x.id !== c.id || part === 'visit'),
        found: d.found && d.found.map(x => x.id === c.id ? { ...x, ...c } : x),
      }
    })
    // Dice a dónde se fue: vuelve en su fecha a Pendientes y a la Agenda
    showToast(c.next_action_at && today && c.commercial_status !== 'depurar'
      ? `${bizName(c)}: ${what} · vuelve ${whenPhrase(c.next_action_at, today)}, también en tu Agenda`
      : `${bizName(c)}: ${what}`)
    notifyDataChanged('commercial')
  }, [showToast, today])

  // Un cliente de Oportunidades se abre en su ficha; «‹» y Atrás regresan aquí
  const openClient = useCallback((o: Opened) => router.push(clientHref(o, 'oportunidades')), [router])

  const salesTeam = !!data?.salesTeam
  // Oportunidades viene en todos los planes. Lo del equipo está en Reportes.
  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: 'hoy', label: 'Hoy', count: data?.dueTotal },
    { key: 'oportunidades', label: 'Oportunidades' },
  ]
  // Recorrido: solo la primera vez (no si solo se va de paso a una ficha). Clave
  // nueva para que también lo vea una vez quien ya vio la guía anterior.
  const guide = useGuide('comercial-recorrido', !loading && !!data && !moved)

  // Cliente de ejemplo: el primero de Pendientes, si no de Nuevos, si no de Para visita
  const tourClient: { id: string; sub: Sub } | null = !data ? null
    : data.due[0] ? { id: data.due[0].id, sub: 'pend' }
    : data.fresh[0] ? { id: data.fresh[0].id, sub: 'nuevos' }
    : data.visit[0] ? { id: data.visit[0].id, sub: 'visita' }
    : null
  // Al terminar se deja la pantalla como estaba
  const beforeTour = useRef<{ tab: Tab; sub: Sub; opened: Opened | null } | null>(null)
  const startTour = useCallback(() => {
    beforeTour.current = { tab, sub, opened }
    guide.show()
  }, [tab, sub, opened, guide])
  const endTour = useCallback(() => {
    const b = beforeTour.current
    if (b) { setTab(b.tab); setSub(b.sub); setOpened(b.opened) }
    beforeTour.current = null
    guide.close()
  }, [guide, setTab])
  // Cada paso deja lista la pantalla: en Hoy y, si toca, con el cliente de ejemplo visible o abierto
  const prepareStep = useCallback((step: CommercialStep) => {
    setTab('hoy')
    if (step.prepare && tourClient) {
      setSub(tourClient.sub)
      setOpened(step.prepare === 'ficha' || wide ? { id: tourClient.id } : null)
    } else if (!wide) {
      setOpened(null)
    }
  }, [tourClient, wide, setTab])
  // Lo de la derecha va junto al título y, en el celular, junto a las pestañas:
  // «¿Cómo funciona?» en Hoy, el menú ⋮ en Oportunidades (lo pone OportunidadesView)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [tabsSlot, setTabsSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById('page-slot')) }, [])
  const withTitle = useWide(961)
  // La primera vez sale sola: también hay que recordar cómo estaba la pantalla
  useEffect(() => {
    if (guide.open && !beforeTour.current) beforeTour.current = { tab, sub, opened }
  }, [guide.open, tab, sub, opened])

  return (
    <>
      {slot && tab === 'hoy' && createPortal(<GuideButton onClick={startTour} />, slot)}
      <div className={`${s.tabsRow} page-tabs`}>
        <div className={s.tabs} role="tablist" aria-label="Sistema Comercial" data-tour="tabs">
          {TABS.map(t => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={`${s.tab} ${s.press}`} onClick={() => setTab(t.key)} data-tour={`tab-${t.key}`}>
              {t.label}{t.count ? <span className={`${s.tabCount} ${s.num}`}>{t.count}</span> : null}
            </button>
          ))}
        </div>
        {tab === 'hoy' ? <GuideButton onClick={startTour} /> : <span ref={setTabsSlot} />}
      </div>
      {guide.open && data && (
        <CommercialTour
          steps={commercialTour({ salesTeam, readonly, clientId: tourClient?.id })}
          onStep={step => prepareStep(step as CommercialStep)}
          onClose={endTour} />
      )}

      {/* Oportunidades pide lo suyo: no espera a la lista de Hoy */}
      {tab === 'oportunidades' && !moved ? (
        <OportunidadesView uid={session?.user?.id ?? ''} readonly={readonly} menuSlot={withTitle ? slot : tabsSlot} onOpen={openClient} onGuide={startTour} />
      ) : !data && loadError && !loading ? (
        <LoadFailed message={loadError} onRetry={() => { setLoading(true); load() }} />
      ) : loading || !data || moved ? (
        <HoySkeleton />
      ) : (
        <HoyView data={data} wide={wide} sub={sub} zone={zone} segment={segment} query={query} readonly={readonly} waModule={waModule} storeName={session?.store?.name} loadingMore={loadingMore}
          onSub={setSub} onZone={setZone} onSegment={setSegment} onQuery={setQuery} onClear={() => { setZone(''); setSegment(''); setQuery('') }}
          onMore={loadMore} onSaved={onSaved} opened={opened} onOpen={setOpened} />
      )}

      {toast && <div className="toast-fixed" role="status"><Ico.check /> {toast}</div>}
    </>
  )
}
