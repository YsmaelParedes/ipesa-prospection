/**
 * Correo en su propia ventana (solo navegador): una ventana aparte con solo el
 * correo, para tenerlo a la mano mientras se trabaja en otra sección.
 *
 * Las ventanas de Matices y la de Correo se avisan por un canal del navegador:
 * la de Correo dice «aquí estoy» al abrirse (o cuando le preguntan) y se despide
 * al cerrarse. Así el menú y la sección Correo saben si está abierta aunque
 * Matices se haya recargado. Lo que se estaba escribiendo se guarda como
 * borrador y se abre otra vez del otro lado.
 */
import { useSyncExternalStore } from 'react'
import { becomeMatices } from '../appFrame'
import { MAIL_WINDOW } from '../frameScript'
import { hasOpenCompose, openDraft, packCompose, showMailNotice } from './composeStore'

/** Lo que trae de vuelta la ventana de Correo: dónde estaba (?f=…&t=…) y los borradores abiertos. */
type Back = { search: string; drafts: string[] }

type Message =
  /** Matices pregunta si hay ventana de Correo. */
  | { type: 'who' }
  | { type: 'here' }
  /** Se cierra. `back`: a propósito («Verlo aquí»); sin él pudo ser solo una recarga. */
  | { type: 'bye'; back?: Back }
  /** Le pidieron cerrarse y no puede todavía: hay algo sin guardar (allá se ve qué). */
  | { type: 'busy' }
  /** Matices pide: ciérrate, muestra esto o sigue con estos borradores. */
  | { type: 'close' }
  | { type: 'show'; search: string }
  | { type: 'drafts'; ids: string[] }

/** De la ventana de Correo a la de Matices que la abrió. */
type Request = { from: typeof MAIL_WINDOW; go?: string; back?: Back }

/** Lo que tarda en volver a decir «aquí estoy» si solo se recargó, o en contestar. */
const ANSWER_MS = 1500

let channel: BroadcastChannel | null = null
const handlers = new Set<(m: Message) => void>()
function connect() {
  if (channel || typeof BroadcastChannel === 'undefined') return
  channel = new BroadcastChannel('crm:correo')
  channel.onmessage = ({ data }) => { for (const h of [...handlers]) h(data as Message) }
}
const post = (m: Message) => channel?.postMessage(m)

const reopen = async (drafts: string[]) => { for (const id of drafts) await openDraft(id) }

// ─── En Matices ──────────────────────────────────────────────────────────────

let open = false
let win: Window | null = null
/** Esta ventana acaba de abrir la de Correo: en cuanto conteste, se le pasa lo que se estaba escribiendo. */
let justOpened = false
/** Lo último que se le mandó mostrar. */
let shown = ''
let gone: ReturnType<typeof setTimeout> | undefined
let answer: ((back: Back | null) => void) | null = null
const listeners = new Set<() => void>()

function setOpen(next: boolean) {
  clearTimeout(gone)
  if (open === next) return
  open = next
  for (const cb of listeners) cb()
}

function onMessage(m: Message) {
  if (m.type === 'here') {
    setOpen(true)
    if (justOpened) {
      justOpened = false
      if (hasOpenCompose()) void packCompose().then(ids => { if (ids?.length) post({ type: 'drafts', ids }) })
    }
  } else if (m.type === 'bye') {
    if (m.back) { setOpen(false); answer?.(m.back) }
    else { clearTimeout(gone); gone = setTimeout(() => setOpen(false), ANSWER_MS) }
  } else if (m.type === 'busy') answer?.(null)
}

/** Al volver a Matices: si la ventana ya no contesta (se cerró de golpe), Correo regresa a su lugar. */
function ask() {
  if (document.visibilityState !== 'visible') return
  post({ type: 'who' })
  if (open) { clearTimeout(gone); gone = setTimeout(() => setOpen(false), ANSWER_MS) }
}

function subscribe(cb: () => void) {
  if (!listeners.size) {
    connect()
    handlers.add(onMessage)
    document.addEventListener('visibilitychange', ask)
    post({ type: 'who' })
  }
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
    if (listeners.size) return
    handlers.delete(onMessage)
    document.removeEventListener('visibilitychange', ask)
  }
}

/** ¿Correo está abierto en su propia ventana? */
export function useMailWindowOpen(): boolean {
  return useSyncExternalStore(subscribe, () => open, () => false)
}

/** Abre Correo en su ventana, donde iba (`search`: ?f=…&t=…). Va directo en el clic, o el navegador la bloquea. */
export function openMailWindow(search: string) {
  const width = Math.min(1320, screen.availWidth - 60)
  const height = Math.min(880, screen.availHeight - 60)
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
  win = window.open(`/correo${search}`, MAIL_WINDOW, `popup,width=${width},height=${height},left=${left},top=${top}`)
  if (!win) {
    showMailNotice('El navegador no dejó abrir la ventana. Permite las ventanas emergentes de Matices e intenta otra vez.', { tone: 'error', ms: 9000 })
    return
  }
  justOpened = true
  shown = search
  win.focus()
}

/** La trae al frente. */
export function focusMailWindow() {
  if (win && !win.closed) { win.focus(); return }
  // Matices se recargó: se encuentra por su nombre
  const found = window.open('', MAIL_WINDOW)
  if (!found) return
  win = found
  let blank = false
  try { blank = found.location.href === 'about:blank' } catch {}
  // La abrió otra pestaña y desde aquí no se alcanza: se pasa a esta ventana nueva
  if (blank) { post({ type: 'close' }); found.location.replace('/correo') }
  found.focus()
}

/** Muestra algo en la ventana de Correo (un correo abierto desde la ficha de un cliente). */
export function showInMailWindow(search: string) {
  if (search !== shown) post({ type: 'show', search })
  shown = ''
}

/** Cierra la ventana de Correo; lo que se estaba escribiendo queda en Borradores. null: no contestó o no puede todavía. */
export function closeMailWindow(): Promise<Back | null> {
  if (!open) return Promise.resolve(null)
  return new Promise(resolve => {
    const done = (back: Back | null) => { clearTimeout(timer); answer = null; resolve(back) }
    // Guardar un borrador puede tardar un poco más que solo contestar
    const timer = setTimeout(() => { setOpen(false); done(null) }, 6000)
    answer = done
    post({ type: 'close' })
  })
}

/** «Verlo aquí»: cierra la ventana y dice qué abrir en esta (?f=…&t=…). Los borradores se abren solos. null: allá falta guardar algo. */
export async function bringMailBack(): Promise<string | null> {
  const back = await closeMailWindow()
  if (back) void reopen(back.drafts)
  else if (open) { focusMailWindow(); return null }
  return back?.search ?? ''
}

/** Lo que pide la ventana de Correo a la que la abrió: ir a una pantalla (la ficha de un cliente) o regresar el correo aquí. */
export function onMailWindowRequest(go: (href: string) => void): () => void {
  const h = (e: MessageEvent) => {
    const r = e.data as Request | null
    if (e.origin !== window.location.origin || r?.from !== MAIL_WINDOW) return
    if (r.back) {
      setOpen(false)
      go(`/correo${r.back.search}`)
      void reopen(r.back.drafts)
    } else if (typeof r.go === 'string' && /^\/(?![/\\])/.test(r.go)) go(r.go)
  }
  window.addEventListener('message', h)
  return () => window.removeEventListener('message', h)
}

// ─── En la ventana de Correo ─────────────────────────────────────────────────

/** Avisa que está abierta y atiende lo que pide Matices. Regresa la despedida. */
export function joinAsMailWindow(show: (search: string) => void): () => void {
  connect()
  const h = (m: Message) => {
    if (m.type === 'who') post({ type: 'here' })
    else if (m.type === 'show') show(m.search)
    else if (m.type === 'drafts') void reopen(m.ids)
    else if (m.type === 'close') void pack().then(back => { if (back) leave(back); else post({ type: 'busy' }) })
  }
  const here = () => post({ type: 'here' })
  const bye = () => post({ type: 'bye' })
  handlers.add(h)
  window.addEventListener('pagehide', bye)
  window.addEventListener('pageshow', here)
  here()
  return () => {
    handlers.delete(h)
    window.removeEventListener('pagehide', bye)
    window.removeEventListener('pageshow', here)
    bye()
  }
}

/** Guarda lo que se está escribiendo. null: algo no se pudo guardar y la ventana se queda. */
async function pack(): Promise<Back | null> {
  const drafts = await packCompose({ closing: true })
  return drafts && { search: window.location.search, drafts }
}

function leave(back: Back) {
  post({ type: 'bye', back })
  window.close()
  // Si el navegador no deja cerrarla, se vuelve Matices completo
  setTimeout(becomeMatices, 600)
}

/** La ventana de Matices que abrió esta, si sigue abierta. */
function matices(): Window | null {
  const w = window.opener as Window | null
  return w && !w.closed ? w : null
}
function request(to: Window, r: Omit<Request, 'from'>) {
  to.postMessage({ from: MAIL_WINDOW, ...r } satisfies Request, window.location.origin)
  to.focus()
}

/** «Regresar a Matices»: Correo vuelve a su sección en la ventana de siempre. Si ya se cerró, esta se vuelve Matices completo. */
export async function returnToMatices() {
  const to = matices()
  if (!to) { becomeMatices(); return }
  const back = await pack()
  if (!back) return
  request(to, { back })
  leave(back)
}

/** Abre otra sección (la ficha del cliente, una cotización) en Matices, sin quitar el correo de aquí. */
export function goInMatices(href: string) {
  const to = matices()
  if (to) request(to, { go: href })
  else window.open(href, '_blank', 'noopener')
}
