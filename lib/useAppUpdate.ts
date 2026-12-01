'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { CURRENT_VERSION } from '@/lib/changelog'

/** Cada cuánto se revisa con la app al frente (además de al volver a ella). */
const EVERY_MS = 15 * 60_000
/** Al volver a la app varias veces seguidas, una sola revisión por minuto. */
const MIN_GAP_MS = 60_000
/** Versión para la que ya se recargó en esta pestaña: evita recargar en bucle. */
const RELOADED_KEY = 'crm:update:reloaded'

function reloadedFor(): string | null {
  try { return window.sessionStorage.getItem(RELOADED_KEY) } catch { return null }
}

/**
 * Mantiene al día la app abierta. Una app instalada (o una pestaña que nadie
 * cierra) puede pasar días sin recargarse, y al moverse entre pantallas no
 * baja el código nuevo. Revisa la versión publicada al volver a la app y cada
 * 15 minutos; si cambió:
 *  · se recarga sola al cambiar de pantalla (no hay nada a medio escribir);
 *  · mientras tanto, `latest` permite mostrar el aviso «Actualizar».
 */
export function useAppUpdate() {
  const [latest, setLatest] = useState<string | null>(null)
  const pathname = usePathname()
  const prevPath = useRef(pathname)

  const reload = useCallback(() => {
    try { if (latest) window.sessionStorage.setItem(RELOADED_KEY, latest) } catch {}
    window.location.reload()
  }, [latest])

  useEffect(() => {
    let last = 0
    let stopped = false
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < MIN_GAP_MS) return
      last = Date.now()
      try {
        const r = await fetch('/api/version', { cache: 'no-store' })
        if (!r.ok) return
        const { version } = await r.json() as { version?: unknown }
        if (!stopped && typeof version === 'string' && version && version !== CURRENT_VERSION) setLatest(version)
      } catch {}  // sin red: se intenta en la siguiente
    }
    check()
    const timer = window.setInterval(check, EVERY_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  // Cambió de pantalla con una versión nueva esperando: se recarga ya en la nueva.
  // Una sola vez por versión: si el servidor aún no la sirve, se queda el aviso.
  useEffect(() => {
    if (pathname === prevPath.current) return
    prevPath.current = pathname
    if (latest && reloadedFor() !== latest) reload()
  }, [pathname, latest, reload])

  return { latest, reload }
}
