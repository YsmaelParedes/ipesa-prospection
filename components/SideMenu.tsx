'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from '@/components/CachedLink'
import { WhatsAppIcon } from '@/components/icons'
import { useRail } from '@/lib/appFrame'
import { groupOf, menuFor, pageHref, type MenuAccess, type MenuEntry, type MenuIcon, type MenuPage, type MenuPageId } from '@/lib/menu'
import { Activity, AppWindow, Briefcase, CalendarCheck, ChartColumn, ChevronDown, FlaskConical, House, Lock, Mail, Settings, Users } from 'lucide-react'

type IconProps = { className?: string }

export const MENU_ICONS: Record<MenuIcon, React.ComponentType<IconProps>> = {
  home: House, whatsapp: WhatsAppIcon, mail: Mail, contacts: Users, commercial: Activity, sales: Briefcase,
  chart: ChartColumn, calendar: CalendarCheck, formulas: FlaskConical, settings: Settings,
}

export type MenuBadge = { n: number; cls: string }

/**
 * Lo que se toca con el ratón no lleva el recuadro del teclado. El navegador lo dibuja con la
 * siguiente tecla (hasta con Mayús, al tomar una captura) y se queda puesto. Con Tab sí se ve.
 * Al cambiar de ventana el foco no se mueve, así que la marca se queda.
 */
export const noClickRing = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
    const el = (e.target as Element).closest<HTMLElement>('a, button')
    if (el) el.dataset.clicked = ''
  },
  onBlur: (e: React.FocusEvent<HTMLElement>) => {
    if (document.activeElement !== e.target) delete (e.target as HTMLElement).dataset.clicked
  },
}

const OPEN_KEY = 'crm:menu:open'
const readOpen = (): string[] => {
  try {
    const v = JSON.parse(window.localStorage.getItem(OPEN_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
  } catch { return [] }
}

/** Lo que ven todos, mientras no se sepa quién es. */
export const BASE_MENU = menuFor({ isAdmin: false, modules: { whatsapp: true, campaigns: false, formulas: false }, reports: true })

const ACCESS_KEY = 'crm:menu:access'
/** Guarda en este equipo qué ve la persona, para que la app en gris tenga la misma forma al volver a entrar. */
export function rememberMenu(access: MenuAccess) {
  try { window.localStorage.setItem(ACCESS_KEY, JSON.stringify(access)) } catch {}
}
/** El menú de la última vez en este equipo (o el de todos); `known`: ya se sabe de quién es. */
export function useRememberedMenu(): { entries: MenuEntry[]; known: boolean } {
  const [menu, setMenu] = useState({ entries: BASE_MENU, known: false })
  useLayoutEffect(() => {
    try {
      const a = JSON.parse(window.localStorage.getItem(ACCESS_KEY) ?? 'null') as MenuAccess | null
      if (a && typeof a.isAdmin === 'boolean') setMenu({ entries: menuFor({ isAdmin: a.isAdmin, modules: a.modules ?? null, reports: !!a.reports, mail: !!a.mail, locks: Array.isArray(a.locks) ? a.locks : [] }), known: true })
    } catch {}
  }, [])
  return menu
}

/**
 * Menú lateral con grupos que se despliegan. El clic en un grupo solo lo abre
 * o lo cierra; el de la pantalla actual se abre solo y los demás se quedan como
 * se dejaron en este equipo. Con el grupo cerrado, su número sale en el grupo.
 * Al abrir, el submenú baja y sus pantallas aparecen una tras otra (globals.css).
 * Con el menú escondido (lib/appFrame.ts) quedan los íconos con su número, y un
 * grupo abre sus pantallas en un recuadro a un lado.
 */
export function SideMenu({ entries, active, at, badgeOf, pending, elsewhere, onNavigate }: {
  entries: MenuEntry[]
  active: MenuPage | null
  at: { pathname: string; search: URLSearchParams }
  badgeOf: (id: MenuPageId) => MenuBadge | null
  /** WhatsApp sin activar: «Por activar» o null (candado, viene en Cubeta). undefined: no aplica. */
  pending?: (id: MenuPageId) => string | null | undefined
  /** Pantalla abierta en su propia ventana (Correo). */
  elsewhere?: MenuPageId | null
  onNavigate?: () => void
}) {
  const rail = useRail()
  const current = groupOf(entries, active)
  // null: aún no se lee lo guardado en este equipo (en el servidor no existe)
  const [saved, setSaved] = useState<string[] | null>(null)
  const open = saved ?? (current ? [current] : [])
  useLayoutEffect(() => {
    setSaved(o => {
      const base = o ?? readOpen()
      return current && !base.includes(current) ? [...base, current] : base
    })
  }, [current])
  useEffect(() => {
    if (!saved) return
    try { window.localStorage.setItem(OPEN_KEY, JSON.stringify(saved)) } catch {}
  }, [saved])
  // Las animaciones empiezan después de la primera pintada: al cargar, los grupos ya salen abiertos
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 80)
    return () => clearTimeout(t)
  }, [])
  const toggle = (id: string) => setSaved(open.includes(id) ? open.filter(x => x !== id) : [...open, id])
  // Con el menú escondido: el grupo abierto a un lado y el botón del que sale
  const [fly, setFly] = useState<{ id: string; from: HTMLButtonElement } | null>(null)
  useEffect(() => { setFly(null) }, [active?.id, rail])

  const link = (p: MenuPage, icon?: MenuIcon, i = 0) => {
    const Ic = icon ? MENU_ICONS[icon] : null
    const badge = badgeOf(p.id)
    const tag = pending?.(p.id)
    const on = active?.id === p.id
    return (
      <Link key={p.id} href={pageHref(p, at)} data-tour={`nav-${p.id}`} className={`nav-item ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined}
        onClick={() => { setFly(null); onNavigate?.() }} {...(icon && rail ? iconOnly(p.label, badge, tag) : {})}
        style={icon ? undefined : { '--i': i } as CSSProperties}>
        {Ic && <Ic className="nav-icon" />}
        <span>{p.label}</span>
        {elsewhere === p.id && <span className="nav-elsewhere" title="Abierto en otra ventana"><AppWindow role="img" aria-label="Abierto en otra ventana" /></span>}
        {badge && <Count badge={badge} />}
        {tag && <span className="nav-count off">{tag}</span>}
        {(tag === null || p.locked) && <Lock className="nav-lock" role="img" aria-label="Con candado, viene en Cubeta" />}
      </Link>
    )
  }

  return (
    <nav className="nav" aria-label="Menú principal" data-ready={ready || undefined}>
      {entries.map(e => {
        if (e.kind === 'divider') return <hr key={e.id} className="nav-divider" />
        if (e.kind === 'page') return link(e.page, e.icon)
        const Ic = MENU_ICONS[e.icon]
        const isOpen = open.includes(e.id)
        const badge = isOpen && !rail ? null : e.pages.map(p => badgeOf(p.id)).find(Boolean) ?? null
        const flying = rail && fly?.id === e.id
        // Todo el grupo con candado (WhatsApp en Litro): cerrado también lo dice
        const locked = !isOpen && e.pages.every(p => p.locked)
        return (
          <div key={e.id} data-tour={`menu-${e.id}`}>
            <button type="button" className={`nav-item nav-group ${current === e.id ? 'inside' : ''}`} aria-expanded={rail ? flying : isOpen} aria-controls={rail ? undefined : `menu-${e.id}`}
              {...(rail ? iconOnly(e.label, badge) : {})}
              onClick={b => { if (rail) setFly(flying ? null : { id: e.id, from: b.currentTarget }); else toggle(e.id) }}>
              <Ic className="nav-icon" />
              <span>{e.label}</span>
              {badge && <Count badge={badge} />}
              {locked && <Lock className="nav-lock" role="img" aria-label="Con candado, viene en Cubeta" />}
              <ChevronDown className="nav-chev" aria-hidden="true" />
            </button>
            <div id={`menu-${e.id}`} className="nav-fold" data-open={isOpen || undefined} inert={!isOpen}>
              <div className="nav-subs">{e.pages.map((p, i) => link(p, undefined, i))}</div>
            </div>
            {flying && <Flyout label={e.label} from={fly.from} onClose={() => setFly(null)}>{e.pages.map(p => link(p))}</Flyout>}
          </div>
        )
      })}
    </nav>
  )
}

/** Con el menú escondido solo se ve el ícono: el nombre va al pasar el ratón y para quien usa lector de pantalla. */
const iconOnly = (label: string, badge: MenuBadge | null, tag?: string | null) =>
  ({ title: tag ? `${label} (${tag.toLowerCase()})` : label, 'aria-label': [label, badge?.n, tag].filter(Boolean).join(', ') })

/** Las pantallas de un grupo, a un lado de su ícono. Se cierra al elegir, con un clic fuera o con Escape. */
function Flyout({ label, from, onClose, children }: { label: string; from: HTMLButtonElement; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  // Junto al ícono, sin salirse por abajo en pantallas bajitas
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const r = from.getBoundingClientRect()
    box.style.left = `${r.right + 10}px`
    box.style.top = `${Math.max(8, Math.min(r.top - 6, window.innerHeight - box.offsetHeight - 8))}px`
  }, [from])
  useEffect(() => {
    const outside = (t: EventTarget | null) => !(t instanceof Node) || !(ref.current?.contains(t) || from.contains(t))
    const onDown = (e: PointerEvent) => { if (outside(e.target)) close.current() }
    const onFocus = (e: FocusEvent) => { if (outside(e.target)) close.current() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close.current(); from.focus() } }
    const shut = () => close.current()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', shut)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', shut)
    }
  }, [from])
  return (
    <div ref={ref} className="nav-fly" role="group" aria-label={label}>
      <div className="nav-fly-title">{label}</div>
      {children}
    </div>
  )
}

const Count = ({ badge }: { badge: MenuBadge }) => <span className={`nav-count ${badge.cls}`}>{badge.n > 99 ? '99+' : badge.n}</span>
