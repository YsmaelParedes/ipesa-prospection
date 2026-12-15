/**
 * La lista de Contactos (navegador y servidor): en qué orden se puede ver y
 * cómo se dice cuándo toca el siguiente paso de cada uno.
 */
import { fmtDayShort, gapDays } from './agenda'

export type ContactOrder = 'recientes' | 'seguimiento' | 'nombre'
export const CONTACT_ORDERS: { key: ContactOrder; label: string }[] = [
  { key: 'recientes',   label: 'Más recientes' },
  { key: 'seguimiento', label: 'Siguiente paso' },
  { key: 'nombre',      label: 'Nombre A–Z' },
]

/** Cuándo toca: «Hace 3 días» (vencido), «Hoy», «Mañana», «En 4 días» o «12 ene». */
export function nextStepWhen(day: string, today: string): { tone: 'late' | 'today' | 'later'; label: string } {
  const gap = gapDays(day, today)
  if (gap < 0) return { tone: 'late', label: gap === -1 ? 'Ayer' : gap > -31 ? `Hace ${-gap} días` : `Desde el ${fmtDayShort(day, today)}` }
  if (gap === 0) return { tone: 'today', label: 'Hoy' }
  return { tone: 'later', label: gap === 1 ? 'Mañana' : gap < 7 ? `En ${gap} días` : fmtDayShort(day, today) }
}
