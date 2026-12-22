'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from './apiClient'
import { useCachedQuery } from './useCachedQuery'

/**
 * Una lista por páginas: la primera con la caché de siempre y «Ver más» agrega
 * las siguientes. Otra búsqueda, otro filtro o un cambio en los datos regresa
 * a la primera. `path` va sin la página (el servidor la recibe en ?page=).
 */
export function usePagedList<T extends { id: string }, D extends { total: number }>(path: string, rowsOf: (d: D) => T[]) {
  const { data, error, loading, reload } = useCachedQuery<D>(path)
  const [extra, setExtra] = useState<{ of: D | undefined; pages: T[][] }>({ of: undefined, pages: [] })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailed, setMoreFailed] = useState(false)
  const now = useRef(data)
  useEffect(() => { now.current = data; setMoreFailed(false) }, [data])

  const pages = extra.of === data ? extra.pages : NO_PAGES
  const rows = useMemo(() => {
    if (!data) return []
    // Si alguien agregó algo mientras tanto, un renglón puede venir en dos páginas
    const seen = new Set<string>()
    return [rowsOf(data), ...pages].flat().filter(r => !seen.has(r.id) && !!seen.add(r.id)) as T[]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, pages])

  const loadMore = useCallback(async () => {
    if (!data) return
    setLoadingMore(true); setMoreFailed(false)
    try {
      const r = await apiFetch(`${path}${path.includes('?') ? '&' : '?'}page=${pages.length + 1}`)
      if (!r.ok) throw new Error()
      const next = rowsOf(await r.json() as D)
      if (now.current === data) setExtra({ of: data, pages: [...pages, next] })
    } catch {
      if (now.current === data) setMoreFailed(true)
    } finally {
      setLoadingMore(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, path, pages])

  return { data, rows: rows as T[], error, loading, reload, loadMore, loadingMore, moreFailed, more: !!data && rows.length < data.total }
}

const NO_PAGES: never[][] = []
