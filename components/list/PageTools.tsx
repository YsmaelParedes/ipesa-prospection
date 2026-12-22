'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { EllipsisVertical, type LucideIcon } from 'lucide-react'
import { PopMenu } from '@/components/mail/PopMenu'
import menu from '@/components/mail/menu.module.css'
import s from './list.module.css'

/**
 * Lo propio de la pantalla en el renglón del título (computadora): el menú ⋮
 * y, donde no es de los de «Agregar», su botón rojo. El renglón lo pone
 * AppShell; en el celular no sale y cada pantalla lo pone en su encabezado.
 */
export function PageTools({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById('page-slot')) }, [])
  return slot ? createPortal(children, slot) : null
}

export type MenuAction = { label: string; icon: LucideIcon; onSelect?: () => void; href?: string; disabled?: boolean }

/** El menú ⋮: lo que se hace de vez en cuando en la pantalla. Sin nada que ofrecer no sale. */
export function MoreMenu({ actions }: { actions: (MenuAction | false | null | undefined)[] }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const items = actions.filter((a): a is MenuAction => !!a)
  if (!items.length) return null
  return (
    <PopMenu open={open} onClose={close} label="Más opciones" right width={226} button={
      <button type="button" className={s.kebab} aria-haspopup="menu" aria-expanded={open} aria-label="Más opciones" title="Más opciones" onClick={() => setOpen(v => !v)}><EllipsisVertical size={18} aria-hidden="true" /></button>
    }>
      {items.map(({ label, icon: Icon, onSelect, href, disabled }) => href
        ? <Link key={label} href={href} role="menuitem" className={menu.item} onClick={close}><Icon size={16} aria-hidden="true" />{label}</Link>
        : <button key={label} type="button" role="menuitem" className={menu.item} disabled={disabled} onClick={() => { close(); onSelect?.() }}><Icon size={16} aria-hidden="true" />{label}</button>)}
    </PopMenu>
  )
}
