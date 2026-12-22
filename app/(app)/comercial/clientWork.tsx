'use client'

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { PencilLine, Trash2 } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useSession } from '@/lib/profile'
import { useQueryEffect } from '@/lib/useCachedQuery'
import { notifyDataChanged } from '@/lib/crmEvents'
import type { CommercialEvent } from '@/lib/commercialChanges'
import { mayEditFollowup } from '@/lib/followup'
import { openQuoteOf } from '@/lib/openQuote'
import { KIND_LABELS, resultLabel, todayISO, type ActivityKind, type CommercialContact, type ResultChoice } from '@/lib/commercial'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FollowupDateDialog } from '@/components/FollowupDateDialog'
import { QuoteStartDialog } from '@/components/QuoteStartDialog'
import { useClientQuotes } from '@/components/ClientQuotes'
import { RegisterForm, type Kind } from './RegisterForm'
import { bizName, fmtDay, localDay, money, type ListContact } from './ui'
import s from './comercial.module.css'

export type Activity = {
  id: string; kind: ActivityKind; result: string | null; note: string | null
  quote_amount: number | null; sale_amount: number | null
  next_action_at: string | null; created_at: string; user_name: string | null
}
/** El cliente como lo manda GET /api/data/commercial/contacts/[id]. */
export type ClientDetail = ListContact & { wa_opt_out?: boolean | null }
type Detail = { contact: ClientDetail; today: string }

/** «Llamada · Contactado». */
export const activityLabel = (a: Pick<Activity, 'kind' | 'result'>) => `${KIND_LABELS[a.kind] ?? a.kind}${a.result ? ` · ${resultLabel(a.result)}` : ''}`

/**
 * El trabajo con un cliente: sus datos, su historial, registrar una actividad,
 * cambiar o cerrar su seguimiento y corregir lo registrado. Lo usan la ficha
 * del cliente (Contactos) y la de la lista de Hoy (ContactPanel): cada una solo
 * acomoda las piezas.
 */
export function useClientWork({ contactId, initial, readonly, kind, result, amount, nextName, onNext, onSaved, onRegistered, onShowForm }: {
  contactId: string
  /** Lo que ya se sabía de él (el renglón de la lista), mientras llega lo demás. */
  initial?: ClientDetail
  readonly: boolean
  /** Con qué se abre el registro. */
  kind?: Kind
  result?: ResultChoice
  amount?: number
  /** Al registrar se pasa a este cliente (el siguiente de la lista de Hoy). */
  nextName?: string
  onNext?: () => void
  /** Cambió el cliente; what dice qué pasó si no fue registrar una actividad (para el aviso). */
  onSaved: (c: CommercialContact, what?: string) => void
  /** Se registró una actividad (no otros cambios, como la fecha). */
  onRegistered?: (c: CommercialContact) => void
  /** Se eligió cómo terminó la cotización: hay que mostrar el registro. */
  onShowForm?: () => void
}) {
  const session = useSession()
  const isAdmin = !!session?.isAdmin
  const uid = session?.user.id
  const [detail, setDetail] = useState<Detail | null>(null)
  const [history, setHistory] = useState<Activity[] | null>(null)
  const [events, setEvents] = useState<CommercialEvent[]>([])
  const [error, setError] = useState('')
  // Tipo del registro. Los botones para contactar (Llamar, WhatsApp, Correo) lo dejan elegido, sin registrar nada
  const [formKind, setFormKind] = useState<Kind>(kind ?? 'llamada')
  // Con qué resultado y monto se abre (n: cada vez que se elige empieza de nuevo)
  const [form, setForm] = useState<{ n: number; result?: ResultChoice; amount?: number }>({ n: 0, result, amount })
  const [closing, setClosing] = useState(false)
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

  const contact = detail?.contact ?? initial ?? null
  const today = detail?.today ?? todayISO(session?.store?.timezone)
  const quotes = useClientQuotes(contactId)

  const load = useCallback(async (): Promise<Detail | null> => {
    try {
      const [d, h] = await Promise.all([
        apiFetch(`/api/data/commercial/contacts/${contactId}`).then(r => r.ok ? r.json() : Promise.reject(r)),
        apiFetch(`/api/data/commercial/activities?contact_id=${contactId}`).then(r => r.ok ? r.json() : { activities: [] }),
      ])
      setDetail(d); setHistory(h.activities ?? []); setEvents(h.events ?? []); setError('')
      return d
    } catch {
      setError('No se pudo abrir este contacto')
      return null
    }
  }, [contactId])
  useQueryEffect(() => { setDetail(null); setHistory(null); setError(''); load() }, [load])

  /** Refleja ya un cambio en la ficha (sin esperar a recargarla). */
  const patch = useCallback((changes: Partial<ClientDetail>) => {
    setDetail(prev => prev ? { ...prev, contact: { ...prev.contact, ...changes } } : prev)
  }, [])

  // Cotización sin resultado: la misma regla que Oportunidades y Desempeño (lib/openQuote)
  const quote = contact ? openQuoteOf(contact.commercial_status, history ?? []) : null
  const openQuote = !!quote?.open
  const mine = !!uid && contact?.owner_id === uid
  // Cerrar el seguimiento o cambiarle la fecha: la misma regla que revisa el servidor
  const canClose = !readonly && mayEditFollowup({ uid, isAdmin }, contact?.owner_id ?? null)
  const latestId = history?.[0]?.id
  // «Cotización enviada» del historial lleva a su cotización
  const quoteOf = useMemo(() => new Map((quotes ?? []).filter(q => q.activity_id).map(q => [q.activity_id as string, q.id])), [quotes])

  const pickKind = (k: Kind) => { if (!readonly) setFormKind(k) }
  const openForm = (as?: ResultChoice, value?: number | null) => {
    setForm(f => ({ n: f.n + 1, result: as, amount: value ?? undefined }))
    onShowForm?.()
  }

  const askHow = () => { setCloseChoice('venta'); setCloseAsk(true) }
  async function closeFollowUp() {
    // Una cotización abierta no se cierra sin decir cómo terminó (si no, sigue «Abierta» en Oportunidades y en Desempeño)
    if (openQuote) { askHow(); return }
    setClosing(true); setError('')
    try {
      const r = await apiFetch('/api/data/commercial/close-followup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contact_id: contactId }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.contact) { setError(d.error || 'No se pudo cerrar el seguimiento'); return }
      // La ficha de computadora se queda abierta: se refleja ya el cierre y luego se recarga
      patch(d.contact)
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
    openForm(closeChoice === 'venta' ? 'venta' : 'no_interesado', closeChoice === 'venta' ? quote?.amount : undefined)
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

  const registerForm: ReactNode = contact && !readonly && (
    <RegisterForm key={`${contact.id}-${form.n}`} contact={contact} today={today} kind={formKind} onKind={setFormKind}
      history={history?.map(a => ({ ...a, sent: quoteOf.has(a.id) }))}
      initialResult={form.result} initialAmount={form.amount} nextName={onNext ? nextName : undefined}
      onSaved={(c, what) => {
        onSaved(c, what); onRegistered?.(c)
        if (onNext) { onNext(); return }
        // Se queda en este cliente: el registro empieza en blanco
        setForm(f => ({ n: f.n + 1 }))
        load()
      }} />
  )

  const dialogs: ReactNode = contact && !readonly && (
    <>
      {quoteOpen && (
        <QuoteStartDialog client={{ id: contact.id, name: bizName(contact) }} onClose={() => setQuoteOpen(false)}
          onUploaded={async () => { const d = await load(); if (d?.contact) onSaved(d.contact, 'cotización subida') }} />
      )}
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
        <p>{bizName(contact)} tiene una cotización{quote?.amount ? ` de ${money(quote.amount)}` : ''} sin resultado. Para cerrarla, di cómo terminó.</p>
      </ConfirmDialog>
      <ConfirmDialog open={!!fixing} tone="warn" icon={PencilLine} title="Corregir el monto"
        confirmLabel="Corregir" busyLabel="Guardando…" busy={busy} error={dlgError} focusField
        onConfirm={fixAmount} onCancel={() => { if (!busy) setFixing(null) }}
        field={<>
          <label htmlFor="fix-amount">Monto correcto</label>
          <input id="fix-amount" inputMode="decimal" value={fixValue} onChange={e => setFixValue(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') fixAmount() }} />
        </>}>
        {fixing && <p>{activityLabel(fixing)} del {fmtDay(localDay(fixing.created_at))}: {money(fixing.sale_amount ?? fixing.quote_amount)}. Queda anotado en el historial.</p>}
      </ConfirmDialog>
      <ConfirmDialog open={!!removing} tone="danger" icon={Trash2} title="¿Borrar esta actividad?"
        confirmLabel="Borrar" busyLabel="Borrando…" busy={busy} error={dlgError}
        onConfirm={removeActivity} onCancel={() => { if (!busy) setRemoving(null) }}>
        {removing && <p>«{activityLabel(removing)}» del {fmtDay(localDay(removing.created_at))}. {bizName(contact)} vuelve a como estaba antes de registrarla. Queda anotado en el historial.</p>}
      </ConfirmDialog>
    </>
  )

  return {
    contact, today, isAdmin, error, load, patch,
    history, events, latestId, quotes, quoteOf,
    /** La cotización sin resultado (y su monto) según el historial. */
    quote, openQuote,
    mine, canClose,
    /** Al registrar, quien registra se queda con el cliente: se avisa si hoy lo lleva alguien más. */
    ownerNotice: contact?.owner_id && !mine && contact.owner_name
      ? `Lo trabaja ${contact.owner_name}. Si registras una actividad, pasa a ser tuyo.` : null,
    pickKind, openForm, registerForm,
    closing, closeFollowUp, askHow,
    changeDate: () => setDateOpen(true),
    startQuote: () => setQuoteOpen(true),
    /** El administrador corrige: el monto de una actividad o borra la última. */
    fix: (a: Activity) => { setFixing(a); setFixValue(String(a.sale_amount ?? a.quote_amount)); setDlgError('') },
    remove: (a: Activity) => { setRemoving(a); setDlgError('') },
    dialogs,
  }
}
export type ClientWork = ReturnType<typeof useClientWork>
