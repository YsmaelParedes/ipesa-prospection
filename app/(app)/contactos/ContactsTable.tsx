'use client'

/* La tabla de Contactos: de cada uno, su teléfono (y si tiene WhatsApp), de qué
   tipo y de dónde es, en qué va, qué sigue y quién lo lleva. En el celular, un
   renglón por contacto. */

import { MapPin, Phone } from 'lucide-react'
import { WhatsAppIcon } from '@/components/icons'
import { fmtPhone, initials } from '@/components/CrmUI'
import { statusInfo } from '@/lib/commercial'
import { nextStepWhen } from '@/lib/contactList'
import { phoneKind } from '@/lib/lineType'
import { normalizePhone, waMeLink } from '@/lib/phone'
import s from '@/components/list/list.module.css'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** Encabezados (también los usa el skeleton). */
export function ContactsHead({ check, owner }: { check?: React.ReactNode; owner: boolean }) {
  return (
    <thead>
      <tr>
        {check}
        <th scope="col">Nombre</th>
        <th scope="col">Teléfono</th>
        <th scope="col" className={s.colSeg}>Segmento</th>
        <th scope="col" className={s.colZone}>Zona</th>
        <th scope="col">Avance</th>
        <th scope="col">Siguiente paso</th>
        <th scope="col">{owner ? <span className={s.ownerHead}>Responsable</span> : <span className="sr-only">Llamar o escribir</span>}</th>
      </tr>
    </thead>
  )
}

/** Verde con su logo: tiene WhatsApp. Teléfono en gris: se le llama. Pin: sin teléfono, para visitarlo. */
function PhoneText({ contact: c }: { contact: any }) {
  const kind = phoneKind(c)
  if (kind === 'sin_telefono') return <span className={s.phone}><MapPin aria-hidden="true" /><span className={s.muted}>Sin teléfono</span></span>
  return (
    <span className={s.phone}>
      {kind === 'whatsapp' ? <WhatsAppIcon size={14} className={s.wa} aria-hidden="true" /> : <Phone aria-hidden="true" />}
      {fmtPhone(c.phone)}
      {kind === 'whatsapp' && <span className="sr-only">Tiene WhatsApp</span>}
      {kind === 'fijo' && <small>Fijo</small>}
    </span>
  )
}

export function ContactsTable({ contacts, today, manage, waModule, owner, checked, allChecked, onToggleAll, onToggle, onOpen }: {
  contacts: any[]
  /** Día de la tienda (AAAA-MM-DD): para decir si el siguiente paso ya se venció. */
  today: string
  /** Administradores: casillas para elegir varios. */
  manage: boolean
  waModule: boolean
  /** La tienda reparte a sus clientes: se ve quién lleva a cada uno. */
  owner: boolean
  checked: Set<string>
  allChecked: boolean
  onToggleAll: () => void
  onToggle: (id: string, idx: number, shiftKey: boolean) => void
  onOpen: (c: any) => void
}) {
  const some = checked.size > 0
  const allLabel = allChecked ? 'Quitar la selección' : 'Seleccionar todos los de esta página'
  return (
    <table className={cx(s.t, manage && s.manage)}>
      <ContactsHead owner={owner} check={manage && (
        <th scope="col" className={s.check} onClick={e => { if (e.target === e.currentTarget) onToggleAll() }}>
          <input type="checkbox" checked={allChecked} onChange={onToggleAll} title={allLabel} aria-label={allLabel}
            ref={el => { if (el) el.indeterminate = some && !allChecked }} />
        </th>
      )} />
      <tbody>
        {contacts.map((c, idx) => {
          const on = checked.has(c.id)
          const sub = c.company && c.company !== c.name ? c.company : c.email
          const stage = statusInfo(c.commercial_status)
          const when = c.next_action_at ? nextStepWhen(c.next_action_at, today) : null
          const phone = normalizePhone(c.phone)
          const open = (e: React.MouseEvent) => { if (some) onToggle(c.id, idx, e.shiftKey); else onOpen(c) }
          return (
            <tr key={c.id} className={on ? s.sel : undefined} onClick={open}>
              {manage && (
                <td className={s.check} onClick={e => { e.stopPropagation(); onToggle(c.id, idx, e.shiftKey) }}>
                  {/* El clic de la casilla sube a la celda (toda la celda es zona de clic, con Shift para rangos) */}
                  <input type="checkbox" checked={on} onChange={() => {}} aria-label={`Seleccionar ${c.name}`} />
                </td>
              )}
              <td className={s.colName}>
                <div className={s.who}>
                  <span className={s.ava} aria-hidden="true">{initials(c.name)}</span>
                  <div className={s.whoText}>
                    {/* Enlace de verdad: con teclado se abre y con Ctrl o clic de en medio va a otra pestaña */}
                    <a href={`/contactos?id=${encodeURIComponent(c.id)}`} className={s.name}
                      onClick={e => { if (e.ctrlKey || e.metaKey || e.button === 1) { e.stopPropagation(); return } e.preventDefault(); e.stopPropagation(); open(e) }}>{c.name}</a>
                    {sub && <span className={s.sub}>{sub}</span>}
                  </div>
                </div>
              </td>
              <td className={s.colPhone}><PhoneText contact={c} /></td>
              <td className={s.colSeg}>{c.segment || <span className={s.muted}>—</span>}</td>
              <td className={s.colZone}>{c.zone || <span className={s.muted}>—</span>}</td>
              <td className={s.colStage}><span className={s.stage} style={{ background: stage.bg, color: stage.color }}>{stage.label}</span></td>
              <td className={cx(s.colStep, !when && s.isPlain)}>{when
                ? <div className={s.step}><b>{c.next_action || 'Dar seguimiento'}</b><span className={cx(when.tone === 'late' && s.late, when.tone === 'today' && s.today)}>{when.label}</span></div>
                : <span className={s.muted}>Sin programar</span>}</td>
              <td className={cx(s.colActs, phone && s.hasActs)}>
                {owner && <span className={s.owner}>{c.owner_name || <span className={s.muted}>Sin asignar</span>}</span>}
                {/* Al seleccionar se esconden sin perder su lugar, para que las columnas no se muevan */}
                {phone && (
                  <div className={cx(s.acts, some && s.off)}>
                    <a href={`tel:${phone}`} className={cx(s.act, s.press)} title="Llamar" aria-label={`Llamar a ${c.name}`} onClick={e => e.stopPropagation()}><Phone aria-hidden="true" /></a>
                    {waModule && c.line_type === 'whatsapp' && (
                      <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className={cx(s.act, s.wa, s.press)} title="WhatsApp" aria-label={`Escribir por WhatsApp a ${c.name}`}
                        onClick={e => e.stopPropagation()}><WhatsAppIcon size={16} aria-hidden="true" /></a>
                    )}
                  </div>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
