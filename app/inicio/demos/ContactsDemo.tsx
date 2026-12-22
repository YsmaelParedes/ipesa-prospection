'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, FileText, MapPin, Phone, Search } from 'lucide-react'
import { WhatsAppIcon } from '@/components/icons'
import { STATUS_CHOICES, statusInfo, type CommercialStatus } from '@/lib/commercial'
import { CONTACT_ORDERS, CONTACT_VIEWS, contactView, nextStepWhen, type ContactOrder, type ContactView } from '@/lib/contactList'
import { initials, norm, useToast } from './shared'
import s from './demos.module.css'

/**
 * Demo de Contactos: la tabla de trabajo de la app. Sus vistas con cuántos hay,
 * búsqueda sin acentos, filtro por avance, orden por siguiente paso y llamar o
 * escribir desde el renglón. Al tocar un contacto se abre su ficha.
 */

type Line = 'whatsapp' | 'fijo' | 'sin_verificar' | 'sin_telefono'
type Contact = {
  id: string; name: string; zone: string; segment: string; phone: string; line: Line
  status: CommercialStatus; step?: { text: string; day: string }
  history: [when: string, text: string][]
}

/** El «hoy» de la demo: los días son fijos para que siempre haya algo vencido, algo de hoy y algo por venir. */
const TODAY = '2026-12-14'
const CONTACTS: Contact[] = [
  { id: 'hs', name: 'Hotel Sol', zone: 'Puebla', segment: 'Hotel', phone: '222 300 1122', line: 'sin_verificar', status: 'nuevo',
    history: [['Hoy', 'Se agregó a tu base desde Excel']] },
  { id: 'jp', name: 'José Pérez', zone: 'Puebla', segment: 'Pintor', phone: '222 410 5762', line: 'whatsapp', status: 'cotizacion', step: { text: 'Llamar por su cotización', day: '2026-12-12' },
    history: [['Hace 4 días', 'Le enviaste una cotización por $8,420'], ['Hace 5 días', 'Llamada: pidió precio de 12 cubetas']] },
  { id: 'fa', name: 'Ferretería Arce', zone: 'Atlixco', segment: 'Ferretería', phone: '244 101 2233', line: 'fijo', status: 'contactado', step: { text: 'Enviar lista de precios', day: '2026-12-14' },
    history: [['Ayer', 'Llamada: quiere surtir brochas y rodillos']] },
  { id: 'mj', name: 'María José López', zone: 'Puebla', segment: 'Hogar', phone: '222 555 0199', line: 'whatsapp', status: 'cliente', step: { text: 'Ver cómo quedó su sala', day: '2026-12-18' },
    history: [['Hace 8 días', 'Venta de $2,150: sala en color arena']] },
  { id: 'fm', name: 'Ferre Materiales del Valle', zone: 'San Andrés', segment: 'Ferretería', phone: '', line: 'sin_telefono', status: 'nuevo', step: { text: 'Visitar en ruta', day: '2026-12-17' },
    history: [['Hace 2 días', 'Se guardó con su dirección para visitarlo']] },
  { id: 'ca', name: 'Constructora Ávila', zone: 'Atlixco', segment: 'Constructora', phone: '244 220 8890', line: 'whatsapp', status: 'cotizacion', step: { text: 'Confirmar la obra', day: '2026-12-15' },
    history: [['Hace 3 días', 'Le enviaste una cotización por $96,300'], ['Hace 6 días', 'Visita: obra de 40 departamentos']] },
]
/** Las vistas de la app; aquí nadie deja de contestar. */
const VIEWS = CONTACT_VIEWS.filter(v => v.key !== 'no_contestan')
const inView = (c: Contact, key: ContactView) => {
  const v = contactView(key)
  return (!v.line || c.line === v.line) && (!v.status || c.status === v.status)
}

/** Verde con su logo: tiene WhatsApp. Pin: sin teléfono, para visitarlo. */
function PhoneText({ c }: { c: Contact }) {
  if (!c.phone) return <span className={s.ctPhone}><MapPin aria-hidden="true" />Sin teléfono</span>
  return (
    <span className={s.ctPhone}>
      {c.line === 'whatsapp' ? <WhatsAppIcon size={14} className={s.ctWa} /> : <Phone aria-hidden="true" />}
      {c.phone}{c.line === 'fijo' && <small>Fijo</small>}
    </span>
  )
}

function Stage({ status }: { status: CommercialStatus }) {
  const info = statusInfo(status)
  return status === 'nuevo'
    ? <span className={s.ctMuted}>{info.label}</span>
    : <span className={s.ctStage} style={{ background: info.bg, color: info.color }}>{info.label}</span>
}

function Step({ c }: { c: Contact }) {
  if (!c.step) return <span className={s.ctMuted}>Sin programar</span>
  const when = nextStepWhen(c.step.day, TODAY)
  return (
    <span className={s.ctStep}>
      <b>{c.step.text}</b>
      <span className={when.tone === 'late' ? s.ctLate : when.tone === 'today' ? s.ctToday : undefined}>{when.label}</span>
    </span>
  )
}

export function ContactsDemo() {
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<ContactView>('todos')
  const [status, setStatus] = useState('')
  const [order, setOrder] = useState<ContactOrder>('recientes')
  const [open, setOpen] = useState<string | null>(null)
  const { show, node } = useToast()

  const list = useMemo(() => {
    const words = norm(q.trim()).split(/\s+/).filter(Boolean)
    const digits = q.replace(/\D/g, '')
    const found = CONTACTS.filter(c => {
      if (!inView(c, tab) || (status && c.status !== status)) return false
      if (digits.length >= 3 && !/[a-z]/i.test(q)) return c.phone.replace(/\D/g, '').includes(digits)
      const hay = norm(`${c.name} ${c.zone} ${c.segment}`)
      return words.every(w => hay.includes(w))
    })
    if (order === 'nombre') found.sort((a, b) => a.name.localeCompare(b.name, 'es'))
    // Lo vencido primero; sin fecha, al final
    if (order === 'seguimiento') found.sort((a, b) => (a.step?.day ?? '9').localeCompare(b.step?.day ?? '9'))
    return found
  }, [q, tab, status, order])

  const call = (c: Contact) => show(`En tu celular se marca a ${c.name}`)
  const write = (c: Contact) => show(`En Matices se abre el chat de ${c.name}`)
  const detail = CONTACTS.find(c => c.id === open) ?? null

  if (detail) {
    return (
      <div className={s.ctDemo} data-demo="contacts">
        {node}
        <button type="button" className={`${s.ctBack} ${s.press}`} onClick={() => setOpen(null)} autoFocus><ArrowLeft aria-hidden="true" />Contactos</button>
        <div className={s.ctHead}>
          <span className={s.av}>{initials(detail.name)}</span>
          <div><h4>{detail.name}</h4><p>{detail.segment} · {detail.zone}</p></div>
          <Stage status={detail.status} />
        </div>
        <div className={s.ctActions}>
          {detail.phone && <button type="button" className={`${s.ctBtn} ${s.press}`} onClick={() => call(detail)}><Phone aria-hidden="true" />Llamar</button>}
          {detail.line === 'whatsapp' && <button type="button" className={`${s.ctBtn} ${s.press}`} onClick={() => write(detail)}><WhatsAppIcon size={16} className={s.ctWa} />WhatsApp</button>}
          <button type="button" className={`${s.ctBtn} ${s.press}`} onClick={() => show(`En Matices se abre una cotización para ${detail.name}`)}><FileText aria-hidden="true" />Cotizar</button>
        </div>
        <div className={s.card}>
          <div className={s.ctFact}><span>Teléfono</span><PhoneText c={detail} /></div>
          <div className={s.ctFact}><span>Siguiente paso</span><Step c={detail} /></div>
        </div>
        <div className={s.label}>Historial</div>
        <div className={s.card}>
          {detail.history.map(([when, text]) => <div key={text} className={s.ctFact}><span>{when}</span><strong>{text}</strong></div>)}
        </div>
      </div>
    )
  }

  return (
    <div className={s.ctDemo} data-demo="contacts">
      {node}
      <div className={s.ctTabs} role="group" aria-label="Vistas">
        {VIEWS.map(({ key: k, label }) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} data-demo-filter={k}>
            {label}<small>{CONTACTS.filter(c => inView(c, k)).length}</small>
          </button>
        ))}
      </div>
      <div className={s.ct}>
        <div className={s.ctBar}>
          <label className={`${s.search} ${s.ctSearch}`}>
            <Search aria-hidden="true" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar en contactos" aria-label="Buscar contacto de ejemplo" data-demo-search />
          </label>
          <select className={s.ctSelect} value={status} onChange={e => setStatus(e.target.value)} aria-label="Filtrar por avance">
            <option value="">Avance: todos</option>
            {STATUS_CHOICES.filter(x => CONTACTS.some(c => c.status === x)).map(x => <option key={x} value={x}>{statusInfo(x).label}</option>)}
          </select>
          <select className={s.ctSelect} value={order} onChange={e => setOrder(e.target.value as ContactOrder)} aria-label="Ordenar por" data-demo-order>
            {CONTACT_ORDERS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </div>
        {list.length ? (
          <table className={s.ctTable}>
            <thead><tr><th scope="col">Nombre</th><th scope="col">Teléfono</th><th scope="col">Avance</th><th scope="col">Siguiente paso</th><th scope="col"><span className="sr-only">Llamar o escribir</span></th></tr></thead>
            <tbody>
              {list.map(c => (
                <tr key={c.id} onClick={() => setOpen(c.id)} data-demo-contact={c.id}>
                  <td className={s.ctName}>
                    <button type="button" onClick={e => { e.stopPropagation(); setOpen(c.id) }}>{c.name}</button>
                    <small>{c.segment} · {c.zone}</small>
                  </td>
                  <td className={s.ctColPhone}><PhoneText c={c} /></td>
                  <td className={c.status === 'nuevo' ? s.ctPlain : undefined}><Stage status={c.status} /></td>
                  <td className={c.step ? undefined : s.ctPlain}><Step c={c} /></td>
                  <td className={s.ctColActs}>
                    <span className={s.ctActs} onClick={e => e.stopPropagation()}>
                      {c.phone && <button type="button" className={s.press} aria-label={`Llamar a ${c.name}`} title="Llamar" onClick={() => call(c)}><Phone aria-hidden="true" /></button>}
                      {c.line === 'whatsapp' && <button type="button" className={`${s.press} ${s.ctWa}`} aria-label={`Escribir por WhatsApp a ${c.name}`} title="WhatsApp" onClick={() => write(c)}><WhatsAppIcon size={16} /></button>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className={s.ctEmpty}>Nada coincide. Prueba con «jose» o quita un filtro.</p>
        )}
      </div>
    </div>
  )
}
