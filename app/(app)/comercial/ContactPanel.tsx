'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { NO_ANSWER_LIMIT, STAGE_PROBABILITY, type CommercialContact, type ResultChoice } from '@/lib/commercial'
import { fmtPhone, normalizePhone, waMeLink } from '@/lib/phone'
import { ClientQuotesList } from '@/components/ClientQuotes'
import { activityLabel, useClientWork } from './clientWork'
import { FixPhone, Overlay } from './clientParts'
import type { Kind } from './RegisterForm'
import { EmailButton } from './EmailButton'
import { Ico, StatusChip, addressOf, bizName, fmtDay, initials, localDay, money, personName, whenPhrase, type ListContact } from './ui'
import { ContactPaneSkeleton, HistorySkeleton } from './Skeletons'
import s from './comercial.module.css'

const AVATAR: Record<string, [string, string]> = {
  nuevo: ['var(--c-cyan-soft)', 'var(--c-cyan-ink)'], contactado: ['var(--c-teal-soft)', 'var(--c-teal-ink)'],
  interes: ['var(--c-teal-soft)', 'var(--c-teal-ink)'], cotizacion: ['var(--warning-soft)', 'var(--warning)'],
  cliente: ['var(--success-soft)', 'var(--success)'], depurar: ['var(--danger-soft)', 'var(--danger)'],
}
export const avatarColors = (status: string) => AVATAR[status] ?? ['var(--paper-2)', 'var(--ink-3)']

/**
 * Ficha corta de un cliente, para trabajar la lista sin salir de ella: en Hoy
 * en computadora va a la derecha ("pane"); en el celular y en Reportes se abre
 * encima ("overlay"). La ficha completa está en Contactos (ContactPage).
 * Cualquiera del equipo registra; quien registra se queda con el contacto.
 */
export function ContactPanel({ contactId, initial, variant, readonly, storeName, from, kind, result, amount, nextName, onNext, onWork, onRegistered, onSaved, onClose }: {
  contactId: string
  initial?: ListContact
  variant: 'pane' | 'overlay'
  readonly: boolean
  /** Va en el asunto de los correos. */
  storeName?: string
  /** «Ver en Contactos»: de qué pantalla sale, para que su «‹» regrese a ella. */
  from?: string
  kind?: Kind
  result?: ResultChoice
  /** Monto con el que se abre el registro (venta de una cotización ganada). */
  amount?: number
  /** Siguiente cliente de la lista: al registrar una actividad se pasa a él (Hoy en computadora). */
  nextName?: string
  onNext?: () => void
  /** Se empezó a trabajar con él (escribir, Llamar, WhatsApp, elegir algo…): hay que dejarlo abierto. */
  onWork?: () => void
  /** Se registró una actividad (no otros cambios, como la fecha). */
  onRegistered?: (c: CommercialContact) => void
  /** Cambió el contacto; what dice qué pasó si no fue registrar una actividad (para el aviso). */
  onSaved: (c: CommercialContact, what?: string) => void
  onClose?: () => void
}) {
  const formRef = useRef<HTMLDivElement>(null)
  const w = useClientWork({
    contactId, initial, readonly, kind, result, amount, nextName, onNext, onSaved, onRegistered,
    onShowForm: () => setTimeout(() => formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0),
  })
  const { contact, today, error, history, events, quoteOf } = w

  useEffect(() => {
    if (variant === 'pane' || !onClose) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal')) onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [variant, onClose])

  if (!contact) {
    const body = error ? <div className="empty-state small">{error}</div> : <ContactPaneSkeleton />
    return variant === 'pane' ? <aside className={`${s.elev} ${s.pane}`}>{body}</aside> : <Overlay onClose={onClose}>{body}</Overlay>
  }

  const phone = normalizePhone(contact.phone)
  const prob = STAGE_PROBABILITY[contact.commercial_status]
  const [bg, fg] = avatarColors(contact.commercial_status)
  const person = personName(contact)
  const addr = addressOf(contact)
  const ownerLabel = !contact.owner_id ? 'Sin asignar' : w.mine ? 'Tuyo' : contact.owner_name ? `De ${contact.owner_name}` : null
  const lineLabel = !contact.phone ? null : contact.line_type === 'fijo' ? 'Fijo' : contact.line_type === 'whatsapp' ? 'Tiene WhatsApp' : null
  // Actividades y cambios (fecha, montos, borrados) juntos, lo más nuevo arriba
  const lines = [
    ...(history ?? []).map(act => ({ at: act.created_at, act, ev: undefined })),
    ...events.map(ev => ({ at: ev.created_at, act: undefined, ev })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at))

  const tags = (
    <>
      <StatusChip value={contact.commercial_status} />
      {prob && contact.commercial_status !== 'cliente' && <span className={s.tag}>{Math.round(prob * 100)} %</span>}
      {ownerLabel && <span className={s.tag}>{ownerLabel}</span>}
      {contact.no_answer_streak >= NO_ANSWER_LIMIT && <span className={`${s.tag} ${s.tagWarn}`}>No contesta · {contact.no_answer_streak}</span>}
    </>
  )

  /* Solo contactan: marcar, abrir la app de WhatsApp (no pide tenerlo conectado en Matices) o el correo.
     Registrar va aparte, abajo */
  const contactActs = (
    <div className={s.headActs} role="group" aria-label="Contactar">
      {phone && (
        <a href={`tel:${phone}`} className={`${s.act} ${s.actCall} ${s.press}`} onClick={() => w.pickKind('llamada')}>
          <Ico.phone /> Llamar<span className={s.actNum}>{fmtPhone(contact.phone)}</span>
        </a>
      )}
      {phone.length === 10 && contact.line_type !== 'fijo' && (
        <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className={`${s.act} ${s.actWa} ${s.press}`} onClick={() => w.pickKind('whatsapp')}><Ico.chat /> WhatsApp</a>
      )}
      <EmailButton email={contact.email} store={storeName} client={bizName(contact)}
        className={`${s.act} ${s.actMail} ${s.press}`} onOpen={() => w.pickKind('correo')}>
        <Ico.mail /> Correo
      </EmailButton>
    </div>
  )

  const nextBoxes = (
    <>
      {contact.next_action_at && contact.commercial_status !== 'depurar' && (
        <div className={s.nextBox}>
          <span>Próximo seguimiento: <b>{contact.next_action || 'Dar seguimiento'}</b> · {whenPhrase(contact.next_action_at, today)}</span>
          {/* Juntas: en celular bajan al renglón de abajo sin partirse */}
          <span className={s.nextActs}>
            <Link href="/recordatorios" className={s.nextAgenda}>Ver en Agenda</Link>
            {w.canClose && (
              <>
                <button type="button" className={`${s.nextClose} ${s.press}`} onClick={w.changeDate}>Cambiar fecha</button>
                <button type="button" className={`${s.nextClose} ${s.press}`} disabled={w.closing} onClick={w.closeFollowUp}>
                  {w.closing ? 'Cerrando…' : 'Cerrar seguimiento'}
                </button>
              </>
            )}
          </span>
        </div>
      )}
      {!contact.next_action_at && contact.commercial_status !== 'depurar' && w.canClose && contact.last_activity_at && (
        <div className={s.nextBox}>
          <span>Sin próximo seguimiento{w.openQuote ? ': su cotización sigue abierta' : ''}</span>
          <span className={s.nextActs}>
            <button type="button" className={`${s.nextClose} ${s.press}`} onClick={w.changeDate}>Poner fecha</button>
            {w.openQuote && <button type="button" className={`${s.nextClose} ${s.press}`} onClick={w.askHow}>¿Cómo terminó?</button>}
          </span>
        </div>
      )}
      {contact.commercial_status === 'depurar' && !readonly && (
        <FixPhone contact={contact} onFixed={c => { w.patch(c); onSaved(c) }} />
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
    </>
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
                  ? <Link href={`/cotizaciones/${quoteOf.get(a.id)}`} className={s.hLink}><b>{activityLabel(a)}</b></Link>
                  : <b>{activityLabel(a)}</b>}
                {a.quote_amount ? ` · ${money(a.quote_amount)}` : ''}{a.sale_amount ? ` · vendió ${money(a.sale_amount)}` : ''}
                {(a.user_name || a.note) && <div className={s.hMuted}>{[a.user_name, a.note && `«${a.note}»`].filter(Boolean).join(' · ')}</div>}
                {w.isAdmin && !readonly && (a.quote_amount || a.sale_amount || a.id === w.latestId) && (
                  <div className={s.hActs}>
                    {(a.quote_amount || a.sale_amount) && (w.amountFolio(a)
                      ? <Link href={`/cotizaciones/${quoteOf.get(a.id)}`} className={s.nextClose}>Cambiar el monto en la cotización</Link>
                      : <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => w.fix(a)}>Corregir monto</button>)}
                    {a.id === w.latestId && <button type="button" className={`${s.nextClose} ${s.press}`} onClick={() => w.remove(a)}>Borrar</button>}
                  </div>
                )}
              </div>
            </div>
          ) : null)}
        </div>
      )}
    </>
  )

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
              {w.ownerNotice && <p className={s.notice}>{w.ownerNotice}</p>}
              {w.registerForm}
            </div>
          )}
        </div>

        <div className={s.paneSide}>
          <div className={s.section}>
            <div className={s.sectionHead}>
              <div className={s.sectionTitle}>Datos</div>
              <Link href={`/contactos?id=${contact.id}${from ? `&from=${from}` : ''}`} className="link-btn">Ver en Contactos</Link>
            </div>
            <dl className={s.kv}>
              <dt>Teléfono</dt><dd>{contact.phone ? fmtPhone(contact.phone) : <span className={s.hMuted}>Sin teléfono</span>}</dd>
              {lineLabel && <><dt>Línea</dt><dd>{lineLabel}</dd></>}
              <dt>Correo</dt><dd>{contact.email || <span className={s.hMuted}>Sin correo</span>}</dd>
              {addr && <><dt>Dirección</dt><dd>{addr}</dd></>}
            </dl>
          </div>
          <div className={s.section}>{historyBody}</div>
          <div className={s.section}>
            <div className={s.sectionHead}>
              <div className={s.sectionTitle}>Cotizaciones</div>
              {!readonly && <button type="button" onClick={w.startQuote} className="link-btn">Cotizar</button>}
            </div>
            <ClientQuotesList quotes={w.quotes} />
          </div>
        </div>
      </div>

      {w.dialogs}
    </>
  )

  return variant === 'pane'
    ? <aside className={`${s.elev} ${s.pane}`} aria-label={`Cliente ${bizName(contact)}`} onClick={onWork} onInput={onWork}>{content}</aside>
    : <Overlay onClose={onClose} label={`Cliente ${bizName(contact)}`}>{content}</Overlay>
}
