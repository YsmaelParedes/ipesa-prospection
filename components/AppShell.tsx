'use client'

import { apiFetch } from '@/lib/apiClient'


import { Suspense, useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import Link from '@/components/CachedLink'
import { useCachedQuery, useQueryEffect } from '@/lib/useCachedQuery'
import QueryBoundary from '@/components/QueryBoundary'
import SessionScope from '@/components/SessionScope'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { trackPath } from '@/lib/navTrail'
import { BrandLogo } from '@/components/Brand'
import GlobalSearch from '@/components/GlobalSearch'
import { AccountMenu, AccountSkeleton } from '@/components/AccountMenu'
import { PageCreate, QuickCreateFab, QuickCreateHost, QuickCreateMenu, type CreateKind } from '@/components/QuickCreate'
import { FirstStepsWidget } from '@/components/FirstStepsWidget'
import { ObservationButton, ObservationButtonShape } from '@/components/observations/ObservationButton'
import { ObservationDialog } from '@/components/observations/ObservationDialog'
import { ComposeDock } from '@/components/mail/ComposeDock'
import { MailWindowFrame } from '@/components/mail/MailWindowFrame'
import { toggleRail, useMailOnly, useRail } from '@/lib/appFrame'
import { useMailAccount } from '@/lib/mail/client'
import { useComposeState } from '@/lib/mail/composeStore'
import { onMailWindowRequest, useMailWindowOpen } from '@/lib/mail/mailWindow'
import type { MailCounts } from '@/lib/mail/types'
import { MENU_ICONS } from '@/components/menuIcons'
import { BASE_MENU, SideMenu, noClickRing, rememberMenu, useRememberedMenu, type MenuBadge } from '@/components/SideMenu'
import { APP_NAME } from '@/lib/brand'
import { invalidateSession, useSession } from '@/lib/profile'
import { changelogFor } from '@/lib/changelog'
import { useAppUpdate } from '@/lib/useAppUpdate'
import { SYSTEM_NOTICE } from '@/lib/systemNotice'
import { menuFor, menuPages, pageAt, type MenuPageId } from '@/lib/menu'
import { HELP_BASE } from '@/lib/helpDocs'
import { STATUS_LABELS, whatsappPendingTag } from '@/lib/stores'
import { reminderSubject, reminderTitle, type Reminder } from '@/lib/crm'
import { notifyDataChanged, openQuickCreate, useDataChanged } from '@/lib/crmEvents'
import { fmtDue, isDueToday, isOverdue } from '@/lib/datetime'
import { enableDevicePush, pushSupport, refreshDevicePush, resumeDevicePush, testDevicePush } from '@/lib/pushClient'
import { CopyGuard } from '@/components/CopyGuard'
import { useThemePref } from '@/components/ThemeMenu'
import { Sk, SkText } from '@/components/Skeleton'
import { RouteSkeleton } from '@/components/skeletons/RouteSkeleton'
import {
  Settings, Bell, Menu, Plus, CircleQuestionMark, CirclePlus, Check, ArrowUp, Sparkles, X, Wrench, Lock, BellOff, Search, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react'

/** Estado de los avisos push en este dispositivo. */
function pushStateOf(sub: PushSubscription | null): 'blocked' | 'off' | 'on' {
  if (sub) return 'on'
  return typeof Notification !== 'undefined' && Notification.permission === 'denied' ? 'blocked' : 'off'
}

/** Cada cuánto se vuelve a sugerir activar los avisos si alguien cerró la sugerencia. */
const PUSH_PROMPT_SNOOZE_MS = 7 * 86_400_000

/* ── Iconos (Lucide); los del menú están en SideMenu ── */
const Icon = {
  settings: Settings, bell: Bell, menu: Menu, plus: Plus, help: CircleQuestionMark, check: Check, arrowUp: ArrowUp,
  sparkles: Sparkles, close: X, wrench: Wrench, lock: Lock, bellOff: BellOff,
}

/* Barra de abajo del celular: lo de todos los días. Lo demás, en el menú. */
const BOTTOM: { id: MenuPageId; label: string; paths: MenuPageId[] }[] = [
  { id: 'inicio', label: 'Inicio', paths: ['inicio'] },
  { id: 'conversaciones', label: 'WhatsApp', paths: ['conversaciones'] },
  { id: 'contactos', label: 'Contactos', paths: ['contactos'] },
  { id: 'hoy', label: 'Comercial', paths: ['hoy', 'oportunidades'] },
  { id: 'agenda', label: 'Agenda', paths: ['agenda'] },
]

/** Todas las pantallas: el título de una que no está en el menú de esta persona. */
const FULL_MENU = menuFor({ isAdmin: true, modules: null, reports: true, mail: true, operator: true })

// Páginas tipo "app" que ocupan exactamente el alto de la pantalla
const FILL_ROUTES = ['/whatsapp', '/correo']
// Botón flotante (celular): qué crea en cada pantalla (en Inicio, a elegir)
const FAB_ROUTES: Record<string, CreateKind | undefined> = {
  '/': undefined, '/contactos': 'contact', '/comercial': 'contact', '/recordatorios': 'reminder', '/cotizaciones': 'quote', '/productos': 'product',
}
// Computadora: donde el renglón del título lleva el botón rojo que crea lo de la pantalla
const OWN_CREATE: Record<string, CreateKind | undefined> = { '/contactos': 'contact', '/recordatorios': 'reminder', '/cotizaciones': 'quote', '/productos': 'product' }
/** Lo que se crea en la pantalla. Hoy y Oportunidades comparten dirección: en Oportunidades, una cotización. */
const inOpportunities = (pathname: string, tab: string | null | undefined) => pathname === '/comercial' && tab === 'oportunidades'
const ownCreate = (pathname: string, tab: string | null | undefined) => (inOpportunities(pathname, tab) ? 'quote' : OWN_CREATE[pathname])
const fabCreate = (pathname: string, tab: string | null | undefined) => (inOpportunities(pathname, tab) ? 'quote' : FAB_ROUTES[pathname])
/** El catálogo solo lo cambian los administradores. */
const canCreate = (kind: CreateKind | undefined, isAdmin: boolean) => (kind === 'product' && !isAdmin ? undefined : kind)
const CREATE_WIDTH: Record<CreateKind, number> = { contact: 152, reminder: 182, quote: 166, product: 157 }
/** Mientras carga: lo que ocupan los botones de las pantallas que ponen los suyos (components/list/PageTools.tsx). */
const TOOLS_WIDTH: Record<string, number[]> = { '/campanas': [157], '/plantillas': [112, 157] }
// Inicio empieza con su propio saludo: ahí el título solo es para lectores de pantalla (ver también .own-head en globals.css)
const headClass = (pathname: string) => `page-head ${pathname === '/' ? 'sr-only' : ''}`

function AppShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // Versión nueva publicada: se instala sola al cambiar de pantalla, o con el aviso
  const update = useAppUpdate()
  const search   = useSearchParams()
  const router   = useRouter()
  // La ficha de un cliente regresa a la pantalla de la que se abrió (lib/navTrail)
  useEffect(() => { trackPath(search.size ? `${pathname}?${search}` : pathname) }, [pathname, search])
  const session  = useSession()
  const store    = session?.store ?? null
  const displayName = session?.user.name || ''
  // En Litro solo entra el administrador principal: a los demás no se les ofrece nada
  // que abrir ni se pide nada por ellos (el servidor lo niega y taparía el aviso)
  const onHold      = !!session?.litroBlocked
  // El tema sigue al equipo y a las otras ventanas aunque el menú de la cuenta esté cerrado
  useThemePref()

  const [drawerOpen,    setDrawerOpen]    = useState(false)
  const [bellOpen,      setBellOpen]      = useState(false)
  const [reminders,     setReminders]     = useState<Reminder[]>([])
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [whatsNewOpen,  setWhatsNewOpen]  = useState(false)
  const [observing,     setObserving]     = useState(false)
  const [noticeVisible, setNoticeVisible] = useState(false)
  const [waUnread,      setWaUnread]      = useState(0)
  // Litro con número conectado: los chats siguen llegando, pero se ven con candado
  const [waLocked,      setWaLocked]      = useState(false)
  const [commercialDue, setCommercialDue] = useState(0)
  const [pushState,     setPushState]     = useState<'unsupported' | 'ios-install' | 'blocked' | 'off' | 'on'>('unsupported')
  const [pushPrompt,    setPushPrompt]    = useState(false)
  const [pushBusy,      setPushBusy]      = useState(false)
  const [now,           setNow]           = useState(() => new Date())

  const swRegRef    = useRef<ServiceWorkerRegistration | null>(null)
  const notifiedRef = useRef<Set<string>>(new Set())  // IDs ya notificados esta sesión
  const bellRef      = useRef<HTMLDivElement>(null)

  /* Aviso de sistema en mejoras — banner descartable, ver lib/systemNotice.ts */
  useEffect(() => {
    if (!SYSTEM_NOTICE.active) return
    try {
      const dismissed = window.localStorage.getItem('crm:notice:dismissed')
      if (dismissed !== SYSTEM_NOTICE.id) setNoticeVisible(true)
    } catch {
      setNoticeVisible(true)
    }
  }, [])

  const dismissNotice = () => {
    setNoticeVisible(false)
    try { window.localStorage.setItem('crm:notice:dismissed', SYSTEM_NOTICE.id) } catch {}
  }

  // Las novedades no se abren solas: solo con el botón de la versión
  const closeWhatsNew = () => setWhatsNewOpen(false)
  // Novedades: solo lo que aplica a esta tienda (sin lo de módulos que no tiene)
  const notes = changelogFor(session?.store ? { ...session.store.modules, mail: !!session.store.mail?.section, cubeta: session.store.salesTeam } : null)

  /* Cerrar el menú lateral y la campana al navegar */
  const tab = search.get('tab')
  useEffect(() => { setDrawerOpen(false); setBellOpen(false) }, [pathname, tab])

  /* Botón "volver arriba" — visible tras scrollear hacia abajo */
  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 400)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  /* Sin tienda todavía, o un administrador no terminó de configurarla → asistente de alta */
  useEffect(() => {
    if (session && (!session.store || (session.isAdmin && !session.store.onboardingCompleted))) router.replace('/bienvenida')
  }, [session, router])

  /* Cambiar de tienda (solo si pertenece a varias) */
  const switchStore = async (storeId: string) => {
    if (storeId === store?.id) return
    const r = await apiFetch('/api/stores/switch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ storeId }),
    })
    if (r.ok) { invalidateSession(); window.location.href = '/' }
  }

  /* WhatsApp: conversaciones sin leer (menú + título de la pestaña) */
  const loadWaUnread = useCallback(() => {
    apiFetch('/api/whatsapp/unread')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && typeof d.unread === 'number') { setWaUnread(d.unread); setWaLocked(!!d.locked) } })
      .catch(() => {})
  }, [])
  useQueryEffect(() => { if (!onHold) loadWaUnread() }, [loadWaUnread, onHold])
  useEffect(() => {
    if (onHold) return
    window.addEventListener('crm:wa-unread-changed', loadWaUnread)
    return () => window.removeEventListener('crm:wa-unread-changed', loadWaUnread)
  }, [loadWaUnread, onHold])
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\)\s*/, '')
    document.title = waUnread > 0 ? `(${waUnread > 99 ? '99+' : waUnread}) ${base}` : base
  }, [waUnread, pathname])

  /* Correo: sin leer en Recibidos (solo con una cuenta conectada) */
  const mailAccount  = useMailAccount()
  const mailCounts   = useCachedQuery<MailCounts>(mailAccount.data?.account ? '/api/email/counts' : null)
  const mailUnread   = mailCounts.data?.inbox ?? 0
  // Con una ventana de redactar abierta, «Primeros pasos» se quita para no taparla
  const composing    = useComposeState().windows.length > 0
  // Correo en su propia ventana: el menú lo marca, y lo que se abre desde allá llega a esta
  const mailElsewhere = useMailWindowOpen()
  useEffect(() => onMailWindowRequest(href => router.push(href)), [router])
  const rail         = useRail()

  /* Sistema Comercial: los pendientes de hoy (número de «Hoy» en el menú) */
  const loadCommercialDue = useCallback(() => {
    apiFetch('/api/data/commercial/due')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && typeof d.due === 'number') setCommercialDue(d.due) })
      .catch(() => {})
  }, [])
  useQueryEffect(() => { if (!onHold) loadCommercialDue() }, [loadCommercialDue, onHold])
  useDataChanged(['contact', 'commercial'], loadCommercialDue)

  /* Observaciones de las tiendas sin revisar (solo quien opera la plataforma) */
  const newObservations = useCachedQuery<{ n: number }>(session?.operator && !onHold ? '/api/observations/new' : null).data?.n ?? 0
  const closeObservation = useCallback(() => setObserving(false), [])

  /* Service Worker (avisos push) — los ajustes viven en Configuración → Mi cuenta */
  const userId = session?.user.id
  const checkPush = useCallback(() => {
    const reg = swRegRef.current
    if (!reg) return
    reg.pushManager.getSubscription().then(sub => setPushState(pushStateOf(sub))).catch(() => {})
  }, [])
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      if (pushSupport() === 'ios-install') setPushState('ios-install')
      return
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(reg => {
      swRegRef.current = reg
      reg.pushManager.getSubscription().then(async found => {
        const sub = found && userId ? await refreshDevicePush(found) : found
        // Volvió a entrar quien los tenía activos aquí (al salir se dieron de baja): se reactivan solos
        if (!sub && userId && await resumeDevicePush(userId)) { setPushState('on'); return }
        setPushState(pushStateOf(sub))
        if (!sub) return
        // Re-guardar la suscripción para garantizar que quede ligada al usuario actual
        apiFetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sub.toJSON()),
        }).catch(() => {})
      })
    }).catch(err => console.warn('[SW]', err))
    window.addEventListener('crm:push-changed', checkPush)
    return () => window.removeEventListener('crm:push-changed', checkPush)
  }, [checkPush, userId])

  /* Sugerir activar los avisos en este dispositivo (cada uno se activa por separado;
     en iPhone, primero hay que instalar la app) */
  useEffect(() => {
    if (pushState !== 'off' && pushState !== 'ios-install') { setPushPrompt(false); return }
    try {
      const snoozed = Number(window.localStorage.getItem('crm:push-prompt:snoozed') || 0)
      setPushPrompt(Date.now() - snoozed > PUSH_PROMPT_SNOOZE_MS)
    } catch {
      setPushPrompt(true)
    }
  }, [pushState])

  const snoozePushPrompt = () => {
    setPushPrompt(false)
    try { window.localStorage.setItem('crm:push-prompt:snoozed', String(Date.now())) } catch {}
  }

  const enablePushHere = async () => {
    setPushBusy(true)
    try {
      const permission = await enableDevicePush()
      if (permission === 'granted') await testDevicePush()  // la prueba confirma que todo funciona
      else snoozePushPrompt()
    } catch (err) {
      console.warn('[push]', err)
      router.push('/configuracion?tab=avisos')  // ahí se ve el detalle del problema
    } finally {
      setPushBusy(false)
      checkPush()
    }
  }

  /* Recordatorios pendientes + notificación local si alguno vence ahora */
  const loadReminders = useCallback(async () => {
    try {
      const r = await apiFetch('/api/data/reminders')
      if (!r.ok) return
      const d = await r.json()
      const pending: Reminder[] = (d.reminders || []).filter((rem: Reminder) => !rem.completado)
      setReminders(pending)
      setNow(new Date())

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && swRegRef.current) {
        const t = Date.now()
        for (const rem of pending) {
          const due = new Date(rem.fecha_recordatorio).getTime()
          // Vence en los próximos 65 s o venció hace menos de 65 s, y no notificado aún
          if (Math.abs(due - t) <= 65_000 && !notifiedRef.current.has(rem.id)) {
            notifiedRef.current.add(rem.id)
            // Misma etiqueta que el aviso del servidor: si llegan los dos, uno reemplaza al otro
            swRegRef.current.showNotification(due <= t ? 'Recordatorio vencido' : 'Recordatorio próximo', {
              body: reminderTitle(rem),
              icon: '/icon-192.png',
              badge: '/badge-96.png',
              tag: `rem-${rem.id}`,
              requireInteraction: true,
              data: { url: '/recordatorios' },
            })
          }
        }
      }
    } catch {}
  }, [])
  useQueryEffect(() => { if (!onHold) loadReminders() }, [loadReminders, onHold])
  useDataChanged(['reminder'], loadReminders)

  /* Cerrar campana con clic fuera o Escape */
  useEffect(() => {
    if (!bellOpen) return
    const onDown = (e: MouseEvent) => { if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBellOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [bellOpen])

  const completeReminder = async (id: string) => {
    const r = await apiFetch(`/api/data/reminders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completado: true }),
    })
    if (r.ok) {
      setReminders(prev => prev.filter(x => x.id !== id))
      notifyDataChanged('reminder')
    }
  }

  const fill         = FILL_ROUTES.some(r => pathname.startsWith(r))
  // Menú según los módulos activos de la tienda (mientras carga, todo visible).
  // WhatsApp apagado se le muestra al administrador como "Por activar" para ofrecerlo.
  const waOff        = !!store && !store.modules.whatsapp
  const mailOn       = !!store?.mail?.section
  const entries      = onHold ? [] : menuFor({ isAdmin: !!session?.isAdmin, modules: store?.modules ?? null, reports: store?.reports ?? true, mail: mailOn, locks: store?.locks, operator: session?.operator })
  const active       = pageAt(entries, pathname, tab)
  const titlePage    = active ?? pageAt(FULL_MENU, pathname, tab)
  useEffect(() => {
    if (session && store && !onHold) rememberMenu({ isAdmin: !!session.isAdmin, modules: store.modules, reports: store.reports, mail: !!store.mail?.section, locks: store.locks, operator: session.operator })
  }, [session, store, onHold])
  const pages        = menuPages(entries)
  const readonly     = store?.access === 'readonly'
  // Stripe no pudo cobrar: los administradores ven el aviso para actualizar la tarjeta
  const paymentIssue = !!session?.isAdmin && !!store?.subscription && (store.subscription.status === 'past_due' || store.subscription.status === 'unpaid')
  // Prueba de Cubeta de una tienda nueva: el administrador ve cuántos días le quedan
  const trialDaysLeft = session?.isAdmin && store?.trialEndsAt && !readonly
    ? Math.max(1, Math.ceil((new Date(store.trialEndsAt).getTime() - Date.now()) / 86_400_000)) : null
  const create       = canCreate(ownCreate(pathname, tab), !!session?.isAdmin)
  const fabKind      = canCreate(fabCreate(pathname, tab), !!session?.isAdmin)
  const showFab      = !readonly && !onHold && pathname in FAB_ROUTES && (pathname === '/' || !!fabKind)

  // Lo que toca hoy (vencidos + hoy): contador de la campana y de Agenda
  const dueCount = reminders.filter(r => isDueToday(r.fecha_recordatorio, now)).length
  const badgeFor = (id: MenuPageId): MenuBadge | null =>
    id === 'conversaciones' && waUnread > 0 ? { n: waUnread, cls: waLocked ? 'lock' : 'wa' }
    : id === 'agenda' && dueCount > 0 ? { n: dueCount, cls: 'due' }
    : id === 'hoy' && commercialDue > 0 ? { n: commercialDue, cls: 'due' }
    : id === 'correo' && mailUnread > 0 ? { n: mailUnread, cls: 'due' }
    : id === 'observaciones' && newObservations > 0 ? { n: newObservations, cls: 'due' }
    : null
  // En Cubeta, mientras no esté conectado: "Por activar". Sin el plan que lo incluye (Litro), un candado
  const waTag = store ? whatsappPendingTag(store) : null
  const pendingSetup = (id: MenuPageId) => id === 'conversaciones' && waOff

  // La tienda con su logo; sin él, el de Matices
  const logo = store?.logoUrl
    ? <img src={store.logoUrl} alt={store.name} width={480} height={209} className="brand-logo" />
    : <BrandLogo />
  const inConfig = active?.id === 'configuracion'
  const account = (up: boolean) => session && (
    <AccountMenu session={session} up={up} onHold={onHold} onSwitch={switchStore} onNews={() => { setDrawerOpen(false); setWhatsNewOpen(true) }} />
  )

  return (
    <div className={`app ${fill ? 'app--fill' : ''}`}>
      <div className="brand-line" aria-hidden="true" />
      <div className={`sidebar-scrim ${drawerOpen ? 'open' : ''}`} onClick={() => setDrawerOpen(false)} />

      {/* ── Barra de arriba: lo mismo en todas las pantallas ── */}
      <header className="topbar">
        <button className="menu-btn" onClick={() => setDrawerOpen(true)} aria-label="Abrir menú">
          <Icon.menu />
        </button>
        <Link href="/" className="topbar-brand" aria-label={`${store?.logoUrl ? store.name : APP_NAME}, ir a Inicio`}>{logo}</Link>
        <div className="topbar-brand-mini"><BrandLogo /></div>

        {!onHold && <GlobalSearch />}

        <div className="topbar-actions">
          {/* También en solo lectura: contar qué falla no cambia nada de la tienda */}
          {store && !onHold && <ObservationButton onClick={() => setObserving(true)} />}
          {!readonly && !onHold && <QuickCreateMenu />}
          {/* Ayuda: el Centro de ayuda del sitio, en otra pestaña (desde ahí se escribe a soporte con la tienda ya identificada) */}
          <a className="btn-icon hide-sm" href={HELP_BASE} target="_blank" rel="noopener" aria-label="Ayuda" title="Ayuda"><Icon.help aria-hidden="true" /></a>
          {!onHold && <Link href="/configuracion" className="btn-icon hide-sm" aria-label="Configuración" title="Configuración" aria-current={inConfig ? 'page' : undefined}><Icon.settings aria-hidden="true" /></Link>}

          {/* Campana: recordatorios pendientes */}
          {!onHold && <div className="bell-wrap" ref={bellRef}>
            <button className="btn-icon" title="Recordatorios" aria-label={`Recordatorios${dueCount ? `: ${dueCount} para hoy` : ''}`} aria-expanded={bellOpen}
              onClick={() => { setBellOpen(o => !o); setNow(new Date()) }}>
              <Icon.bell aria-hidden="true" style={dueCount > 0 ? { color: 'var(--brand-ink)' } : undefined} />
              {dueCount > 0 && <span className="bell-badge">{dueCount > 9 ? '9+' : dueCount}</span>}
            </button>

            {bellOpen && (
              <div className="notif-panel">
                <div className="notif-head">
                  Recordatorios
                  <span className="notif-head-sub">{reminders.length ? `${reminders.length} pendiente${reminders.length !== 1 ? 's' : ''}` : ''}</span>
                  {!readonly && (
                    <button className="notif-new" onClick={() => { setBellOpen(false); openQuickCreate({ kind: 'reminder' }) }}>
                      <Icon.plus style={{ width: 12, height: 12 }} /> Nuevo
                    </button>
                  )}
                </div>

                {reminders.length === 0 ? (
                  <div className="notif-empty">
                    <Icon.check style={{ width: 28, height: 28, color: 'var(--success)', opacity: 0.5, display: 'block', margin: '0 auto 10px' }} />
                    Sin recordatorios pendientes
                  </div>
                ) : (
                  reminders.slice(0, 8).map(r => {
                    const overdue = isOverdue(r.fecha_recordatorio, now)
                    const subject = reminderSubject(r)
                    return (
                      <div className="notif-row" key={r.id}>
                        <span className="notif-dot" style={{ background: overdue ? 'var(--brand)' : isDueToday(r.fecha_recordatorio, now) ? 'var(--warning-fill)' : 'var(--c-cyan)' }}></span>
                        <div className="notif-info">
                          <div className="notif-lead">{reminderTitle(r)}</div>
                          {subject && <div className="notif-nota">{subject}</div>}
                          <div className="notif-time" style={{ color: overdue ? 'var(--brand-ink)' : undefined }}>{fmtDue(r.fecha_recordatorio, now)}</div>
                        </div>
                        {!readonly && <button className="notif-done with-icon" onClick={() => completeReminder(r.id)}><Icon.check style={{ width: 12, height: 12 }} strokeWidth={3} /> Listo</button>}
                      </div>
                    )
                  })
                )}

                <Link href="/recordatorios" className="notif-foot">
                  {reminders.length > 8 ? `Ver los ${reminders.length} en la Agenda →` : 'Abrir la Agenda →'}
                </Link>
                {(pushState === 'off' || pushState === 'blocked') && (
                  <Link href="/configuracion?tab=avisos" className="notif-push-hint">
                    <Icon.bellOff style={{ width: 14, height: 14, flexShrink: 0 }} />
                    {pushState === 'blocked'
                      ? 'Los avisos están bloqueados en este navegador. Ver cómo activarlos'
                      : 'Activa los avisos en este dispositivo para no perderte ninguno'}
                  </Link>
                )}
              </div>
            )}
          </div>}
          <span className="topbar-line hide-sm" aria-hidden="true" />
          {session && <div className="hide-sm">{account(false)}</div>}
        </div>
      </header>

      {/* ── Menú: a la izquierda; en el celular se abre encima ── */}
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`} {...noClickRing}>
        <div className="side-head">
          {logo}
          <button type="button" className="btn-icon" onClick={() => setDrawerOpen(false)} aria-label="Cerrar menú"><Icon.close aria-hidden="true" /></button>
        </div>
        <SideMenu entries={entries} active={active} at={{ pathname, search: new URLSearchParams(search) }} badgeOf={badgeFor}
          pending={id => pendingSetup(id) ? waTag : undefined} elsewhere={mailElsewhere ? 'correo' : null} onNavigate={() => setDrawerOpen(false)} />
        {/* Computadora: deja el menú en una tira de íconos, como se quede en este equipo */}
        {!onHold && <div className="side-foot">
          <button type="button" className="nav-item" onClick={toggleRail} {...(rail ? { title: 'Mostrar menú', 'aria-label': 'Mostrar menú' } : {})}>
            <PanelLeftClose className="nav-icon in-full" aria-hidden="true" /><PanelLeftOpen className="nav-icon in-rail" aria-hidden="true" />
            <span>Esconder menú</span>
          </button>
        </div>}
        {store && !onHold && <ObservationButton inMenu onClick={() => { setDrawerOpen(false); setObserving(true) }} />}
        {/* Celular: la cuenta, Configuración y Ayuda, siempre a la vista al pie */}
        <div className="side-me">
          {session && account(true)}
          {!onHold && <Link href="/configuracion" className="btn-icon" aria-label="Configuración" aria-current={inConfig ? 'page' : undefined}><Icon.settings aria-hidden="true" /></Link>}
          <a className="btn-icon" href={HELP_BASE} target="_blank" rel="noopener" aria-label="Ayuda"><Icon.help aria-hidden="true" /></a>
        </div>
      </aside>

      {/* ── La pantalla ── */}
      <main className={`main ${fill ? 'main--fill' : ''}`}>
        {update.latest && (
          <div className="plan-banner push" role="status">
            <Icon.sparkles style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span>
              <strong>Hay una versión nueva de {APP_NAME} (v{update.latest}).</strong>{' '}
              Se instala sola al cambiar de pantalla, o actualiza ahora.
            </span>
            <button className="plan-banner-cta" onClick={update.reload}>Actualizar</button>
          </div>
        )}
        {readonly && store && (
          <div className="plan-banner readonly" role="status">
            <Icon.lock style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span>
              <strong>Modo solo lectura.</strong>{' '}
              Tu tienda está {STATUS_LABELS[store.status].toLowerCase()}: puedes consultar y exportar tu información, pero no registrar cambios.
            </span>
            <Link href="/configuracion?tab=plan" className="plan-banner-cta">Ver plan</Link>
          </div>
        )}
        {paymentIssue && store && (
          <div className="plan-banner readonly" role="status">
            <Icon.lock style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span>
              <strong>No pudimos cobrar tu plan {store.planLabel}.</strong>{' '}
              Actualiza tu tarjeta para no perderlo; si el cobro no pasa, tu tienda vuelve al plan Litro.
            </span>
            <Link href="/configuracion?tab=plan" className="plan-banner-cta">Actualizar tarjeta</Link>
          </div>
        )}
        {trialDaysLeft && store?.trialEndsAt && !pathname.startsWith('/configuracion') && (
          <div className="plan-banner trial" role="status">
            <Icon.sparkles style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span>
              <strong>Estás probando Cubeta gratis.</strong>{' '}
              {trialDaysLeft === 1 ? 'Te queda 1 día' : `Te quedan ${trialDaysLeft} días`} (hasta el {new Date(store.trialEndsAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}).
              Después eliges tu plan o sigues en Litro, sin perder nada.
            </span>
            <Link href="/configuracion?tab=plan" className="plan-banner-cta">Elegir plan</Link>
          </div>
        )}

        {pushPrompt && !onHold && (
          <div className="plan-banner push" role="status">
            <Icon.bell style={{ width: 16, height: 16, flexShrink: 0 }} />
            {pushState === 'ios-install' ? (
              <span>
                <strong>Para recibir avisos en este iPhone</strong>, agrega la app a tu pantalla de inicio: toca Compartir
                y luego «Agregar a inicio». Ábrela desde ese ícono y activa los avisos.
              </span>
            ) : (
              <>
                <span>
                  <strong>Activa los avisos en este dispositivo</strong> para que te lleguen tus recordatorios a su hora{store?.modules.whatsapp ? ' y los mensajes de tus clientes' : ''}.
                </span>
                <button className="plan-banner-cta" onClick={enablePushHere} disabled={pushBusy}>{pushBusy ? '…' : 'Activar'}</button>
              </>
            )}
            <button className="plan-banner-close" onClick={snoozePushPrompt} title="Ahora no" aria-label="Ahora no">
              <Icon.close style={{ width: 14, height: 14 }} />
            </button>
          </div>
        )}

        {noticeVisible && (
          <div className="system-notice">
            <Icon.wrench style={{ width: 15, height: 15, flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{SYSTEM_NOTICE.message}</span>
            <button onClick={dismissNotice} title="Cerrar" aria-label="Cerrar aviso">
              <Icon.close style={{ width: 15, height: 15 }} />
            </button>
          </div>
        )}

        <div className="sheet">
          <div className={headClass(pathname)}>
            <h1>{titlePage?.label ?? APP_NAME}</h1>
            <div id="page-count" className="page-count" />
            <div className="page-tools">
              {/* Lo propio de la pantalla: el menú ⋮, «¿Cómo funciona?»… (components/list/PageTools.tsx) */}
              <div id="page-slot" className="page-slot" />
              {create && !readonly && !onHold && <PageCreate kind={create} />}
            </div>
          </div>
          <div className="content">{onHold && store ? <LitroNotice storeName={store.name} /> : <QueryBoundary>{children}</QueryBoundary>}</div>
        </div>
      </main>

      {/* ── Bottom nav (celular) ── */}
      {pages.length > 0 && <nav className="bottom-nav" aria-label="Navegación principal">
        {BOTTOM.filter(b => pages.some(p => p.id === b.id)).map(b => {
          const Ic = MENU_ICONS[b.id]
          const page = pages.find(p => p.id === b.id)!
          // El número de Hoy solo va en el menú: aquí no cabe otro
          const badge = b.id === 'hoy' ? null : badgeFor(b.id)
          const on = !!active && b.paths.includes(active.id)
          return (
            <Link key={b.id} href={page.path} data-tour={`nav-${b.id}`} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
              <Ic />
              <span>{b.label}</span>
              {badge && <span className={`bn-badge ${badge.cls}`}>{badge.n > 99 ? '99+' : badge.n}</span>}
              {pendingSetup(b.id) && !badge && <span className="bn-badge off" title={waTag ?? 'Viene en Cubeta'}><span className="sr-only">{waTag ?? 'Viene en Cubeta'}</span></span>}
            </Link>
          )
        })}
      </nav>}

      {/* ── Crear (celular) y formularios de alta compartidos ── */}
      {showFab && <QuickCreateFab kind={fabKind} />}
      <QuickCreateHost />

      {/* ── Observaciones: se queda montada para no perder lo escrito al cambiar de pantalla ── */}
      {store && !onHold && <ObservationDialog open={observing} onClose={closeObservation} />}

      {/* ── Correo: ventanas de redactar que siguen abiertas en todas las secciones ── */}
      {mailOn && <ComposeDock />}

      {/* ── Primeros pasos: abajo a la derecha hasta terminarlos ── */}
      {!onHold && !composing && <FirstStepsWidget fab={showFab} />}

      {/* Vendedores: sin seleccionar/copiar/imprimir y con marca de agua (administradores, sin restricción) */}
      <CopyGuard
        active={!!store && !!session && !session.isAdmin}
        label={[displayName || session?.user.email, store?.name].filter(Boolean).join(' · ')}
      />

      {/* ── Volver arriba ── */}
      {!fill && (
        <button
          className={`scroll-top-btn ${showScrollTop ? 'visible' : ''}`}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Volver arriba"
          title="Volver arriba"
          tabIndex={showScrollTop ? 0 : -1}
        >
          <Icon.arrowUp />
        </button>
      )}

      {/* ── Novedades — notas de versión ── */}
      {whatsNewOpen && (
        <div className="modal" onClick={closeWhatsNew}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="with-icon" style={{ gap: 8 }}><Icon.sparkles style={{ width: 18, height: 18, color: 'var(--brand-ink)' }} /> Novedades</h3>
              <button className="modal-close btn-icon" onClick={closeWhatsNew} aria-label="Cerrar"><Icon.close style={{ width: 16, height: 16 }} /></button>
            </div>
            <div className="modal-body">
              {notes.map((entry, i) => (
                <div key={entry.version} style={{ marginBottom: i < notes.length - 1 ? 22 : 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink)', marginBottom: 2 }}>{entry.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10 }}>Versión {entry.version} · {entry.date}</div>
                  <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {entry.items.map((it, j) => (
                      <li key={j} style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.5 }}>{it}</li>
                    ))}
                  </ul>
                  {i < notes.length - 1 && <div style={{ borderTop: '1px solid var(--line)', marginTop: 22 }} />}
                </div>
              ))}
            </div>
            <div className="modal-foot">
              <button className="btn btn-primary" onClick={closeWhatsNew}>Entendido</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SessionScope fallback={<AppFrameSkeleton />}>
      <Suspense fallback={<AppFrameSkeleton />}><Frame>{children}</Frame></Suspense>
    </SessionScope>
  )
}

/** El marco de siempre o, en la ventana de Correo, solo el correo. */
function Frame({ children }: { children: React.ReactNode }) {
  const mailOnly = useMailOnly(usePathname())
  return mailOnly ? <MailWindowFrame>{children}</MailWindowFrame> : <AppShellContent>{children}</AppShellContent>
}

const noSubscribe = () => () => {}

/**
 * La app mientras se comprueba la sesión: el mismo menú y la misma barra de
 * arriba (con lo fijo ya visible) y, en el centro, el skeleton de la sección
 * a la que se entró. Antes era una pantalla en blanco con «Comprobando sesión…».
 */
function AppFrameSkeleton() {
  const pathname = usePathname()
  // La dirección completa (?tab=) solo se sabe en el navegador. Sin useSearchParams: un
  // Suspense aquí mandaría la pantalla dos veces en el HTML y dejaría una copia oculta.
  const query    = useSyncExternalStore(noSubscribe, () => window.location.search, () => null)
  const search   = query === null ? null : new URLSearchParams(query)
  const fill     = FILL_ROUTES.some(r => pathname.startsWith(r))
  const entries  = useRememberedMenu()
  const tab      = search?.get('tab') ?? null
  const active   = pageAt(entries, pathname, tab)
  const page     = active ?? pageAt(FULL_MENU, pathname, tab)
  // Hoy y Oportunidades comparten dirección: mientras no se sepa cuál es, el título va en gris
  const create   = ownCreate(pathname, tab)
  const tools    = create ? [CREATE_WIDTH[create]] : TOOLS_WIDTH[pathname] ?? []
  const unsure   = !search && menuPages(entries).filter(p => p.path === page?.path).length > 1
  return (
    <div className={`app ${fill ? 'app--fill' : ''}`}>
      <div className="brand-line" aria-hidden="true" />
      <header className="topbar">
        <span className="menu-btn" aria-hidden="true"><Icon.menu /></span>
        <div className="topbar-brand"><BrandLogo /></div>
        <div className="topbar-brand-mini"><BrandLogo /></div>
        <div className="gsearch" aria-hidden="true"><div className="gsearch-input"><Search /><input placeholder="Buscar cliente…" disabled tabIndex={-1} /><kbd className="gsearch-shortcut">/</kbd></div></div>
        <span className="btn-icon gsearch-mobile-btn" aria-hidden="true"><Search /></span>
        <div className="topbar-actions" aria-hidden="true">
          <ObservationButtonShape />
          <span className="btn-icon hide-sm"><CirclePlus /></span>
          <span className="btn-icon hide-sm"><Icon.help /></span>
          <span className="btn-icon hide-sm"><Icon.settings /></span>
          <span className="btn-icon"><Icon.bell /></span>
          <span className="topbar-line hide-sm" />
          <div className="hide-sm"><AccountSkeleton /></div>
        </div>
      </header>
      <aside className="sidebar">
        <SideMenu entries={entries} active={search ? active : null} at={{ pathname, search: search ?? new URLSearchParams() }} badgeOf={() => null} />
        <div className="side-foot" aria-hidden="true">
          <span className="nav-item"><PanelLeftClose className="nav-icon in-full" /><PanelLeftOpen className="nav-icon in-rail" /><span>Esconder menú</span></span>
        </div>
      </aside>

      <main className={`main ${fill ? 'main--fill' : ''}`}>
        <div className="sheet">
          <div className={headClass(pathname)}>
            <h1>{unsure ? <SkText w={130} /> : page?.label ?? APP_NAME}</h1>
            {tools.length > 0 && <div className="page-count"><SkText w={96} inline /></div>}
            <div className="page-tools" aria-hidden="true">{tools.map(w => <Sk key={w} w={w} h={36} r={6} />)}</div>
          </div>
          <div className="content"><RouteSkeleton pathname={pathname} tab={tab} /></div>
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        {BOTTOM.map(b => {
          const Ic = MENU_ICONS[b.id]
          const on = !!active && b.paths.includes(active.id)
          return (
            <Link key={b.id} href={menuPages(BASE_MENU).find(p => p.id === b.id)!.path} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>
              <Ic /><span>{b.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

/** Plan Litro: solo entra el administrador. Los vendedores ven esto en lugar de la app. */
function LitroNotice({ storeName }: { storeName: string }) {
  return (
    <div className="plan-locked" role="status">
      <h2>Tu tienda está en el plan Litro</h2>
      <p>
        {storeName} pasó al plan gratis, que solo incluye al administrador. Tus contactos y pendientes siguen guardados.
      </p>
      <p><strong>Pídele a tu administrador que active Cubeta</strong> para volver a entrar.</p>
      <button className="btn btn-ghost" onClick={() => { invalidateSession(); window.location.reload() }}>Volver a revisar</button>
    </div>
  )
}
