'use client'

import { PlanLimitHint } from '@/components/PlanLimitHint'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'


import { cachedQueryData, apiFetch, batchQueryChanges } from '@/lib/apiClient'


import { Suspense, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FilterDropdown } from '@/components/CrmUI'
import { Select, toOptions } from '@/components/Select'
import { PageCount } from '@/components/PageCount'
import { useSession } from '@/lib/profile'
import { RESULT_CHOICES, todayISO, type ResultChoice } from '@/lib/commercial'
import {
  CONTACT_ORDERS, CONTACT_VIEWS, NO_OWNER, STAGE_OPTIONS, contactParams, contactView, stageCount, stageLabel, viewCount,
  type ContactFacets, type ContactOrder, type ContactView,
} from '@/lib/contactList'
import { notifyDataChanged, openQuickCreate, useDataChanged } from '@/lib/crmEvents'
import {
  CONTACT_IMPORT_FIELDS, CONTACT_IMPORT_REQUIRED, buildContactImport, contactSheetRows, contactSheetSummary, guessContactMapping,
  type ContactImport, type ContactMapping,
} from '@/lib/contactSheet'
import { readSheet, SHEET_MAX_BYTES } from '@/lib/sheetFile'
import { PHONE_FILTERS, PHONE_FILTER_LABELS, type PhoneFilter } from '@/lib/lineType'
import { WhatsAppTemplatePicker, type WhatsAppTemplateSelection } from '@/components/WhatsAppTemplatePicker'
import { useWhatsAppCampaignQuota, CampaignQuotaNote, isOverQuota } from '@/components/WhatsAppCampaignQuota'
import { useCampaignSend, CampaignConfirmPanel, CampaignProgressPanel, CampaignResultsPanel } from '@/components/WhatsAppCampaignSend'
import { campaignLabelFor } from '@/lib/campaignKinds'
import { isMarketing } from '@/lib/campaignPlan'
import type { ChosenContact } from '@/lib/campaignAudience'
import { WhatsAppIcon } from '@/components/icons'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { Sk, SkText } from '@/components/Skeleton'
import { ContactsPageSkeleton, ContactsTableSkeleton } from '@/components/skeletons/ContactsSkeleton'
import { previousPath } from '@/lib/navTrail'
import { ContactPage, DELETE_NOTE, type OpenWith } from './ContactPage'
import { ContactsTable } from './ContactsTable'
import s from '@/components/list/list.module.css'
import { ArrowUpDown, X, Plus, Upload, Download, Check, Trash2, Search, Send, TriangleAlert, UserRound } from 'lucide-react'

/* ── Iconos (Lucide + logo de WhatsApp) ── */
const Ico = {
  close:    () => <X size={18} />,
  plus:     () => <Plus size={14} strokeWidth={2.4} />,
  upload:   () => <Upload size={14} />,
  download: () => <Download size={14} />,
  check:    () => <Check size={14} strokeWidth={2.4} style={{ color: 'var(--warning-fill)' }} />,
  trash:    () => <Trash2 size={14} />,
  xmark:    () => <X size={13} strokeWidth={2.5} />,
  search:   () => <Search size={16} style={{ color: 'var(--muted)' }} />,
  whatsapp: () => <WhatsAppIcon size={14} />,
  send:     () => <Send size={14} />,
}

/** Contactos por página y lo más que se vuelve a pedir de una vez al refrescar. */
const PAGE = 50
const MAX_PAGE = 200
const fmtN = (n: number) => n.toLocaleString('es-MX')
type Member = { user_id: string; name: string }

/** De qué pantalla se abrió la ficha (?from=): a dónde regresa «‹». */
const FROM: Record<string, { label: string; href: string }> = {
  oportunidades: { label: 'Oportunidades', href: '/comercial?tab=oportunidades' },
  hoy:           { label: 'Hoy',           href: '/comercial' },
  agenda:        { label: 'Agenda',        href: '/recordatorios' },
  inicio:        { label: 'Inicio',        href: '/' },
}
/** Con qué se abre el registro: Oportunidades manda «Ganada» (?result=venta&amount=24800) o «Perdida». */
function openWith(params: { get: (name: string) => string | null }): OpenWith {
  const result = params.get('result') as ResultChoice | null
  const amount = Number(params.get('amount'))
  return { result: result && (RESULT_CHOICES as readonly string[]).includes(result) ? result : undefined, amount: amount > 0 ? amount : undefined }
}

export default function ContactosPage() {
  // useSearchParams (?id= ficha directa, ?q= búsqueda, ?segment= desde el Inicio) requiere Suspense
  return <Suspense fallback={<ContactsPageSkeleton />}><ContactosContent /></Suspense>
}

function ContactosContent() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const deepId       = searchParams.get('id')
  const urlQuery     = searchParams.get('q')
  const session      = useSession()
  const isAdmin      = !!session?.isAdmin
  const readonly     = session?.store?.access === 'readonly'
  // Exportar, importar, borrar y seleccionar en lote: solo administrador (el servidor también lo valida)
  const canManage    = isAdmin && !readonly
  const waModule     = !session?.store || session.store.modules.whatsapp
  const canCampaign  = isAdmin && waModule && (!session?.store || session.store.modules.campaigns)

  // Filtros: se aplican en el servidor (la base completa no se baja). Cada uno
  // admite varias opciones (Zona: Puebla y Atlixco); vacío = todos.
  const [segF, setSegF]               = useState<string[]>(() => searchParams.getAll('segment'))
  const [canalF, setCanalF]           = useState<string[]>([])
  const [zoneF, setZoneF]             = useState<string[]>([])
  const [statusF, setStatusF]         = useState<string[]>([])
  const [lineF, setLineF]             = useState<string[]>([])
  const [ownerF, setOwnerF]           = useState<string[]>([])
  // La pestaña: un filtro ya puesto («En cotización», «No contestan»…)
  const [view, setView]               = useState<ContactView>('todos')
  const [order, setOrder]             = useState<ContactOrder>('recientes')
  const [search, setSearch]           = useState(urlQuery ?? '')
  const [query, setQuery]             = useState((urlQuery ?? '').trim())
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(t)
  }, [search])
  const filterParams = useMemo(
    () => contactParams({ view, segment: segF, zone: zoneF, status: statusF, line: lineF, owner: ownerF, channel: canalF, q: query }),
    [view, segF, zoneF, statusF, lineF, ownerF, canalF, query])
  // Lo mismo más el orden (el de siempre, los más recientes, va sin decirlo)
  const listParams = useMemo<[string, string][]>(() => order === 'recientes' ? filterParams : [...filterParams, ['order', order]], [filterParams, order])
  const firstPageUrl = `/api/data/contacts?${new URLSearchParams([...listParams, ['limit', String(PAGE)], ['facets', '1']])}`

  const cached = cachedQueryData(firstPageUrl)
  const [contacts, setContacts]       = useState<any[]>(() => cached?.contacts ?? [])
  const [total, setTotal]             = useState<number>(() => cached?.total ?? 0)
  const [facets, setFacets]           = useState<ContactFacets | null>(() => cached?.facets ?? null)
  const [team, setTeam]               = useState<Member[]>(() => cached?.team ?? [])
  const [loading, setLoading]         = useState(() => !cached)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError]     = useState('')
  useDataReady(loading, 'contactos')
  // El contacto abierto (su ficha) sale de la dirección: ?id=…
  const [closingId, setClosingId]     = useState<string | null>(null)
  const openedHere = useRef<string | null>(null)   // el que se abrió desde la lista: «Contactos» regresa con back()
  const listScroll = useRef(0)       // dónde iba la lista, para regresar al mismo lugar
  const [showImport, setShowImport]   = useState(false)
  const [showExport, setShowExport]   = useState(false)
  const [toast, setToast]             = useState('')
  const [showWhatsAppCampaign, setShowWhatsAppCampaign] = useState(false)

  /* Selección múltiple */
  const [checkedIds, setCheckedIds]         = useState<Set<string>>(new Set())
  const [confirmBulkDel, setConfirmBulkDel] = useState(false)
  const [bulkDeleting, setBulkDeleting]     = useState(false)
  const lastCheckedIdx                      = useRef<number | null>(null)

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3600) }

  /**
   * reset: primera página con los filtros actuales · more: la siguiente página ·
   * refresh: vuelve a pedir lo que ya se ve (tras crear, editar o borrar).
   */
  const shownRef = useRef(contacts.length)
  shownRef.current = contacts.length
  const requestRef = useRef(0)
  const load = useCallback(async (mode: 'reset' | 'more' | 'refresh') => {
    const id = ++requestRef.current
    const offset = mode === 'more' ? shownRef.current : 0
    const limit = mode === 'refresh' ? Math.min(Math.max(PAGE, shownRef.current), MAX_PAGE) : PAGE
    const url = mode === 'reset' ? firstPageUrl
      : `/api/data/contacts?${new URLSearchParams([...listParams, ['limit', String(limit)], offset ? ['offset', String(offset)] : ['facets', '1']])}`
    if (mode === 'more') setLoadingMore(true)
    try {
      const r = await apiFetch(url)
      const d = await r.json().catch(() => ({}))
      if (id !== requestRef.current) return
      // Una respuesta con error no es «no hay contactos»: se dice que falló
      if (!r.ok) throw new Error(d.error || 'No se pudieron cargar los contactos')
      setLoadError('')
      const list: any[] = d.contacts || []
      setContacts(prev => (mode === 'more' ? [...prev, ...list.filter(c => !prev.some(p => p.id === c.id))] : list))
      setTotal(d.total ?? 0)
      if (d.facets) { setFacets(d.facets); setTeam(d.team ?? []) }
    } catch (e) {
      if (id === requestRef.current && (e as Error)?.name !== 'AbortError') {
        setLoadError(e instanceof Error && e.message ? e.message : 'No se pudieron cargar los contactos')
      }
    } finally {
      if (id === requestRef.current) { setLoading(false); setLoadingMore(false) }
    }
  }, [firstPageUrl, listParams])

  // Si se llegó directo a una ficha (Agenda, Oportunidades, buscador), la lista se pide al volver a ella
  const [listOn, setListOn] = useState(!deepId)
  if (!deepId && !listOn) setListOn(true)
  useQueryEffect(() => { if (listOn) load('reset') }, [load, listOn])
  useDataChanged(['contact', 'commercial'], () => { if (listOn) load('refresh') })

  /* ?q= desde el buscador global */
  useEffect(() => { if (urlQuery !== null) setSearch(urlQuery) }, [urlQuery])

  /* La ficha: con ?id=… en la dirección (desde la lista, el buscador, la Agenda, Oportunidades…) */
  const contactId = deepId && deepId !== closingId ? deepId : null
  // Sin ?id= (también con el botón Atrás del navegador) se ve la lista
  useEffect(() => {
    if (deepId) return
    setClosingId(null); openedHere.current = null
  }, [deepId])

  // La página del contacto empieza arriba; al regresar, la lista vuelve a donde iba
  useEffect(() => {
    if (contactId) { window.scrollTo(0, 0); return }
    if (listScroll.current) { window.scrollTo(0, listScroll.current); listScroll.current = 0 }
  }, [contactId])

  const openContact = (c: any) => {
    listScroll.current = window.scrollY
    openedHere.current = c.id
    router.push(`/contactos?id=${encodeURIComponent(c.id)}`, { scroll: false })
  }

  const from = FROM[searchParams.get('from') ?? ''] ?? null
  const closeDetail = () => {
    if (!deepId) return
    // Viene de otra pantalla: Atrás si es la de antes en el historial; si no (enlace pegado), se abre
    if (from) {
      if (previousPath() === from.href) router.back()
      else router.push(from.href)
      return
    }
    setClosingId(deepId)
    // Abierto desde la lista: Atrás deja el historial como estaba; si no (buscador, enlace), a la lista
    if (openedHere.current === deepId) router.back()
    else router.replace('/contactos', { scroll: false })
    openedHere.current = null
  }

  // Opciones de los filtros y sus conteos: de toda la base (no solo lo cargado)
  const segmentOptions = useMemo(() => Object.keys(facets?.segment ?? {}).sort(), [facets])
  const canalOptions   = useMemo(() => Object.keys(facets?.channel ?? {}).sort(), [facets])
  const zoneOptions    = useMemo(() => Object.keys(facets?.zone ?? {}).sort(), [facets])
  const baseTotal      = facets?.total ?? total
  // Responsable: solo donde la tienda reparte a sus clientes. Los míos y los sin asignar, primero
  const salesTeam      = !!session?.store?.salesTeam
  const uid            = session?.user.id ?? ''
  const ownerOptions   = useMemo(() => [...(uid ? [uid] : []), NO_OWNER, ...team.filter(m => m.user_id !== uid).map(m => m.user_id)], [team, uid])
  const ownerLabel     = (v: string) => v === uid ? 'Míos' : v === NO_OWNER ? 'Sin asignar' : team.find(m => m.user_id === v)?.name ?? 'Usuario'
  const pickersOn = [segF, canalF, zoneF, statusF, lineF, ownerF].some(f => f.length > 0)
  const filtersOn = pickersOn || view !== 'todos' || !!search.trim()
  const clearPickers = () => { for (const set of [setSegF, setCanalF, setZoneF, setStatusF, setLineF, setOwnerF]) set([]) }
  const clearFilters = () => { clearPickers(); setView('todos'); setSearch('') }
  // La vista ya trae su avance o su teléfono: ese filtro se quita mientras se ve
  const current = contactView(view)
  const pickView = (key: ContactView) => {
    const v = contactView(key)
    if (v.status) setStatusF([])
    if (v.line) setLineF([])
    setView(key)
  }
  const today = todayISO(session?.store?.timezone)

  /* ── Selección múltiple ── */
  const someChecked        = checkedIds.size > 0
  const allFilteredChecked = contacts.length > 0 && contacts.every(c => checkedIds.has(c.id))

  const clearSelection = () => {
    setCheckedIds(new Set())
    lastCheckedIdx.current = null
    setConfirmBulkDel(false)
  }
  // Otra búsqueda o filtro: lo elegido antes ya no se ve, así que se suelta
  // (si no, «Eliminar 5» podría borrar contactos que no están en pantalla)
  useEffect(() => {
    setCheckedIds(new Set())
    lastCheckedIdx.current = null
    setConfirmBulkDel(false)
  }, [filterParams])

  const toggleAll = () => {
    setCheckedIds(prev => {
      const next = new Set(prev)
      if (allFilteredChecked) contacts.forEach(c => next.delete(c.id))
      else                     contacts.forEach(c => next.add(c.id))
      return next
    })
    lastCheckedIdx.current = null
  }

  const toggleCheck = (id: string, idx: number, shiftKey: boolean) => {
    if (shiftKey && lastCheckedIdx.current !== null) {
      const from = Math.min(lastCheckedIdx.current, idx)
      const to   = Math.max(lastCheckedIdx.current, idx)
      setCheckedIds(prev => {
        const next = new Set(prev)
        contacts.slice(from, to + 1).forEach(c => next.add(c.id))
        return next
      })
    } else {
      setCheckedIds(prev => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else              next.add(id)
        return next
      })
      lastCheckedIdx.current = idx
    }
  }

  const handleBulkDelete = async () => {
    setBulkDeleting(true)
    const ids = [...checkedIds]
    const deleted = new Set<string>()
    // Un request por cada 500
    for (let i = 0; i < ids.length; i += 500) {
      const chunk = ids.slice(i, i + 500)
      const r = await apiFetch('/api/data/contacts', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: chunk }),
      }).catch(() => null)
      if (r?.ok) chunk.forEach(id => deleted.add(id))
    }
    setContacts(prev => prev.filter(c => !deleted.has(c.id)))
    clearSelection()
    setBulkDeleting(false)
    if (deleted.size) notifyDataChanged('contact')
    const n = deleted.size
    showToast(n === ids.length
      ? `${n} contacto${n !== 1 ? 's' : ''} eliminado${n !== 1 ? 's' : ''}`
      : `Se eliminaron ${n} de ${ids.length}. Intenta de nuevo con el resto.`)
  }

  const countText = !facets ? (loading ? null : '')   // '' = no se pudo cargar: no se dice «0 contactos»
    : filtersOn ? `${fmtN(total)} de ${fmtN(baseTotal)}` : `${fmtN(baseTotal)} contacto${baseTotal !== 1 ? 's' : ''}`
  const tools = isAdmin && (
    <div className={s.tools}>
      {canManage && <button className="btn btn-ghost" onClick={() => setShowImport(true)} title="Importar desde Excel o CSV"><Ico.upload /> Importar</button>}
      <button className="btn btn-ghost" onClick={() => setShowExport(true)} disabled={!baseTotal} title="Exportar a Excel"><Ico.download /> Exportar</button>
    </div>
  )

  return (
    <>
      <PageCount>{countText ?? <SkText w={96} inline />}</PageCount>
      <div hidden={!!contactId}>
      <PlanLimitHint kind="contacts" used={baseTotal} />
      {/* Celular: el título con su total. En computadora los pone el renglón del título */}
      <div className={s.head}>
        <h2>Contactos</h2>
        <span className={s.headCount}>{countText ?? <SkText w={80} inline />}</span>
      </div>

      <section className={s.card} aria-label="Lista de contactos">
        <div className={`status-tabs ${s.tabs}`} role="group" aria-label="Vistas">
          {CONTACT_VIEWS.map(v => {
            const n = facets ? viewCount(v.key, facets) : undefined
            return (
              <button key={v.key} type="button" className={`status-tab ${view === v.key ? 'active' : ''}`} aria-pressed={view === v.key} onClick={() => pickView(v.key)}>
                {v.label}
                {n !== undefined ? <span className="status-tab-count">{fmtN(n)}</span> : !facets && loading && <Sk w={28} h={16} r={4} />}
              </button>
            )
          })}
        </div>
        {someChecked ? (
          /* ── Barra de selección ── */
          <div className={s.selBar}>
            <strong aria-live="polite">{fmtN(checkedIds.size)} seleccionado{checkedIds.size !== 1 ? 's' : ''}</strong>
            <button className={`btn ${s.selCancel}`} onClick={clearSelection}><Ico.xmark /> Cancelar</button>
            <div className={s.selActions}>
              {canCampaign && !readonly && (
                <button className={`btn ${s.selSend}`} onClick={() => setShowWhatsAppCampaign(true)}><Ico.whatsapp /> Enviar WhatsApp</button>
              )}
              {canManage && (
                <button className={`btn ${s.selDelete}`} onClick={() => setConfirmBulkDel(true)}><Ico.trash /> Eliminar</button>
              )}
            </div>
          </div>
        ) : (
          <div className={s.bar}>
            <label className={`list-search ${s.search}`}>
              <Ico.search />
              <input placeholder="Buscar en contactos" aria-label="Buscar en contactos: nombre, teléfono o empresa" value={search} onChange={e => setSearch(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setSearch('') }} />
              {search && <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda"><X size={15} /></button>}
            </label>
            <div className={s.filters}>
              {/* Los filtros salen de los datos: mientras llegan, su lugar en gris */}
              {!facets && loading && [104, 72, 86, 94, 118, 76].map((w, i) => <Sk key={i} w={w} h={32} r={6} />)}
              {segmentOptions.length > 0 && (
                <FilterDropdown values={segF} options={segmentOptions} onChange={setSegF}
                  countFor={v => facets?.segment[v] ?? 0} allCount={baseTotal}
                  label="Segmento" allLabel="Todos los segmentos" searchPlaceholder="Buscar segmento…" />
              )}
              {zoneOptions.length > 0 && (
                <FilterDropdown values={zoneF} options={zoneOptions} onChange={setZoneF}
                  countFor={v => facets?.zone[v] ?? 0} allCount={baseTotal}
                  label="Zona" allLabel="Todas las zonas" searchPlaceholder="Buscar zona…" />
              )}
              {facets && baseTotal > 0 && !current.status && (
                <FilterDropdown values={statusF} options={STAGE_OPTIONS} onChange={setStatusF} searchable={false}
                  countFor={facets.status ? v => stageCount(v, facets) : undefined} allCount={facets.status ? baseTotal : undefined}
                  label="Avance" allLabel="Todos los avances" optionLabel={stageLabel} />
              )}
              {facets && baseTotal > 0 && !current.line && (
                <FilterDropdown values={lineF} options={[...PHONE_FILTERS]} onChange={setLineF} searchable={false}
                  countFor={v => facets.line[v as PhoneFilter] ?? 0} allCount={baseTotal}
                  label="Teléfono" allLabel="Todos" optionLabel={v => PHONE_FILTER_LABELS[v as PhoneFilter]} />
              )}
              {facets && baseTotal > 0 && salesTeam && (
                <FilterDropdown values={ownerF} options={ownerOptions} onChange={setOwnerF} searchable={ownerOptions.length > 8}
                  countFor={facets.owner ? v => facets.owner?.[v] ?? 0 : undefined} allCount={facets.owner ? baseTotal : undefined}
                  label="Responsable" allLabel="Todos los responsables" optionLabel={ownerLabel} searchPlaceholder="Buscar persona…" />
              )}
              {canalOptions.length > 0 && (
                <FilterDropdown values={canalF} options={canalOptions} onChange={setCanalF}
                  countFor={v => facets?.channel[v] ?? 0} allCount={baseTotal}
                  label="Canal" allLabel="Todos los canales" searchPlaceholder="Buscar canal…" />
              )}
              {pickersOn && <button type="button" className={s.clear} onClick={clearPickers}>Limpiar</button>}
            </div>
            {(loading || baseTotal > 0) && <div className={s.order}>
              <ArrowUpDown aria-hidden="true" />
              <Select className={s.orderSel} value={order} onChange={v => setOrder(v as ContactOrder)} aria-label="Ordenar por" title="Ordenar"
                options={CONTACT_ORDERS.map(o => ({ value: o.key, label: o.label }))} />
            </div>}
          </div>
        )}

        {loading ? (
          <ContactsTableSkeleton selectable={canManage} owner={salesTeam} />
        ) : loadError && contacts.length === 0 ? (
          <LoadFailed message={loadError} onRetry={() => { setLoading(true); load('reset') }} />
        ) : contacts.length === 0 ? (
          <div className="empty-state">
            {filtersOn
              ? <>Ningún contacto coincide. <button className="link-btn" onClick={clearFilters}>Quitar filtros</button>{!readonly && search.trim() && <> · <button className="link-btn" onClick={() => {
                  const digits = search.replace(/\D/g, '')
                  openQuickCreate(digits.length >= 7 ? { kind: 'contact', phone: digits } : { kind: 'contact', name: search.trim() })
                }}>Crear “{search.trim()}”</button></>}</>
              : <>Aún no tienes contactos.{!readonly && <> {canManage && <><button className="link-btn" onClick={() => setShowImport(true)}>Importa tu Excel</button> o </>}<button className="link-btn" onClick={() => openQuickCreate({ kind: 'contact' })}>{canManage ? 'crea el primero' : 'Crea el primero'}</button>.</>}</>}
          </div>
        ) : (
          <ContactsTable contacts={contacts} today={today} manage={canManage} waModule={waModule} owner={salesTeam}
            checked={checkedIds} allChecked={allFilteredChecked} onToggleAll={toggleAll} onToggle={toggleCheck} onOpen={openContact} />
        )}
        {(tools || contacts.length > 0) && (
          <div className={s.foot}>
            {loading ? <SkText w={150} inline /> : contacts.length > 0 && (
              <span>
                Mostrando {fmtN(contacts.length)} de {fmtN(total)}
                {contacts.length < total && (
                  <button type="button" className={s.more} onClick={() => load('more')} disabled={loadingMore}>{loadingMore ? 'Cargando…' : 'Ver más'}</button>
                )}
              </span>
            )}
            {tools}
          </div>
        )}
      </section>
      <ConfirmDialog open={confirmBulkDel} busy={bulkDeleting}
        title={checkedIds.size === 1 ? '¿Eliminar 1 contacto?' : `¿Eliminar ${fmtN(checkedIds.size)} contactos?`}
        confirmLabel="Eliminar" busyLabel="Eliminando…"
        onConfirm={handleBulkDelete} onCancel={() => setConfirmBulkDel(false)}>
        {DELETE_NOTE}
      </ConfirmDialog>
      </div>

      {contactId && (
        <ContactPage
          key={contactId}
          contactId={contactId}
          initial={contacts.find(c => c.id === contactId)}
          open={openWith(searchParams)}
          backLabel={from?.label ?? 'Contactos'}
          readonly={readonly}
          canDelete={canManage}
          waModule={waModule}
          onClose={closeDetail}
          onChanged={(updated, message) => {
            setContacts(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c))
            showToast(message)
          }}
          onDeleted={id => {
            closeDetail()
            setContacts(prev => prev.filter(c => c.id !== id))
            notifyDataChanged('contact')
            showToast('Contacto eliminado')
          }}
        />
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onDone={(msg) => { setShowImport(false); notifyDataChanged('contact'); showToast(msg) }}
        />
      )}

      {showExport && (
        <ExportModal filterParams={filterParams} total={baseTotal} visibleTotal={total} filtered={filtersOn} onClose={() => setShowExport(false)} />
      )}

      {showWhatsAppCampaign && (
        <WhatsAppCampaignModal
          contactIds={[...checkedIds]}
          contacts={contacts}
          onClose={() => setShowWhatsAppCampaign(false)}
          onDone={() => { setShowWhatsAppCampaign(false); clearSelection() }}
        />
      )}


      {toast && (
        <div className="toast-fixed">
          <Ico.check />
          {toast}
        </div>
      )}
    </>
  )
}

/* ── Exportar a Excel: lo que estás viendo o toda la base (se pide al servidor al descargar) ── */
function ExportModal({ filterParams, total, visibleTotal, filtered, onClose }: {
  filterParams: [string, string][]; total: number; visibleTotal: number; filtered: boolean; onClose: () => void
}) {
  const [mode, setMode] = useState<'visible' | 'all'>(filtered ? 'visible' : 'all')
  const timezone = useSession()?.store?.timezone
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const count = mode === 'visible' ? visibleTotal : total

  const doExport = async () => {
    setBusy(true); setError('')
    try {
      const params = new URLSearchParams([...(mode === 'visible' ? filterParams : []), ['all', '1']])
      const r = await apiFetch(`/api/data/contacts?${params}`)
      if (!r.ok) throw new Error()
      const data: any[] = (await r.json()).contacts ?? []
      const rows = contactSheetRows(data, { profile: 'list', timezone })
      const XLSX = await import('xlsx')
      const ws = XLSX.utils.json_to_sheet(rows)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Contactos')
      XLSX.writeFile(wb, `contactos${mode === 'visible' && filtered ? '-filtrados' : ''}-${new Date().toLocaleDateString('en-CA')}.xlsx`)
      onClose()
    } catch {
      setError('No se pudo preparar el archivo. Intenta de nuevo.')
      setBusy(false)
    }
  }

  const option = (key: 'visible' | 'all', title: string, sub: string) => (
    <label className={`radio-card ${mode === key ? 'active' : ''}`}>
      <input type="radio" checked={mode === key} onChange={() => setMode(key)} />
      <span><strong>{title}</strong><small>{sub}</small></span>
    </label>
  )

  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Exportar a Excel</h3>
          <button className="modal-close btn-icon" onClick={onClose} aria-label="Cerrar"><Ico.close /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filtered && option('visible', `Los ${visibleTotal.toLocaleString('es-MX')} que coinciden`, 'Con la búsqueda y los filtros actuales')}
            {option('all', 'Toda la base', `${total.toLocaleString('es-MX')} contactos`)}
          </div>
          <div className="soft-note" style={{ marginTop: 14, marginBottom: 0 }}>
            Columnas: {contactSheetSummary('list')}.
          </div>
          {error && <div className="field-error" style={{ marginTop: 10 }}>{error}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn-primary" onClick={doExport} disabled={count === 0 || busy}>
            <Ico.download /> {busy ? 'Preparando…' : `Descargar ${count.toLocaleString('es-MX')}`}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Modal de campaña de WhatsApp — plantilla + vista previa + envío a los contactos elegidos ── */
function WhatsAppCampaignModal({
  contactIds, contacts, onClose, onDone,
}: {
  contactIds: string[]; contacts: any[]; onClose: () => void; onDone: () => void
}) {
  const [selection, setSelection] = useState<WhatsAppTemplateSelection | null>(null)
  const { quota, refetch: refetchQuota } = useWhatsAppCampaignQuota()
  const { phase, total, done, sent, failed, skipped, outcomes, stopReason, askConfirm, backToForm, run, cancel } = useCampaignSend()

  // Quién puede recibirla lo decide el servidor con la misma regla que Campañas y el envío
  const [audience, setAudience] = useState<ChosenContact[] | null>(null)
  useEffect(() => {
    apiFetch('/api/whatsapp/campaigns/audience', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contactIds }),
    }).then(r => r.json()).then(d => setAudience(Array.isArray(d.contacts) ? d.contacts : []))
      .catch(() => {
        // Sin respuesta: lo mínimo de antes (el envío vuelve a revisar a cada uno)
        const ids = new Set(contactIds)
        setAudience(contacts.filter(c => ids.has(c.id)).map(c => ({
          id: c.id, name: c.name, phone: c.phone, segment: c.segment ?? null, hold: false,
          block: c.wa_opt_out ? 'opt_out' : c.phone ? null : 'no_phone',
        })))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const marketing = isMarketing(selection?.category)
  const chosen = audience ?? []
  const selectedContacts = chosen.filter(c => !c.block && !(marketing && c.hold))
  const optedOut = chosen.filter(c => c.block === 'opt_out').length
  const noPhone = chosen.filter(c => c.block === 'no_phone').length
  const noWhatsApp = chosen.filter(c => c.block === 'landline' || c.block === 'no_whatsapp').length
  const onHold = chosen.filter(c => !c.block && marketing && c.hold).length
  const exampleName = (selectedContacts[0]?.name || 'Cliente').trim().split(/\s+/)[0]

  const overQuota = isOverQuota(quota, selectedContacts.length)
  const canSend = !!selection?.ready && selectedContacts.length > 0 && !overQuota && quota?.canSendMessage !== 'BLOCKED'
  const busy = phase === 'sending'

  const handleConfirmed = async () => {
    if (!selection) return
    await run(selectedContacts.map(c => ({ id: c.id, name: c.name, phone: c.phone })), selection,
      campaignLabelFor(selectedContacts.map(c => c.segment)))
    refetchQuota()
  }

  return (
    <div className="modal" onClick={busy ? undefined : onClose}>
      <div className="modal-card" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>Enviar plantilla de WhatsApp</h3>
          {!busy && <button className="modal-close btn-icon" onClick={onClose} aria-label="Cerrar"><Ico.close /></button>}
        </div>

        <div className="modal-body">
          {phase === 'results' ? (
            <CampaignResultsPanel sent={sent} skipped={skipped} failed={failed} outcomes={outcomes} stopReason={stopReason} onDone={onDone} />
          ) : phase === 'sending' ? (
            <CampaignProgressPanel total={total} done={done} sent={sent} failed={failed} skipped={skipped} onCancel={cancel} />
          ) : phase === 'confirm' ? (
            <CampaignConfirmPanel
              targetCount={selectedContacts.length} selection={selection} quota={quota}
              onConfirm={handleConfirmed} onCancel={backToForm}
            />
          ) : (
            <>
              <WhatsAppTemplatePicker exampleName={exampleName} onChange={setSelection} />
              <div className="wa-quota" style={{ marginTop: 14 }}>
                {audience === null ? 'Revisando a quién se le puede enviar…' : <>
                  Se enviará a <strong>{selectedContacts.length}</strong> contacto{selectedContacts.length !== 1 ? 's' : ''} seleccionado{selectedContacts.length !== 1 ? 's' : ''}.
                  {optedOut > 0 && <> Se omiten <strong>{optedOut}</strong> que pidieron no recibir campañas.</>}
                  {noPhone > 0 && <> Se omiten <strong>{noPhone}</strong> sin teléfono.</>}
                  {noWhatsApp > 0 && <> Se omiten <strong>{noWhatsApp}</strong> sin WhatsApp (pueden ser teléfonos fijos).</>}
                  {onHold > 0 && <> Se omiten <strong>{onHold}</strong> a quienes Meta pidió no reenviarles marketing por ahora.</>}
                </>}
              </div>
              <CampaignQuotaNote quota={quota} selectedCount={selectedContacts.length} />
            </>
          )}
        </div>

        {phase === 'idle' && (
          <div className="modal-foot">
            <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button className="btn btn-primary" onClick={askConfirm} disabled={!canSend}>
              <Ico.send /> Enviar a {selectedContacts.length}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Modal de importación CSV/XLSX (con previsualización y solo celulares) ── */
function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (summary: string) => void }) {
  type Step = 'drop' | 'map' | 'preview' | 'importing' | 'done'
  const [step, setStep]         = useState<Step>('drop')
  const [rows, setRows]         = useState<Record<string, unknown>[]>([])
  const [headers, setHeaders]   = useState<string[]>([])
  const [mapping, setMapping]   = useState<ContactMapping>({})
  const [progress, setProgress] = useState(0)
  const [total, setTotal]       = useState(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError]       = useState('')
  const [preview, setPreview]   = useState<ContactImport | null>(null)

  // Sugerir el mapeo por el nombre de la columna (Nombre, Teléfono, Correo…)
  const autoMap = (hdrs: string[]) => setMapping(guessContactMapping(hdrs))

  const parseFile = async (file: File) => {
    setError('')
    if (file.size > SHEET_MAX_BYTES) { setError('El archivo excede 10 MB.'); return }
    try {
      const { headers: hdrs, rows: data } = await readSheet(file)
      if (!data.length) { setError('El archivo no tiene filas de datos.'); return }
      setHeaders(hdrs); setRows(data); autoMap(hdrs); setStep('map')
    } catch {
      setError(/\.xlsx?$/i.test(file.name) ? 'No se pudo leer el archivo Excel.' : 'No se pudo leer el CSV.')
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) parseFile(file)
  }

  const buildPreview = () => {
    setPreview(buildContactImport(rows, mapping))
    setStep('preview')
  }

  // Importación por lotes de 200. Los teléfonos ya registrados se omiten en el servidor.
  const doImport = async () => {
    if (!preview) return
    setStep('importing'); setTotal(preview.valid.length); setProgress(0)
    let inserted = 0, duplicates = 0, failed = 0, skipped = 0, done = 0
    let limitMessage = ''
    await batchQueryChanges(async () => {
    for (let i = 0; i < preview.valid.length; i += 200) {
      const chunk = preview.valid.slice(i, i + 200)
      // Plan Litro lleno: el resto ya no cabe (no se manda)
      if (limitMessage) { skipped += chunk.length; done += chunk.length; setProgress(done); continue }
      try {
        const r = await apiFetch('/api/data/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contacts: chunk }),
        })
        const d = await r.json().catch(() => ({}))
        if (r.ok) {
          inserted += d.inserted ?? 0; duplicates += d.duplicates ?? 0; failed += d.invalid ?? 0; skipped += d.overLimit ?? 0
          if (d.limitMessage) limitMessage = d.limitMessage
        } else if (d.code === 'PLAN_LIMIT') { skipped += chunk.length; limitMessage = d.error }
        else failed += chunk.length
      } catch { failed += chunk.length }
      done += chunk.length; setProgress(done)
    }
    })
    // El resultado se queda en la ventana hasta que se cierre (antes era un aviso de 2 s)
    setResult({ inserted, duplicates, skipped, failed, limitMessage })
    setStep('done')
  }
  const [result, setResult] = useState<{ inserted: number; duplicates: number; skipped: number; failed: number; limitMessage: string } | null>(null)
  const finish = () => {
    if (!result) return onClose()
    const n = result.inserted
    onDone(`Importación: ${n} contacto${n !== 1 ? 's' : ''} nuevo${n !== 1 ? 's' : ''}`)
  }

  const titleMap: Record<Step, string> = {
    drop: 'Importar contactos', map: 'Relaciona las columnas',
    preview: 'Revisa antes de importar', importing: 'Importando…', done: 'Importación terminada',
  }

  return (
    <div className="modal" onClick={step === 'importing' ? undefined : step === 'done' ? finish : onClose}>
      <div className="modal-card" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{titleMap[step]}</h3>
          {step !== 'importing' && <button className="modal-close btn-icon" onClick={step === 'done' ? finish : onClose} aria-label="Cerrar"><Ico.close /></button>}
        </div>
        <div className="modal-body">
          {step === 'drop' && (
            <>
              <label className={`import-drop ${dragging ? 'over' : ''}`}
                onDragOver={e => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)} onDrop={handleDrop}>
                <Upload size={40} strokeWidth={1.5} style={{ color: 'var(--muted)', margin: '0 auto 12px', display: 'block' }} />
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Arrastra un archivo CSV o Excel</div>
                <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 12 }}>o haz clic para seleccionar</div>
                <input type="file" accept=".csv,.xlsx,.xls" onChange={e => { const f = e.target.files?.[0]; if (f) parseFile(f) }} />
              </label>
              <div className="soft-note" style={{ marginTop: 12, marginBottom: 0 }}>
                Cada contacto necesita nombre y un teléfono de 10 dígitos. Los inválidos y los que ya están registrados se omiten solos.
              </div>
              {error && <div className="field-error" style={{ marginTop: 10 }}>{error}</div>}
            </>
          )}
          {step === 'map' && (
            <>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 0, marginBottom: 14 }}>
                Indica qué columna del archivo <strong>({rows.length} filas)</strong> corresponde a cada dato. Ya sugerimos las que reconocimos.
              </p>
              <div>
                {CONTACT_IMPORT_FIELDS.map(({ field, label }) => (
                  <div className="map-row" key={field}>
                    <span className="map-label">{label}{CONTACT_IMPORT_REQUIRED.includes(field) ? ' *' : ''}</span>
                    <Select className="map-select" value={mapping[field] || ''} onChange={v => setMapping(m => ({ ...m, [field]: v }))}
                      aria-label={`Columna para ${label}`} searchPlaceholder="Buscar columna…"
                      options={[{ value: '', label: 'Ignorar', hint: 'Este dato no se importa' }, ...toOptions(headers)]} />
                  </div>
                ))}
              </div>
            </>
          )}
          {step === 'preview' && preview && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ padding: '14px 16px', background: 'var(--success-soft)', border: '1px solid #BDE7C9', borderRadius: 6, textAlign: 'center' }}>
                  <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--success-fill)', lineHeight: 1 }}>{preview.valid.length}</div>
                  <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 4, fontWeight: 600 }}>Teléfonos válidos</div>
                  <div style={{ fontSize: 11, color: 'var(--success-fill)', marginTop: 2 }}>Se importarán</div>
                </div>
                <div style={{ padding: '14px 16px', background: 'var(--danger-soft)', border: '1px solid #F7C1C9', borderRadius: 6, textAlign: 'center' }}>
                  <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--danger)', lineHeight: 1 }}>{preview.invalid + preview.noName}</div>
                  <div style={{ fontSize: 12, color: 'var(--danger-ink)', marginTop: 4, fontWeight: 600 }}>Se omitirán</div>
                  <div style={{ fontSize: 11, color: '#E8798A', marginTop: 2 }}>Sin nombre o inválidos</div>
                </div>
              </div>
              {(preview.invalid > 0 || preview.noName > 0) && (
                <div style={{ padding: '10px 14px', background: 'var(--paper)', borderRadius: 6, fontSize: 12.5, color: 'var(--muted)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {preview.invalid > 0  && <span className="with-icon"><TriangleAlert size={14} style={{ color: 'var(--warning)' }} /> <span><strong>{preview.invalid}</strong> teléfono{preview.invalid !== 1 ? 's' : ''} con formato inválido</span></span>}
                  {preview.noName > 0   && <span className="with-icon"><UserRound size={14} /> <span><strong>{preview.noName}</strong> fila{preview.noName !== 1 ? 's' : ''} sin nombre</span></span>}
                </div>
              )}
              {preview.badEmail > 0 && (
                <div className="soft-note" style={{ margin: 0 }}>
                  <strong>{preview.badEmail}</strong> correo{preview.badEmail !== 1 ? 's' : ''} con formato inválido: esos contactos se importan sin correo.
                </div>
              )}
              {preview.valid.length === 0 && (
                <div style={{ padding: '12px', background: 'var(--danger-soft)', borderRadius: 6, fontSize: 13, color: 'var(--danger)', textAlign: 'center', fontWeight: 500 }}>
                  No hay contactos válidos para importar en este archivo.
                </div>
              )}
            </div>
          )}
          {step === 'done' && result && (
            <div className="import-result">
              <p className="import-result-main"><Ico.check /> <strong>{result.inserted.toLocaleString('es-MX')}</strong> contacto{result.inserted !== 1 ? 's' : ''} nuevo{result.inserted !== 1 ? 's' : ''}</p>
              <ul>
                {result.duplicates > 0 && <li><strong>{result.duplicates.toLocaleString('es-MX')}</strong> ya existían (mismo teléfono): no se duplicaron.</li>}
                {result.skipped > 0 && <li><strong>{result.skipped.toLocaleString('es-MX')}</strong> no cupieron en tu plan.{result.limitMessage ? ` ${result.limitMessage}` : ''}</li>}
                {result.failed > 0 && <li><strong>{result.failed.toLocaleString('es-MX')}</strong> no se pudieron guardar. Revisa esas filas en tu archivo e inténtalo de nuevo; los que ya entraron no se duplican.</li>}
                {(preview?.invalid ?? 0) + (preview?.noName ?? 0) > 0 && <li><strong>{((preview?.invalid ?? 0) + (preview?.noName ?? 0)).toLocaleString('es-MX')}</strong> filas se omitieron antes de importar (sin nombre o teléfono inválido).</li>}
                {(preview?.badEmail ?? 0) > 0 && <li><strong>{preview!.badEmail.toLocaleString('es-MX')}</strong> entraron sin correo porque estaba mal escrito.</li>}
              </ul>
            </div>
          )}
          {step === 'importing' && (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Importando {progress} de {total}…</div>
              <div className="progress-bar"><div className="progress-fill" style={{ width: `${total > 0 ? (progress / total) * 100 : 0}%` }}></div></div>
            </div>
          )}
        </div>
        {step === 'done' && (
          <div className="modal-foot">
            <button className="btn btn-primary" onClick={finish}>Listo</button>
          </div>
        )}
        {step !== 'importing' && step !== 'done' && (
          <div className="modal-foot">
            <button className="btn btn-ghost" onClick={
              step === 'preview' ? () => setStep('map')
              : step === 'map' ? () => setStep('drop')
              : onClose
            }>
              {step === 'drop' ? 'Cancelar' : 'Volver'}
            </button>
            {step === 'map' && (
              <button className="btn btn-primary" onClick={buildPreview} disabled={!mapping.name || !mapping.phone}>
                Revisar →
              </button>
            )}
            {step === 'preview' && preview && preview.valid.length > 0 && (
              <button className="btn btn-primary" onClick={doImport}>
                <Ico.plus /> Importar {preview.valid.length} celulares
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
