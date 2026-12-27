'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BrandLogo } from '@/components/Brand'
import { APP_NAME } from '@/lib/brand'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { NAV, type MenuItem, type NavEntry } from './links'
import s from './inicio.module.css'
import { ChevronDown } from 'lucide-react'
import { ThemeToggle } from '@/components/ThemeMenu'

/** Una página en el panel: su franja de color, el nombre y qué es. */
function MenuLink({ item, current }: { item: MenuItem; current: boolean }) {
  return (
    <Link href={item.href} className={s.megaItem} aria-current={current ? 'page' : undefined}>
      <i aria-hidden="true" style={{ background: item.color }} />
      <span><strong>{item.label}</strong><small>{item.desc}</small></span>
    </Link>
  )
}

/**
 * Menú del sitio de presentación. En computadora, "Producto" y "Para tu
 * tienda" abren un panel a todo lo ancho con sus páginas (al pasar el mouse o
 * al tocar; Escape o tocar fuera lo cierran). En celular, todo va en el panel
 * del botón de menú.
 */
export function SiteNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)          // menú de celular
  const [menu, setMenu] = useState<string | null>(null)  // panel abierto en computadora
  const btnRef = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Si el mouse acaba de abrir el panel, el clic que sigue no debe cerrarlo
  const openedByHover = useRef(false)

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const entryActive = (e: NavEntry) => ('href' in e ? isActive(e.href) : e.items.some(i => isActive(i.href)))

  useEffect(() => { setOpen(false); setMenu(null) }, [pathname])
  // Con el menú de celular abierto la página de atrás no se mueve; el panel se desplaza solo.
  // Si la pantalla crece (girar el celular) el menú de celular deja de existir: se cierra.
  useEffect(() => {
    if (!open) return
    const wide = window.matchMedia('(min-width: 961px)')
    const onWide = () => { if (wide.matches) setOpen(false) }
    // Solo en <body>: si <html> también lleva overflow, el encabezado fijo deja de acompañar la pantalla
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    wide.addEventListener('change', onWide)
    return () => { document.body.style.overflow = prev; wide.removeEventListener('change', onWide) }
  }, [open])
  useEffect(() => {
    if (!open && !menu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (open) { setOpen(false); btnRef.current?.focus() }
      // Con el foco dentro del panel, regresa al botón que lo abrió: el panel se esconde
      else if (navRef.current?.contains(document.activeElement)) navRef.current.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
      setMenu(null)
    }
    const onDown = (e: MouseEvent) => { if (menu && !navRef.current?.contains(e.target as Node)) setMenu(null) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [open, menu])

  // Al pasar el mouse (solo con mouse): abre al entrar y cierra con una pequeña espera al salir
  const hover = (label: string | null) => (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    if (closeTimer.current) clearTimeout(closeTimer.current)
    if (label) { if (menu !== label) openedByHover.current = true; setMenu(label) }
    else closeTimer.current = setTimeout(() => { openedByHover.current = false; setMenu(null) }, 160)
  }

  return (
    <header className={`${s.nav} ${open ? s.navOpen : ''}`}>
      <div className={`${s.wrap} ${s.navInner}`}>
        <Link href="/inicio" className={s.navBrand} aria-label={`${APP_NAME}, inicio`}>
          <BrandLogo />
        </Link>
        <nav ref={navRef} className={s.navLinks} aria-label="Secciones del sitio" onPointerLeave={hover(null)} onClick={e => { if ((e.target as Element).closest('a')) setMenu(null) }}>
          {NAV.map((e, n) => 'href' in e ? (
            <Link key={e.label} href={e.href} className={isActive(e.href) ? s.navActive : undefined} aria-current={isActive(e.href) ? 'page' : undefined} onPointerEnter={hover(null)}>
              {e.label}
            </Link>
          ) : (
            <div key={e.label} className={s.navMenu} onPointerEnter={hover(e.label)}>
              <button
                type="button" className={`${s.navMenuBtn} ${entryActive(e) ? s.navActive : ''}`}
                aria-expanded={menu === e.label} aria-controls={`panel-${n}`}
                onClick={() => {
                  if (openedByHover.current) { openedByHover.current = false; setMenu(e.label); return }
                  setMenu(m => (m === e.label ? null : e.label))
                }}
              >
                {e.label}
                <ChevronDown strokeWidth={2.4} aria-hidden="true" />
              </button>
              <div id={`panel-${n}`} className={s.mega} hidden={menu !== e.label}>
                <div className={`${s.wrap} ${s.megaGrid}`}>
                  {e.items.map(i => <MenuLink key={i.href} item={i} current={isActive(i.href)} />)}
                </div>
              </div>
            </div>
          ))}
        </nav>
        <div className={s.navCta}>
          {/* Claro u oscuro (en el celular va dentro del menú: aquí no cabe) */}
          <ThemeToggle className={s.themeBtn} />
          {/* En celular también: quien ya tiene cuenta no debe buscarla dentro del menú */}
          <Link href="/login" className={`${s.btn} ${s.btnGhost}`}>
            <span className={s.navFull}>Iniciar sesión</span><span className={s.navShort}>Entrar</span>
          </Link>
          <Link href="/registro" className={`${s.btn} ${s.btnPrimary}`} {...trackAttrs(EVENTS.signupClick, { donde: 'menu' })}>
            <span className={s.navFull}>Crear cuenta gratis</span><span className={s.navShort}>Crear cuenta</span>
          </Link>
          <button
            ref={btnRef}
            type="button"
            className={s.menuBtn}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setOpen(o => !o)}
          >
            <span /><span /><span />
          </button>
        </div>
      </div>
      <nav id="site-menu" className={s.mobileMenu} aria-label="Secciones del sitio" hidden={!open} onClick={e => { if ((e.target as Element).closest('a')) setOpen(false) }}>
        <div className={s.wrap}>
          {NAV.map(e => 'items' in e && (
            <div key={e.label} className={s.mobileGroup}>
              <p className={s.megaTitle}>{e.label}</p>
              {e.items.map(i => <MenuLink key={i.href} item={i} current={isActive(i.href)} />)}
            </div>
          ))}
          <div className={s.mobileMore}>
            {NAV.map(e => 'href' in e && (
              <Link key={e.label} href={e.href} aria-current={isActive(e.href) ? 'page' : undefined}>{e.label}</Link>
            ))}
            <Link href="/inicio/contacto" aria-current={isActive('/inicio/contacto') ? 'page' : undefined}>Escríbenos</Link>
            <Link href="/login" className={s.mobileLogin}>Iniciar sesión</Link>
          </div>
          <ThemeToggle className={s.mobileTheme} label />
        </div>
      </nav>
    </header>
  )
}
