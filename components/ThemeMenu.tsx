'use client'

import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react'
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { THEME_KEY, THEME_PREFS, applyTheme, currentTheme, readThemePref, type ThemePref } from '@/lib/theme'
import s from './ThemeMenu.module.css'

const OPTIONS: Record<ThemePref, { icon: LucideIcon; title: string }> = {
  auto:  { icon: Monitor, title: 'Automático, como tu equipo' },
  light: { icon: Sun,     title: 'Claro' },
  dark:  { icon: Moon,    title: 'Oscuro' },
}

// La preferencia vive en localStorage; otras pestañas avisan con «storage»
const listeners = new Set<() => void>()
function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => { if (e.key === THEME_KEY) cb() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(cb); window.removeEventListener('storage', onStorage) }
}
function setPref(pref: ThemePref) {
  try { window.localStorage.setItem(THEME_KEY, pref) } catch {}
  applyTheme(pref)
  listeners.forEach(cb => cb())
}

/**
 * Lo que eligió esta persona, y lo mantiene puesto: sigue a las otras ventanas
 * y, en Automático, al equipo si cambia mientras la app está abierta.
 */
export function useThemePref(): ThemePref {
  const pref = useSyncExternalStore(subscribe, readThemePref, () => 'auto' as ThemePref)

  // En desarrollo React quita el atributo al volver a montar: se pone otra vez antes de pintar.
  // Se lee lo guardado (no `pref`): al hidratar, `pref` todavía es el valor del servidor.
  useLayoutEffect(() => { applyTheme(readThemePref()) }, [pref])

  useEffect(() => {
    if (pref !== 'auto') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('auto')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [pref])
  return pref
}

/**
 * Renglón «Apariencia» del menú de la cuenta: Automático, Claro u Oscuro.
 * El tema ya se puso antes de pintar (THEME_SCRIPT); aquí se cambia.
 */
export function ThemeRow() {
  const pref = useThemePref()
  return (
    <div className={s.row} role="group" aria-label="Apariencia">
      <span>Apariencia</span>
      <span className={s.seg}>
        {THEME_PREFS.map(p => {
          const { icon: Icon, title } = OPTIONS[p]
          return (
            <button key={p} type="button" aria-pressed={pref === p} aria-label={title} title={title} onClick={() => setPref(p)}>
              <Icon size={15} aria-hidden="true" />
            </button>
          )
        })}
      </span>
    </div>
  )
}

// Lo que se ve (claro u oscuro) cambia con la preferencia y, en Automático, con el equipo
function subscribeShown(cb: () => void) {
  const off = subscribe(cb)
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => { if (readThemePref() === 'auto') { applyTheme('auto'); cb() } }
  mq.addEventListener('change', onChange)
  return () => { off(); mq.removeEventListener('change', onChange) }
}

/**
 * Sitio: botón luna/sol que cambia entre claro y oscuro (la elección se guarda,
 * igual que en el menú del CRM). Con `label` se ve como renglón del menú del celular.
 */
export function ThemeToggle({ className, label = false }: { className?: string; label?: boolean }) {
  const shown = useSyncExternalStore(subscribeShown, currentTheme, () => 'light' as const)
  // En desarrollo React quita el atributo al volver a montar
  useLayoutEffect(() => { applyTheme(readThemePref()) }, [shown])
  const next: ThemePref = shown === 'dark' ? 'light' : 'dark'
  const text = shown === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
  const Icon = shown === 'dark' ? Moon : Sun
  return (
    <button type="button" className={className} onClick={() => setPref(next)} aria-label={label ? undefined : text} title={label ? undefined : text}>
      <Icon size={label ? 18 : 17} aria-hidden="true" />
      {label && <span>{text}</span>}
    </button>
  )
}
