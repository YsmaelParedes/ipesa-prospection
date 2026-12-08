'use client'

import { PlanLimitHint } from '@/components/PlanLimitHint'
import { useDataReady, useQueryEffect } from '@/lib/useCachedQuery'


import { cachedQueryData, apiFetch, batchQueryChanges } from '@/lib/apiClient'


import { Suspense, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Avatar, TipoChip, CanalChip, FilterDropdown, fmtDateLong, fmtPhone, normalizePhone, segmentColor } from '@/components/CrmUI'
import { waMeLink } from '@/lib/phone'
import { StatusChip, fmtDay } from '@/components/CommercialUI'
import { Select, toOptions } from '@/components/Select'
import { ZoneField } from '@/components/ZoneField'
import { phoneDigits } from '@/components/ContactFormModal'
import { useSession } from '@/lib/profile'
import { dayInZone } from '@/lib/datetime'
import { useCatalogs } from '@/lib/catalogs'
import { notifyDataChanged, openQuickCreate, useDataChanged } from '@/lib/crmEvents'
import { normText } from '@/lib/searchIndex'
import { PHONE_FILTERS, PHONE_FILTER_LABELS, phoneKind, type PhoneFilter } from '@/lib/lineType'
import { WhatsAppTemplatePicker, type WhatsAppTemplateSelection } from '@/components/WhatsAppTemplatePicker'
import { useWhatsAppCampaignQuota, CampaignQuotaNote, isOverQuota } from '@/components/WhatsAppCampaignQuota'
import { useCampaignSend, CampaignConfirmPanel, CampaignProgressPanel, CampaignResultsPanel } from '@/components/WhatsAppCampaignSend'
import { campaignLabelFor } from '@/lib/campaignKinds'
import type { ChosenContact } from '@/lib/campaignAudience'
import { MessageText, StatusTicks, WindowBadge, fmtTime, mediaCaption } from '@/components/WhatsAppUI'
import { WhatsAppIcon } from '@/components/icons'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ClientQuotesList, useClientQuotes } from '@/components/ClientQuotes'
import { QuoteStartDialog } from '@/components/QuoteStartDialog'
import { ContactMail } from '@/components/ContactMail'
import { LoadFailed } from '@/components/LoadFailed'
import { Sk } from '@/components/Skeleton'
import { ContactsPageSkeleton, ContactsTableSkeleton } from '@/components/skeletons/ContactsSkeleton'
import { MiniThreadSkeleton } from '@/components/skeletons/WhatsAppSkeleton'
import { X, Phone, Mail, Plus, Upload, Download, ChevronRight, Check, SquarePen, Trash2, Search, Send, TriangleAlert, UserRound } from 'lucide-react'

/* ── Iconos (Lucide + logo de WhatsApp) ── */
const Ico = {
  close:    () => <X size={18} />,
  phone:    () => <Phone size={14} />,
  mail:     () => <Mail size={14} />,
  plus:     () => <Plus size={14} strokeWidth={2.4} />,
  upload:   () => <Upload size={14} />,
  download: () => <Download size={14} />,
  chevron:  () => <ChevronRight size={14} style={{ color: 'var(--muted-2)' }} />,
  check:    () => <Check size={14} strokeWidth={2.4} style={{ color: 'var(--warning-fill)' }} />,
  edit:     () => <SquarePen size={14} />,
  trash:    () => <Trash2 size={14} />,
  xmark:    () => <X size={13} strokeWidth={2.5} />,
  search:   () => <Search size={16} style={{ color: 'var(--muted)' }} />,
  whatsapp: () => <WhatsAppIcon size={14} />,
  send:     () => <Send size={14} />,
}

const CAMPOS_DESTINO = ['name', 'phone', 'email', 'company', 'address', 'postal_code', 'segment', 'acquisition_channel']
/** Al importar: largos máximos de la base (lib/contacts CONTACT_SCHEMA) y la misma regla de correo. */
const IMPORT_MAX: Record<string, number> = { name: 200, email: 254, company: 200, address: 500, segment: 100, acquisition_channel: 100 }
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CAMPO_LABELS: Record<string, string> = {
  name: 'Nombre', phone: 'Teléfono', email: 'Correo', company: 'Empresa',
  address: 'Dirección', postal_code: 'C.P.', segment: 'Segmento', acquisition_channel: 'Canal',
}

/** Lo que pasa al eliminar contactos (su historial comercial sigue contando en los reportes). */
const DELETE_NOTE = 'Sus llamadas, cotizaciones y ventas se quedan en tus números y reportes. El contacto no se puede recuperar.'

/** Contactos por página y lo más que se vuelve a pedir de una vez al refrescar. */
const PAGE = 50
const MAX_PAGE = 200
/** Conteos de toda la base para los filtros (función contact_facets de la base). */
type Facets = {
  total: number
  segment: Record<string, number>; channel: Record<string, number>; zone: Record<string, number>
  line: Record<PhoneFilter, number>
}

export default function ContactosPage() {
  // useSearchParams (?id= ficha directa, ?q= búsqueda) requiere Suspense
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

  // Filtros: se aplican en el servidor (la base completa no se baja)
  const [segF, setSegF]               = useState('Todos')
  const [canalF, setCanalF]           = useState('Todos')
  const [zoneF, setZoneF]             = useState('Todos')
  const [lineF, setLineF]             = useState('Todos')
  const [search, setSearch]           = useState(urlQuery ?? '')
  const [query, setQuery]             = useState((urlQuery ?? '').trim())
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(t)
  }, [search])
  const filterParams = useMemo(() => {
    const p: Record<string, string> = {}
    if (segF !== 'Todos') p.segment = segF
    if (canalF !== 'Todos') p.channel = canalF
    if (zoneF !== 'Todos') p.zone = zoneF
    if (lineF !== 'Todos') p.line = lineF
    if (query) p.q = query
    return p
  }, [segF, canalF, zoneF, lineF, query])
  const firstPageUrl = `/api/data/contacts?${new URLSearchParams({ ...filterParams, limit: String(PAGE), facets: '1' })}`

  const cached = cachedQueryData(firstPageUrl)
  const [contacts, setContacts]       = useState<any[]>(() => cached?.contacts ?? [])
  const [total, setTotal]             = useState<number>(() => cached?.total ?? 0)
  const [facets, setFacets]           = useState<Facets | null>(() => cached?.facets ?? null)
  const [loading, setLoading]         = useState(() => !cached)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError]     = useState('')
  useDataReady(loading, 'contactos')
  const [selected, setSelected]       = useState<any | null>(null)
  const [showImport, setShowImport]   = useState(false)
  const [showExport, setShowExport]   = useState(false)
  const [toast, setToast]             = useState('')
  const [showWhatsAppCampaign, setShowWhatsAppCampaign] = useState(false)

  /* Selección múltiple */
  const [checkedIds, setCheckedIds]         = useState<Set<string>>(new Set())
  const [confirmBulkDel, setConfirmBulkDel] = useState(false)
  const [bulkDeleting, setBulkDeleting]     = useState(false)
  const lastCheckedIdx                      = useRef<number | null>(null)

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2400) }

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
      : `/api/data/contacts?${new URLSearchParams({ ...filterParams, limit: String(limit), ...(offset ? { offset: String(offset) } : { facets: '1' }) })}`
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
      if (d.facets) setFacets(d.facets)
      setSelected((prev: any) => prev ? (list.find(c => c.id === prev.id) ?? prev) : prev)
    } catch (e) {
      if (id === requestRef.current && (e as Error)?.name !== 'AbortError') {
        setLoadError(e instanceof Error && e.message ? e.message : 'No se pudieron cargar los contactos')
      }
    } finally {
      if (id === requestRef.current) { setLoading(false); setLoadingMore(false) }
    }
  }, [firstPageUrl, filterParams])

  useQueryEffect(() => { load('reset') }, [load])
  useDataChanged(['contact'], () => load('refresh'))

  /* ?q= desde el buscador global */
  useEffect(() => { if (urlQuery !== null) setSearch(urlQuery) }, [urlQuery])

  /* Abrir la ficha indicada en la URL (?id=…), p. ej. desde el buscador o la bandeja de WhatsApp */
  useQueryEffect(() => {
    if (!deepId || loading) return
    const found = contacts.find(c => c.id === deepId)
    if (found) { setSelected(found); return }
    apiFetch(`/api/data/contacts/${deepId}`).then(r => (r.ok ? r.json() : null)).then(c => { if (c?.id) setSelected(c) }).catch(() => {})
  }, [deepId, loading, contacts])

  const closeDetail = () => {
    setSelected(null)
    if (deepId) router.replace('/contactos', { scroll: false })
  }

  // Opciones de los filtros y sus conteos: de toda la base (no solo lo cargado)
  const segmentOptions = useMemo(() => Object.keys(facets?.segment ?? {}).sort(), [facets])
  const canalOptions   = useMemo(() => Object.keys(facets?.channel ?? {}).sort(), [facets])
  const zoneOptions    = useMemo(() => Object.keys(facets?.zone ?? {}).sort(), [facets])
  const baseTotal      = facets?.total ?? total
  // Lo que se ve en la tabla: las páginas ya cargadas con los filtros actuales
  const filtered = contacts

  const filtersOn = segF !== 'Todos' || canalF !== 'Todos' || zoneF !== 'Todos' || lineF !== 'Todos' || !!search.trim()
  const clearFilters = () => { setSegF('Todos'); setCanalF('Todos'); setZoneF('Todos'); setLineF('Todos'); setSearch('') }

  /* ── Selección múltiple ── */
  const someChecked        = checkedIds.size > 0
  const allFilteredChecked = filtered.length > 0 && filtered.every(c => checkedIds.has(c.id))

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
      if (allFilteredChecked) filtered.forEach(c => next.delete(c.id))
      else                     filtered.forEach(c => next.add(c.id))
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
        filtered.slice(from, to + 1).forEach(c => next.add(c.id))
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
    if (selected && deleted.has(selected.id)) closeDetail()
    clearSelection()
    setBulkDeleting(false)
    if (deleted.size) notifyDataChanged('contact')
    const n = deleted.size
    showToast(n === ids.length
      ? `${n} contacto${n !== 1 ? 's' : ''} eliminado${n !== 1 ? 's' : ''}`
      : `Se eliminaron ${n} de ${ids.length}. Intenta de nuevo con el resto.`)
  }

  return (
    <>
      <PlanLimitHint kind="contacts" used={baseTotal} />
      <div className="section-head">
        {someChecked ? (
          /* ── Barra de selección ── */
          <>
            <button className="btn btn-ghost" style={{ padding: '6px 10px' }} onClick={clearSelection}>
              <Ico.xmark /> Cancelar
            </button>
            <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--ink)' }}>
              {checkedIds.size} seleccionado{checkedIds.size !== 1 ? 's' : ''}
            </span>
            <div className="section-actions">
              {canCampaign && !readonly && (
                <button className="btn" style={{ background: '#1B9E4B', color: '#fff' }} onClick={() => setShowWhatsAppCampaign(true)}>
                  <Ico.whatsapp /> Enviar WhatsApp
                </button>
              )}
              {canManage && (
                <button className="btn btn-danger" onClick={() => setConfirmBulkDel(true)}>
                  <Ico.trash /> Eliminar {checkedIds.size}
                </button>
              )}
            </div>
            <ConfirmDialog open={confirmBulkDel} busy={bulkDeleting}
              title={checkedIds.size === 1 ? '¿Eliminar 1 contacto?' : `¿Eliminar ${checkedIds.size.toLocaleString('es-MX')} contactos?`}
              confirmLabel="Eliminar" busyLabel="Eliminando…"
              onConfirm={handleBulkDelete} onCancel={() => setConfirmBulkDel(false)}>
              {DELETE_NOTE}
            </ConfirmDialog>
          </>
        ) : (
          /* ── Cabecera normal ── */
          <>
            <h2>Contactos</h2>
            {loading ? <Sk w={44} h={20} r={6} /> : <span className="count">{filtersOn ? `${total.toLocaleString('es-MX')} de ${baseTotal.toLocaleString('es-MX')}` : baseTotal.toLocaleString('es-MX')}</span>}
            <div className="section-actions">
              {canManage && <button className="btn btn-ghost" onClick={() => setShowImport(true)} title="Importar desde Excel o CSV"><Ico.upload /> <span className="hide-sm">Importar</span></button>}
              {isAdmin && <button className="btn btn-ghost" onClick={() => setShowExport(true)} disabled={!baseTotal} title="Exportar a Excel"><Ico.download /> <span className="hide-sm">Exportar</span></button>}
              {!readonly && <button className="btn btn-primary page-primary" onClick={() => openQuickCreate({ kind: 'contact' })}><Ico.plus /> Nuevo contacto</button>}
            </div>
          </>
        )}
      </div>

      <div className="list-controls">
        <label className="list-search">
          <Ico.search />
          <input placeholder="Buscar por nombre, teléfono, empresa…" value={search} onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') setSearch('') }} />
          {search && <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda"><X size={15} /></button>}
        </label>
        <div className="filter-bar">
          {/* Los filtros salen de los datos: mientras llegan, su lugar en gris */}
          {!facets && loading && [96, 76, 70, 92].map((w, i) => <Sk key={i} w={w} h={32} r={6} />)}
          {segmentOptions.length > 0 && (
            <FilterDropdown value={segF} options={segmentOptions} onChange={setSegF}
              countFor={v => v === 'Todos' ? baseTotal : (facets?.segment[v] ?? 0)}
              triggerLabel={v => v === 'Todos' ? 'Segmento' : v} optionLabel={v => v === 'Todos' ? 'Todos los segmentos' : v} searchPlaceholder="Buscar segmento…" />
          )}
          {canalOptions.length > 0 && (
            <FilterDropdown value={canalF} options={canalOptions} onChange={setCanalF}
              countFor={v => v === 'Todos' ? baseTotal : (facets?.channel[v] ?? 0)}
              triggerLabel={v => v === 'Todos' ? 'Canal' : v} optionLabel={v => v === 'Todos' ? 'Todos los canales' : v} searchPlaceholder="Buscar canal…" />
          )}
          {zoneOptions.length > 0 && (
            <FilterDropdown value={zoneF} options={zoneOptions} onChange={setZoneF}
              countFor={v => v === 'Todos' ? baseTotal : (facets?.zone[v] ?? 0)}
              triggerLabel={v => v === 'Todos' ? 'Zona' : v} optionLabel={v => v === 'Todos' ? 'Todas las zonas' : v} searchPlaceholder="Buscar zona…" />
          )}
          {facets && (
            <FilterDropdown value={lineF} options={[...PHONE_FILTERS]} onChange={setLineF} searchable={false}
              countFor={v => v === 'Todos' ? baseTotal : (facets.line[v as PhoneFilter] ?? 0)}
              triggerLabel={v => v === 'Todos' ? 'Teléfono' : PHONE_FILTER_LABELS[v as PhoneFilter]}
              optionLabel={v => v === 'Todos' ? 'Todos los teléfonos' : PHONE_FILTER_LABELS[v as PhoneFilter]} />
          )}
          {(segF !== 'Todos' || canalF !== 'Todos' || zoneF !== 'Todos' || lineF !== 'Todos') && (
            <button className="filter-pill" onClick={() => { setSegF('Todos'); setCanalF('Todos'); setZoneF('Todos'); setLineF('Todos') }}>Limpiar filtros</button>
          )}
        </div>
      </div>

      {loading ? (
        <ContactsTableSkeleton selectable={canManage} />
      ) : loadError && filtered.length === 0 ? (
        <LoadFailed message={loadError} onRetry={() => { setLoading(true); load('reset') }} />
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          {filtersOn
            ? <>Ningún contacto coincide. <button className="link-btn" onClick={clearFilters}>Quitar filtros</button>{!readonly && search.trim() && <> · <button className="link-btn" onClick={() => {
                const digits = search.replace(/\D/g, '')
                openQuickCreate(digits.length >= 7 ? { kind: 'contact', phone: digits } : { kind: 'contact', name: search.trim() })
              }}>Crear “{search.trim()}”</button></>}</>
            : <>Aún no tienes contactos.{!readonly && <> {canManage && <><button className="link-btn" onClick={() => setShowImport(true)}>Importa tu Excel</button> o </>}<button className="link-btn" onClick={() => openQuickCreate({ kind: 'contact' })}>{canManage ? 'crea el primero' : 'Crea el primero'}</button>.</>}</>}
        </div>
      ) : (
        <div className="table-wrap contacts-table">
          <table className="table">
            <thead>
              <tr>
                {canManage && (
                  <th className="check-cell" onClick={e => { if (e.target === e.currentTarget) toggleAll() }}>
                    <input type="checkbox" checked={allFilteredChecked} onChange={toggleAll}
                      ref={el => { if (el) el.indeterminate = someChecked && !allFilteredChecked }}
                      title={allFilteredChecked ? 'Quitar la selección' : 'Seleccionar todos los de esta página'}
                      aria-label={allFilteredChecked ? 'Quitar la selección' : 'Seleccionar todos los de esta página'} />
                  </th>
                )}
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Segmento</th>
                <th>Canal</th>
                <th className="col-secondary">Registro</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, idx) => {
                const isChecked = checkedIds.has(c.id)
                return (
                  <tr key={c.id}
                    onClick={e => { if (someChecked) toggleCheck(c.id, idx, e.shiftKey); else setSelected(c) }}
                    style={{ background: isChecked ? 'var(--brand-softer)' : undefined, userSelect: 'none' }}>
                    {canManage && (
                      <td className="check-cell" onClick={e => { e.stopPropagation(); toggleCheck(c.id, idx, e.shiftKey) }}>
                        {/* El clic de la casilla sube a la celda (toda la celda es zona de clic, con Shift para rangos) */}
                        <input type="checkbox" checked={isChecked} onChange={() => {}} aria-label={`Seleccionar ${c.name}`} />
                      </td>
                    )}
                    <td>
                      <div className="cell-name">
                        <Avatar name={c.name} size={32} />
                        <div style={{ minWidth: 0 }}>
                          <div className="nm">{c.name}</div>
                          {(() => {
                            const sub = c.company && c.company !== c.name ? c.company : c.email
                            return sub ? <div className="em">{sub}</div> : null
                          })()}
                        </div>
                      </div>
                    </td>
                    <td data-label="Teléfono" style={{ whiteSpace: 'nowrap' }}><PhoneCell contact={c} /></td>
                    <td data-label="Segmento">{c.segment ? <TipoChip value={c.segment} small /> : <span className="cell-muted">—</span>}</td>
                    <td data-label="Canal">{c.acquisition_channel ? <CanalChip value={c.acquisition_channel} small /> : <span className="cell-muted">—</span>}</td>
                    <td data-label="Registro" className="cell-muted col-secondary" style={{ whiteSpace: 'nowrap' }}>{fmtDateLong(dayInZone(c.created_at, session?.store?.timezone))}</td>
                    <td className="cell-chevron" style={{ width: 40, textAlign: 'right' }}>
                      {!someChecked && <Ico.chevron />}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {contacts.length < total && (
            <div className="list-more">
              <span>Mostrando {contacts.length.toLocaleString('es-MX')} de {total.toLocaleString('es-MX')}</span>
              <button className="btn btn-ghost" onClick={() => load('more')} disabled={loadingMore}>
                {loadingMore ? 'Cargando…' : `Ver más contactos`}
              </button>
            </div>
          )}
        </div>
      )}

      {selected && (
        <ContactDetail
          key={selected.id}
          contact={selected}
          readonly={readonly}
          canDelete={canManage}
          waModule={waModule}
          onClose={closeDetail}
          onUpdated={updated => {
            setSelected(updated)
            setContacts(prev => prev.map(c => c.id === updated.id ? updated : c))
            notifyDataChanged('contact')
            showToast('Contacto actualizado')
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

/* ── Ficha del contacto ── */
function ContactDetail({ contact: c, readonly, canDelete, waModule, onClose, onUpdated, onDeleted }: {
  contact: any; readonly: boolean; canDelete: boolean; waModule: boolean
  onClose: () => void
  onUpdated: (c: any) => void; onDeleted: (id: string) => void
}) {
  const { segments, canales, zones } = useCatalogs()
  const timezone = useSession()?.store?.timezone
  const [editing, setEditing]     = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [saving, setSaving]       = useState(false)
  const [deleting, setDeleting]   = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [editForm, setEditForm]   = useState({
    name: c.name || '', phone: normalizePhone(c.phone), email: c.email || '',
    company: c.company || '', segment: c.segment || '',
    acquisition_channel: c.acquisition_channel || '',
    address: c.address || '', postal_code: c.postal_code || '', colonia: c.colonia || '', zone: c.zone || '',
  })
  const [saveError, setSaveError] = useState('')
  const [quoteOpen, setQuoteOpen] = useState(false)
  const phone = normalizePhone(c.phone)
  const quotes = useClientQuotes(c.id)

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal')) onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const upd = (k: keyof typeof editForm, v: string) => setEditForm(f => ({ ...f, [k]: v }))
  const phoneErr = editForm.phone.length > 0 && editForm.phone.length < 10
  // Segmento y canal: obligatorios si el contacto ya los tenía (no se pueden borrar);
  // a uno viejo sin ellos se le puede corregir el teléfono sin llenarlos
  const needSegment = segments.length > 0 && !!c.segment
  const needCanal = canales.length > 0 && !!c.acquisition_channel
  // Sin teléfono queda "Para visita": entonces necesita dirección
  const canSaveEdit = editForm.name.trim() && (editForm.phone.length === 10 || (editForm.phone.length === 0 && editForm.address.trim()))
    && (!needSegment || !!editForm.segment) && (!needCanal || !!editForm.acquisition_channel)
  const opt = (list: string[], current: string) => current && !list.includes(current) ? [current, ...list] : list

  const handleSave = async () => {
    setSaving(true); setSaveError('')
    const r = await apiFetch(`/api/data/contacts/${c.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...editForm, phone: editForm.phone ? normalizePhone(editForm.phone) : null, zone: editForm.zone.trim() || null }),
    })
    if (r.ok) {
      const updated = await r.json()
      onUpdated(Array.isArray(updated) ? updated[0] : updated)
      setEditing(false)
    } else {
      const d = await r.json().catch(() => ({}))
      setSaveError(d.error || 'Error al guardar los cambios')
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    setDeleting(true); setDeleteError('')
    try {
      const r = await apiFetch(`/api/data/contacts/${c.id}`, { method: 'DELETE' })
      if (r.ok) { onDeleted(c.id); return }
      const d = await r.json().catch(() => ({}))
      setDeleteError(d.error || 'No se pudo eliminar. Intenta de nuevo.')
    } catch {
      setDeleteError('Sin conexión. Intenta de nuevo.')
    }
    setDeleting(false)
  }


  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="detail" aria-label={`Contacto ${c.name}`}>
        <div className="detail-head">
          <button className="detail-close" onClick={onClose} aria-label="Cerrar"><Ico.close /></button>
          <div className="detail-kicker">Contacto</div>
          <div className="detail-title">{c.name}</div>
          <div className="detail-meta">
            {c.segment && <TipoChip value={c.segment} small />}
            {c.acquisition_channel && <CanalChip value={c.acquisition_channel} small />}
            <span className="cell-muted">Cliente desde {fmtDateLong(dayInZone(c.created_at, timezone))}</span>
          </div>
        </div>

        <div className="detail-body">
          {editing ? (
            <div className="detail-section">
              <h4>Editar contacto</h4>
              <div className="field">
                <label>Nombre *</label>
                <input value={editForm.name} onChange={e => upd('name', e.target.value)} maxLength={200} />
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Celular * <span className="label-muted">(10 dígitos)</span></label>
                  <input value={editForm.phone} onChange={e => upd('phone', phoneDigits(e.target.value))} maxLength={10} inputMode="numeric"
                    style={phoneErr ? { borderColor: 'var(--danger)' } : undefined} />
                  {phoneErr && <div className="field-error">Debe tener 10 dígitos</div>}
                </div>
                <div className="field">
                  <label>Correo</label>
                  <input value={editForm.email} onChange={e => upd('email', e.target.value)} />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Segmento{needSegment ? ' *' : ''}</label>
                  <Select value={editForm.segment} onChange={v => upd('segment', v)} aria-label="Segmento"
                    options={toOptions(opt(segments, editForm.segment), segmentColor)} placeholder="Elegir segmento" />
                </div>
                <div className="field">
                  <label>¿Cómo nos conoció?{needCanal ? ' *' : ''}</label>
                  <Select value={editForm.acquisition_channel} onChange={v => upd('acquisition_channel', v)} aria-label="¿Cómo nos conoció?"
                    options={toOptions(opt(canales, editForm.acquisition_channel))} placeholder="Elegir canal" />
                </div>
              </div>
              <ZoneField id="edit-zone" value={editForm.zone} zones={zones} onChange={v => upd('zone', v)} />
              <div className="field">
                <label>Empresa</label>
                <input value={editForm.company} onChange={e => upd('company', e.target.value)} />
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Dirección</label>
                  <input value={editForm.address} onChange={e => upd('address', e.target.value)} maxLength={500} />
                </div>
                <div className="field">
                  <label>C.P.</label>
                  <input value={editForm.postal_code} onChange={e => upd('postal_code', e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" maxLength={5} />
                </div>
              </div>
              <div className="field">
                <label>Colonia</label>
                <input value={editForm.colonia} onChange={e => upd('colonia', e.target.value)} maxLength={120} placeholder="Si la dejas vacía, se toma de la dirección" />
              </div>
              {saveError && <div className="field-error" style={{ marginBottom: 8 }}>{saveError}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-ghost" onClick={() => setEditing(false)} style={{ flex: 1 }}>Cancelar</button>
                <button className="btn btn-primary" disabled={!canSaveEdit || saving} onClick={handleSave} style={{ flex: 1 }}>
                  {saving ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* ── Sistema comercial ── */}
              <div className="detail-section">
                <div className="detail-section-head">
                  <h4>Sistema comercial</h4>
                  <Link href={`/comercial?id=${c.id}`} className="link-btn">{readonly ? 'Abrir →' : 'Dar seguimiento →'}</Link>
                </div>
                <div className="kv-grid">
                  <div className="kv"><div className="k">Estado</div><div className="v"><StatusChip value={c.commercial_status || 'nuevo'} /></div></div>
                  <div className="kv"><div className="k">Próxima acción</div><div className="v" style={{ fontSize: 13 }}>{c.next_action_at ? `${c.next_action || 'Dar seguimiento'} · ${fmtDay(c.next_action_at)}` : '—'}</div></div>
                  {c.last_note && <div className="kv" style={{ gridColumn: '1 / -1' }}><div className="k">Última nota</div><div className="v" style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{c.last_note}</div></div>}
                </div>
              </div>

              <div className="detail-section">
                <div className="detail-section-head">
                  <h4>Cotizaciones</h4>
                  {!readonly && <button type="button" className="link-btn" onClick={() => setQuoteOpen(true)}>Cotizar →</button>}
                </div>
                <ClientQuotesList quotes={quotes} />
              </div>
              {/* Al subirla se queda aquí: la lista de cotizaciones se actualiza sola */}
              {quoteOpen && <QuoteStartDialog client={{ id: c.id, name: c.company?.trim() || c.name }} onClose={() => setQuoteOpen(false)} onUploaded={() => {}} />}

              {/* Correos con esta persona en el Gmail u Outlook de quien la ve (sección Correo) */}
              <ContactMail contact={{ id: c.id, name: c.name, email: c.email ?? null }} />

              {waModule && phone.length === 10 && <ContactWhatsApp contact={c} readonly={readonly} onUpdated={onUpdated} />}

              {phone.length === 10 && <LineTypeField contact={c} readonly={readonly} onUpdated={onUpdated} />}

              <div className="detail-section">
                <div className="detail-section-head">
                  <h4>Datos</h4>
                  {!readonly && <button className="link-btn" onClick={() => { setEditing(true); setConfirmDel(false) }}><Ico.edit /> Editar</button>}
                </div>
                <div className="kv-grid">
                  <div className="kv"><div className="k">Teléfono</div><div className="v">{c.phone ? <PhoneCell contact={c} /> : 'Sin teléfono · para visita'}</div></div>
                  {c.zone && <div className="kv"><div className="k">Zona</div><div className="v">{c.zone}</div></div>}
                  <div className="kv"><div className="k">Correo</div><div className="v" style={{ fontSize: 13, wordBreak: 'break-all' }}>{c.email || '—'}</div></div>
                  <div className="kv"><div className="k">Empresa</div><div className="v">{c.company || '—'}</div></div>
                  <div className="kv"><div className="k">Canal</div><div className="v">{c.acquisition_channel || '—'}</div></div>
                  <div className="kv" style={{ gridColumn: '1 / -1' }}><div className="k">Dirección</div><div className="v" style={{ fontSize: 13 }}>{c.address || '—'}{c.postal_code ? ` · C.P. ${c.postal_code}` : ''}</div></div>
                </div>
              </div>

              {canDelete && (
                <>
                  <button className="link-btn danger" onClick={() => setConfirmDel(true)}><Ico.trash /> Eliminar contacto</button>
                  <ConfirmDialog open={confirmDel} busy={deleting} error={deleteError}
                    title={`¿Eliminar a ${c.name}?`} confirmLabel="Eliminar" busyLabel="Eliminando…"
                    onConfirm={handleDelete} onCancel={() => { setConfirmDel(false); setDeleteError('') }}>
                    {DELETE_NOTE}
                  </ConfirmDialog>
                </>
              )}
            </>
          )}
        </div>

        {!editing && (
          <div className="detail-foot">
            {phone && <a href={`tel:${phone}`} className="btn btn-ghost btn-ghost-call"><Ico.phone /> Llamar</a>}
            {waModule && phone.length === 10 && (
              <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-ghost-whatsapp"><Ico.whatsapp /> WhatsApp</a>
            )}
            {c.email && <a href={`mailto:${c.email}`} className="btn btn-ghost btn-ghost-mail"><Ico.mail /> Correo</a>}
          </div>
        )}
      </aside>
    </>
  )
}

/* ── WhatsApp dentro de la ficha: últimos mensajes, ventana de 24 h y (con Campañas) si recibe campañas ── */
function ContactWhatsApp({ contact: c, readonly, onUpdated }: { contact: any; readonly: boolean; onUpdated: (c: any) => void }) {
  const phone = normalizePhone(c.phone)
  const [data, setData] = useState<{ messages: any[]; lastInboundAt: string | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const campaignsOn = !!useSession()?.store?.modules.campaigns

  useQueryEffect(() => {
    apiFetch(`/api/whatsapp/conversations/${phone}?preview=1&limit=3`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => setData(d ? { messages: d.messages ?? [], lastInboundAt: d.lastInboundAt } : { messages: [], lastInboundAt: null }))
      .catch(() => setData({ messages: [], lastInboundAt: null }))
  }, [phone])

  const toggleOptOut = async () => {
    setSaving(true)
    try {
      const r = await apiFetch(`/api/data/contacts/${c.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wa_opt_out: !c.wa_opt_out }),
      })
      if (r.ok) { const d = await r.json(); onUpdated(Array.isArray(d) ? d[0] : d) }
    } finally { setSaving(false) }
  }

  return (
    <div className="detail-section">
      <div className="detail-section-head">
        <h4 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>WhatsApp {data && <WindowBadge lastInboundAt={data.lastInboundAt} />}</h4>
        <Link href={`/whatsapp?phone=${phone}`} className="link-btn"><Ico.whatsapp /> Abrir chat</Link>
      </div>
      <div className="wa-mini">
        {data === null ? (
          <MiniThreadSkeleton />
        ) : data.messages.length === 0 ? (
          <div className="wa-muted-box" style={{ margin: 10 }}>Aún no hay conversación de WhatsApp con este contacto.</div>
        ) : (
          <div className="wa-mini-msgs">
            {data.messages.map(m => (
              <div key={m.id} className={`wa-msg ${m.direction === 'outbound' ? 'out' : 'in'} ${m.status === 'failed' ? 'failed' : ''}`}>
                <div className="wa-bubble">
                  <div className="wa-text"><MessageText text={(m.media_id ? mediaCaption(m.body) || m.body : m.body) || '—'} /></div>
                  <div className="wa-meta"><span>{fmtTime(m.created_at)}</span>{m.direction === 'outbound' && <StatusTicks status={m.status} />}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {campaignsOn && (
          <div className="wa-mini-foot">
            <label className="wa-check-row" style={{ alignItems: 'center' }}>
              <input type="checkbox" checked={!c.wa_opt_out} onChange={toggleOptOut} disabled={saving || readonly} />
              <span>Recibe campañas de WhatsApp</span>
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Teléfono con su tipo de línea ── */
function PhoneCell({ contact: c }: { contact: any }) {
  const kind = phoneKind(c)
  if (kind === 'sin_telefono') return <span className="cell-muted">Sin teléfono</span>
  return (
    <span className="phone-cell">
      <span className="cell-mono">{fmtPhone(c.phone)}</span>
      {kind === 'whatsapp' && <span className="line-chip wa" title="Tiene WhatsApp"><Ico.whatsapp />WhatsApp</span>}
      {kind === 'fijo' && <span className="line-chip fijo" title="No tiene WhatsApp: llámale">Fijo</span>}
    </span>
  )
}

/* ── ¿Tiene WhatsApp? Lo marca quien le llama; los mensajes de WhatsApp lo marcan solos ── */
function LineTypeField({ contact: c, readonly, onUpdated }: { contact: any; readonly: boolean; onUpdated: (c: any) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const current: string | null = c.line_type ?? null
  const set = async (line_type: string | null) => {
    if (line_type === current) return
    setSaving(true); setError('')
    try {
      const r = await apiFetch(`/api/data/contacts/${c.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ line_type }),
      })
      if (r.ok) { const d = await r.json(); onUpdated(Array.isArray(d) ? d[0] : d) }
      else setError('No se pudo guardar. Intenta de nuevo.')
    } finally { setSaving(false) }
  }
  const options: { value: string | null; label: string }[] = [
    { value: 'whatsapp', label: 'Celular con WhatsApp' },
    { value: 'fijo', label: 'Fijo / sin WhatsApp' },
    { value: null, label: 'No sé' },
  ]
  return (
    <div className="detail-section">
      <div className="detail-section-head"><h4>¿Tiene WhatsApp?</h4></div>
      <div className="line-seg" role="group" aria-label="Tipo de línea">
        {options.map(o => (
          <button key={o.label} type="button" aria-pressed={current === o.value} disabled={readonly || saving} onClick={() => set(o.value)}>{o.label}</button>
        ))}
      </div>
      {error && <div className="field-error" style={{ marginTop: 6 }}>{error}</div>}
    </div>
  )
}

/* ── Exportar a Excel: lo que estás viendo o toda la base (se pide al servidor al descargar) ── */
function ExportModal({ filterParams, total, visibleTotal, filtered, onClose }: {
  filterParams: Record<string, string>; total: number; visibleTotal: number; filtered: boolean; onClose: () => void
}) {
  const [mode, setMode] = useState<'visible' | 'all'>(filtered ? 'visible' : 'all')
  const timezone = useSession()?.store?.timezone
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const count = mode === 'visible' ? visibleTotal : total

  const doExport = async () => {
    setBusy(true); setError('')
    try {
      const params = new URLSearchParams({ ...(mode === 'visible' ? filterParams : {}), all: '1' })
      const r = await apiFetch(`/api/data/contacts?${params}`)
      if (!r.ok) throw new Error()
      const data: any[] = (await r.json()).contacts ?? []
      const rows = data.map(c => ({
        'Nombre':         c.name || '',
        'Teléfono':       normalizePhone(c.phone),
        'Tipo de línea':  PHONE_FILTER_LABELS[phoneKind(c)],
        'Para SMS (52+)': c.phone ? `52${normalizePhone(c.phone)}` : '',
        'Correo':         c.email || '',
        'Empresa':        c.company || '',
        'Segmento':       c.segment || '',
        'Canal':          c.acquisition_channel || '',
        'Zona':           c.zone || '',
        'Dirección':      c.address || '',
        'C.P.':           c.postal_code || '',
        'Fecha registro': dayInZone(c.created_at, timezone),
      }))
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
            Columnas: nombre, teléfono, tipo de línea, teléfono para SMS, correo, empresa, segmento, canal, zona, dirección, C.P. y fecha de registro.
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
  const marketing = selection?.category !== 'UTILITY' && selection?.category !== 'AUTHENTICATION'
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
  const [rows, setRows]         = useState<any[]>([])
  const [headers, setHeaders]   = useState<string[]>([])
  const [mapping, setMapping]   = useState<Record<string, string>>({})
  const [progress, setProgress] = useState(0)
  const [total, setTotal]       = useState(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError]       = useState('')
  const [preview, setPreview]   = useState<{
    valid: any[]; invalid: number; noName: number
    /** Correos mal escritos: el contacto se importa sin correo */
    badEmail: number
  } | null>(null)

  // Sugerir el mapeo por el nombre de la columna (Nombre, Teléfono, Correo…)
  const autoMap = (hdrs: string[]) => {
    const guesses: Record<string, string[]> = {
      name: ['nombre', 'name', 'cliente', 'razon social'], phone: ['telefono', 'celular', 'movil', 'phone', 'whatsapp', 'tel'],
      email: ['correo', 'email', 'mail'], company: ['empresa', 'compania', 'negocio'], address: ['direccion', 'domicilio'],
      postal_code: ['cp', 'c.p.', 'codigo postal'], segment: ['segmento', 'tipo', 'giro'], acquisition_channel: ['canal', 'origen', 'fuente'],
    }
    const next: Record<string, string> = {}
    for (const [dest, keys] of Object.entries(guesses)) {
      const hit = hdrs.find(h => keys.some(k => normText(h) === k || normText(h).startsWith(k)))
      if (hit) next[dest] = hit
    }
    setMapping(next)
  }

  const parseFile = async (file: File) => {
    setError('')
    if (file.size > 10 * 1024 * 1024) { setError('El archivo excede 10 MB.'); return }
    if (file.name.match(/\.xlsx?$/i)) {
      try {
        const XLSX = await import('xlsx')
        const wb = XLSX.read(await file.arrayBuffer())
        const ws = wb.Sheets[wb.SheetNames[0]]
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][]
        if (data.length < 2) { setError('El archivo no tiene filas de datos.'); return }
        const hdrs = data[0].map(h => String(h ?? '').trim())
        const dataRows = data.slice(1).map(row => {
          const obj: any = {}
          hdrs.forEach((h, i) => { obj[h] = row[i] ?? '' })
          return obj
        }).filter(r => Object.values(r).some(v => v !== ''))
        setHeaders(hdrs); setRows(dataRows); autoMap(hdrs); setStep('map')
      } catch { setError('No se pudo leer el archivo Excel.') }
    } else {
      const Papa = (await import('papaparse')).default
      Papa.parse(file, {
        header: true, skipEmptyLines: true,
        complete: res => {
          if (!res.data.length) { setError('El CSV no tiene datos.'); return }
          const hdrs = Object.keys(res.data[0] as object)
          setHeaders(hdrs); setRows(res.data as any[]); autoMap(hdrs); setStep('map')
        },
        error: () => setError('No se pudo leer el CSV.'),
      })
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) parseFile(file)
  }

  const buildPreview = () => {
    let invalid = 0, noName = 0, badEmail = 0
    const valid: any[] = []
    for (const row of rows) {
      const contact: any = {}
      CAMPOS_DESTINO.forEach(dest => {
        const src = mapping[dest]
        if (src && row[src] !== undefined) contact[dest] = String(row[src]).trim()
      })
      if (!contact.name?.trim()) { noName++; continue }
      const raw = contact.phone || ''
      const normalized = normalizePhone(raw)
      if (!raw || normalized.length !== 10) { invalid++; continue }
      contact.phone = normalized
      // Lo que el servidor rechazaría se arregla aquí para no perder el contacto:
      // un correo mal escrito se omite y los textos largos se recortan
      if (contact.email && !EMAIL_OK.test(contact.email)) { contact.email = ''; badEmail++ }
      for (const [k, max] of Object.entries(IMPORT_MAX)) if (typeof contact[k] === 'string') contact[k] = contact[k].slice(0, max)
      if (contact.postal_code) contact.postal_code = contact.postal_code.replace(/\D/g, '').slice(0, 5)
      valid.push(contact)
    }
    setPreview({ valid, invalid, noName, badEmail })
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
                {CAMPOS_DESTINO.map(dest => (
                  <div className="map-row" key={dest}>
                    <span className="map-label">{CAMPO_LABELS[dest]}{dest === 'name' || dest === 'phone' ? ' *' : ''}</span>
                    <Select className="map-select" value={mapping[dest] || ''} onChange={v => setMapping(m => ({ ...m, [dest]: v }))}
                      aria-label={`Columna para ${CAMPO_LABELS[dest]}`} searchPlaceholder="Buscar columna…"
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
