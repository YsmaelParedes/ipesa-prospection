/**
 * Modo oscuro. Cada persona elige en este equipo Automático (como el celular o
 * la computadora), Claro u Oscuro; se guarda en localStorage. THEME_SCRIPT corre
 * en <head> antes de pintar y pone data-theme="dark" | "light" en <html>; los
 * colores oscuros están en app/globals.css (por ahora solo dentro del CRM).
 */
export type ThemePref = 'auto' | 'light' | 'dark'

export const THEME_KEY = 'crm:theme'

export const THEME_PREFS: ThemePref[] = ['auto', 'light', 'dark']

/** Lo guardado, o Automático si no hay nada (o no se puede leer). */
export function readThemePref(): ThemePref {
  try {
    const v = window.localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function systemIsDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** Claro u oscuro según la preferencia y lo que tenga el equipo. */
export function resolveTheme(pref: ThemePref, systemDark: boolean): 'light' | 'dark' {
  return pref === 'dark' || (pref === 'auto' && systemDark) ? 'dark' : 'light'
}

export function applyTheme(pref: ThemePref) {
  document.documentElement.setAttribute('data-theme', resolveTheme(pref, systemIsDark()))
}

/** Corre en <head> durante la carga: sin destello de la versión clara. */
export const THEME_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=p==='dark'||(p!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',d?'dark':'light')}catch(e){}})()`
