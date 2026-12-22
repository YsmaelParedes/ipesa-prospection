'use client'

import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'
import Link from '@/components/CachedLink'
import { WhatsAppIcon } from '@/components/icons'
import { useRail } from '@/lib/appFrame'
import { groupOf, menuFor, pageHref, type MenuAccess, type MenuEntry, type MenuPage, type MenuPageId } from '@/lib/menu'
import {
  AppWindow, CalendarDays, ChartColumn, ChevronDown, CircleDollarSign, ContactRound, FileText, House, LayoutTemplate, Lock, Mail, Megaphone, Package, Palette, PhoneCall, Settings, UsersRound,
} from 'lucide-react'

type IconProps = { className?: string; style?: CSSProperties }

export const MENU_ICONS: Record<MenuPageId, React.ComponentType<IconProps>> = {
  inicio: House, contactos: ContactRound, oportunidades: CircleDollarSign, cotizaciones: FileText, productos: Package,
  hoy: PhoneCall, agenda: CalendarDays, cartera: UsersRound,
  conversaciones: WhatsAppIcon, correo: Mail, campanas: Megaphone, plantillas: LayoutTemplate,
  reportes: ChartColumn, formulas: Palette, configuracion: Settings,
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

// Se guardan los que se cerraron: lo que no está aquí sale abierto
const CLOSED_KEY = 'crm:menu:closed'
const readClosed = (): string[] => {
  try {
    const v = JSON.parse(window.localStorage.getItem(CLOSED_KEY) ?? '[]')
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
/** El menú de la última vez en este equipo (o el de todos). */
export function useRememberedMenu(): MenuEntry[] {
  const [entries, setEntries] = useState(BASE_MENU)
  useLayoutEffect(() => {
    try {
      const a = JSON.parse(window.localStorage.getItem(ACCESS_KEY) ?? 'null') as MenuAccess | null
      if (a && typeof a.isAdmin === 'boolean') setEntries(menuFor({ isAdmin: a.isAdmin, modules: a.modules ?? null, reports: !!a.reports, mail: !!a.mail, locks: Array.isArray(a.locks) ? a.locks : [] }))
    } catch {}
  }, [])
  return entries
}

/**
 * Menú lateral: cada pantalla con su ícono y su número, en grupos con título.
 * Los grupos salen abiertos; el que se cierra se queda cerrado en este equipo
 * hasta que se abra o se entre a una de sus pantallas, y su número pasa al
 * título. Con el menú escondido (lib/appFrame.ts) quedan solo los íconos y una
 * línea en lugar de cada título.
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
  const [closed, setClosed] = useState<string[] | null>(null)
  useLayoutEffect(() => {
    setClosed(c => (c ?? readClosed()).filter(id => id !== current))
  }, [current])
  useEffect(() => {
    if (!closed) return
    try { window.localStorage.setItem(CLOSED_KEY, JSON.stringify(closed)) } catch {}
  }, [closed])
  // Las animaciones empiezan después de la primera pintada: al cargar, los grupos ya salen como quedaron
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 80)
    return () => clearTimeout(t)
  }, [])
  const toggle = (id: string) => setClosed(c => c?.includes(id) ? c.filter(x => x !== id) : [...(c ?? []), id])

  const link = (p: MenuPage) => {
    const Ic = MENU_ICONS[p.id]
    const badge = badgeOf(p.id)
    const tag = pending?.(p.id)
    const on = active?.id === p.id
    return (
      <Link key={p.id} href={pageHref(p, at)} data-tour={`nav-${p.id}`} className={`nav-item ${on ? 'active' : ''}`} aria-current={on ? 'page' : undefined}
        onClick={onNavigate} {...(rail ? iconOnly(p.label, badge, tag) : {})}>
        <Ic className="nav-icon" />
        <span>{p.label}</span>
        {elsewhere === p.id && <span className="nav-elsewhere" title="Abierto en otra ventana"><AppWindow role="img" aria-label="Abierto en otra ventana" /></span>}
        {badge && <Count badge={badge} />}
        {tag && <span className="nav-count off">{tag}</span>}
        {(tag === null || p.locked) && <Lock className="nav-lock" role="img" aria-label="Con candado, viene en Cubeta" />}
      </Link>
    )
  }

  return (
    <nav className="nav" aria-label="Menú principal" data-ready={ready || undefined} data-tour="menu">
      {entries.map(e => {
        if (e.kind === 'divider') return <hr key={e.id} className="nav-divider" />
        if (e.kind === 'page') return link(e.page)
        const isOpen = !closed?.includes(e.id)
        const badge = isOpen ? null : e.pages.map(p => badgeOf(p.id)).find(Boolean) ?? null
        return (
          <div key={e.id}>
            {/* Con el menú escondido el título es solo una línea (globals.css) */}
            <button type="button" className="nav-group" aria-expanded={isOpen} aria-controls={`menu-${e.id}`} inert={rail} onClick={() => toggle(e.id)}>
              <span>{e.label}</span>
              <ChevronDown className="nav-chev" aria-hidden="true" />
              {badge && <Count badge={badge} />}
            </button>
            <div id={`menu-${e.id}`} className="nav-fold" data-open={isOpen || undefined} inert={!isOpen && !rail}>
              <div className="nav-subs">{e.pages.map(link)}</div>
            </div>
          </div>
        )
      })}
    </nav>
  )
}

/** Con el menú escondido solo se ve el ícono: el nombre va al pasar el ratón y para quien usa lector de pantalla. */
const iconOnly = (label: string, badge: MenuBadge | null, tag?: string | null) =>
  ({ title: tag ? `${label} (${tag.toLowerCase()})` : label, 'aria-label': [label, badge?.n, tag].filter(Boolean).join(', ') })

const Count = ({ badge }: { badge: MenuBadge }) => <span className={`nav-count ${badge.cls}`}>{badge.n > 99 ? '99+' : badge.n}</span>
