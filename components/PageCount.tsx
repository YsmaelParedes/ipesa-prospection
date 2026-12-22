'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * El total de la pantalla junto a su título (computadora): «3,914 contactos».
 * El renglón del título lo pone AppShell; en el celular no sale y cada
 * pantalla muestra su total en su encabezado.
 */
export function PageCount({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById('page-count')) }, [])
  return slot ? createPortal(children, slot) : null
}
