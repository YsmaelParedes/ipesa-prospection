'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import s from './menu.module.css'

/**
 * Menú que se abre sobre un botón: se cierra con Esc o con un clic fuera.
 * Quien lo usa pone el botón y decide si está abierto.
 */
export function PopMenu({ open, onClose, children, label, up, right, width, button }: {
  open: boolean
  onClose: () => void
  children: ReactNode
  label: string
  /** Se abre hacia arriba (botones de abajo, como Enviar). */
  up?: boolean
  /** Alineado a la derecha del botón. */
  right?: boolean
  width?: number
  button: ReactNode
}) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true) }
  }, [open, onClose])
  return (
    <span className={s.anchor} ref={ref}>
      {button}
      {open && (
        <div role="menu" aria-label={label} className={`${s.menu} ${up ? s.up : ''} ${right ? s.right : ''}`} style={width ? { width } : undefined}>
          {children}
        </div>
      )}
    </span>
  )
}
