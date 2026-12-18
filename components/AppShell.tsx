'use client'

import { apiFetch } from '@/lib/apiClient'


import { Suspense, useState, useEffect, useRef, useCallback, useSyncExternalStore } from 'react'
import Link from '@/components/CachedLink'
import { useCachedQuery, useQueryEffect } from '@/lib/useCachedQuery'
import QueryBoundary from '@/components/QueryBoundary'
import SessionScope from '@/components/SessionScope'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { BrandLogo } from '@/components/Brand'
import GlobalSearch from '@/components/GlobalSearch'
import { QuickCreateFab, QuickCreateHost, QuickCreateMenu } from '@/components/QuickCreate'
import { FirstStepsWidget } from '@/components/FirstStepsWidget'
import { ComposeDock } from '@/components/mail/ComposeDock'
import { MailWindowFrame } from '@/components/mail/MailWindowFrame'
import { toggleRail, useMailOnly, useRail } from '@/lib/appFrame'
import { useMailAccount } from '@/lib/mail/client'
import { useComposeState } from '@/lib/mail/composeStore'
import { onMailWindowRequest, useMailWindowOpen } from '@/lib/mail/mailWindow'
import type { MailCounts } from '@/lib/mail/types'
import { BASE_MENU, MENU_ICONS, SideMenu, noClickRing, rememberMenu, useRememberedMenu, type MenuBadge } from '@/components/SideMenu'
import { APP_NAME, BRAND_MARK } from '@/lib/brand'
import { invalidateSession, useSession } from '@/lib/profile'
import { signOut } from '@/lib/signOut'
import { CURRENT_VERSION, changelogFor } from '@/lib/changelog'
import { useAppUpdate } from '@/lib/useAppUpdate'
import { SYSTEM_NOTICE } from '@/lib/systemNotice'
import { CONFIG_PAGE, menuFor, menuPages, pageAt, type MenuPageId } from '@/lib/menu'
import { HELP_BASE } from '@/lib/helpDocs'
import { ROLE_LABELS, STATUS_LABELS, whatsappPendingTag } from '@/lib/stores'
import { reminderSubject, reminderTitle, type Reminder } from '@/lib/crm'
import { notifyDataChanged, openQuickCreate, useDataChanged } from '@/lib/crmEvents'
import { fmtDue, isDueToday, isOverdue } from '@/lib/datetime'
import { enableDevicePush, pushSupport, refreshDevicePush, resumeDevicePush, testDevicePush } from '@/lib/pushClient'
import { CopyGuard } from '@/components/CopyGuard'
import { ThemeMenu } from '@/components/ThemeMenu'
import { Sk, SkCircle, SkText } from '@/components/Skeleton'
import { RouteSkeleton } from '@/components/skeletons/RouteSkeleton'
import {
  Settings, Bell, Menu, Plus, CircleHelp, LogOut, Check, ArrowUp, Sparkles, X, Wrench, Store, ChevronsUpDown, Lock, BellOff, Search, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react'

/** Estado de los avisos push en este dispositivo. */
function pushStateOf(sub: PushSubscription | null): 'blocked' | 'off' | 'on' {
  if (sub) return 'on'
  return typeof Notification !== 'undefined' && Notification.permission === 'denied' ? 'blocked' : 'off'
}

/** Cada cuánto se vuelve a sugerir activar los avisos si alguien cerró la sugerencia. */
const PUSH_PROMPT_SNOOZE_MS = 7 * 86_400_000

/* ── Iconos (Lucide); los del menú están en SideMenu ── */
type IconProps = { className?: string; style?: React.CSSProperties; strokeWidth?: number }
const Icon = {
  settings: Settings, bell: Bell, menu: Menu, plus: Plus, help: CircleHelp, logout: LogOut, check: Check, arrowUp: ArrowUp,
  sparkles: Sparkles, close: X, wrench: Wrench, store: Store, chevrons: ChevronsUpDown, lock: Lock, bellOff: BellOff,
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

/* Barra de abajo del celular: lo de todos los días. Lo demás, en el menú. */
const BOTTOM: { id: MenuPageId; label: string; paths: MenuPageId[] }[] = [
  { id: 'inicio', label: 'Inicio', paths: ['inicio'] },
  { id: 'conversaciones', label: 'WhatsApp', paths: ['conversaciones'] },
  { id: 'contactos', label: 'Contactos', paths: ['contactos'] },
  { id: 'hoy', label: 'Comercial', paths: ['hoy', 'cartera', 'oportunidades'] },
  { id: 'agenda', label: 'Agenda', paths: ['agenda'] },
]
const BOTTOM_ICONS = { inicio: MENU_ICONS.home, conversaciones: MENU_ICONS.whatsapp, contactos: MENU_ICONS.contacts, hoy: MENU_ICONS.commercial, agenda: MENU_ICONS.calendar } as Record<MenuPageId, React.ComponentType<IconProps>>

/** Todas las pantallas: el título de una que no está en el menú de esta persona. */
const FULL_MENU = menuFor({ isAdmin: true, modules: null, reports: true, mail: true })

// Páginas tipo "app" que ocupan exactamente el alto de la pantalla
const FILL_ROUTES = ['/whatsapp', '/correo']
// Botón flotante (celular): qué crea en cada pantalla (en Inicio, a elegir)
const FAB_ROUTES: Record<string, 'contact' | 'reminder' | undefined> = {
  '/': undefined, '/contactos': 'contact', '/comercial': 'contact', '/recordatorios': 'reminder',
}
// Computadora: donde el botón rojo crea directo lo de la pantalla, y junto al título va su total (TopbarCount)
const OWN_CREATE: Record<string, 'contact' | 'reminder' | undefined> = { '/contactos': 'contact', '/recordatorios': 'reminder' }

function AppShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // Versión nueva publicada: se instala sola al cambiar de pantalla, o con el aviso
  const update = useAppUpdate()
  const search   = useSearchParams()
  const router   = useRouter()
  const session  = useSession()
  const store    = session?.store ?? null
  const displayName = session?.user.name || ''
  // En Litro solo entra el administrador principal: a los demás no se les ofrece nada
  // que abrir ni se pide nada por ellos (el servidor lo niega y taparía el aviso)
  const onHold      = !!session?.litroBlocked

  const [drawerOpen,    setDrawerOpen]    = useState(false)
  const [storeMenuOpen, setStoreMenuOpen] = useState(false)
  const [bellOpen,      setBellOpen]      = useState(false)
  const [reminders,     setReminders]     = useState<Reminder[]>([])
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [whatsNewOpen,  setWhatsNewOpen]  = useState(false)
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
  const storeMenuRef = useRef<HTMLDivElement>(null)

  /* Cerrar el menú de tiendas al hacer clic fuera o con Escape */
  useEffect(() => {
    if (!storeMenuOpen) return
    const onDown = (e: MouseEvent) => { if (!storeMenuRef.current?.contains(e.target as Node)) setStoreMenuOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setStoreMenuOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [storeMenuOpen])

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
    setStoreMenuOpen(false)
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
  const entries      = onHold ? [] : menuFor({ isAdmin: !!session?.isAdmin, modules: store?.modules ?? null, reports: store?.reports ?? true, mail: mailOn, locks: store?.locks })
  const active       = pageAt(entries, pathname, tab)
  const titlePage    = active ?? pageAt(FULL_MENU, pathname, tab)
  useEffect(() => {
    if (session && store && !onHold) rememberMenu({ isAdmin: !!session.isAdmin, modules: store.modules, reports: store.reports, mail: !!store.mail?.section, locks: store.locks })
  }, [session, store, onHold])
  const pages        = menuPages(entries)
  const readonly     = store?.access === 'readonly'
  // Una sola tienda por cuenta: el menú aparece si hay a dónde cambiar (alguien en varias tiendas)
  const hasStoreMenu = !!session && session.stores.length > 1
  // Stripe no pudo cobrar: los administradores ven el aviso para actualizar la tarjeta
  const paymentIssue = !!session?.isAdmin && !!store?.subscription && (store.subscription.status === 'past_due' || store.subscription.status === 'unpaid')
  // Prueba de Cubeta de una tienda nueva: el administrador ve cuántos días le quedan
  const trialDaysLeft = session?.isAdmin && store?.trialEndsAt && !readonly
    ? Math.max(1, Math.ceil((new Date(store.trialEndsAt).getTime() - Date.now()) / 86_400_000)) : null
  const showFab      = !readonly && !onHold && pathname in FAB_ROUTES

  // Lo que toca hoy (vencidos + hoy): contador de la campana y de Agenda
  const dueCount = reminders.filter(r => isDueToday(r.fecha_recordatorio, now)).length
  const badgeFor = (id: MenuPageId): MenuBadge | null =>
    id === 'conversaciones' && waUnread > 0 ? { n: waUnread, cls: waLocked ? 'lock' : 'wa' }
    : id === 'agenda' && dueCount > 0 ? { n: dueCount, cls: 'due' }
    : id === 'hoy' && commercialDue > 0 ? { n: commercialDue, cls: 'due' }
    : id === 'correo' && mailUnread > 0 ? { n: mailUnread, cls: 'due' }
    : null
  // En Cubeta, mientras no esté conectado: "Por activar". Sin el plan que lo incluye (Litro), un candado
  const waTag = store ? whatsappPendingTag(store) : null
  const pendingSetup = (id: MenuPageId) => id === 'conversaciones' && waOff

  return (
    <div className="app">
      <div className="brand-line" aria-hidden="true" />
      <div className={`sidebar-scrim ${drawerOpen ? 'open' : ''}`} onClick={() => setDrawerOpen(false)} />

      {/* ── Sidebar ── */}
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`} {...noClickRing}>
        <div className="brand">
          <img src={BRAND_MARK} alt="" width={64} height={64} className="brand-mark" />
          {store?.logoUrl
            ? <img src={store.logoUrl} alt={store.name} width={480} height={209} className="brand-logo" />
            : <BrandLogo />}
          {store && (
            <div className="store-switch" ref={storeMenuRef}>
              {/* Con una sola tienda es solo el nombre; el selector aparece cuando hay a cuál cambiarse */}
              {hasStoreMenu ? (
                <button
                  className="store-switch-btn"
                  onClick={() => setStoreMenuOpen(o => !o)}
                  aria-expanded={storeMenuOpen}
                  aria-haspopup="menu"
                  title="Cambiar de tienda"
                >
                  <Icon.store className="store-switch-icon" />
                  <span className="store-switch-name">{store.name}</span>
                  <Icon.chevrons className="store-switch-chev" />
                </button>
              ) : (
                <div className="store-current">
                  <Icon.store className="store-switch-icon" />
                  <span className="store-switch-name">{store.name}</span>
                </div>
              )}
              {storeMenuOpen && session && (
                <div className="store-menu" role="menu">
                  {session.stores.map(s => (
                    <button key={s.id} role="menuitem" className={`store-menu-item ${s.id === store.id ? 'current' : ''}`} onClick={() => switchStore(s.id)}>
                      <span>{s.name}</span>
                      <small>{ROLE_LABELS[s.role]}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <SideMenu entries={entries} active={active} at={{ pathname, search: new URLSearchParams(search) }} badgeOf={badgeFor}
          pending={id => pendingSetup(id) ? waTag : undefined} elsewhere={mailElsewhere ? 'correo' : null} onNavigate={() => setDrawerOpen(false)} />

        <nav className="nav nav-bottom" aria-label="Ajustes">
          {!onHold && (
            <Link href="/configuracion" className={`nav-item ${active?.id === CONFIG_PAGE.id ? 'active' : ''}`} aria-current={active?.id === CONFIG_PAGE.id ? 'page' : undefined}
              {...(rail ? { title: 'Configuración', 'aria-label': 'Configuración' } : {})}>
              <Icon.settings className="nav-icon" />
              <span>Configuración</span>
            </Link>
          )}
          {/* Ayuda: el Centro de ayuda del sitio, en otra pestaña (desde ahí se escribe a soporte con la tienda ya identificada) */}
          <a className="nav-item" href={HELP_BASE} target="_blank" rel="noopener" title={rail ? 'Ayuda' : 'Centro de ayuda de Matices'} aria-label={rail ? 'Ayuda' : undefined}>
            <Icon.help className="nav-icon" />
            <span>Ayuda</span>
          </a>
        </nav>

        <div className="user-card">
          <div className="avatar-ring" title={rail ? displayName : undefined}><div className="avatar">{displayName ? initials(displayName) : '·'}</div></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="user-name">{displayName || '…'}</div>
            <div className="user-role">{session?.role ? ROLE_LABELS[session.role] : ''}</div>
          </div>
          <ThemeMenu />
          <button onClick={() => signOut()} title="Cerrar sesión" aria-label="Cerrar sesión" className="logout-btn">
            <Icon.logout style={{ width: 16, height: 16 }} />
          </button>
        </div>
        <button className="version-btn" onClick={() => setWhatsNewOpen(true)} title="Ver novedades de esta versión">
          <Icon.sparkles style={{ width: 12, height: 12 }} /> Novedades · v{CURRENT_VERSION}
        </button>
      </aside>

      {/* ── Main ── */}
      <main className={`main ${fill ? 'main--fill' : ''}`}>
        <div className="topbar">
          <button className="menu-btn" onClick={() => setDrawerOpen(true)} aria-label="Abrir menú">
            <Icon.menu />
          </button>

          <div className="topbar-brand-mini">
            <BrandLogo />
          </div>

          {/* Computadora: deja el menú en una tira de íconos, como se quede en este equipo */}
          <button type="button" className="btn-icon rail-btn" onClick={toggleRail} title={rail ? 'Mostrar menú' : 'Esconder menú'} aria-label={rail ? 'Mostrar menú' : 'Esconder menú'}>
            <PanelLeftClose className="in-full" aria-hidden="true" /><PanelLeftOpen className="in-rail" aria-hidden="true" />
          </button>

          <div className="topbar-title-block">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 0 }}>
              <h1 className="topbar-title">{titlePage?.title ?? APP_NAME}</h1>
              {/* Cada uno con su key: sin ella React reusa el mismo <div> al cambiar de pantalla, le
                  escribe el subtítulo encima y borra el total que Agenda o Contactos pusieron ahí
                  (TopbarCount). Al quitarlo ya no lo encuentra y la pantalla se cae («removeChild»). */}
              {OWN_CREATE[pathname]
                ? <div key="count" id="topbar-count" className="topbar-count" />
                : <div key="sub" className="topbar-sub">{titlePage?.subtitle}</div>}
            </div>
          </div>

          <div className="topbar-actions">
            {/* Lo propio de la pantalla (computadora): «¿Cómo funciona?» del Sistema Comercial */}
            <div id="topbar-slot" className="topbar-slot" />
            {!onHold && <GlobalSearch />}
            {!readonly && !onHold && <QuickCreateMenu primary={OWN_CREATE[pathname]} />}

            {/* Campana: recordatorios pendientes */}
            {!onHold && <div className="bell-wrap" ref={bellRef}>
              <button className="btn-icon" title="Recordatorios" aria-label={`Recordatorios${dueCount ? `: ${dueCount} para hoy` : ''}`} aria-expanded={bellOpen}
                onClick={() => { setBellOpen(o => !o); setNow(new Date()) }}>
                <Icon.bell style={{ width: 16, height: 16, color: dueCount > 0 ? 'var(--brand)' : 'var(--ink-2)' }} />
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
                            <div className="notif-time" style={{ color: overdue ? 'var(--brand)' : undefined }}>{fmtDue(r.fecha_recordatorio, now)}</div>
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
          </div>
        </div>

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

        <div className="content">{onHold && store ? <LitroNotice storeName={store.name} /> : <QueryBoundary>{children}</QueryBoundary>}</div>
      </main>

      {/* ── Bottom nav (celular) ── */}
      {pages.length > 0 && <nav className="bottom-nav" aria-label="Navegación principal">
        {BOTTOM.filter(b => pages.some(p => p.id === b.id)).map(b => {
          const Ic = BOTTOM_ICONS[b.id]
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
      {showFab && <QuickCreateFab kind={FAB_ROUTES[pathname]} />}
      <QuickCreateHost />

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
              <h3 className="with-icon" style={{ gap: 8 }}><Icon.sparkles style={{ width: 18, height: 18, color: 'var(--brand)' }} /> Novedades</h3>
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
  const { entries, known } = useRememberedMenu()
  const tab      = search?.get('tab') ?? null
  const active   = pageAt(entries, pathname, tab)
  const page     = active ?? pageAt(FULL_MENU, pathname, tab)
  // Mientras no se sepa cuál de las pantallas de la sección es, solo el nombre de la sección
  const several  = menuPages(entries).filter(p => p.path === page?.path).length > 1
  const unsure   = several && (!search || (page?.path === '/reportes' && !known))
  const title    = { t: (unsure ? page?.subtitle : page?.title) ?? APP_NAME, s: unsure ? '' : page?.subtitle ?? '' }
  return (
    <div className="app">
      <div className="brand-line" aria-hidden="true" />
      <aside className="sidebar">
        <div className="brand">
          <img src={BRAND_MARK} alt="" width={64} height={64} className="brand-mark" />
          <BrandLogo />
          <div className="store-switch"><div className="store-current"><Icon.store className="store-switch-icon" /><SkText w={120} /></div></div>
        </div>
        <SideMenu entries={entries} active={search ? active : null} at={{ pathname, search: search ?? new URLSearchParams() }} badgeOf={() => null} />
        <nav className="nav nav-bottom" aria-label="Ajustes">
          <Link href="/configuracion" className={`nav-item ${active?.id === CONFIG_PAGE.id ? 'active' : ''}`}>
            <Icon.settings className="nav-icon" /><span>Configuración</span>
          </Link>
          <a className="nav-item" href={HELP_BASE} target="_blank" rel="noopener"><Icon.help className="nav-icon" /><span>Ayuda</span></a>
        </nav>
        <div className="user-card" aria-hidden="true">
          <div className="avatar-ring"><SkCircle size={34} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="user-name"><SkText w="70%" /></div>
            <div className="user-role"><SkText w="40%" /></div>
          </div>
        </div>
        <div className="version-btn" aria-hidden="true"><Icon.sparkles style={{ width: 12, height: 12 }} /> Novedades · v{CURRENT_VERSION}</div>
      </aside>

      <main className={`main ${fill ? 'main--fill' : ''}`}>
        <div className="topbar">
          <span className="menu-btn" aria-hidden="true"><Icon.menu /></span>
          <div className="topbar-brand-mini"><BrandLogo /></div>
          <span className="btn-icon rail-btn" aria-hidden="true"><PanelLeftClose className="in-full" /><PanelLeftOpen className="in-rail" /></span>
          <div className="topbar-title-block">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 0 }}>
              <h1 className="topbar-title">{title.t}</h1>
              {OWN_CREATE[pathname] ? <div className="topbar-count"><SkText w={96} inline /></div> : <div className="topbar-sub">{title.s}</div>}
            </div>
          </div>
          <div className="topbar-actions" aria-hidden="true">
            <div className="gsearch"><div className="gsearch-input"><Search /><input placeholder="Buscar cliente…" disabled tabIndex={-1} /></div></div>
            <span className="btn-icon gsearch-mobile-btn"><Search /></span>
            <Sk w={OWN_CREATE[pathname] ? 190 : 92} h={34} r={6} className="hide-sm" />
            <span className="btn-icon"><Icon.bell style={{ width: 16, height: 16, color: 'var(--ink-2)' }} /></span>
          </div>
        </div>
        <div className="content"><RouteSkeleton pathname={pathname} tab={tab} /></div>
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        {BOTTOM.map(b => {
          const Ic = BOTTOM_ICONS[b.id]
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
