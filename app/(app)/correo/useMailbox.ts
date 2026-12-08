'use client'

/**
 * El estado de la bandeja, igual para la vista de Gmail y la de Outlook: qué
 * carpeta, pestaña, etiqueta o búsqueda se ve (en la dirección: ?f= ?tab= ?l=
 * ?q= ?t=), la página, lo seleccionado y lo que se hace con los correos. Los
 * cambios se ven al momento y luego se confirman con Gmail u Outlook (si
 * fallan, la lista vuelve a cargarse).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCachedQuery } from '@/lib/useCachedQuery'
import {
  applyLabels, cancelScheduled, deleteDraftRequest, laterHint, mailAct, moveTo, refreshMailLists, sendScheduledNow, snoozeRequest, unsnoozeRequest,
} from '@/lib/mail/client'
import { openDraft, showMailNotice } from '@/lib/mail/composeStore'
import {
  TABS, isMailFolder, isMailTab,
  type MailAccountInfo, type MailAction, type MailCounts, type MailFolder, type MailLabel, type MailListItem, type MailListPage, type MailTab, type MailThread,
} from '@/lib/mail/types'

export type Mailbox = ReturnType<typeof useMailbox>

/** ¿La acción saca el renglón de lo que se está viendo? */
function leaves(action: MailAction, folder: MailFolder, google: boolean): boolean {
  switch (action) {
    case 'archive': return google ? folder === 'inbox' || folder === 'snoozed' : !['archive', 'starred', 'all'].includes(folder)
    case 'trash': return folder !== 'trash'
    case 'untrash': return folder === 'trash'
    case 'spam': return folder !== 'spam'
    case 'notspam': return folder === 'spam'
    case 'inbox': return ['archive', 'spam', 'trash', 'snoozed'].includes(folder) || (!google && folder === 'label')
    case 'unstar': return folder === 'starred'
    default: return false
  }
}

const UNDO: Partial<Record<MailAction, MailAction>> = { archive: 'inbox', trash: 'untrash', spam: 'notspam', notspam: 'spam', untrash: 'trash' }

export function useMailbox(account: MailAccountInfo) {
  const sp = useSearchParams()
  const router = useRouter()
  const google = account.provider === 'google'
  const f = sp.get('f')
  const folder: MailFolder = isMailFolder(f) ? f : 'inbox'
  const label = folder === 'label' ? sp.get('l') : null
  const q = (sp.get('q') ?? '').trim()
  const threadId = sp.get('t')
  const onlyContacts = sp.get('c') === '1'
  const tabList: MailTab[] = useMemo(() => {
    const on = account.tabs.filter(t => TABS[account.provider].includes(t))
    return on.length ? ['primary', ...on] : []
  }, [account.tabs, account.provider])
  const tabParam = sp.get('tab')
  const tab: MailTab | null = folder === 'inbox' && !q && tabList.length
    ? (isMailTab(tabParam) && tabList.includes(tabParam) ? tabParam : 'primary') : null

  // Páginas: Gmail y Outlook dan la siguiente; las anteriores se recuerdan aquí
  const listKey = [folder, tab, label, q, onlyContacts].join('|')
  const [pager, setPager] = useState<{ key: string; tokens: (string | null)[] }>({ key: listKey, tokens: [null] })
  const tokens = pager.key === listKey ? pager.tokens : [null]
  const pageToken = tokens[tokens.length - 1]
  const params = new URLSearchParams({ folder })
  if (tab) params.set('tab', tab)
  if (label) params.set('label', label)
  if (q) params.set('q', q)
  if (pageToken) params.set('page', pageToken)
  if (onlyContacts) params.set('contacts', '1')
  const list = useCachedQuery<MailListPage>(`/api/email/messages?${params}`)
  const counts = useCachedQuery<MailCounts>('/api/email/counts')
  const labelsQ = useCachedQuery<{ labels: MailLabel[] }>('/api/email/labels')
  const thread = useCachedQuery<MailThread>(threadId ? `/api/email/threads/${encodeURIComponent(threadId)}` : null)
  const labels = useMemo(() => labelsQ.data?.labels ?? [], [labelsQ.data])

  // Lo que ya se hizo y todavía no llega de Gmail u Outlook
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [patches, setPatches] = useState<Map<string, Partial<MailListItem>>>(() => new Map())
  useEffect(() => { setHidden(new Set()); setPatches(new Map()) }, [list.data])
  const items = useMemo(() => (list.data?.items ?? [])
    .filter(i => !hidden.has(i.id))
    .map(i => patches.has(i.id) ? { ...i, ...patches.get(i.id) } : i), [list.data, hidden, patches])

  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  useEffect(() => { setSelected(new Set()) }, [listKey, pageToken])

  // ─── Navegar ──────────────────────────────────────────────────────────────

  const go = useCallback((next: Record<string, string | null | undefined>, replace = false) => {
    const qs = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(next)) { if (v) qs.set(k, v); else qs.delete(k) }
    const href = `/correo${qs.toString() ? `?${qs}` : ''}`
    if (replace) router.replace(href, { scroll: false }); else router.push(href, { scroll: false })
  }, [sp, router])

  const openFolder = useCallback((next: MailFolder, labelId?: string) =>
    go({ f: next === 'inbox' ? null : next, l: next === 'label' ? labelId : null, q: null, t: null, tab: null, c: null, ajustes: null }), [go])
  const openTab = useCallback((next: MailTab) => go({ tab: next === 'primary' ? null : next, t: null, ajustes: null }), [go])
  const search = useCallback((text: string, opts: { onlyContacts?: boolean } = {}) =>
    go({ q: text.trim() || null, t: null, c: opts.onlyContacts ? '1' : null, ajustes: null }), [go])
  const closeThread = useCallback(() => go({ t: null }), [go])
  /** Configuración de Correo (?ajustes=general|respuesta|etiquetas|cuenta). */
  const settingsTab = sp.get('ajustes')
  const openSettings = useCallback((tab: string | null) => go({ ajustes: tab, t: null }), [go])

  const nextPage = () => { if (list.data?.next) setPager({ key: listKey, tokens: [...tokens, list.data.next] }) }
  const prevPage = () => { if (tokens.length > 1) setPager({ key: listKey, tokens: tokens.slice(0, -1) }) }
  const pageIndex = tokens.length - 1

  const refresh = useCallback(() => { void list.reload(); void counts.reload() }, [list, counts])

  // ─── Hacer cosas ──────────────────────────────────────────────────────────

  const patch = (ids: string[], p: Partial<MailListItem>) =>
    setPatches(prev => { const next = new Map(prev); for (const id of ids) next.set(id, { ...next.get(id), ...p }); return next })
  const hide = (ids: string[]) => setHidden(prev => new Set([...prev, ...ids]))
  const failed = (error: unknown) => {
    showMailNotice(error instanceof Error ? error.message : 'No se pudo hacer el cambio', { tone: 'error' })
    setHidden(new Set()); setPatches(new Map())
    refreshMailLists()
  }

  const NOTICE: Partial<Record<MailAction, string>> = google
    ? { archive: 'archivada', trash: 'enviada a la papelera', spam: 'marcada como spam', notspam: 'movida a Recibidos', untrash: 'movida a Recibidos', inbox: 'movida a Recibidos' }
    : { archive: 'archivado', trash: 'eliminado', spam: 'movido a Correo no deseado', notspam: 'movido a la Bandeja de entrada', untrash: 'movido a la Bandeja de entrada', inbox: 'movido a la Bandeja de entrada' }

  const act = useCallback(async (ids: string[], action: MailAction, opts: { quiet?: boolean } = {}) => {
    if (!ids.length) return
    if (leaves(action, folder, google)) {
      hide(ids)
      if (threadId && ids.includes(threadId)) closeThread()
    }
    if (action === 'read' || action === 'unread') patch(ids, { unread: action === 'unread' })
    if (action === 'star' || action === 'unstar') patch(ids, { starred: action === 'star' })
    setSelected(new Set())
    try {
      await mailAct(ids, action)
      const what = NOTICE[action]
      if (what && !opts.quiet) {
        const n = ids.length
        const noun = google ? (n === 1 ? 'Conversación' : `${n} conversaciones`) : (n === 1 ? 'Elemento' : `${n} elementos`)
        // «archivada» → «archivadas»: solo cambia la primera palabra
        const [verb, ...rest] = what.split(' ')
        const text = `${noun} ${[n === 1 ? verb : `${verb}s`, ...rest].join(' ')}.`
        const undo = UNDO[action]
        showMailNotice(text, undo ? { action: { label: 'Deshacer', run: () => { void mailAct(ids, undo).then(refreshMailLists).catch(failed) } } } : {})
      }
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, google, threadId, closeThread])

  /** Abrir un renglón: los borradores se abren para seguir escribiéndolos; lo demás, la conversación. */
  const open = useCallback((item: MailListItem) => {
    if (item.draft && item.draftId && folder === 'drafts') { void openDraft(item.draftId); return }
    if (folder === 'scheduled') { go({ t: item.id }); return }
    go({ t: item.id })
    if (item.unread) {
      patch([item.id], { unread: false })
      mailAct([item.id], 'read').then(() => counts.reload()).catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, go, counts])

  // Llegó por un aviso o un enlace directo: también se marca como leído
  useEffect(() => {
    const t = thread.data
    if (t && t.id === threadId && t.messages.some(m => m.unread)) {
      mailAct([t.id], 'read').then(() => counts.reload()).catch(() => {})
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data?.id])

  const setLabels = useCallback(async (ids: string[], add: string[], remove: string[]) => {
    if (!ids.length || (!add.length && !remove.length)) return
    setPatches(prev => {
      const next = new Map(prev)
      for (const id of ids) {
        const cur = next.get(id)?.labels ?? items.find(i => i.id === id)?.labels ?? []
        next.set(id, { ...next.get(id), labels: [...new Set([...cur.filter(l => !remove.includes(l)), ...add])] })
      }
      return next
    })
    if (folder === 'label' && label && remove.includes(label) && google) hide(ids)
    try {
      await applyLabels(ids, add, remove)
      if (threadId && ids.includes(threadId)) void thread.reload()
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, folder, label, google, threadId, thread])

  const move = useCallback(async (ids: string[], to: MailLabel) => {
    if (!ids.length) return
    if (!(folder === 'label' && label === to.id) && (google ? folder === 'inbox' : true)) {
      hide(ids)
      if (threadId && ids.includes(threadId)) closeThread()
    }
    setSelected(new Set())
    try {
      await moveTo(ids, to.id)
      showMailNotice(`${ids.length === 1 ? (google ? 'Conversación movida' : 'Elemento movido') : `${ids.length} ${google ? 'conversaciones movidas' : 'elementos movidos'}`} a «${to.name}».`)
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, label, google, threadId, closeThread])

  const snooze = useCallback(async (ids: string[], until: Date) => {
    if (!ids.length) return
    hide(ids)
    if (threadId && ids.includes(threadId)) closeThread()
    setSelected(new Set())
    try {
      await snoozeRequest(ids, until.toISOString())
      showMailNotice(`Pospuesto hasta ${laterHint(until)}.`, { action: { label: 'Deshacer', run: () => { void unsnoozeRequest(ids).then(refreshMailLists).catch(failed) } } })
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, closeThread])

  const unsnooze = useCallback(async (ids: string[]) => {
    if (folder === 'snoozed') hide(ids)
    try {
      await unsnoozeRequest(ids)
      showMailNotice(google ? 'De vuelta en Recibidos.' : 'De vuelta en la Bandeja de entrada.')
      if (threadId && ids.includes(threadId)) void thread.reload()
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, google, threadId, thread])

  /** «Cancelar envío»: queda como borrador y se abre para editarlo (como Gmail). */
  const cancelSend = useCallback(async (item: MailListItem) => {
    const draftId = item.draftId
    if (!draftId) return
    hide([item.id])
    if (threadId === item.id) closeThread()
    try {
      await cancelScheduled(draftId)
      showMailNotice('Envío cancelado. Quedó en Borradores.')
      void openDraft(draftId)
      refreshMailLists()
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, closeThread])

  const sendNow = useCallback(async (item: MailListItem) => {
    const draftId = item.draftId
    if (!draftId) return
    hide([item.id])
    if (threadId === item.id) closeThread()
    try {
      await sendScheduledNow(draftId)
      showMailNotice('Mensaje enviado.')
      refreshMailLists()
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, closeThread])

  /** Descartar borradores (desde Borradores). */
  const discardDrafts = useCallback(async (list: MailListItem[]) => {
    const drafts = list.filter(i => i.draftId)
    if (!drafts.length) return
    hide(drafts.map(i => i.id))
    setSelected(new Set())
    try {
      await Promise.all(drafts.map(i => deleteDraftRequest(i.draftId!)))
      showMailNotice(drafts.length === 1 ? 'Borrador descartado.' : `${drafts.length} borradores descartados.`)
      refreshMailLists()
    } catch (error) { failed(error) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ─── Seleccionar ──────────────────────────────────────────────────────────

  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const selectWhere = (pred: (i: MailListItem) => boolean) => setSelected(new Set(items.filter(pred).map(i => i.id)))
  const selectedIds = items.filter(i => selected.has(i.id)).map(i => i.id)

  return {
    account, google, folder, label, q, tab, tabList, threadId, onlyContacts,
    list, items, counts: counts.data, labels, labelsLoading: labelsQ.loading, thread,
    contacts: list.data?.contacts ?? {},
    pageIndex, hasNext: !!list.data?.next, nextPage, prevPage, pageSize: 25,
    go, openFolder, openTab, search, closeThread, refresh, open, settingsTab, openSettings,
    act, setLabels, move, snooze, unsnooze, cancelSend, sendNow, discardDrafts,
    selected, selectedIds, toggle, selectWhere, clearSelection: () => setSelected(new Set()),
    reloadLabels: labelsQ.reload,
  }
}
