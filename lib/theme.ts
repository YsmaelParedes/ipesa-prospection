/**
 * Modo oscuro. Cada persona elige en este equipo Automático (como el celular o
 * la computadora), Claro u Oscuro; se guarda en localStorage. THEME_SCRIPT corre
 * en <head> antes de pintar y pone data-theme="dark" | "light" en <html>; los
 * colores oscuros están en app/globals.css. Vale para el CRM y el sitio; la
 * cotización que se comparte con el cliente (/cotizacion/…) va siempre en claro.
 */
export type ThemePref = 'auto' | 'light' | 'dark'

export const THEME_KEY = 'crm:theme'

export const THEME_PREFS: ThemePref[] = ['auto', 'light', 'dark']

/** Páginas que se ven siempre en claro: documentos para el cliente. */
export const LIGHT_ONLY_PREFIXES = ['/cotizacion/']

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

/** Lo que se ve ahora (claro u oscuro), con lo guardado en este equipo. */
export function currentTheme(): 'light' | 'dark' {
  return resolveTheme(readThemePref(), systemIsDark())
}

export function applyTheme(pref: ThemePref) {
  const lightOnly = LIGHT_ONLY_PREFIXES.some(p => window.location.pathname.startsWith(p))
  document.documentElement.setAttribute('data-theme', lightOnly ? 'light' : resolveTheme(pref, systemIsDark()))
}

/** Corre en <head> durante la carga: sin destello de la versión clara. */
export const THEME_SCRIPT = `(function(){try{var l=${JSON.stringify(LIGHT_ONLY_PREFIXES)}.some(function(x){return location.pathname.indexOf(x)===0});var p=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=!l&&(p==='dark'||(p!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches));document.documentElement.setAttribute('data-theme',d?'dark':'light')}catch(e){}})()`
