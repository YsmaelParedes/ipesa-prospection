'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { THEME_KEY, THEME_PREFS, applyTheme, currentTheme, readThemePref, type ThemePref } from '@/lib/theme'
import s from './ThemeMenu.module.css'

const OPTIONS: Record<ThemePref, { icon: LucideIcon; title: string; text: string }> = {
  auto:  { icon: Monitor, title: 'Automático', text: 'Como tu celular o computadora' },
  light: { icon: Sun,     title: 'Claro',      text: 'Fondo blanco' },
  dark:  { icon: Moon,    title: 'Oscuro',     text: 'Fondo negro, cansa menos de noche' },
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
 * Botón junto a «Cerrar sesión» con el menú Automático / Claro / Oscuro.
 * El tema ya se puso antes de pintar (THEME_SCRIPT); aquí se cambia.
 */
export function ThemeMenu() {
  const pref = useThemePref()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  // Clic fuera o Esc cierran; Esc regresa el foco al botón
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus() } }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const Current = OPTIONS[pref].icon
  const pick = (p: ThemePref) => { setPref(p); setOpen(false); btnRef.current?.focus() }

  return (
    <div ref={wrapRef} className={s.wrap}>
      <button ref={btnRef} type="button" className={s.btn} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-label={`Apariencia: ${OPTIONS[pref].title}`} title="Apariencia" onClick={() => setOpen(o => !o)}>
        <Current size={15} aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Apariencia" className={s.menu}>
          <div className={s.head}>Apariencia</div>
          {THEME_PREFS.map(p => {
            const o = OPTIONS[p]
            return (
              <button key={p} type="button" role="menuitemradio" aria-checked={pref === p} className={s.item} onClick={() => pick(p)}>
                <span className={s.ico}><o.icon size={15} aria-hidden="true" /></span>
                <span className={s.txt}><strong>{o.title}</strong>{o.text}</span>
                {pref === p && <Check size={16} className={s.check} aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}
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
