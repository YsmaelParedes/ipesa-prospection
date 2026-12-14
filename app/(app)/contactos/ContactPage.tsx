'use client'

/* Ficha del contacto como página (1.89.0): encabezado con las acciones y tres columnas
   (Datos · Sistema comercial y Cotizaciones · WhatsApp). Antes era un panel a un lado. */

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Building2, CalendarDays, FileText, Mail, Map as MapIcon, MapPin, Megaphone, Phone, SquarePen, Trash2 } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useQueryEffect } from '@/lib/useCachedQuery'
import { Avatar, TipoChip, CanalChip, fmtDateLong, fmtPhone, normalizePhone, segmentColor } from '@/components/CrmUI'
import { waMeLink } from '@/lib/phone'
import { StatusChip, fmtDay } from '@/components/CommercialUI'
import { Select, toOptions } from '@/components/Select'
import { ZoneField } from '@/components/ZoneField'
import { phoneDigits } from '@/components/ContactFormModal'
import { useSession } from '@/lib/profile'
import { dayInZone } from '@/lib/datetime'
import { useCatalogs } from '@/lib/catalogs'
import { phoneKind } from '@/lib/lineType'
import { MessageText, StatusTicks, WindowBadge, fmtTime, mediaCaption } from '@/components/WhatsAppUI'
import { WhatsAppIcon } from '@/components/icons'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ClientQuotesList, useClientQuotes } from '@/components/ClientQuotes'
import { QuoteStartDialog } from '@/components/QuoteStartDialog'
import { ContactMail } from '@/components/ContactMail'
import { Loading, SkCircle, SkText } from '@/components/Skeleton'
import { MiniThreadSkeleton } from '@/components/skeletons/WhatsAppSkeleton'
import s from './ContactPage.module.css'

/** Lo que pasa al eliminar contactos (su historial comercial sigue contando en los reportes). */
export const DELETE_NOTE = 'Sus llamadas, cotizaciones y ventas se quedan en tus números y reportes. El contacto no se puede recuperar.'

/** Escape regresa a la lista, salvo que se esté escribiendo o haya una ventana abierta. */
const typingIn = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

export function ContactPage({ contact: c, readonly, canDelete, waModule, onClose, onUpdated, onDeleted }: {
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
  const hasWhatsApp = waModule && phone.length === 10
  const quotes = useClientQuotes(c.id)

  useEffect(() => {
    if (editing) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !typingIn(e.target) && !document.querySelector('.modal')) onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, editing])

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
    <div className={s.page}>
      <button type="button" className={`link-btn muted ${s.back}`} onClick={onClose}><ArrowLeft size={14} /> Contactos</button>

      <section className={s.head} aria-label={`Contacto ${c.name}`}>
        <Avatar name={c.name} size={56} />
        <div className={s.who}>
          <h2 className={s.name}>{c.name}</h2>
          <div className="detail-meta">
            {c.segment && <TipoChip value={c.segment} small />}
            {c.acquisition_channel && <CanalChip value={c.acquisition_channel} small />}
            <span className="cell-muted">Cliente desde {fmtDateLong(dayInZone(c.created_at, timezone))}</span>
          </div>
        </div>
        {!editing && (
          <div className={s.actions}>
            {phone && <a href={`tel:${phone}`} className="btn btn-ghost btn-ghost-call"><Phone size={14} /> Llamar</a>}
            {hasWhatsApp && (
              <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-ghost-whatsapp"><WhatsAppIcon size={14} /> WhatsApp</a>
            )}
            {c.email && <a href={`mailto:${c.email}`} className="btn btn-ghost btn-ghost-mail"><Mail size={14} /> Correo</a>}
            {!readonly && <button type="button" className="btn btn-ghost" onClick={() => setQuoteOpen(true)}><FileText size={14} /> Cotizar</button>}
            <Link href={`/comercial?id=${c.id}`} className={readonly ? 'btn btn-ghost' : 'btn btn-primary'}>
              {readonly ? 'Abrir en Comercial' : 'Dar seguimiento'} <ArrowRight size={14} />
            </Link>
          </div>
        )}
      </section>

      {editing ? (
        <section className={`panel detail-section ${s.edit}`}>
          <h4>Editar contacto</h4>
          <div className="field">
            <label>Nombre *</label>
            <input value={editForm.name} onChange={e => upd('name', e.target.value)} maxLength={200} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Teléfono * <span className="label-muted">(10 dígitos con lada)</span></label>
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
        </section>
      ) : (
        <div className={s.cols}>
          {/* ── Datos ── */}
          <section className={`panel detail-section ${s.datos}`}>
            <div className="detail-section-head">
              <h4>Datos</h4>
              {!readonly && <button type="button" className="link-btn" onClick={() => { setEditing(true); setConfirmDel(false) }}><SquarePen size={13} /> Editar</button>}
            </div>
            <div className={s.rows}>
              <div className={s.row}>
                <Phone size={16} className={s.rowIcon} />
                <div className={s.rowBody}>
                  <div className={s.k}>Teléfono</div>
                  <div className={s.v}>{c.phone ? <PhoneCell contact={c} /> : 'Sin teléfono · para visita'}</div>
                  {phone.length === 10 && <LineTypeField contact={c} readonly={readonly} onUpdated={onUpdated} />}
                </div>
              </div>
              <DataRow icon={<Building2 size={16} className={s.rowIcon} />} label="Empresa" value={c.company} />
              {c.zone && <DataRow icon={<MapIcon size={16} className={s.rowIcon} />} label="Zona" value={c.zone} />}
              <DataRow icon={<Megaphone size={16} className={s.rowIcon} />} label="Canal" value={c.acquisition_channel} />
              <DataRow icon={<Mail size={16} className={s.rowIcon} />} label="Correo" value={c.email} />
              <DataRow icon={<MapPin size={16} className={s.rowIcon} />} label="Dirección"
                value={c.address ? `${c.address}${c.postal_code ? ` · C.P. ${c.postal_code}` : ''}` : null} />
            </div>
            {canDelete && (
              <div className={s.delete}>
                <button type="button" className="link-btn danger" onClick={() => setConfirmDel(true)}><Trash2 size={13} /> Eliminar contacto</button>
                <ConfirmDialog open={confirmDel} busy={deleting} error={deleteError}
                  title={`¿Eliminar a ${c.name}?`} confirmLabel="Eliminar" busyLabel="Eliminando…"
                  onConfirm={handleDelete} onCancel={() => { setConfirmDel(false); setDeleteError('') }}>
                  {DELETE_NOTE}
                </ConfirmDialog>
              </div>
            )}
          </section>

          {/* ── Sistema comercial, cotizaciones y correos ── */}
          <div className={s.middle}>
            <section className="panel detail-section">
              <div className="detail-section-head">
                <h4>Sistema comercial</h4>
                <Link href={`/comercial?id=${c.id}`} className="link-btn">Abrir en Comercial <ArrowRight size={13} /></Link>
              </div>
              <div className={s.tiles}>
                <div className={s.tile}><div className={s.k}>Estado</div><StatusChip value={c.commercial_status || 'nuevo'} /></div>
                <div className={s.tile}>
                  <div className={s.k}>Próxima acción</div>
                  <div className={`${s.v} ${s.next}`}>
                    <CalendarDays size={15} />
                    {c.next_action_at ? `${c.next_action || 'Dar seguimiento'} · ${fmtDay(c.next_action_at)}` : '—'}
                  </div>
                </div>
              </div>
              {c.last_note && <>
                <div className={`${s.k} ${s.noteLabel}`}>Última nota</div>
                <p className={s.note}>{c.last_note}</p>
              </>}
            </section>

            <section className="panel detail-section">
              <div className="detail-section-head">
                <h4>Cotizaciones</h4>
                {!readonly && <button type="button" className="link-btn" onClick={() => setQuoteOpen(true)}>Cotizar <ArrowRight size={13} /></button>}
              </div>
              {quotes && quotes.length === 0
                ? <div className={s.empty}><FileText size={16} /> Todavía no hay cotizaciones para este cliente.</div>
                : <ClientQuotesList quotes={quotes} />}
            </section>

            {/* Correos con esta persona en el Gmail u Outlook de quien la ve (sección Correo) */}
            <ContactMail contact={{ id: c.id, name: c.name, email: c.email ?? null }} className="panel detail-section" />
          </div>

          {/* ── WhatsApp ── */}
          {hasWhatsApp && <ContactWhatsApp contact={c} readonly={readonly} onUpdated={onUpdated} />}
        </div>
      )}

      {/* Al subirla se queda aquí: la lista de cotizaciones se actualiza sola */}
      {quoteOpen && <QuoteStartDialog client={{ id: c.id, name: c.company?.trim() || c.name }} onClose={() => setQuoteOpen(false)} onUploaded={() => {}} />}
    </div>
  )
}

function DataRow({ icon, label, value }: { icon: ReactNode; label: string; value: string | null | undefined }) {
  return (
    <div className={s.row}>
      {icon}
      <div className={s.rowBody}>
        <div className={s.k}>{label}</div>
        <div className={s.v}>{value || '—'}</div>
      </div>
    </div>
  )
}

/* ── Mientras llega un contacto abierto por dirección (?id=), p. ej. desde el buscador ── */
export function ContactPageSkeleton({ onBack }: { onBack: () => void }) {
  const titles = ['Sistema comercial', 'Cotizaciones']
  return (
    <div className={s.page}>
      <button type="button" className={`link-btn muted ${s.back}`} onClick={onBack}><ArrowLeft size={14} /> Contactos</button>
      <Loading label="Cargando contacto…" className={s.page}>
        <section className={s.head}>
          <SkCircle size={56} />
          <div className={s.who}>
            <div className={s.name}><SkText w={180} /></div>
            <div className="detail-meta"><SkText w={90} inline /> <SkText w={110} inline /></div>
          </div>
        </section>
        <div className={s.cols}>
          <section className={`panel detail-section ${s.datos}`}>
            <div className="detail-section-head"><h4>Datos</h4></div>
            <div className={s.rows}>
              {['Teléfono', 'Empresa', 'Canal', 'Correo', 'Dirección'].map((k, i) => (
                <div key={k} className={s.row}>
                  <span style={{ width: 16 }} />
                  <div className={s.rowBody}><div className={s.k}>{k}</div><div className={s.v}><SkText w={`${70 - i * 6}%`} /></div></div>
                </div>
              ))}
            </div>
          </section>
          <div className={s.middle}>
            {titles.map(t => (
              <section key={t} className="panel detail-section">
                <div className="detail-section-head"><h4>{t}</h4></div>
                <div className={s.v}><SkText w="55%" /></div>
              </section>
            ))}
          </div>
        </div>
      </Loading>
    </div>
  )
}

/* ── WhatsApp: los últimos mensajes, la ventana de 24 h y (con Campañas) si recibe campañas ── */
function ContactWhatsApp({ contact: c, readonly, onUpdated }: { contact: any; readonly: boolean; onUpdated: (c: any) => void }) {
  const phone = normalizePhone(c.phone)
  const [data, setData] = useState<{ messages: any[]; lastInboundAt: string | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const campaignsOn = !!useSession()?.store?.modules.campaigns

  useQueryEffect(() => {
    apiFetch(`/api/whatsapp/conversations/${phone}?preview=1&limit=8`)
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
    <section className={`panel detail-section ${s.wa}`}>
      <div className={`detail-section-head ${s.waHead}`}>
        <h4 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>WhatsApp {data && <WindowBadge lastInboundAt={data.lastInboundAt} />}</h4>
        <Link href={`/whatsapp?phone=${phone}`} className="link-btn"><WhatsAppIcon size={13} /> Abrir chat</Link>
      </div>
      {data === null ? (
        <MiniThreadSkeleton className={s.waChat} />
      ) : (
        <div className={`wa-mini-msgs ${s.waChat}`}>
          {data.messages.length === 0 ? (
            <div className={s.waEmpty}><WhatsAppIcon size={26} />Aún no hay conversación de WhatsApp con este contacto.</div>
          ) : data.messages.map(m => (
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
        <label className={`wa-check-row ${s.waFoot}`}>
          <input type="checkbox" checked={!c.wa_opt_out} onChange={toggleOptOut} disabled={saving || readonly} />
          <span>Recibe campañas de WhatsApp</span>
        </label>
      )}
    </section>
  )
}

/* ── Teléfono con su tipo de línea (también en la tabla de Contactos) ── */
export function PhoneCell({ contact: c }: { contact: any }) {
  const kind = phoneKind(c)
  if (kind === 'sin_telefono') return <span className="cell-muted">Sin teléfono</span>
  return (
    <span className="phone-cell">
      <span className="cell-mono">{fmtPhone(c.phone)}</span>
      {kind === 'whatsapp' && <span className="line-chip wa" title="Tiene WhatsApp"><WhatsAppIcon size={14} /><span className="line-chip-text">WhatsApp</span></span>}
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
    <div className={s.lineType}>
      <div className={s.k}>¿Tiene WhatsApp?</div>
      <div className="line-seg" role="group" aria-label="Tipo de línea">
        {options.map(o => (
          <button key={o.label} type="button" aria-pressed={current === o.value} disabled={readonly || saving} onClick={() => set(o.value)}>{o.label}</button>
        ))}
      </div>
      {error && <div className="field-error" style={{ marginTop: 6 }}>{error}</div>}
    </div>
  )
}
