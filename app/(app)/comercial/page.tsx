'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { apiFetch, cachedQueryData } from '@/lib/apiClient'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'
import { useSession } from '@/lib/profile'
import { notifyDataChanged, useDataChanged } from '@/lib/crmEvents'
import type { CommercialContact } from '@/lib/commercial'
import { HoyView, type Opened, type Sub } from './HoyView'
import { CarteraView } from './CarteraView'
import { OportunidadesView } from './OportunidadesView'
import { ContactPanel } from './ContactPanel'
import { GuideButton, useGuide } from '@/components/GuideModal'
import { LoadFailed } from '@/components/LoadFailed'
import { CommercialTour } from './CommercialTour'
import { commercialTour, type CommercialStep } from './tourSteps'
import { Ico, bizName, useWide, whenPhrase, type TodayData } from './ui'
import s from './comercial.module.css'
import { CarteraSkeleton, ClientPageSkeleton, HoySkeleton, OportunidadesSkeleton } from './Skeletons'

const PATH = '/api/data/commercial'
/** Prospectos nuevos por página y lo más que se pide de una vez (igual que el servidor). */
const FRESH_PAGE = 30
const MAX_FRESH = 300
type Tab = 'hoy' | 'cartera' | 'oportunidades'
const TAB_KEYS: Tab[] = ['hoy', 'cartera', 'oportunidades']
const tabHref = (t: Tab) => t === 'hoy' ? '/comercial' : `/comercial?tab=${t}`
/** La página de un cliente, sobre la pantalla en la que se abrió. */
const clientHref = (t: Tab, id: string) => `${tabHref(t)}${t === 'hoy' ? '?' : '&'}id=${encodeURIComponent(id)}`
const BACK_LABEL: Record<Tab, string> = { hoy: 'Hoy', cartera: 'Cartera', oportunidades: 'Oportunidades' }
/** Pestañas que se mudaron a Reportes (enlaces viejos y avisos). */
const MOVED: Record<string, string> = { actividad: 'equipo', equipo: 'equipo', acumulado: 'desempeno' }

export default function ComercialPage() {
  // ?id= abre un contacto (desde el buscador, Inicio, Contactos o WhatsApp); ?tab= abre Cartera u Oportunidades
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
  // La pantalla (Hoy, Cartera u Oportunidades) vive en la dirección: la cambian el menú y,
  // en el celular, las pestañas. Un cliente (?id=) se ve como página en lugar de la lista.
  const wanted = params.get('tab')
  const urlTab: Tab | null = TAB_KEYS.find(k => k === wanted) ?? (deepId ? null : 'hoy')
  const [tab, setTabState] = useState<Tab>(urlTab ?? 'hoy')
  const [seenTab, setSeenTab] = useState(urlTab)
  // Con qué se abrió el cliente (Llamar, «Ganada» con su monto…); la página la manda ?id=
  const [client, setClient] = useState<Opened | null>(null)
  const clientOpts: Opened | null = deepId ? (client?.id === deepId ? client : { id: deepId }) : null
  // Al salir de la página se olvida con qué se abrió (si luego se abre desde el buscador, va limpio)
  const [seenId, setSeenId] = useState(deepId)
  if (deepId !== seenId) {
    setSeenId(deepId)
    if (!deepId) setClient(null)
  }
  if (urlTab !== seenTab) {
    setSeenTab(urlTab)
    if (urlTab && urlTab !== tab) { setTabState(urlTab); setClient(null) }
  }
  const tabRef = useRef(tab)
  tabRef.current = tab
  const setTab = useCallback((t: Tab) => {
    if (t === tabRef.current) return
    setTabState(t)
    router.replace(tabHref(t), { scroll: false })
  }, [router])
  // Actividad diaria y Acumulado ahora están en Reportes
  const moved = wanted ? MOVED[wanted] : undefined
  useEffect(() => { if (moved) router.replace(`/reportes?tab=${moved}`) }, [moved, router])
  const [sub, setSub] = useState<Sub>('pend')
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
  // Si la ficha se abre estando en Cartera u Oportunidades, la dirección lo dice (y el menú las marca)
  useEffect(() => {
    if (deepId && !wanted && tabRef.current !== 'hoy') router.replace(`${tabHref(tabRef.current)}&id=${encodeURIComponent(deepId)}`, { scroll: false })
  }, [deepId, wanted, router])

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
      // Sigue en Nuevos / Para visita mientras nadie lo trabaje y sea tuyo o sin asignar
      const untouched = (x: CommercialContact) => !x.last_activity_at && (!x.owner_id || x.owner_id === d.uid)
      const stays = (x: CommercialContact) => x.next_action_at !== null && x.next_action_at <= d.today && x.commercial_status !== 'depurar'
      return {
        ...d,
        due: stays(c) ? d.due.map(x => x.id === c.id ? { ...x, ...c } : x) : d.due.filter(x => x.id !== c.id),
        dueTotal: !stays(c) && d.due.some(x => x.id === c.id) ? Math.max(0, d.dueTotal - 1) : d.dueTotal,
        fresh: d.fresh.filter(x => x.id !== c.id || (untouched(c) && !c.next_action_at)),
        visit: d.visit.filter(x => x.id !== c.id || untouched(c)),
        found: d.found && d.found.map(x => x.id === c.id ? { ...x, ...c } : x),
      }
    })
    // Dice a dónde se fue: vuelve en su fecha a Pendientes y a la Agenda
    showToast(c.next_action_at && today && c.commercial_status !== 'depurar'
      ? `${bizName(c)}: ${what} · vuelve ${whenPhrase(c.next_action_at, today)}, también en tu Agenda`
      : `${bizName(c)}: ${what}`)
    notifyDataChanged('commercial')
  }, [showToast, today])

  // Abrir un cliente de Cartera u Oportunidades: su página entra al historial, así Atrás regresa a la lista
  const openedHere = useRef<string | null>(null)
  const listScroll = useRef(0)
  const openClient = useCallback((o: Opened) => {
    listScroll.current = window.scrollY
    openedHere.current = o.id
    setClient(o)
    router.push(clientHref(tabRef.current, o.id), { scroll: false })
  }, [router])
  const closeClient = useCallback(() => {
    if (!deepId) return
    // Abierto desde la lista: Atrás deja el historial como estaba; si no (buscador, Agenda, enlace), a la lista
    if (openedHere.current === deepId) router.back()
    else router.replace(tabHref(tabRef.current), { scroll: false })
  }, [deepId, router])
  // La página del cliente empieza arriba; al regresar, la lista vuelve a donde iba
  useEffect(() => {
    if (deepId) { window.scrollTo(0, 0); return }
    // Ya en la lista (con «←» o con Atrás): la próxima vez que llegue un cliente por el buscador, «←» no hace Atrás
    openedHere.current = null
    if (listScroll.current) { window.scrollTo(0, listScroll.current); listScroll.current = 0 }
  }, [deepId])

  const salesTeam = !!data?.salesTeam
  const reports = !!data?.reports
  const isAdmin = !!data?.isAdmin
  // Oportunidades viene en todos los planes. Lo del equipo está en Reportes.
  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: 'hoy', label: 'Hoy', count: data?.dueTotal },
    { key: 'cartera', label: 'Cartera' },
    { key: 'oportunidades', label: 'Oportunidades' },
  ]
  const current: Tab = TABS.some(t => t.key === tab) ? tab : 'hoy'
  // Sin datos y con error, se ve el aviso para reintentar aunque se haya pedido un cliente
  const failed = !data && !!loadError && !loading
  // Recorrido: solo la primera vez (no si se llegó directo a una ficha). Clave
  // nueva para que también lo vea una vez quien ya vio la guía anterior.
  const guide = useGuide('comercial-recorrido', !loading && !!data && !deepId)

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
  // «¿Cómo funciona?» va en la barra de arriba; en el celular, junto a las pestañas
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById('topbar-slot')) }, [])
  // La primera vez sale sola: también hay que recordar cómo estaba la pantalla
  useEffect(() => {
    if (guide.open && !beforeTour.current) beforeTour.current = { tab, sub, opened }
  }, [guide.open, tab, sub, opened])

  return (
    <>
      {slot && !clientOpts && createPortal(<GuideButton onClick={startTour} />, slot)}
      {/* La lista se queda (escondida) mientras se ve un cliente: al regresar sigue con sus filtros */}
      <div hidden={!!clientOpts && !failed}>
      <div className={`${s.tabsRow} page-tabs`}>
        <div className={s.tabs} role="tablist" aria-label="Sistema Comercial" data-tour="tabs">
          {TABS.map(t => (
            <button key={t.key} role="tab" aria-selected={current === t.key} className={`${s.tab} ${s.press}`} onClick={() => setTab(t.key)} data-tour={`tab-${t.key}`}>
              {t.label}{t.count ? <span className={`${s.tabCount} ${s.num}`}>{t.count}</span> : null}
            </button>
          ))}
        </div>
        <GuideButton onClick={startTour} />
      </div>
      {guide.open && data && (
        <CommercialTour
          steps={commercialTour({ salesTeam, readonly, clientId: tourClient?.id })}
          onStep={step => prepareStep(step as CommercialStep)}
          onClose={endTour} />
      )}

      {!data && loadError && !loading ? (
        <LoadFailed message={loadError} onRetry={() => { setLoading(true); load() }} />
      ) : loading || !data ? (
        // La pestaña pedida (?tab=) con la forma que tendrá; las demás pestañas aparecen al cargar
        tab === 'cartera' ? <CarteraSkeleton />
          : tab === 'oportunidades' ? <OportunidadesSkeleton />
          : <HoySkeleton />
      ) : current === 'hoy' ? (
        <HoyView data={data} wide={wide} sub={sub} zone={zone} segment={segment} query={query} readonly={readonly} waModule={waModule} storeName={session?.store?.name} loadingMore={loadingMore}
          onSub={setSub} onZone={setZone} onSegment={setSegment} onQuery={setQuery} onClear={() => { setZone(''); setSegment(''); setQuery('') }}
          onMore={loadMore} onSaved={onSaved} opened={opened} onOpen={setOpened} />
      ) : current === 'cartera' ? (
        <CarteraView uid={data.uid} isAdmin={isAdmin && salesTeam} zones={data.zones} segments={data.segments ?? []}
          zone={zone} segment={segment} onZone={setZone} onSegment={setSegment} onOpen={openClient} />
      ) : (
        <OportunidadesView isAdmin={isAdmin} reports={reports} segments={data.segments ?? []} onOpen={openClient} />
      )}
      </div>

      {clientOpts && (data ? (
        <ContactPanel key={`${clientOpts.id}-${clientOpts.result ?? ''}`} contactId={clientOpts.id} today={data.today} variant="page" backLabel={BACK_LABEL[current]}
          readonly={readonly} waModule={waModule} storeName={session?.store?.name} uid={data.uid} kind={clientOpts.kind} result={clientOpts.result} amount={clientOpts.amount}
          onSaved={onSaved} onRegistered={closeClient} onClose={closeClient} />
      ) : !failed && <ClientPageSkeleton backLabel={BACK_LABEL[tab]} onBack={closeClient} />)}

      {toast && <div className="toast-fixed"><Ico.check /> {toast}</div>}
    </>
  )
}
