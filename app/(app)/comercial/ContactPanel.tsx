'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { apiFetch } from '@/lib/apiClient'
import { useSession } from '@/lib/profile'
import { useQueryEffect } from '@/lib/useCachedQuery'
import { notifyDataChanged } from '@/lib/crmEvents'
import type { CommercialEvent } from '@/lib/commercialChanges'
import { mayEditFollowup } from '@/lib/followup'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FollowupDateDialog } from '@/components/FollowupDateDialog'
import {
  KIND_LABELS, LOST_STATUSES, NO_ANSWER_LIMIT, STAGE_PROBABILITY, resultLabel,
  type ActivityKind, type CommercialContact, type ResultChoice,
} from '@/lib/commercial'
import { fmtPhone, normalizePhone, waMeLink } from '@/lib/phone'
import { RegisterForm, type Kind } from './RegisterForm'
import { EmailButton } from './EmailButton'
import { Ico, StatusChip, addressOf, bizName, fmtDay, initials, localDay, money, personName, whenPhrase, type ListContact } from './ui'
import s from './comercial.module.css'
import { ClientPageSkeleton, ContactPaneSkeleton, HistorySkeleton } from './Skeletons'
import { ClientQuotesList, useClientQuotes } from '@/components/ClientQuotes'
import { QuoteStartDialog } from '@/components/QuoteStartDialog'
import { ArrowLeft, ArrowRight, Clock, PencilLine, Trash2 } from 'lucide-react'

type Activity = {
  id: string; kind: ActivityKind; result: string | null; note: string | null
  quote_amount: number | null; sale_amount: number | null
  next_action_at: string | null; created_at: string; user_name: string | null
}
type Detail = { contact: ListContact; today: string }

const AVATAR: Record<string, [string, string]> = {
  nuevo: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], contactado: ['var(--c-teal-soft)', 'var(--c-teal-ink)'],
  interes: ['var(--c-teal-soft)', 'var(--c-teal-ink)'], cotizacion: ['var(--warning-soft)', 'var(--warning)'],
  cliente: ['var(--success-soft)', 'var(--success)'], depurar: ['var(--danger-soft)', 'var(--danger)'],
}
export const avatarColors = (status: string) => AVATAR[status] ?? ['var(--paper-2)', 'var(--ink-3)']

/** Escape regresa, salvo que se esté escribiendo. */
const typingIn = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/**
 * Ficha comercial de un contacto. En Hoy en computadora va a la derecha de la
 * lista ("pane"); en Hoy en el celular se abre encima ("overlay"); desde el
 * buscador, la Agenda, Cartera y Oportunidades es una página ("page").
 * Cualquiera del equipo registra; quien registra se queda con el contacto.
 */
export function ContactPanel({ contactId, initial, today, variant, backLabel, readonly, waModule, storeName, uid, kind, result, amount, nextName, onNext, onRegistered, onSaved, onClose }: {
  contactId: string
  initial?: ListContact
  today: string
  variant: 'pane' | 'overlay' | 'page'
  /** Página: a dónde regresa «←» (Hoy, Cartera u Oportunidades). */
  backLabel?: string
  readonly: boolean
  waModule: boolean
  /** Va en el asunto de los correos. */
  storeName?: string
  /** Quien está usando la app (para "Tuyo"). */
  uid?: string
  kind?: Kind
  result?: ResultChoice
  /** Monto con el que se abre el registro (venta de una cotización ganada). */
  amount?: number
  /** Siguiente cliente de la lista: al registrar una actividad se pasa a él (Hoy en computadora). */
  nextName?: string
  onNext?: () => void
  /** Se registró una actividad (no otros cambios, como la fecha). */
  onRegistered?: (c: CommercialContact) => void
  /** Cambió el contacto; what dice qué pasó si no fue registrar una actividad (para el aviso). */
  onSaved: (c: CommercialContact, what?: string) => void
  onClose?: () => void
}) {
  const [detail, setDetail] = useState<Detail | null>(null)
  const [history, setHistory] = useState<Activity[] | null>(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  const [events, setEvents] = useState<CommercialEvent[]>([])
  // Tipo del registro. Los botones para contactar (Llamar, WhatsApp, Correo) lo dejan elegido, sin registrar nada
  const [formKind, setFormKind] = useState<Kind>(kind ?? 'llamada')
  // Cerrar el seguimiento de una cotización pregunta cómo terminó y abre el registro así
  const [formResult, setFormResult] = useState<ResultChoice | undefined>(result)
  const [formAmount, setFormAmount] = useState<number | undefined>(amount)
  const [dateOpen, setDateOpen] = useState(false)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [closeAsk, setCloseAsk] = useState(false)
  const [closeChoice, setCloseChoice] = useState<'venta' | 'perdida' | 'abierta'>('venta')
  // Correcciones del administrador: monto de una actividad o borrar la última
  const [fixing, setFixing] = useState<Activity | null>(null)
  const [fixValue, setFixValue] = useState('')
  const [removing, setRemoving] = useState<Activity | null>(null)
  const [busy, setBusy] = useState(false)
  const [dlgError, setDlgError] = useState('')
  const formRef = useRef<HTMLDivElement>(null)
  const isAdmin = !!useSession()?.isAdmin
  const contact = detail?.contact ?? initial ?? null
  const quotes = useClientQuotes(contactId)

  const load = useCallback(async (): Promise<Detail | null> => {
    try {
      const [d, h] = await Promise.all([
        apiFetch(`/api/data/commercial/contacts/${contactId}`).then(r => r.ok ? r.json() : Promise.reject(r)),
        apiFetch(`/api/data/commercial/activities?contact_id=${contactId}`).then(r => r.ok ? r.json() : { activities: [] }),
      ])
      setDetail(d); setHistory(h.activities ?? []); setEvents(h.events ?? [])
      return d
    } catch {
      setError('No se pudo abrir este contacto')
      return null
    }
  }, [contactId])
  useQueryEffect(() => { setDetail(null); setHistory(null); setError(''); load() }, [load])

  useEffect(() => {
    if (variant === 'pane' || !onClose) return
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('.modal')) return
      // En la página, Escape mientras se escribe la nota no se la lleva
      if (variant === 'page' && typingIn(e.target)) return
      onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [variant, onClose])

  // Cotización sin resultado (como la cuenta Desempeño): la última, sin venta después y sin darla por perdida
  const lastQuote = history?.find(a => a.quote_amount)
  const openQuote = contact?.commercial_status === 'cotizacion' || (!!lastQuote && !!contact
    && !LOST_STATUSES.has(contact.commercial_status) && !history?.some(a => a.sale_amount && a.created_at >= lastQuote.created_at))

  async function closeFollowUp() {
    // Una cotización abierta no se cierra sin decir cómo terminó (si no, sigue «Abierta» en Oportunidades y en Desempeño)
    if (openQuote) { setCloseChoice('venta'); setCloseAsk(true); return }
    setClosing(true); setError('')
    try {
      const r = await apiFetch('/api/data/commercial/close-followup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contact_id: contactId }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.contact) { setError(d.error || 'No se pudo cerrar el seguimiento'); return }
      // La ficha de computadora se queda abierta: se refleja ya el cierre y luego se recarga
      setDetail(prev => prev ? { ...prev, contact: { ...prev.contact, ...d.contact } } : prev)
      onSaved(d.contact, 'seguimiento cerrado')
      load()
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    } finally {
      setClosing(false)
    }
  }

  function chooseClose() {
    setCloseAsk(false)
    if (closeChoice === 'abierta') { setDateOpen(true); return }
    setFormResult(closeChoice === 'venta' ? 'venta' : 'no_interesado')
    setFormAmount(closeChoice === 'venta' && lastQuote?.quote_amount ? Number(lastQuote.quote_amount) : undefined)
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0)
  }

  async function fixAmount() {
    if (!fixing) return
    const value = Number(fixValue.replace(/[,$\s]/g, ''))
    if (!Number.isFinite(value) || value <= 0) { setDlgError('Escribe un monto válido'); return }
    setBusy(true); setDlgError('')
    try {
      const r = await apiFetch(`/api/data/commercial/activities/${fixing.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: value }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setDlgError(d.error || 'No se pudo corregir el monto'); return }
      setFixing(null)
      notifyDataChanged('commercial')
      load()
    } catch {
      setDlgError('Sin conexión. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  async function removeActivity() {
    if (!removing) return
    setBusy(true); setDlgError('')
    try {
      const r = await apiFetch(`/api/data/commercial/activities/${removing.id}`, { method: 'DELETE' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.contact) { setDlgError(d.error || 'No se pudo borrar la actividad'); return }
      setRemoving(null)
      notifyDataChanged('commercial')
      onSaved(d.contact, 'actividad borrada')
      load()
    } catch {
      setDlgError('Sin conexión. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  if (!contact) {
    if (variant === 'page') {
      return error ? (
        <div className={s.cPage}>
          <button type="button" className={`link-btn muted ${s.cBack}`} onClick={onClose}><ArrowLeft size={14} aria-hidden="true" /> {backLabel ?? 'Regresar'}</button>
          <div className="empty-state">{error}</div>
        </div>
      ) : <ClientPageSkeleton backLabel={backLabel} onBack={onClose} />
    }
    const body = error ? <div className="empty-state small">{error}</div> : <ContactPaneSkeleton />
    return variant === 'pane' ? <aside className={`${s.elev} ${s.pane}`}>{body}</aside> : <Overlay onClose={onClose}>{body}</Overlay>
  }

  const page = variant === 'page'
  const phone = normalizePhone(contact.phone)
  const prob = STAGE_PROBABILITY[contact.commercial_status]
  const [bg, fg] = avatarColors(contact.commercial_status)
  const person = personName(contact)
  const addr = addressOf(contact)
  const mine = !!uid && contact.owner_id === uid
  const ownerLabel = !contact.owner_id ? 'Sin asignar' : mine ? 'Tuyo' : contact.owner_name ? `De ${contact.owner_name}` : null
  // Cerrar el seguimiento o cambiarle la fecha: la misma regla que revisa el servidor
  const canClose = mayEditFollowup({ uid, isAdmin }, contact.owner_id)
  // Actividades y cambios (fecha, montos, borrados) juntos, lo más nuevo arriba
  const lines = [
    ...(history ?? []).map(a => ({ at: a.created_at, act: a as Activity | undefined, ev: undefined as CommercialEvent | undefined })),
    ...events.map(e => ({ at: e.created_at, act: undefined as Activity | undefined, ev: e as CommercialEvent | undefined })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
  const latestId = history?.[0]?.id
  const actLabel = (a: Activity) => `${KIND_LABELS[a.kind] ?? a.kind}${a.result ? ` · ${resultLabel(a.result)}` : ''}`
  // «Cotización enviada» del historial lleva a su cotización
  const quoteOf = new Map((quotes ?? []).filter(q => q.activity_id).map(q => [q.activity_id as string, q.id]))

  const pickKind = (k: Kind) => { if (!readonly) setFormKind(k) }
  const lineLabel = !contact.phone ? null : contact.line_type === 'fijo' ? 'Fijo' : contact.line_type === 'whatsapp' ? 'Tiene WhatsApp' : null
  const ownerNotice = contact.owner_id && !mine && contact.owner_name
    ? `Lo trabaja ${contact.owner_name}. Si registras una actividad, pasa a ser tuyo.` : null

  // ── Piezas: las mismas en el panel, la ventana y la página ──
  const tags = (
    <>
      <StatusChip value={contact.commercial_status} />
      {prob && contact.commercial_status !== 'cliente' && <span className={s.tag}>{Math.round(prob * 100)} %</span>}
      {ownerLabel && <span className={s.tag}>{ownerLabel}</span>}
      {contact.no_answer_streak >= NO_ANSWER_LIMIT && <span className={`${s.tag} ${s.tagWarn}`}>No contesta · {contact.no_answer_streak}</span>}
    </>
  )

  /* Solo contactan: marcar, abrir el chat o el correo. Registrar va aparte, abajo */
  const contactActs = (
    <div className={s.headActs} role="group" aria-label="Contactar">
      {phone && (
        <a href={`tel:${phone}`} className={`${s.act} ${s.actCall} ${s.press}`} onClick={() => pickKind('llamada')}>
          <Ico.phone /> Llamar<span className={s.actNum}>{fmtPhone(contact.phone)}</span>
        </a>
      )}
      {waModule && phone.length === 10 && contact.line_type !== 'fijo' && (
        <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className={`${s.act} ${s.actWa} ${s.press}`} onClick={() => pickKind('whatsapp')}><Ico.chat /> WhatsApp</a>
      )}
      <EmailButton email={contact.email} store={storeName} client={bizName(contact)}
        className={`${s.act} ${s.actMail} ${s.press}`} onOpen={() => pickKind('correo')}>
        <Ico.mail /> Correo
      </EmailButton>
    </div>
  )

  // En la página va como tarjeta, con reloj y botones en lugar de enlaces subrayados
  const nextClass = page ? `${s.nextBox} ${s.nextCard}` : s.nextBox
  const nextIcon = page && <Clock size={16} aria-hidden="true" />
  const nextBoxes = (
    <>
      {contact.next_action_at && contact.commercial_status !== 'depurar' && (
        <div className={nextClass}>
          {nextIcon}
          <span>Próximo seguimiento: <b>{contact.next_action || 'Dar seguimiento'}</b> · {whenPhrase(contact.next_action_at, today)}</span>
          {/* Juntas: en celular bajan al renglón de abajo sin partirse */}
          <span className={s.nextActs}>
            <Link href="/recordatorios" className={s.nextAgenda}>Ver en Agenda</Link>
            {!readonly && canClose && (
              <>
                <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => setDateOpen(true)}>Cambiar fecha</button>
                <button type="button" className={`${s.nextClose} ${s.press}`} disabled={closing} onClick={closeFollowUp}>
                  {closing ? 'Cerrando…' : 'Cerrar seguimiento'}
                </button>
              </>
            )}
          </span>
        </div>
      )}
      {!contact.next_action_at && contact.commercial_status !== 'depurar' && !readonly && canClose && contact.last_activity_at && (
        <div className={nextClass}>
          {nextIcon}
          <span>Sin próximo seguimiento{openQuote ? ': su cotización sigue abierta' : ''}</span>
          <span className={s.nextActs}>
            <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => setDateOpen(true)}>Poner fecha</button>
            {openQuote && (
              <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => { setCloseChoice('venta'); setCloseAsk(true) }}>¿Cómo terminó?</button>
            )}
          </span>
        </div>
      )}
      {contact.commercial_status === 'depurar' && !readonly && (
        <FixPhone contact={contact} onFixed={c => { onSaved(c); load() }} />
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
    </>
  )

  const registerForm = (
    <RegisterForm key={`${contact.id}-${formResult ?? ''}`} contact={contact} today={today} kind={formKind} onKind={setFormKind}
      history={history?.map(a => ({ ...a, sent: quoteOf.has(a.id) }))}
      initialResult={formResult} initialAmount={formAmount} nextName={onNext ? nextName : undefined}
      onSaved={(c, what) => { onSaved(c, what); onRegistered?.(c); if (onNext) onNext(); else load() }} />
  )

  const historyBody = (
    <>
      <div className={s.sectionTitle}>Historial</div>
      {history === null ? <HistorySkeleton /> : lines.length === 0 ? (
        <div className={s.hMuted}>Todavía no hay actividades con este cliente.</div>
      ) : (
        <div className={s.history}>
          {lines.map(({ act: a, ev }) => ev ? (
            <div key={`e-${ev.id}`} className={s.hItem}>
              <span className={s.num}>{fmtDay(localDay(ev.created_at))}</span>
              <div className={s.hMuted}>{ev.detail}{ev.user_name ? ` · ${ev.user_name}` : ''}</div>
            </div>
          ) : a ? (
            <div key={a.id} className={s.hItem}>
              <span className={s.num}>{fmtDay(localDay(a.created_at))}</span>
              <div>
                {quoteOf.get(a.id)
                  ? <Link href={`/cotizaciones/${quoteOf.get(a.id)}`} className={s.hLink}><b>{actLabel(a)}</b></Link>
                  : <b>{actLabel(a)}</b>}
                {a.quote_amount ? ` · ${money(a.quote_amount)}` : ''}{a.sale_amount ? ` · vendió ${money(a.sale_amount)}` : ''}
                {(a.user_name || a.note) && <div className={s.hMuted}>{[a.user_name, a.note && `«${a.note}»`].filter(Boolean).join(' · ')}</div>}
                {isAdmin && !readonly && (a.quote_amount || a.sale_amount || a.id === latestId) && (
                  <div className={s.hActs}>
                    {(a.quote_amount || a.sale_amount) && (
                      <button type="button" className={`${s.nextClose} ${s.press}`}
                        onClick={() => { setFixing(a); setFixValue(String(a.sale_amount ?? a.quote_amount)); setDlgError('') }}>Corregir monto</button>
                    )}
                    {a.id === latestId && (
                      <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => { setRemoving(a); setDlgError('') }}>Borrar</button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : null)}
        </div>
      )}
    </>
  )

  const quotesBody = (
    <>
      <div className={s.sectionHead}>
        <div className={s.sectionTitle}>Cotizaciones</div>
        {!readonly && <button type="button" onClick={() => setQuoteOpen(true)} className="link-btn">Cotizar</button>}
      </div>
      <ClientQuotesList quotes={quotes} />
      {quoteOpen && (
        <QuoteStartDialog client={{ id: contact.id, name: bizName(contact) }} onClose={() => setQuoteOpen(false)}
          onUploaded={async () => { const d = await load(); if (d?.contact) onSaved(d.contact, 'cotización subida') }} />
      )}
    </>
  )

  const dialogs = !readonly && (
    <>
      <FollowupDateDialog open={dateOpen} contact={{ id: contact.id, name: bizName(contact), next_action: contact.next_action, next_action_at: contact.next_action_at }}
        today={today} onClose={() => setDateOpen(false)} onSaved={c => { onSaved(c, 'fecha cambiada'); load() }} />
      <ConfirmDialog open={closeAsk} tone="warn" title="¿Cómo terminó la cotización?" confirmLabel="Continuar"
        onConfirm={chooseClose} onCancel={() => setCloseAsk(false)}
        field={
          <div className={s.closePick} role="radiogroup" aria-label="Cómo terminó">
            {([['venta', 'Se vendió', 'Registra la venta'], ['perdida', 'No se vendió', 'Queda como no interesado'], ['abierta', 'Sigue abierta', 'Cambia la fecha del seguimiento']] as const).map(([k, label, sub]) => (
              <button key={k} type="button" role="radio" aria-checked={closeChoice === k} onClick={() => setCloseChoice(k)}>
                <b>{label}</b><small>{sub}</small>
              </button>
            ))}
          </div>
        }>
        <p>{bizName(contact)} tiene una cotización{lastQuote?.quote_amount ? ` de ${money(Number(lastQuote.quote_amount))}` : ''} sin resultado. Para cerrarla, di cómo terminó.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!fixing} tone="warn" icon={PencilLine} title="Corregir el monto"
        confirmLabel="Corregir" busyLabel="Guardando…" busy={busy} error={dlgError} focusField
        onConfirm={fixAmount} onCancel={() => { if (!busy) setFixing(null) }}
        field={<>
          <label htmlFor="fix-amount">Monto correcto</label>
          <input id="fix-amount" inputMode="decimal" value={fixValue} onChange={e => setFixValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') fixAmount() }} />
        </>}>
        {fixing && <p>{actLabel(fixing)} del {fmtDay(localDay(fixing.created_at))}: {money(fixing.sale_amount ?? fixing.quote_amount)}. Queda anotado en el historial.</p>}
      </ConfirmDialog>
      <ConfirmDialog open={!!removing} tone="danger" icon={Trash2} title="¿Borrar esta actividad?"
        confirmLabel="Borrar" busyLabel="Borrando…" busy={busy} error={dlgError}
        onConfirm={removeActivity} onCancel={() => { if (!busy) setRemoving(null) }}>
        {removing && <p>«{actLabel(removing)}» del {fmtDay(localDay(removing.created_at))}. {bizName(contact)} vuelve a como estaba antes de registrarla. Queda anotado en el historial.</p>}
      </ConfirmDialog>
    </>
  )

  // ── Página del cliente: encabezado con sus datos, seguimiento, y Registrar | Historial y Cotizaciones ──
  if (page) {
    return (
      <div className={s.cPage}>
        <button type="button" className={`link-btn muted ${s.cBack}`} onClick={onClose}><ArrowLeft size={14} aria-hidden="true" /> {backLabel ?? 'Regresar'}</button>
        <section className={s.cHead} aria-label={`Cliente ${bizName(contact)}`} data-tour="ficha-head">
          <div className={s.cTop}>
            <div className={s.avatar} style={{ background: bg, color: fg }} aria-hidden="true">{initials(bizName(contact))}</div>
            <div className={s.cWho}>
              <h2 className={s.cName}>{bizName(contact)}</h2>
              <div className={s.tags}>{tags}{person && <span className={s.cPerson}>{person}</span>}</div>
            </div>
            {contactActs}
          </div>
          <dl className={s.cData}>
            <div><dt>Teléfono</dt><dd className={s.num}>{contact.phone ? fmtPhone(contact.phone) : <span className={s.hMuted}>Sin teléfono</span>}</dd></div>
            {lineLabel && <div><dt>Línea</dt><dd>{lineLabel}</dd></div>}
            <div><dt>Correo</dt><dd>{contact.email || <span className={s.hMuted}>Sin correo</span>}</dd></div>
            {contact.zone && <div><dt>Zona</dt><dd>{contact.zone}</dd></div>}
            {contact.segment && <div><dt>Segmento</dt><dd>{contact.segment}</dd></div>}
            {addr && <div><dt>Dirección</dt><dd>{addr}</dd></div>}
            <Link href={`/contactos?id=${contact.id}`} className={`link-btn ${s.cDataLink}`}>Ver en Contactos <ArrowRight size={13} aria-hidden="true" /></Link>
          </dl>
        </section>
        {nextBoxes}
        <div className={s.cCols}>
          {!readonly && (
            <div className={`${s.elev} ${s.cReg}`} ref={formRef} role="region" aria-label="Registrar actividad">
              <div className={s.cRegHead}>
                <h3 className={s.sectionTitle}>Registrar actividad</h3>
                {ownerNotice && <p className={s.cNotice}>{ownerNotice}</p>}
              </div>
              {registerForm}
            </div>
          )}
          <div className={s.cSide}>
            <section className={`${s.elev} ${s.cCard}`} aria-label="Historial">{historyBody}</section>
            <section className={`${s.elev} ${s.cCard}`} aria-label="Cotizaciones">{quotesBody}</section>
          </div>
        </div>
        {dialogs}
      </div>
    )
  }

  const content = (
    <>
      <div className={s.paneHead} data-tour="ficha-head">
        <div className={s.avatar} style={{ background: bg, color: fg }} aria-hidden="true">{initials(bizName(contact))}</div>
        <div className={s.paneWho}>
          <h2 className={s.paneTitle}>{bizName(contact)}</h2>
          <p className={s.paneSub}>
            {[person, contact.segment, contact.zone, fmtPhone(contact.phone)].filter(Boolean).join(' · ')}
          </p>
          <div className={s.tags}>{tags}</div>
        </div>
        {variant === 'overlay' && onClose && (
          <button className="detail-close" style={{ position: 'static' }} onClick={onClose} aria-label="Cerrar"><Ico.close /></button>
        )}
        {contactActs}
      </div>

      <div className={s.paneBody}>
        <div className={s.paneMain}>
          {nextBoxes}
          {!readonly && (
            <div className={s.section} ref={formRef}>
              {ownerNotice && <p className={s.notice}>{ownerNotice}</p>}
              {registerForm}
            </div>
          )}
        </div>

        <div className={s.paneSide}>
          <div className={s.section}>
            <div className={s.sectionHead}>
              <div className={s.sectionTitle}>Datos</div>
              <Link href={`/contactos?id=${contact.id}`} className="link-btn">Ver en Contactos</Link>
            </div>
            <dl className={s.kv}>
              <dt>Teléfono</dt><dd>{contact.phone ? fmtPhone(contact.phone) : <span className={s.hMuted}>Sin teléfono</span>}</dd>
              {lineLabel && <><dt>Línea</dt><dd>{lineLabel}</dd></>}
              <dt>Correo</dt><dd>{contact.email || <span className={s.hMuted}>Sin correo</span>}</dd>
              {addr && <><dt>Dirección</dt><dd>{addr}</dd></>}
            </dl>
          </div>
          <div className={s.section}>{historyBody}</div>
          <div className={s.section}>{quotesBody}</div>
        </div>
      </div>

      {dialogs}
    </>
  )

  return variant === 'pane'
    ? <aside className={`${s.elev} ${s.pane}`} aria-label={`Cliente ${bizName(contact)}`}>{content}</aside>
    : <Overlay onClose={onClose} label={`Cliente ${bizName(contact)}`}>{content}</Overlay>
}

/**
 * «Número incorrecto»: se corrige aquí mismo. Al guardar, el servidor lo saca
 * de ese estado y lo deja para llamarle hoy (ver PUT /api/data/contacts/[id]).
 */
function FixPhone({ contact, onFixed }: { contact: ListContact; onFixed: (c: CommercialContact) => void }) {
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const ready = value.length === 10 && value !== normalizePhone(contact.phone)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) return
    setSaving(true); setError('')
    try {
      const r = await apiFetch(`/api/data/contacts/${contact.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: value }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo guardar el teléfono'); return }
      const updated = Array.isArray(d) ? d[0] : d
      onFixed({ ...contact, ...updated, no_answer_streak: 0 } as CommercialContact)
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className={s.fixBox} onSubmit={save}>
      <p><b>Número incorrecto.</b> Escribe el teléfono correcto y vuelve a tu lista de hoy.</p>
      <div className={s.fixRow}>
        <input inputMode="numeric" maxLength={10} value={value} placeholder="10 dígitos" aria-label="Teléfono correcto"
          onChange={e => setValue(e.target.value.replace(/\D/g, '').slice(0, 10))} />
        <button type="submit" className="btn btn-primary" disabled={!ready || saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
    </form>
  )
}

function Overlay({ children, onClose, label }: { children: React.ReactNode; onClose?: () => void; label?: string }) {
  const ref = useRef<HTMLElement>(null)
  // El foco pasa a la ficha (así Esc la cierra a ella y no lo de atrás) y al cerrarla vuelve a donde estaba
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ref.current?.focus({ preventScroll: true })
    return () => { if (prev?.isConnected) prev.focus({ preventScroll: true }) }
  }, [])
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside ref={ref} tabIndex={-1} className="detail" role="dialog" aria-modal="true" aria-label={label}>
        <div className="detail-body" style={{ overscrollBehavior: 'contain' }}>{children}</div>
      </aside>
    </>
  )
}
