'use client'

/* Datos del cliente en su ficha y la ventana para editarlos. */

import { useEffect, useState, type ReactNode } from 'react'
import { SquarePen, X } from 'lucide-react'
import { useSession } from '@/lib/profile'
import { useCatalogs } from '@/lib/catalogs'
import { dayInZone } from '@/lib/datetime'
import { phoneKind } from '@/lib/lineType'
import { fmtPhone, normalizePhone } from '@/lib/phone'
import { fmtDateLong, segmentColor } from '@/components/CrmUI'
import { WhatsAppIcon } from '@/components/icons'
import { Select, toOptions } from '@/components/Select'
import { ZoneField } from '@/components/ZoneField'
import { LINE_OPTIONS, phoneDigits } from '@/components/ContactFormModal'
import { SkText, skRows, skWidth } from '@/components/Skeleton'
import type { ClientDetail } from '../comercial/clientWork'
import { addressOf } from '../comercial/ui'
import s from './ContactPage.module.css'

/** Guarda cambios del contacto: '' si se guardó, o qué falló. */
export type SaveContact = (changes: Record<string, unknown>, message: string) => Promise<string>

export function ContactData({ contact: c, readonly, waModule, className, onEdit, onSave }: {
  contact: ClientDetail; readonly: boolean; waModule: boolean; className: string; onEdit: () => void; onSave: SaveContact
}) {
  const store = useSession()?.store
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const kind = phoneKind(c)
  const save = async (changes: Record<string, unknown>, message: string) => {
    setSaving(true)
    setError(await onSave(changes, message))
    setSaving(false)
  }
  const none = <span className={s.muted}>—</span>
  const address = addressOf(c)
  const rows: [string, ReactNode][] = [
    ['Teléfono', <>
      {kind === 'sin_telefono' ? <span className={s.muted}>Sin teléfono, para visita</span> : (
        <span className={s.phone}>
          {kind === 'whatsapp' && <WhatsAppIcon size={15} role="img" aria-label="Tiene WhatsApp" />}{fmtPhone(c.phone)}{kind === 'fijo' && <span className="line-chip fijo">Fijo</span>}
        </span>
      )}
      {/* Todavía no se sabe: lo marca quien le llama (los mensajes de WhatsApp lo marcan solos) */}
      {kind === 'sin_verificar' && !readonly && (
        <span className={s.askLine}>
          <small>¿Tiene WhatsApp?</small>
          <button type="button" disabled={saving} onClick={() => save({ line_type: 'whatsapp' }, 'Quedó con WhatsApp')}>Sí</button>
          <button type="button" disabled={saving} onClick={() => save({ line_type: 'fijo' }, 'Quedó sin WhatsApp')}>No</button>
        </span>
      )}
    </>],
    ['Correo', c.email || none],
    ['Dirección', address ? `${address}${c.postal_code ? `, C.P. ${c.postal_code}` : ''}` : none],
    ['Segmento', c.segment || none],
    ['Zona', c.zone || none],
    ['Canal', c.acquisition_channel || none],
    ...(store?.salesTeam ? [['Responsable', c.owner_id ? c.owner_name ?? 'Usuario' : <span className={s.muted}>Sin asignar</span>] as [string, ReactNode]] : []),
    ['Cliente desde', fmtDateLong(dayInZone(c.created_at, store?.timezone))],
  ]
  return (
    <section className={className} aria-label="Datos">
      <div className={s.sideHead}><h3>Datos</h3>{!readonly && <button type="button" className={s.add} onClick={onEdit}><SquarePen size={13} aria-hidden="true" />Editar</button>}</div>
      <dl className={s.data}>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {waModule && store?.modules.campaigns && normalizePhone(c.phone).length === 10 && (
        <label className={s.campaigns}>
          <input type="checkbox" checked={!c.wa_opt_out} disabled={saving || readonly}
            onChange={() => save({ wa_opt_out: !c.wa_opt_out }, c.wa_opt_out ? 'Vuelve a recibir campañas' : 'Ya no recibe campañas')} />
          Recibe campañas de WhatsApp
        </label>
      )}
      {error && <p className={s.alert} role="alert">{error}</p>}
    </section>
  )
}

export function DataSkeleton({ className }: { className: string }) {
  const labels = ['Teléfono', 'Correo', 'Dirección', 'Segmento', 'Zona', 'Canal', 'Responsable']
  return (
    <section className={className}>
      <div className={s.sideHead}><h3>Datos</h3></div>
      <dl className={s.data}>{skRows(labels.length, i => <div key={i}><dt>{labels[i]}</dt><dd><SkText w={skWidth(i, 0.9)} /></dd></div>)}</dl>
    </section>
  )
}

/* ── Editar ── */
export function EditContact({ contact: c, onClose, onSave }: { contact: ClientDetail; onClose: () => void; onSave: SaveContact }) {
  const { segments, canales, zones } = useCatalogs()
  const [form, setForm] = useState({
    name: c.name || '', phone: normalizePhone(c.phone), email: c.email || '', company: c.company || '', segment: c.segment || '',
    acquisition_channel: c.acquisition_channel || '', address: c.address || '', postal_code: c.postal_code || '', colonia: c.colonia || '', zone: c.zone || '',
  })
  // Solo se manda si se tocó: con un número nuevo, lo que se sabía del anterior ya no aplica
  const [line, setLine] = useState<string | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const upd = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }))
  const samePhone = form.phone === normalizePhone(c.phone)
  const lineNow = line !== undefined ? line : samePhone ? c.line_type ?? null : null
  const phoneShort = form.phone.length > 0 && form.phone.length < 10
  // Segmento y canal: obligatorios si el contacto ya los tenía (no se pueden borrar);
  // a uno viejo sin ellos se le puede corregir el teléfono sin llenarlos
  const needSegment = segments.length > 0 && !!c.segment
  const needCanal = canales.length > 0 && !!c.acquisition_channel
  // Sin teléfono queda «Para visita»: entonces necesita dirección
  const canSave = !saving && !!form.name.trim() && (form.phone.length === 10 || (!form.phone.length && !!form.address.trim()))
    && (!needSegment || !!form.segment) && (!needCanal || !!form.acquisition_channel)
  const opt = (list: string[], current: string) => current && !list.includes(current) ? [current, ...list] : list

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, saving])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSave) return
    setSaving(true)
    const failed = await onSave({
      ...form, phone: form.phone ? normalizePhone(form.phone) : null, zone: form.zone.trim() || null, ...(line !== undefined && form.phone ? { line_type: line } : {}),
    }, 'Datos guardados')
    if (failed) { setError(failed); setSaving(false) } else onClose()
  }

  return (
    <div className="modal" onMouseDown={e => { if (e.target === e.currentTarget && !saving) onClose() }}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-contact-title">
        <form onSubmit={save}>
          <div className="modal-head">
            <h3 id="edit-contact-title">Editar datos</h3>
            <button type="button" className="modal-close btn-icon" onClick={onClose} aria-label="Cerrar"><X size={17} /></button>
          </div>
          <div className="modal-body">
            <div className="field-row">
              <div className="field">
                <label htmlFor="e-name">Nombre *</label>
                <input id="e-name" value={form.name} onChange={e => upd('name', e.target.value)} maxLength={200} />
              </div>
              <div className="field">
                <label htmlFor="e-company">Empresa</label>
                <input id="e-company" value={form.company} onChange={e => upd('company', e.target.value)} maxLength={200} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="e-phone">Teléfono <span className="label-muted">(10 dígitos con lada)</span></label>
                <input id="e-phone" value={form.phone} onChange={e => upd('phone', phoneDigits(e.target.value))} maxLength={10} inputMode="numeric"
                  aria-invalid={phoneShort} style={phoneShort ? { borderColor: 'var(--danger)' } : undefined} />
                {phoneShort && <div className="field-error">Faltan {10 - form.phone.length} dígitos. Los fijos también llevan lada.</div>}
                {!form.phone && <div className="field-hint">Sin teléfono queda «Para visita»: escribe su dirección.</div>}
              </div>
              <div className="field">
                <label htmlFor="e-email">Correo</label>
                <input id="e-email" type="email" value={form.email} onChange={e => upd('email', e.target.value)} maxLength={254} />
              </div>
            </div>
            {!!form.phone && (
              <div className="field">
                <label id="e-line">¿Tiene WhatsApp?</label>
                <div className="line-seg" role="group" aria-labelledby="e-line">
                  {LINE_OPTIONS.map(o => <button key={o.label} type="button" aria-pressed={lineNow === o.value} onClick={() => setLine(o.value)}>{o.label}</button>)}
                </div>
              </div>
            )}
            <div className="field-row">
              <div className="field">
                <label htmlFor="e-segment">Segmento{needSegment ? ' *' : ''}</label>
                <Select id="e-segment" value={form.segment} onChange={v => upd('segment', v)}
                  options={toOptions(opt(segments, form.segment), segmentColor)} placeholder="Elegir segmento" />
              </div>
              <div className="field">
                <label htmlFor="e-canal">¿Cómo nos conoció?{needCanal ? ' *' : ''}</label>
                <Select id="e-canal" value={form.acquisition_channel} onChange={v => upd('acquisition_channel', v)}
                  options={toOptions(opt(canales, form.acquisition_channel))} placeholder="Elegir canal" />
              </div>
            </div>
            <ZoneField id="e-zone" value={form.zone} zones={zones} onChange={v => upd('zone', v)} />
            <div className="field">
              <label htmlFor="e-address">Dirección{form.phone ? '' : ' *'}</label>
              <input id="e-address" value={form.address} onChange={e => upd('address', e.target.value)} maxLength={500} />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="e-colonia">Colonia</label>
                <input id="e-colonia" value={form.colonia} onChange={e => upd('colonia', e.target.value)} maxLength={120} placeholder="Si la dejas vacía, se toma de la dirección" />
              </div>
              <div className="field">
                <label htmlFor="e-cp">C.P.</label>
                <input id="e-cp" value={form.postal_code} onChange={e => upd('postal_code', e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" maxLength={5} />
              </div>
            </div>
            {error && <div className="field-error" role="alert">{error}</div>}
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={!canSave}>{saving ? 'Guardando…' : 'Guardar cambios'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
