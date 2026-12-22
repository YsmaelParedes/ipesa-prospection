'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, ChevronDown, LogOut, Sparkles, Store, User } from 'lucide-react'
import Link from '@/components/CachedLink'
import { SkCircle, SkText } from '@/components/Skeleton'
import { ThemeRow } from '@/components/ThemeMenu'
import { CURRENT_VERSION } from '@/lib/changelog'
import type { Session } from '@/lib/profile'
import { signOut } from '@/lib/signOut'
import { ROLE_LABELS } from '@/lib/stores'
import s from './AccountMenu.module.css'

const initials = (name: string) => name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()

/**
 * Quién está dentro y en qué tienda: arriba a la derecha en la computadora y
 * al pie del menú en el celular (`up`: se abre hacia arriba). Aquí vive lo de
 * la persona: su cuenta, cambiar de tienda, la apariencia, las novedades y salir.
 */
export function AccountMenu({ session, up = false, onHold = false, onSwitch, onNews }: {
  session: Session
  up?: boolean
  /** Tienda en Litro y esta persona no entra: solo apariencia, novedades y salir. */
  onHold?: boolean
  onSwitch: (storeId: string) => void
  onNews: () => void
}) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const id = useId()
  const name = session.user.name || ''
  const store = session.store

  // Clic fuera, Esc o cambiar de pantalla lo cierran; Esc regresa el foco al botón
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  return (
    <div ref={wrap} className={`${s.wrap} ${up ? s.up : ''}`}>
      <button ref={btn} type="button" className={s.btn} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(o => !o)}>
        <span className="avatar-ring"><span className="avatar">{name ? initials(name) : '·'}</span></span>
        <span className={s.who}><strong>{name || '…'}</strong><small>{store?.name}</small></span>
        <ChevronDown size={15} className={s.chev} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} role="group" aria-label="Tu cuenta" className={s.menu}>
          <div className={s.head}><strong>{name || session.user.email}</strong>{session.role && <small>{ROLE_LABELS[session.role]}</small>}</div>
          {!onHold && <Link href="/configuracion?tab=perfil" className={s.item} onClick={() => setOpen(false)}><User size={16} aria-hidden="true" />Mi cuenta</Link>}

          {/* Solo si hay a cuál cambiarse */}
          {session.stores.length > 1 && (
            <div role="group" aria-label="Cambiar de tienda" className={s.block}>
              <div className={s.label}>Cambiar de tienda</div>
              {session.stores.map(st => (
                <button key={st.id} type="button" className={s.item} aria-current={st.id === store?.id || undefined} onClick={() => { setOpen(false); onSwitch(st.id) }}>
                  <Store size={16} aria-hidden="true" />
                  <span className={s.store}>{st.name}<small>{ROLE_LABELS[st.role]}</small></span>
                  {st.id === store?.id && <Check size={16} className={s.check} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}

          <div className={s.block}>
            <ThemeRow />
            <button type="button" className={s.item} onClick={() => { setOpen(false); onNews() }}>
              <Sparkles size={16} aria-hidden="true" />Novedades<small className={s.version}>v{CURRENT_VERSION}</small>
            </button>
            <button type="button" className={s.item} onClick={() => signOut()}><LogOut size={16} aria-hidden="true" />Cerrar sesión</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Mientras se comprueba la sesión: la misma forma. */
export const AccountSkeleton = () => (
  <div className={s.wrap} aria-hidden="true">
    <span className={s.btn}>
      <span className="avatar-ring"><SkCircle size={27} /></span>
      <span className={s.who}><strong><SkText w={96} /></strong><small><SkText w={72} /></small></span>
      <ChevronDown size={15} className={s.chev} />
    </span>
  </div>
)
