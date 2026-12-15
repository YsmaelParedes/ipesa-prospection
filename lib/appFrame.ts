/**
 * El marco de la app en este equipo (solo navegador):
 *  · el menú escondido, que deja una tira de íconos y más espacio a la pantalla.
 *    Se queda como lo dejó cada quien en su computadora;
 *  · si esta ventana es la de Correo (lib/mail/mailWindow.ts): ahí se ve solo
 *    el correo, sin menú ni barra de arriba.
 * Antes de pintar lo anota lib/frameScript.ts; aquí, lo que cambia con la app abierta.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { MAIL_KEY, MAIL_WINDOW, RAIL_KEY } from './frameScript'

const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }
const emit = () => { for (const cb of listeners) cb() }

function mark(name: string, value: string | null) {
  if (value) document.documentElement.setAttribute(name, value)
  else document.documentElement.removeAttribute(name)
}

// ─── Menú escondido ──────────────────────────────────────────────────────────

// Aunque el navegador no deje guardar, el botón sirve mientras no se recargue
let rail: boolean | null = null
function readRail(): boolean {
  if (rail === null) {
    try { rail = window.localStorage.getItem(RAIL_KEY) === '1' } catch { rail = false }
  }
  return rail
}

export function toggleRail() {
  rail = !readRail()
  try { window.localStorage.setItem(RAIL_KEY, rail ? '1' : '0') } catch {}
  mark('data-menu', rail ? 'rail' : null)
  emit()
}

const DESKTOP = '(min-width: 961px)'
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

/** ¿El menú se ve como tira de íconos? Solo en computadora: en el celular sigue siendo el menú que se abre encima. */
export function useRail(): boolean {
  const hidden = useSyncExternalStore(subscribe, readRail, () => false)
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(DESKTOP).matches, () => true)
  // En desarrollo React quita el atributo al volver a montar: se pone otra vez antes de pintar
  useLayoutEffect(() => { mark('data-menu', readRail() ? 'rail' : null) }, [hidden])
  return hidden && wide
}

// ─── ¿Esta ventana es la de Correo? ──────────────────────────────────────────

let mailWindow: boolean | null = null
export function isMailWindow(): boolean {
  if (mailWindow === null) {
    try { mailWindow = window.name === MAIL_WINDOW || window.sessionStorage.getItem(MAIL_KEY) === '1' } catch { mailWindow = window.name === MAIL_WINDOW }
  }
  return mailWindow
}

/** La ventana de Correo se vuelve Matices completo (cuando no se puede regresar a otra ventana). */
export function becomeMatices() {
  mailWindow = false
  window.name = ''
  try { window.sessionStorage.removeItem(MAIL_KEY) } catch {}
  emit()
}

/** Se ve solo el correo: es la ventana de Correo y está en Correo. */
export function useMailOnly(pathname: string): boolean {
  const only = useSyncExternalStore(subscribe, isMailWindow, () => false) && pathname === '/correo'
  useLayoutEffect(() => { mark('data-ventana', only ? 'correo' : null) }, [only])
  return only
}
