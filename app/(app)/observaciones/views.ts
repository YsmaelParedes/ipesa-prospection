import type { ObservationStatus } from '@/lib/observations'

/** Las vistas de la lista; «todas» no filtra. */
export const VIEWS: readonly { key: ObservationStatus | 'todas'; label: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'nueva', label: 'Nuevas' },
  { key: 'proceso', label: 'En proceso' },
  { key: 'lista', label: 'Listas' },
  { key: 'descartada', label: 'Descartadas' },
]
