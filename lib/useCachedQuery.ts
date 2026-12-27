'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type DependencyList, type EffectCallback } from 'react'
import { apiFetch, collectQueryReads, keyPath, matchesResource, queryCache, queryKey, subscribeQueryStatus } from './apiClient'
import { useSession } from './profile'
import { QueryError } from './queryCache'

/** Existing data effects subscribe only to the reads they actually perform. */
export function useQueryEffect(effect: EffectCallback, deps: DependencyList) {
  useEffect(() => {
    let disposed = false, scheduled = false
    let cleanup: ReturnType<EffectCallback>
    const paths = new Set<string>()
    const run = () => {
      if (disposed) return
      cleanup?.()
      cleanup = collectQueryReads(path => paths.add(path), effect)
    }
    const unsubscribe = queryCache.subscribe(key => paths.has(keyPath(key)), () => {
      if (scheduled || disposed) return
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        if ([...paths].some(path => queryCache.peek(queryKey(path))?.fetching)) return
        run()
      })
    })
    run()
    return () => { disposed = true; unsubscribe(); cleanup?.() }
  }, deps)
}

/** Subscribe an existing view loader to shared updates without changing its local form state. */
export function useQueryRefresh(resources: string[], reload: () => void) {
  const ref = useRef(reload)
  ref.current = reload
  const signature = JSON.stringify(resources)
  useEffect(() => {
    const paths: string[] = JSON.parse(signature)
    let scheduled = false, alive = true
    const unsubscribe = queryCache.subscribe(key => paths.some(path => matchesResource(keyPath(key), path)), key => {
      if (queryCache.peek(key)?.fetching) return
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => { scheduled = false; if (alive) ref.current() })
    })
    return () => { alive = false; unsubscribe() }
    // Subscribers detach on unmount; requests remain shared with other consumers.
  }, [signature])
}

/** Browser diagnostic: first committed usable state, followed by the next animation frame. */
export function useDataReady(loading: boolean, section: string) {
  const start = useRef<number | null>(null)
  const recorded = useRef(false)
  useEffect(() => { start.current = performance.now() }, [])
  useEffect(() => {
    if (loading || recorded.current || start.current === null) return
    const frame = requestAnimationFrame(() => {
      recorded.current = true
      if (performance.getEntriesByName('crm:view-ready').length >= 100) performance.clearMeasures('crm:view-ready')
      performance.measure('crm:view-ready', { start: start.current!, end: performance.now(), detail: { section } })
    })
    return () => cancelAnimationFrame(frame)
  }, [loading, section])
}

type Payload = { body: string }

/**
 * keep: once data has arrived it stays in `data` until the new one replaces it (someone saved, the
 * window came back, a reload failed), so nothing that depends on it unmounts and loses what the user
 * typed or picked. `data` is only undefined on the first load, on another `path`, or without access.
 * As text it names what is being looked at, and then it also outlives a change of `path`.
 *
 * edit: shows a change that was just saved, until the server answers with it.
 */
export function useCachedQuery<T>(path: string | null, { keep = false }: { keep?: boolean | string } = {}) {
  const session = useSession()
  const [, render] = useState(0)
  const key = path && session ? queryKey(path) : null
  const reload = useCallback(async () => {
    if (path && session) await apiFetch(path, { cache: 'reload' }).catch(() => {})
  }, [path, session])
  useEffect(() => {
    if (!key || !path) return
    const stop = queryCache.subscribe(k => k === key, () => render(n => n + 1))
    void apiFetch(path).catch(() => {}).finally(() => render(n => n + 1))
    let hasData = !!queryCache.peek(key)?.data
    const status = subscribeQueryStatus(() => {
      const next = !!queryCache.peek(key)?.data
      if (next !== hasData) { hasData = next; render(n => n + 1) }
    })
    return () => { stop(); status() }
  }, [key, path])
  const snapshot = key ? queryCache.peek<Payload>(key) : undefined
  const fresh = snapshot?.data

  const view = typeof keep === 'string' ? keep : path
  const [held, setHeld] = useState<{ view: string | null; payload: Payload }>()
  const denied = snapshot?.error instanceof QueryError && (snapshot.error.status === 401 || snapshot.error.status === 403)
  if (denied ? held : keep && fresh && (held?.payload !== fresh || held.view !== view)) {
    setHeld(denied || !fresh ? undefined : { view, payload: fresh })
  }
  const payload = fresh ?? (keep && !denied && held?.view === view ? held.payload : undefined)
  const body = payload?.body
  const arrived = useMemo(() => body === undefined ? undefined : JSON.parse(body) as T, [body])

  const [edited, setEdited] = useState<{ over: Payload; data: T }>()
  const data = edited && edited.over === payload ? edited.data : arrived
  const shown = useRef({ payload, arrived })
  shown.current = { payload, arrived }
  const edit = useCallback((change: (data: T) => T) => {
    const { payload: over, arrived: data } = shown.current
    if (over && data !== undefined) setEdited(e => ({ over, data: change(e?.over === over ? e.data : data) }))
  }, [])

  // Invalidated active queries reload, while inactive entries wait for their next consumer.
  useEffect(() => {
    if (path && key && !snapshot?.data && !snapshot?.fetching && !snapshot?.error) void apiFetch(path).catch(() => {})
  }, [path, key, snapshot?.data, snapshot?.fetching, snapshot?.error])
  return { data, error: snapshot?.error, loading: !data && !snapshot?.error, updating: snapshot?.fetching ?? false, reload, edit }
}
