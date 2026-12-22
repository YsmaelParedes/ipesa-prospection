'use client'


import { apiFetch } from '@/lib/apiClient'


import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useCatalogs } from '@/lib/catalogs'
import type { ContactLite } from '@/lib/crm'
import type { LINE_TYPES } from '@/lib/lineType'
import { findContactWithPhone, type IndexContact } from '@/lib/searchIndex'
import { fmtPhone, normalizePhone } from '@/lib/phone'
import { segmentColor } from '@/components/CrmUI'
import { Select, toOptions } from '@/components/Select'
import { ZoneField } from '@/components/ZoneField'
import { X } from 'lucide-react'

const CloseIcon = () => <X size={17} />

type LineType = typeof LINE_TYPES[number]
/** ¿Tiene WhatsApp? Las mismas opciones que en la ficha; «No sé» deja que se marque solo. */
export const LINE_OPTIONS: { value: LineType | null; label: string }[] = [
  { value: 'whatsapp', label: 'Celular con WhatsApp' },
  { value: 'fijo', label: 'Fijo / sin WhatsApp' },
  { value: null, label: 'No sé' },
]

/** Solo dígitos, sin el 52 del país, máximo 10. */
export function phoneDigits(raw: string): string {
  let digits = raw.replace(/\D/g, '')
  if (digits.startsWith('52') && digits.length > 10) digits = digits.slice(2)
  return digits.slice(0, 10)
}

/**
 * Alta de contacto (la usan Contactos, el botón «Agregar», el buscador y el
 * sistema comercial). Avisa si el teléfono ya es de otro contacto antes de guardar.
 */
export default function ContactFormModal({ initialName = '', initialPhone = '', initialEmail = '', onClose, onSaved }: {
  initialName?: string
  initialPhone?: string
  initialEmail?: string
  onClose: () => void
  onSaved: (c: ContactLite) => void
}) {
  const { segments, canales, zones } = useCatalogs()
  const [form, setForm] = useState({
    name: initialName, phone: phoneDigits(initialPhone), email: initialEmail, company: '',
    segment: '', acquisition_channel: '', zone: '', address: '', postal_code: '',
  })
  const [line, setLine]         = useState<LineType | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState('')
  const [duplicate, setDuplicate] = useState<IndexContact | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setTimeout(() => nameRef.current?.focus(), 80) }, [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, saving])

  const upd = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))
  // ¿Ese número ya es de alguien? Se pregunta al servidor al completar los 10 dígitos
  useEffect(() => {
    if (form.phone.length !== 10) { setDuplicate(null); return }
    let alive = true
    findContactWithPhone(form.phone).then(c => { if (alive) setDuplicate(c) }).catch(() => {})
    return () => { alive = false }
  }, [form.phone])
  const phoneShort = form.phone.length > 0 && form.phone.length < 10
  // Con catálogos configurados, segmento y canal son obligatorios (sirven para filtrar campañas)
  const needSegment = segments.length > 0
  const needCanal = canales.length > 0
  const needZone = zones.length > 0
  // Sin teléfono se guarda como "Para visita": entonces la dirección es obligatoria
  const visitOnly = form.phone.length === 0
  const askVisit = visitOnly && form.name.trim().length > 0
  const canSave = form.name.trim().length > 0 && (form.phone.length === 10 || (visitOnly && form.address.trim().length > 0)) && !duplicate
    && (!needSegment || !!form.segment) && (!needCanal || !!form.acquisition_channel) && (!needZone || !!form.zone.trim()) && !saving

  const save = async () => {
    if (!canSave) return
    setSaving(true); setError('')
    try {
      const r = await apiFetch('/api/data/contacts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, name: form.name.trim(), phone: visitOnly ? null : normalizePhone(form.phone), line_type: visitOnly ? null : line, zone: form.zone.trim() || null }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo guardar el contacto'); return }
      const created = Array.isArray(d) ? d[0] : d
      onSaved(created as ContactLite)
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal" onMouseDown={e => { if (e.target === e.currentTarget && !saving) onClose() }}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title">
        <div className="modal-head">
          <h3 id="contact-modal-title">Nuevo contacto</h3>
          <button className="modal-close btn-icon" onClick={onClose} aria-label="Cerrar"><CloseIcon /></button>
        </div>
        <div className="modal-body">
          <div className="field">
            <label htmlFor="c-name">Nombre *</label>
            <input id="c-name" ref={nameRef} value={form.name} onChange={e => upd('name', e.target.value)} maxLength={200} placeholder="Nombre y apellido o razón social" />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-phone">Teléfono <span className="label-muted">(10 dígitos con lada)</span></label>
              <input id="c-phone" value={form.phone} onChange={e => upd('phone', phoneDigits(e.target.value))} inputMode="numeric" maxLength={10}
                placeholder="222 000 0000" aria-invalid={phoneShort || !!duplicate} style={phoneShort || duplicate ? { borderColor: 'var(--danger)' } : undefined} />
              {phoneShort && <div className="field-error">Faltan {10 - form.phone.length} dígitos. Los fijos también llevan lada.</div>}
              {askVisit && <div className="field-hint">Sin teléfono queda «Para visita»: escribe su dirección.</div>}
              {!visitOnly && (
                <div style={{ marginTop: 10 }}>
                  <div className="field-hint" id="c-line" style={{ marginTop: 0, marginBottom: 6 }}>¿Tiene WhatsApp?</div>
                  <div className="line-seg" role="group" aria-labelledby="c-line">
                    {LINE_OPTIONS.map(o => (
                      <button key={o.label} type="button" aria-pressed={line === o.value} onClick={() => setLine(o.value)}>{o.label}</button>
                    ))}
                  </div>
                </div>
              )}
              {duplicate && (
                <div className="field-error">
                  Ya es de <strong>{duplicate.name}</strong> ({fmtPhone(duplicate.phone)}) ·{' '}
                  <Link href={`/contactos?id=${duplicate.id}`} onClick={onClose} style={{ textDecoration: 'underline' }}>Ver su ficha</Link>
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="c-email">Correo</label>
              <input id="c-email" type="email" value={form.email} onChange={e => upd('email', e.target.value)} maxLength={254} placeholder="cliente@correo.com" />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="c-segment">Segmento{needSegment ? ' *' : ''}</label>
              <Select id="c-segment" value={form.segment} onChange={v => upd('segment', v)} disabled={!segments.length}
                options={toOptions(segments, segmentColor)} placeholder={segments.length ? 'Elegir segmento' : 'Sin segmentos'} />
            </div>
            <div className="field">
              <label htmlFor="c-canal">¿Cómo nos conoció?{needCanal ? ' *' : ''}</label>
              <Select id="c-canal" value={form.acquisition_channel} onChange={v => upd('acquisition_channel', v)} disabled={!canales.length}
                options={toOptions(canales)} placeholder={canales.length ? 'Elegir canal' : 'Sin canales'} />
            </div>
          </div>
          <ZoneField id="c-zone" value={form.zone} zones={zones} required={needZone} onChange={v => upd('zone', v)} />
          {!needSegment && !needCanal && (
            <div className="field-hint" style={{ marginTop: -6, marginBottom: 12 }}>
              Agrega segmentos y canales en Configuración → Catálogos para clasificar a tus clientes.
            </div>
          )}

          {moreOpen || askVisit ? (
            <>
              <div className="field">
                <label htmlFor="c-company">Empresa</label>
                <input id="c-company" value={form.company} onChange={e => upd('company', e.target.value)} maxLength={200} placeholder="Opcional" />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="c-address">Dirección{visitOnly ? ' *' : ''}</label>
                  <input id="c-address" value={form.address} onChange={e => upd('address', e.target.value)} maxLength={500} />
                </div>
                <div className="field">
                  <label htmlFor="c-cp">C.P.</label>
                  <input id="c-cp" value={form.postal_code} onChange={e => upd('postal_code', e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" maxLength={5} />
                </div>
              </div>
            </>
          ) : (
            <button type="button" className="link-btn" onClick={() => setMoreOpen(true)}>+ Empresa y dirección</button>
          )}

          {error && <div className="field-error" style={{ marginTop: 12 }}>{error}</div>}
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
          <button className="btn btn-primary" onClick={save} disabled={!canSave}>{saving ? 'Guardando…' : 'Guardar contacto'}</button>
        </div>
      </div>
    </div>
  )
}
