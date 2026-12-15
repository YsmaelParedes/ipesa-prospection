'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * El total de la pantalla junto a su título, en la barra de arriba
 * (computadora): «3,914 contactos». En el celular la barra no lleva título y
 * cada pantalla lo muestra en su encabezado.
 */
export function TopbarCount({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(document.getElementById('topbar-count')) }, [])
  return slot ? createPortal(children, slot) : null
}
