'use client'

/* La ficha del cliente, una sola para toda la app: a la izquierda quién es y sus
   datos; al centro, registrar y su historial; a la derecha, lo que tiene ligado
   (oportunidad, cotizaciones, recordatorios y correos). En el celular, en pestañas. */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlarmClock, CalendarClock, Check, ChevronDown, ChevronLeft, ClipboardPen, EllipsisVertical, FileText, Mail, Phone, PhoneOff, Plus, SquarePen, Trash2, X,
} from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useSession } from '@/lib/profile'
import { notifyDataChanged, openQuickCreate } from '@/lib/crmEvents'
import { NO_ANSWER_LIMIT, type CommercialContact, type ResultChoice } from '@/lib/commercial'
import { fmtDayShort, gapDays } from '@/lib/agenda'
import { fmtAgo } from '@/lib/datetime'
import { quoteAmountOf } from '@/lib/openQuote'
import { normalizePhone, waMeLink } from '@/lib/phone'
import { useMailAccount } from '@/lib/mail/client'
import { replacePath } from '@/lib/navTrail'
import { WhatsAppIcon } from '@/components/icons'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ClientQuotesList } from '@/components/ClientQuotes'
import { ContactMail } from '@/components/ContactMail'
import { Loading, Sk, SkCircle, SkText, skRows } from '@/components/Skeleton'
import { PopMenu } from '@/components/mail/PopMenu'
import menu from '@/components/mail/menu.module.css'
import { useClientWork, type ClientDetail, type ClientWork } from '../comercial/clientWork'
import { FixPhone, Overlay } from '../comercial/clientParts'
import { EmailButton } from '../comercial/EmailButton'
import { StatusChip, bizName, initials, money, personName, useWide, whenPhrase } from '../comercial/ui'
import { ContactData, DataSkeleton, EditContact } from './ContactData'
import { ContactChat } from './ContactChat'
import { ContactReminders } from './ContactReminders'
import { Timeline, TimelineItems, TimelineSkeleton, timelineOf } from './Timeline'
import comercial from '../comercial/comercial.module.css'
import s from './ContactPage.module.css'

/** Lo que pasa al eliminar contactos (su historial comercial sigue contando en los reportes). */
export const DELETE_NOTE = 'Sus llamadas, cotizaciones y ventas se quedan en tus números y reportes. El contacto no se puede recuperar.'

/** Con qué se abre el registro (Oportunidades manda «Ganada» con su monto o «Perdida»). */
export type OpenWith = { result?: ResultChoice; amount?: number }
/** Resumen y Actividades siempre; Datos y Cotizaciones solo en el celular (en computadora están a los lados). */
type Tab = 'resumen' | 'actividades' | 'datos' | 'cotizaciones'

/** Escape regresa, salvo que se esté escribiendo o haya una ventana abierta. */
const typingIn = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))
const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

/** En el celular la ficha ocupa toda la pantalla: sin barra de arriba ni pestañas de la app (globals.css). */
function useFullScreenOnPhone() {
  useEffect(() => {
    document.body.dataset.ficha = '1'
    return () => { document.body.dataset.ficha = '' }
  }, [])
}

export function ContactPage({ contactId, initial, open, backLabel, readonly, canDelete, waModule, onClose, onChanged, onDeleted }: {
  contactId: string
  /** Lo que ya se ve de él en la lista, mientras llega lo demás. */
  initial?: ClientDetail
  open: OpenWith
  /** A dónde regresa «‹» (Contactos, Oportunidades, Agenda…). */
  backLabel: string
  readonly: boolean
  canDelete: boolean
  waModule: boolean
  onClose: () => void
  /** Cambió algo del cliente; message es el aviso que se muestra. */
  onChanged: (c: Partial<ClientDetail> & { id: string }, message: string) => void
  onDeleted: (id: string) => void
}) {
  const session = useSession()
  const desk = useWide(961)
  const [tab, setTab] = useState<Tab>('resumen')
  const [registering, setRegistering] = useState(!!open.result)   // celular: el registro se abre encima
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const formRef = useRef<HTMLElement>(null)
  useFullScreenOnPhone()

  const showForm = () => {
    if (!desk) { setRegistering(true); return }
    setTab('resumen')
    setTimeout(() => formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 0)
  }
  const w = useClientWork({
    contactId, initial, readonly, result: open.result, amount: open.amount,
    onSaved: (c: CommercialContact, what = 'guardado') => {
      w.patch(c)
      onChanged(c, c.next_action_at && c.commercial_status !== 'depurar'
        ? `${bizName(c)}: ${what} · vuelve ${whenPhrase(c.next_action_at, w.today)}, también en tu Agenda`
        : `${bizName(c)}: ${what}`)
      notifyDataChanged('commercial')
    },
    onRegistered: () => {
      setRegistering(false)
      // Ya se registró: que al recargar no se abra otra vez con «Ganada» o «Perdida»
      if (open.result) {
        const params = new URLSearchParams(window.location.search)
        params.delete('result'); params.delete('amount')
        replacePath(`${window.location.pathname}?${params}`)
      }
    },
    onShowForm: showForm,
  })
  const c = w.contact

  /** Guarda un dato del contacto; '' si se guardó, o qué falló. */
  const save = async (changes: Record<string, unknown>, message: string): Promise<string> => {
    try {
      const r = await apiFetch(`/api/data/contacts/${contactId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) return d.error || 'No se pudo guardar. Intenta de nuevo.'
      const updated = Array.isArray(d) ? d[0] : d
      w.patch(updated)
      onChanged(updated, message)
      notifyDataChanged('contact')
      return ''
    } catch {
      return 'Sin conexión. Intenta de nuevo.'
    }
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || typingIn(e.target) || document.querySelector('.modal')) return
      if (registering && !desk) setRegistering(false)
      else onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, registering, desk])

  const lines = useMemo(() => timelineOf(w.history, w.events), [w.history, w.events])
  const back = <button type="button" className={s.back} onClick={onClose}><ChevronLeft size={17} aria-hidden="true" />{backLabel}</button>

  if (!c) {
    return w.error ? (
      <div className="on-frame">
        <div className={s.lost}>
          <section className={s.card}><div className={s.topRow}>{back}</div><div className="empty-state">{w.error}</div></section>
        </div>
      </div>
    ) : <ContactPageSkeleton back={back} />
  }

  const phone = normalizePhone(c.phone)
  // El botón abre la app de WhatsApp de quien atiende: no pide tenerlo conectado en Matices. La conversación, sí
  const canWrite = phone.length === 10 && c.line_type !== 'fijo'
  const canChat = waModule && canWrite
  const person = personName(c)
  const owner = session?.store?.salesTeam ? (!c.owner_id ? 'Sin asignar' : w.mine ? 'Tuyo' : c.owner_name ? `De ${c.owner_name}` : null) : null
  const remind = () => openQuickCreate({ kind: 'reminder', defaults: { contact_id: c.id, lead_name: bizName(c) } })
  const quotesTitle = <h3>Cotizaciones {!!w.quotes?.length && <em>{w.quotes.length}</em>}</h3>

  return (
    <div className="on-frame">
      <div className={s.frame}>
        <div className={s.ficha} data-tab={tab}>
          {/* ── Quién es ── */}
          <div className={s.left}>
            <section className={cx(s.card, s.head)} aria-label={`Cliente ${bizName(c)}`}>
              <div className={s.topRow}>
                {back}
                {!readonly && (
                  <Actions canDelete={canDelete} canClose={w.canClose && !!c.next_action_at} canMark={!!phone && c.commercial_status !== 'depurar'}
                    onEdit={() => setEditing(true)} onCloseFollowUp={w.closeFollowUp}
                    onWrongNumber={() => { w.pickKind('llamada'); w.openForm('numero_equivocado') }} onDelete={() => setDeleting(true)} />
                )}
              </div>
              <div className={s.who}>
                <span className={s.avatar} aria-hidden="true">{initials(bizName(c))}</span>
                <div>
                  <h2>{bizName(c)}</h2>
                  {person && <p>{person}</p>}
                  <div className={s.chips}>
                    <StatusChip value={c.commercial_status} />
                    {owner && <span className={s.chip}>{owner}</span>}
                    {c.no_answer_streak >= NO_ANSWER_LIMIT && <span className={cx(s.chip, s.chipWarn)}>No contesta · {c.no_answer_streak}</span>}
                  </div>
                </div>
              </div>
              <div className={s.acts} role="group" aria-label="Contactar y agregar">
                {phone && <a href={`tel:${phone}`} onClick={() => w.pickKind('llamada')}><span><Phone aria-hidden="true" /></span>Llamar</a>}
                {canWrite && <a href={waMeLink(phone)} target="_blank" rel="noopener noreferrer" className={s.wa} onClick={() => w.pickKind('whatsapp')}><span><WhatsAppIcon size={18} /></span>WhatsApp</a>}
                <MailAction contact={c} store={session?.store?.name} onOpen={() => w.pickKind('correo')} />
                {!readonly && <>
                  <button type="button" onClick={w.startQuote}><span><FileText aria-hidden="true" /></span>Cotizar</button>
                  <button type="button" onClick={remind}><span><AlarmClock aria-hidden="true" /></span>Recordar</button>
                </>}
              </div>
            </section>

            {/* Celular: las partes de la ficha en pestañas */}
            <div className={cx('status-tabs', s.phoneTabs)} role="group" aria-label="Partes de la ficha">
              {([['resumen', 'Resumen'], ['actividades', 'Actividades', w.history?.length], ['datos', 'Datos'], ['cotizaciones', 'Cotizaciones']] as [Tab, string, number?][]).map(([key, label, n]) => (
                <button key={key} type="button" className={cx('status-tab', tab === key && 'active')} aria-pressed={tab === key} onClick={() => setTab(key)}>
                  {label}{!!n && <span className="status-tab-count">{n}</span>}
                </button>
              ))}
            </div>

            <ContactData contact={c} readonly={readonly} className={cx(s.card, s.inDatos)} waModule={waModule} onEdit={() => setEditing(true)} onSave={save} />
          </div>

          {/* ── Qué sigue y qué ha pasado ── */}
          <div className={s.center}>
            <div className={s.seg} role="group" aria-label="Resumen o Actividades">
              <button type="button" aria-pressed={tab !== 'actividades'} onClick={() => setTab('resumen')}>Resumen</button>
              <button type="button" aria-pressed={tab === 'actividades'} onClick={() => setTab('actividades')}>Actividades</button>
            </div>

            <FollowUp w={w} readonly={readonly} onFixed={u => { w.patch(u); onChanged(u, `${bizName(u)}: teléfono corregido`); notifyDataChanged('contact'); w.load() }} />

            {!readonly && desk && (
              <section className={cx(s.card, s.register, s.inResumen)} ref={formRef} aria-label="Registrar actividad">
                <div className={s.registerHead}><h3>Registrar actividad</h3>{w.ownerNotice && <p>{w.ownerNotice}</p>}</div>
                <div className={comercial.regWide}>{w.registerForm}</div>
              </section>
            )}
            {/* Celular: lo último que pasó (registrar está en el botón de abajo) */}
            <section className={cx(s.card, s.latest, s.inResumen)} aria-label="Últimas actividades">
              <TimelineItems lines={lines?.slice(0, 3)} w={w} readonly />
              {!!lines && lines.length > 3 && <button type="button" className={s.allLink} onClick={() => setTab('actividades')}>Ver todas las actividades</button>}
            </section>
            {canChat && <ContactChat phone={phone} className={cx(s.card, s.chat, s.inResumen)} />}
            {tab === 'actividades' && <Timeline lines={lines} w={w} readonly={readonly} onRegister={showForm} />}
          </div>

          {/* ── Lo que tiene ligado ── */}
          <div className={s.right}>
            {w.openQuote && <Opportunity w={w} readonly={readonly} />}
            <section className={cx(s.card, s.side, s.inCotizaciones)} aria-label="Cotizaciones">
              <div className={s.sideHead}>{quotesTitle}{!readonly && <button type="button" className={s.add} onClick={w.startQuote}><Plus size={14} aria-hidden="true" />Agregar</button>}</div>
              <ClientQuotesList quotes={w.quotes} />
            </section>
            <ContactReminders contactId={c.id} readonly={readonly} className={cx(s.card, s.side, s.inResumen, s.reminders)} onAdd={remind} />
            <ContactMail contact={{ id: c.id, name: bizName(c), email: c.email }} className={cx(s.card, s.side, s.inResumen, s.mails)} headClass={s.sideHead} addClass={s.add} />
          </div>
        </div>
      </div>

      {!readonly && <div className={s.phoneBar}><button type="button" className="btn btn-primary" onClick={() => w.openForm()}><ClipboardPen size={17} aria-hidden="true" />Registrar actividad</button></div>}
      {!readonly && !desk && registering && (
        <Overlay label="Registrar actividad" onClose={() => setRegistering(false)}>
          <div className={s.sheetHead}>
            <h3>Registrar actividad</h3>
            <button type="button" className="btn-icon" onClick={() => setRegistering(false)} aria-label="Cerrar"><X size={18} /></button>
          </div>
          {w.ownerNotice && <p className={s.sheetNote}>{w.ownerNotice}</p>}
          {w.registerForm}
        </Overlay>
      )}

      {editing && <EditContact contact={c} onClose={() => setEditing(false)} onSave={save} />}
      <DeleteContact open={deleting} contact={c} onCancel={() => setDeleting(false)} onDeleted={onDeleted} />
      {w.dialogs}
    </div>
  )
}

/* ── Acciones ── */
function Actions({ canDelete, canClose, canMark, onEdit, onCloseFollowUp, onWrongNumber, onDelete }: {
  canDelete: boolean; canClose: boolean; canMark: boolean
  onEdit: () => void; onCloseFollowUp: () => void; onWrongNumber: () => void; onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const item = (icon: ReactNode, label: string, run: () => void, className = '') => (
    <button type="button" role="menuitem" className={cx(menu.item, className)} onClick={() => { setOpen(false); run() }}>{icon}{label}</button>
  )
  return (
    <PopMenu open={open} onClose={() => setOpen(false)} label="Acciones" right width={224} button={
      <button type="button" className={s.actions} aria-haspopup="menu" aria-expanded={open} aria-label="Acciones" onClick={() => setOpen(o => !o)}>
        <span>Acciones</span><ChevronDown size={15} aria-hidden="true" /><EllipsisVertical size={20} aria-hidden="true" />
      </button>
    }>
      {item(<SquarePen size={16} />, 'Editar datos', onEdit)}
      {canClose && item(<CalendarClock size={16} />, 'Cerrar seguimiento', onCloseFollowUp, s.phoneOnly)}
      {canMark && item(<PhoneOff size={16} />, 'Número incorrecto', onWrongNumber)}
      {canDelete && <><div className={menu.sep} />{item(<Trash2 size={16} />, 'Eliminar contacto', onDelete)}</>}
    </PopMenu>
  )
}

/** Correo: desde Matices si la tienda tiene la sección; si no, con la app de correo de cada quien. */
function MailAction({ contact: c, store, onOpen }: { contact: ClientDetail; store?: string; onOpen: () => void }) {
  const { enabled } = useMailAccount()
  const body = <><span><Mail aria-hidden="true" /></span>Correo</>
  if (enabled) return <EmailButton email={c.email} store={store} client={bizName(c)} className="" onOpen={onOpen}>{body}</EmailButton>
  return c.email ? <a href={`mailto:${c.email}`} onClick={onOpen}>{body}</a> : null
}

/* ── Siguiente paso ── */
const WEEKDAY = new Intl.DateTimeFormat('es-MX', { weekday: 'long' })
/** «Hoy, lunes 21 dic», «Mañana, martes 22 dic», «jueves 24 dic» o «Vencido, sábado 19 dic». */
function followWhen(day: string, today: string): { tone: 'late' | 'today' | 'later'; label: string } {
  const gap = gapDays(day, today)
  const date = `${WEEKDAY.format(new Date(`${day}T12:00:00`))} ${fmtDayShort(day, today)}`
  if (gap < 0) return { tone: 'late', label: `Vencido, ${date}` }
  if (gap === 0) return { tone: 'today', label: `Hoy, ${date}` }
  return { tone: 'later', label: gap === 1 ? `Mañana, ${date}` : date[0].toUpperCase() + date.slice(1) }
}

function FollowUp({ w, readonly, onFixed }: { w: ClientWork; readonly: boolean; onFixed: (c: CommercialContact) => void }) {
  const c = w.contact!
  const alert = w.error && <p className={s.alert} role="alert">{w.error}</p>
  if (c.commercial_status === 'depurar') {
    return readonly ? null : <section className={cx(s.card, s.inResumen, s.fix)} aria-label="Corregir teléfono"><FixPhone contact={c} onFixed={onFixed} />{alert}</section>
  }
  const when = c.next_action_at ? followWhen(c.next_action_at, w.today) : null
  // A quien nadie ha trabajado todavía no se le pide fecha: primero se registra algo
  if (!when && !(w.canClose && c.last_activity_at)) return alert ? <section className={cx(s.card, s.inResumen, s.fix)}>{alert}</section> : null
  return (
    <section className={cx(s.card, s.inResumen, s.follow)} aria-label="Siguiente paso">
      <CalendarClock size={20} aria-hidden="true" />
      <div>
        <b>{when ? c.next_action || 'Dar seguimiento' : 'Sin próximo seguimiento'}</b>
        {when ? <span className={s[when.tone]}>{when.label}</span> : w.openQuote && <span>Su cotización sigue abierta</span>}
      </div>
      {w.canClose && (
        <span className={s.followActs}>
          <button type="button" className="btn btn-ghost" onClick={w.changeDate}>{when ? <>Cambiar<i> fecha</i></> : 'Poner fecha'}</button>
          {when ? <button type="button" className={cx('btn btn-ghost', s.deskOnly)} disabled={w.closing} onClick={w.closeFollowUp}>{w.closing ? 'Cerrando…' : 'Cerrar seguimiento'}</button>
            : w.openQuote && <button type="button" className={cx('btn btn-ghost', s.deskOnly)} onClick={w.askHow}>¿Cómo terminó?</button>}
        </span>
      )}
      {alert}
    </section>
  )
}

/* ── Su cotización sin resultado ── */
function Opportunity({ w, readonly }: { w: ClientWork; readonly: boolean }) {
  const quote = w.quote!
  const from = w.history?.find(a => a.created_at === quote.quotedAt)
  return (
    <section className={cx(s.card, s.side, s.inResumen, s.opp)} aria-label="Oportunidad">
      <div className={s.sideHead}><h3>Oportunidad</h3><Link href="/comercial?tab=oportunidades" className={s.add}>Ver todas</Link></div>
      <div className={s.oppBox}>
        <div className={s.oppTop}><StatusChip value="cotizacion" />{quote.quotedAt && <small>{fmtAgo(quote.quotedAt).split(' · ')[0]}</small>}</div>
        <strong>{quote.amount ? money(quote.amount) : 'Sin monto'}</strong>
        {from?.note && quoteAmountOf(from) && <p>{from.note}</p>}
        {!readonly && (
          <div className={s.oppActs}>
            <button type="button" className={s.won} onClick={() => w.openForm('venta', quote.amount)}><Check size={15} aria-hidden="true" />Ganada</button>
            <button type="button" className={s.lostBtn} onClick={() => w.openForm('no_interesado')}><X size={15} aria-hidden="true" />Perdida</button>
          </div>
        )}
      </div>
    </section>
  )
}

function DeleteContact({ open, contact: c, onCancel, onDeleted }: { open: boolean; contact: ClientDetail; onCancel: () => void; onDeleted: (id: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => {
    setBusy(true); setError('')
    try {
      const r = await apiFetch(`/api/data/contacts/${c.id}`, { method: 'DELETE' })
      if (r.ok) { onDeleted(c.id); return }
      const d = await r.json().catch(() => ({}))
      setError(d.error || 'No se pudo eliminar. Intenta de nuevo.')
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    }
    setBusy(false)
  }
  return (
    <ConfirmDialog open={open} busy={busy} error={error} title={`¿Eliminar a ${bizName(c)}?`} confirmLabel="Eliminar" busyLabel="Eliminando…"
      onConfirm={remove} onCancel={() => { if (!busy) { setError(''); onCancel() } }}>
      {DELETE_NOTE}
    </ConfirmDialog>
  )
}

/* ── Mientras llega (abierta por su dirección: buscador, Agenda, Oportunidades…) ── */
export function ContactPageSkeleton({ back }: { back: ReactNode }) {
  return (
    <div className="on-frame">
      <div className={s.frame}>
        <Loading label="Cargando la ficha del cliente…" className={s.ficha}>
          <div className={s.left}>
            <section className={cx(s.card, s.head)}>
              <div className={s.topRow}>{back}</div>
              <div className={s.who}>
                <SkCircle size={52} />
                <div style={{ flex: 1 }}><h2><SkText w="80%" /></h2><p><SkText w="55%" /></p><div className={s.chips}><Sk w={76} h={21} r={4} /><Sk w={48} h={21} r={4} /></div></div>
              </div>
              <div className={s.acts}>{['Llamar', 'WhatsApp', 'Correo', 'Cotizar', 'Recordar'].map(k => <div key={k}><SkCircle size={40} />{k}</div>)}</div>
            </section>
            <div className={cx('status-tabs', s.phoneTabs)}>
              {['Resumen', 'Actividades', 'Datos', 'Cotizaciones'].map((k, i) => <span key={k} className={cx('status-tab', !i && 'active')}>{k}</span>)}
            </div>
            <DataSkeleton className={cx(s.card, s.inDatos)} />
          </div>
          <div className={s.center}>
            <div className={s.seg}><span>Resumen</span><span>Actividades</span></div>
            <section className={cx(s.card, s.follow)}><Sk w={20} h={20} r={4} /><div><b><SkText w={170} /></b><span><SkText w={120} /></span></div></section>
            <section className={cx(s.card, s.latest)}><TimelineSkeleton /></section>
            <section className={cx(s.card, s.register, s.deskOnly)}>
              <div className={s.registerHead}><h3>Registrar actividad</h3></div>
              <Sk h={48} r={8} />
              <div className={s.skResults}>{skRows(6, i => <Sk key={i} h={48} r={8} />)}</div>
              <Sk h={64} r={8} />
            </section>
          </div>
          <div className={s.right}>
            {([['Cotizaciones', s.inCotizaciones], ['Recordatorios', s.reminders]]).map(([k, at]) => (
              <section key={k} className={cx(s.card, s.side, at)}><div className={s.sideHead}><h3>{k}</h3></div><div className={s.sideBody}><Sk h={62} r={8} /></div></section>
            ))}
          </div>
        </Loading>
      </div>
    </div>
  )
}
