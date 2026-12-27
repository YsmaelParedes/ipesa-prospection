'use client'

import { useState } from 'react'
import { apiFetch } from './apiClient'
import { LIST_MAX } from './paged'
import { useCachedQuery } from './useCachedQuery'

type Limits = Record<string, number>

/**
 * Una consulta que empieza con su primera página y crece con «Ver más». Siempre
 * se pide completa desde el principio (?limit=): cuando se actualiza sola
 * (alguien guardó, volviste a la ventana) trae todo lo que ya veías, no solo la
 * primera página. Otra búsqueda u otro filtro (`path`) sí empieza de nuevo.
 *  · page: cuántos manda el servidor si no se le dice; max: lo más que se pide.
 *  · keep: con un nombre, lo anterior sigue a la vista también mientras llega lo
 *    de otro filtro; sin él, se ve cargando.
 *  · grow(name): trae una página más; `name` es el parámetro que lleva la cuenta
 *    (Hoy tiene dos listas en una consulta). Lo que ya veías se sigue
 *    actualizando mientras llega, y se queda si falla.
 */
export function useGrowingQuery<D>(path: string | null, { page = 50, max = LIST_MAX, keep }: { page?: number; max?: number; keep?: string } = {}) {
  const [asked, setAsked] = useState<{ path: string | null; limits: Limits; more?: 'loading' | 'failed' }>({ path, limits: {} })
  if (asked.path !== path) setAsked({ path, limits: {} })
  const { limits, more } = asked.path === path ? asked : { limits: {} as Limits, more: undefined }
  const query = useCachedQuery<D>(path && withLimits(path, limits), { keep: keep ?? path ?? false })

  async function grow(name = 'limit') {
    if (!path || more === 'loading') return
    const next = { ...limits, [name]: Math.min((limits[name] ?? page) + page, max) }
    const update = (change: { limits?: Limits; more?: 'loading' | 'failed' }) => setAsked(a => a.path === path ? { ...a, more: undefined, ...change } : a)
    update({ more: 'loading' })
    for (;;) {
      try {
        // Queda en la caché: al cambiar a ella ya está completa
        await apiFetch(withLimits(path, next))
        return update({ limits: next })
      } catch (e) {
        // Alguien guardó algo mientras llegaba: se vuelve a pedir, ya con el cambio
        if ((e as Error)?.name !== 'AbortError') return update({ more: 'failed' })
      }
    }
  }

  return { ...query, limits, grow, growing: more === 'loading', growFailed: more === 'failed' }
}

/** La lista por páginas de una sección. full: hay más, pero ya no se traen; toca filtrar o buscar. */
export function usePagedList<T, D extends { total?: number; hasMore?: boolean }>(
  path: string | null, rowsOf: (d: D) => T[], options: { page?: number; keep?: string } = {},
) {
  const { data, limits, grow, growing, growFailed, ...query } = useGrowingQuery<D>(path, options)
  const rows = data ? rowsOf(data) : NO_ROWS as T[]
  const rest = !!data && (data.hasMore ?? rows.length < (data.total ?? 0))
  const full = rest && limits.limit === LIST_MAX
  return { ...query, data, rows, more: rest && !full, full, loadMore: () => grow(), loadingMore: growing, moreFailed: growFailed }
}

const NO_ROWS: never[] = []

function withLimits(path: string, limits: Limits) {
  const [base, query] = path.split('?')
  const params = new URLSearchParams(query)
  for (const [name, n] of Object.entries(limits)) params.set(name, String(n))
  return params.size ? `${base}?${params}` : base
}

/** Lo elegido que sigue en la lista: lo que ya no está (lo borró o lo cambió alguien) se suelta. */
export function stillListed(selected: Set<string>, rows: { id: string }[]) {
  if (!selected.size) return selected
  const listed = new Set(rows.map(r => r.id))
  const left = [...selected].filter(id => listed.has(id))
  return left.length === selected.size ? selected : new Set(left)
}
