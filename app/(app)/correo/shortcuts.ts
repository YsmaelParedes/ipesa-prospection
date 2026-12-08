'use client'

/**
 * Atajos de teclado de Correo (los de Gmail, en las dos vistas). Se apagan en
 * Configuración y nunca corren mientras se escribe en un campo.
 */
import { useEffect, useRef } from 'react'

export type ShortcutKey = 'c' | 'e' | '#' | 'r' | 'a' | 'f' | 'j' | 'k' | '/' | 's' | 'u' | 'I' | 'U' | 'Delete'

/** Para la lista de Configuración. */
export const SHORTCUTS: { keys: string[]; text: string }[] = [
  { keys: ['c'], text: 'Redactar' },
  { keys: ['/'], text: 'Buscar' },
  { keys: ['r'], text: 'Responder' },
  { keys: ['a'], text: 'Responder a todos' },
  { keys: ['f'], text: 'Reenviar' },
  { keys: ['e'], text: 'Archivar' },
  { keys: ['#'], text: 'Eliminar' },
  { keys: ['s'], text: 'Destacar o marcar' },
  { keys: ['j', 'k'], text: 'Siguiente / anterior' },
  { keys: ['u'], text: 'Volver a la lista' },
  { keys: ['Mayús', 'I'], text: 'Marcar como leído' },
  { keys: ['Mayús', 'U'], text: 'Marcar como no leído' },
]

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export function useMailShortcuts(enabled: boolean, handlers: Partial<Record<ShortcutKey, () => void>>) {
  const ref = useRef(handlers)
  ref.current = handlers
  useEffect(() => {
    if (!enabled) return
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      // Con un diálogo de confirmación abierto, nada
      if (document.querySelector('[role="alertdialog"], [aria-modal="true"]')) return
      const key = (e.key === 'Delete' ? 'Delete' : e.key) as ShortcutKey
      const run = ref.current[key]
      if (!run) return
      e.preventDefault()
      run()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [enabled])
}

/** Mueve el foco al renglón siguiente o anterior de la lista (j / k). */
export function focusRow(step: 1 | -1) {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-mail-row]')]
  if (!rows.length) return
  const i = rows.findIndex(r => r === document.activeElement || r.contains(document.activeElement))
  const next = rows[Math.min(rows.length - 1, Math.max(0, i < 0 ? 0 : i + step))]
  next.focus()
  next.scrollIntoView({ block: 'nearest' })
}

/** El renglón con el foco (para e, #, s… en la lista sin nada seleccionado). */
export function focusedRowId(): string | null {
  const el = document.activeElement?.closest<HTMLElement>('[data-mail-row]')
  return el?.dataset.mailRow ?? null
}
