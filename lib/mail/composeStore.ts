/**
 * Ventanas de «Redactar» (solo navegador). Viven fuera de las pantallas, en
 * el marco de la app (components/mail/ComposeDock.tsx): siguen abiertas o
 * minimizadas aunque cambies de sección, como en Gmail. Mientras escribes,
 * el borrador se guarda solo en tu Gmail u Outlook. Al enviar, Matices espera
 * los segundos de «Deshacer» antes de mandarlo.
 */
import { useSyncExternalStore } from 'react'
import {
  deleteDraftRequest, laterHint, loadDraftRequest, refreshMailLists, saveDraftRequest, scheduleRequest, sendRequest, uploadAttachment, withSignature, MailRequestError,
} from './client'
import type { ComposeInput, ComposeMode, MailAccountInfo, MailAddress, MailAttachment } from './types'

export type ComposeFile =
  | { kind: 'uploaded'; id: string; name: string; size: number; mime: string; path: string }
  | { kind: 'uploading'; id: string; name: string; size: number }
  /** Del correo que se reenvía (Gmail los manda solos) o que ya tiene el borrador (Outlook). */
  | { kind: 'original'; id: string; name: string; size: number; mime: string }

export type ComposeWindow = {
  key: string
  mode: ComposeMode
  refId: string | null
  draftId: string | null
  to: MailAddress[]
  cc: MailAddress[]
  bcc: MailAddress[]
  showCc: boolean
  showBcc: boolean
  subject: string
  text: string
  /** Texto con el que se abrió (la firma): si no cambió, no hay nada que guardar. */
  initialText: string
  files: ComposeFile[]
  minimized: boolean
  maximized: boolean
  status: 'idle' | 'saving' | 'saved' | 'error'
  savedAt: string | null
  error: string | null
  dirty: boolean
  /** Dónde poner el cursor al abrir. */
  focus: 'to' | 'text'
  openedAt: number
}

export type ComposeNotice = {
  text: string
  /** «Deshacer» del envío que espera. */
  undo?: boolean
  tone?: 'error'
  /** Otro botón del aviso (p. ej. «Deshacer» después de archivar). */
  action?: { label: string; run: () => void }
}

type State = {
  account: MailAccountInfo | null
  windows: ComposeWindow[]
  /** La que está al frente (Outlook la muestra en el panel de lectura o encima). */
  active: string | null
  pending: { win: ComposeWindow; until: number } | null
  notice: ComposeNotice | null
  /** La pantalla de Outlook está abierta y muestra la ventana al frente en su panel de lectura. */
  inline: boolean
}

let state: State = { account: null, windows: [], active: null, pending: null, notice: null, inline: false }
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function useComposeState(): State {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

export function setInlineCompose(inline: boolean) {
  if (state.inline !== inline) set({ inline })
}

export function setComposeAccount(account: MailAccountInfo | null) {
  if (state.account === account) return
  set({ account })
}

const MAX_OPEN = 3
let seq = 0
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>()
const saving = new Map<string, Promise<void>>()
/** Último borrador guardado de cada ventana (aunque ya se haya cerrado o esté por enviarse). */
const draftIdOf = new Map<string, string>()
const latestDraft = (w: ComposeWindow) => draftIdOf.get(w.key) ?? w.draftId
let sendTimer: ReturnType<typeof setTimeout> | null = null
let noticeTimer: ReturnType<typeof setTimeout> | null = null

function notify(notice: ComposeNotice | null, ms = 6000) {
  if (noticeTimer) clearTimeout(noticeTimer)
  set({ notice })
  if (notice && !notice.undo) noticeTimer = setTimeout(() => set({ notice: null }), ms)
}

function patchWindow(key: string, patch: Partial<ComposeWindow>) {
  set({ windows: state.windows.map(w => w.key === key ? { ...w, ...patch } : w) })
}

const find = (key: string) => state.windows.find(w => w.key === key)

export type OpenCompose = {
  mode?: ComposeMode
  refId?: string | null
  draftId?: string | null
  to?: MailAddress[]
  cc?: MailAddress[]
  bcc?: MailAddress[]
  subject?: string
  /** Texto propio (si no, la firma). */
  text?: string
  files?: MailAttachment[]
  focus?: 'to' | 'text'
}

/** Abre una ventana nueva (o trae al frente la del mismo borrador). */
export function openCompose(init: OpenCompose = {}): string {
  const same = init.draftId ? state.windows.find(w => w.draftId === init.draftId) : null
  if (same) { focusCompose(same.key); return same.key }
  const text = init.text ?? withSignature(state.account?.signature ?? '')
  const win: ComposeWindow = {
    key: `c${++seq}`,
    mode: init.mode ?? 'new',
    refId: init.refId ?? null,
    draftId: init.draftId ?? null,
    to: init.to ?? [],
    cc: init.cc ?? [],
    bcc: init.bcc ?? [],
    showCc: !!init.cc?.length,
    showBcc: !!init.bcc?.length,
    subject: init.subject ?? '',
    text,
    initialText: init.text === undefined ? text : '',
    files: (init.files ?? []).map(f => ({ kind: 'original', id: f.id, name: f.name, size: f.size, mime: f.mime })),
    minimized: false,
    maximized: false,
    status: init.draftId ? 'saved' : 'idle',
    savedAt: null,
    error: null,
    dirty: false,
    focus: init.focus ?? (init.to?.length ? 'text' : 'to'),
    openedAt: Date.now(),
  }
  // Como Gmail: a lo más 3 abiertas; las más viejas se minimizan
  let windows = [...state.windows, win]
  const open = windows.filter(w => !w.minimized)
  if (open.length > MAX_OPEN) {
    const oldest = new Set(open.slice(0, open.length - MAX_OPEN).map(w => w.key))
    windows = windows.map(w => oldest.has(w.key) ? { ...w, minimized: true, maximized: false } : w)
  }
  set({ windows, active: win.key })
  return win.key
}

/** Abre un borrador guardado (de Borradores) para seguir escribiéndolo. */
export async function openDraft(draftId: string): Promise<void> {
  const same = state.windows.find(w => w.draftId === draftId)
  if (same) return focusCompose(same.key)
  try {
    const d = await loadDraftRequest(draftId)
    openCompose({ mode: d.mode, refId: d.refId, draftId: d.draftId, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, text: d.text, files: d.attachments, focus: 'text' })
  } catch (error) {
    notify({ text: error instanceof Error ? error.message : 'No se pudo abrir el borrador', tone: 'error' })
  }
}

export function focusCompose(key: string) {
  set({ active: key, windows: state.windows.map(w => w.key === key ? { ...w, minimized: false } : w) })
}

export function toggleMinimized(key: string) {
  const w = find(key)
  if (!w) return
  patchWindow(key, { minimized: !w.minimized, maximized: false })
  if (w.minimized) set({ active: key })
  else if (state.active === key) set({ active: state.windows.find(x => !x.minimized && x.key !== key)?.key ?? null })
}

export function setMaximized(key: string, maximized: boolean) {
  patchWindow(key, { maximized, minimized: false })
  set({ active: key })
}

const hasContent = (w: ComposeWindow) =>
  w.to.length + w.cc.length + w.bcc.length > 0 || !!w.subject.trim() || w.text.trim() !== w.initialText.trim()

function toInput(w: ComposeWindow): ComposeInput {
  return {
    mode: w.mode, refId: w.refId, draftId: latestDraft(w), to: w.to, cc: w.cc, bcc: w.bcc, subject: w.subject, text: w.text,
    attachments: w.files.flatMap(f => f.kind === 'uploaded' ? [{ path: f.path, name: f.name, mime: f.mime, size: f.size }] : []),
  }
}

/** Guarda el borrador ahora (si cambió). */
async function saveNow(key: string): Promise<void> {
  const running = saving.get(key)
  if (running) { await running; const w = find(key); if (w?.dirty) return saveNow(key); return }
  const w = find(key)
  if (!w || !w.dirty || !hasContent(w)) return
  patchWindow(key, { status: 'saving', dirty: false })
  const job = saveDraftRequest(toInput(w)).then(r => {
    draftIdOf.set(key, r.draftId)
    // La ventana pudo cerrarse o enviarse mientras se guardaba
    if (find(key)) patchWindow(key, { draftId: r.draftId, status: 'saved', savedAt: r.savedAt, error: null })
  }).catch((error: unknown) => {
    if (find(key)) patchWindow(key, { status: 'error', dirty: true, error: error instanceof MailRequestError && error.code === 'MAIL_RECONNECT' ? error.message : null })
  }).finally(() => saving.delete(key))
  saving.set(key, job)
  await job
}

function scheduleSave(key: string) {
  const t = saveTimers.get(key)
  if (t) clearTimeout(t)
  saveTimers.set(key, setTimeout(() => { saveTimers.delete(key); void saveNow(key) }, 3000))
}

export function updateCompose(key: string, patch: Partial<Pick<ComposeWindow, 'to' | 'cc' | 'bcc' | 'subject' | 'text' | 'showCc' | 'showBcc'>>) {
  const w = find(key)
  if (!w) return
  const changesContent = 'to' in patch || 'cc' in patch || 'bcc' in patch || 'subject' in patch || 'text' in patch
  patchWindow(key, { ...patch, ...(changesContent ? { dirty: true, error: null } : {}) })
  if (changesContent) scheduleSave(key)
}

export async function addFiles(key: string, list: FileList | File[]) {
  const files = [...list]
  for (const file of files) {
    const id = `f${++seq}`
    const w = find(key)
    if (!w) return
    patchWindow(key, { files: [...w.files, { kind: 'uploading', id, name: file.name, size: file.size }] })
    try {
      const up = await uploadAttachment(file)
      const cur = find(key)
      if (cur) patchWindow(key, { files: cur.files.map(f => f.id === id ? { kind: 'uploaded', id, ...up } : f) })
    } catch (error) {
      const cur = find(key)
      if (cur) patchWindow(key, { files: cur.files.filter(f => f.id !== id) })
      notify({ text: error instanceof Error ? error.message : 'No se pudo adjuntar el archivo', tone: 'error' })
    }
  }
}

export function removeFile(key: string, id: string) {
  const w = find(key)
  if (w) patchWindow(key, { files: w.files.filter(f => f.id !== id || f.kind === 'original') })
}

function drop(key: string) {
  const t = saveTimers.get(key)
  if (t) { clearTimeout(t); saveTimers.delete(key) }
  const windows = state.windows.filter(w => w.key !== key)
  set({ windows, active: state.active === key ? windows.filter(w => !w.minimized).at(-1)?.key ?? null : state.active })
}

/** «Guardar y cerrar» (la X): si escribió algo, queda en Borradores. */
export async function closeCompose(key: string) {
  const w = find(key)
  if (!w) return
  const t = saveTimers.get(key)
  if (t) { clearTimeout(t); saveTimers.delete(key) }
  drop(key)
  if (hasContent(w) && (w.dirty || saving.has(key))) {
    // Se guarda aunque la ventana ya no esté (el borrador aparece en Borradores)
    try {
      await saving.get(key)
      const r = await saveDraftRequest(toInput(w))
      draftIdOf.set(key, r.draftId)
      notify({ text: 'Borrador guardado.' }, 3000)
      refreshMailLists()
    } catch {
      notify({ text: 'No se pudo guardar el borrador.', tone: 'error' })
    }
  }
}

/** Descartar (bote de basura): se borra también el borrador guardado. */
export async function discardCompose(key: string) {
  const w = find(key)
  if (!w) return
  drop(key)
  await saving.get(key)?.catch(() => {})
  const draftId = latestDraft(w)
  draftIdOf.delete(key)
  if (draftId) await deleteDraftRequest(draftId).catch(() => {})
  notify({ text: 'Borrador descartado.' }, 3000)
  if (draftId) refreshMailLists()
}

export const hasOpenCompose = () => state.windows.length > 0

/**
 * Para seguir escribiendo en otra ventana del navegador (lib/mail/mailWindow.ts):
 * guarda todo como borrador, lo quita de aquí y dice cuáles son, al final el
 * que estaba al frente. `closing`: esta ventana se va a cerrar, así que también
 * se manda ya lo que esperaba «Deshacer». null: algo no se pudo guardar y todo
 * se queda como está.
 */
export async function packCompose({ closing = false } = {}): Promise<string[] | null> {
  if (state.windows.some(w => w.files.some(f => f.kind === 'uploading'))) {
    notify({ text: 'Espera a que terminen de subir los adjuntos.', tone: 'error' })
    return null
  }
  if (closing) await flushPending()
  for (const { key } of state.windows) {
    const t = saveTimers.get(key)
    if (t) { clearTimeout(t); saveTimers.delete(key) }
    await saveNow(key)
  }
  if (state.windows.some(w => w.dirty && hasContent(w))) {
    notify({ text: 'No se pudo guardar lo que estás escribiendo. Intenta otra vez.', tone: 'error' })
    return null
  }
  const windows = [...state.windows].sort((a, b) => Number(a.key === state.active) - Number(b.key === state.active))
  const ids = windows.map(latestDraft).filter((id): id is string => !!id)
  for (const w of windows) drop(w.key)
  if (ids.length) refreshMailLists()
  return ids
}

export function setComposeError(key: string, error: string | null) {
  if (find(key)) patchWindow(key, { error })
}

/** Lo que falta para poder enviar (o null si está listo). */
export function sendProblem(w: ComposeWindow): string | null {
  if (!w.to.length && !w.cc.length && !w.bcc.length) return 'Escribe al menos un destinatario'
  if (w.files.some(f => f.kind === 'uploading')) return 'Espera a que terminen de subir los adjuntos'
  return null
}

async function deliver(win: ComposeWindow) {
  set({ pending: null })
  notify({ text: 'Enviando…', undo: false }, 60_000)
  try {
    await saving.get(win.key)?.catch(() => {})
    await sendRequest(toInput(win))
    draftIdOf.delete(win.key)
    notify({ text: 'Mensaje enviado.' }, 4000)
  } catch (error) {
    // Vuelve a abrir la ventana con lo que había escrito
    set({ windows: [...state.windows, { ...win, minimized: false, error: error instanceof Error ? error.message : 'No se pudo enviar', status: 'error' }], active: win.key })
    notify({ text: 'No se pudo enviar el correo.', tone: 'error' })
  }
}

/** Enviar: la ventana se cierra y queda «Deshacer» unos segundos (como Gmail). */
export function sendCompose(key: string): string | null {
  const w = find(key)
  if (!w) return null
  const problem = sendProblem(w)
  if (problem) { patchWindow(key, { error: problem }); return problem }
  if (state.pending) void flushPending()
  const t = saveTimers.get(key)
  if (t) { clearTimeout(t); saveTimers.delete(key) }
  drop(key)
  const seconds = state.account?.undoSeconds ?? 5
  set({ pending: { win: { ...w, error: null }, until: Date.now() + seconds * 1000 } })
  notify({ text: 'Enviando…', undo: true })
  sendTimer = setTimeout(() => { sendTimer = null; const p = state.pending; if (p) void deliver(p.win) }, seconds * 1000)
  return null
}

/** «Programar envío»: la ventana se cierra y el correo sale solo a esa hora (queda en Programados). */
export async function scheduleCompose(key: string, sendAt: Date): Promise<string | null> {
  const w = find(key)
  if (!w) return null
  const problem = sendProblem(w)
  if (problem) { patchWindow(key, { error: problem }); return problem }
  const t = saveTimers.get(key)
  if (t) { clearTimeout(t); saveTimers.delete(key) }
  drop(key)
  notify({ text: 'Programando…' }, 60_000)
  try {
    await saving.get(key)?.catch(() => {})
    await scheduleRequest(toInput(w), sendAt.toISOString())
    draftIdOf.delete(key)
    notify({ text: `Envío programado para ${laterHint(sendAt)}.` }, 5000)
    return null
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo programar'
    set({ windows: [...state.windows, { ...w, minimized: false, error: message, status: 'error' }], active: w.key })
    notify({ text: 'No se pudo programar el correo.', tone: 'error' })
    return message
  }
}

/** «Deshacer»: no se envía y la ventana vuelve a abrirse. */
export function undoSend() {
  const p = state.pending
  if (!p) return
  if (sendTimer) { clearTimeout(sendTimer); sendTimer = null }
  set({ pending: null, windows: [...state.windows, { ...p.win, minimized: false, dirty: true }], active: p.win.key })
  notify({ text: 'Envío deshecho.' }, 3000)
  scheduleSave(p.win.key)
}

/** Manda ya lo que esperaba «Deshacer» (al abrir otro envío o al salir de la página). */
export async function flushPending() {
  const p = state.pending
  if (!p) return
  if (sendTimer) { clearTimeout(sendTimer); sendTimer = null }
  await deliver(p.win)
}

export function dismissNotice() { notify(null) }

/** Aviso abajo a la izquierda desde la pantalla de Correo (archivado, pospuesto…). */
export function showMailNotice(text: string, opts: { tone?: 'error'; action?: ComposeNotice['action']; ms?: number } = {}) {
  notify({ text, tone: opts.tone, action: opts.action }, opts.ms ?? 6000)
}

/** Hay algo sin guardar o por enviar: avisar antes de cerrar la pestaña. */
export const hasUnsavedMail = () => !!state.pending || state.windows.some(w => w.dirty && hasContent(w)) || saving.size > 0
