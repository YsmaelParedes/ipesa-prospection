'use client'

import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { PencilLine, Trash2 } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useSession } from '@/lib/profile'
import { QueryError } from '@/lib/queryCache'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { notifyDataChanged } from '@/lib/crmEvents'
import type { CommercialEvent } from '@/lib/commercialChanges'
import { mayEditFollowup } from '@/lib/followup'
import { openQuoteOf, type QuoteMark } from '@/lib/openQuote'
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
} & QuoteMark
/** El cliente como lo manda GET /api/data/commercial/contacts/[id]. */
export type ClientDetail = ListContact & { wa_opt_out?: boolean | null }
type Detail = { contact: ClientDetail; today: string }
const NO_EVENTS: CommercialEvent[] = []

/** «Llamada · Contactado». */
export const activityLabel = (a: Pick<Activity, 'kind' | 'result'>) => `${KIND_LABELS[a.kind] ?? a.kind}${a.result ? ` · ${resultLabel(a.result)}` : ''}`

/**
 * El trabajo con un cliente: sus datos, su historial, registrar una actividad,
 * cambiar o cerrar su seguimiento y corregir lo registrado. Lo usan la ficha
 * del cliente (Contactos) y la de la lista de Hoy (ContactPanel): cada una solo
 * acomoda las piezas y le pone key con el id (otro cliente empieza de cero).
 *
 * Mientras está abierta, sus datos se actualizan solos sin quitar nada de lo que
 * se está escribiendo. Guardar algo vuelve a pedirlos (lib/queryPolicy).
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
  const detailPath = `/api/data/commercial/contacts/${contactId}`
  const client = useCachedQuery<Detail>(detailPath, { keep: true })
  const work = useCachedQuery<{ activities?: Activity[]; events?: CommercialEvent[] }>(`/api/data/commercial/activities?contact_id=${contactId}`, { keep: true })
  const detail = client.data
  const history = useMemo(() => work.data ? work.data.activities ?? [] : null, [work.data])
  const events = work.data?.events ?? NO_EVENTS
  const [error, setError] = useState('')
  // Tipo del registro. Los botones para contactar (Llamar, WhatsApp, Correo) lo dejan elegido, sin registrar nada
  const [formKind, setFormKind] = useState<Kind>(kind ?? 'llamada')
  // Con qué resultado y monto se abre (n: cada vez que se elige empieza de nuevo)
  const [form, setForm] = useState<{ n: number; result?: ResultChoice; amount?: number }>({ n: 0, result, amount })
  const [closing, setClosing] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [closeAsk, setCloseAsk] = useState(false)
  const [closeChoice, setCloseChoice] = useState<'venta' | 'cotizacion_perdida' | 'no_interesado'>('venta')
  // Correcciones del administrador: monto de una actividad o borrar la última
  const [fixing, setFixing] = useState<Activity | null>(null)
  const [fixValue, setFixValue] = useState('')
  const [removing, setRemoving] = useState<Activity | null>(null)
  const [busy, setBusy] = useState(false)
  const [dlgError, setDlgError] = useState('')

  // El renglón puede salir de la lista antes de que lleguen los datos: se sigue con el que había al abrir
  const [first, setFirst] = useState(initial)
  const contact = detail?.contact ?? initial ?? first ?? null
  const today = detail?.today ?? todayISO(session?.store?.timezone)
  const quotes = useClientQuotes(contactId)

  // Sin sus datos no se puede trabajar; si ya se veían y solo falló actualizarlos, se quedan (lo avisa QueryBoundary)
  const failed = (!detail && client.error) || (!work.data && work.error) ? 'No se pudo abrir este contacto'
    : client.error instanceof QueryError && client.error.status === 404 ? 'Este contacto ya no está en tu tienda.' : ''

  /** Refleja ya un cambio en la ficha (sin esperar a que llegue del servidor). */
  const { edit } = client
  const patch = useCallback((changes: Partial<ClientDetail>) => {
    edit(d => ({ ...d, contact: { ...d.contact, ...changes } }))
    setFirst(c => c && { ...c, ...changes })
  }, [edit])
  const saved = (c: CommercialContact, what?: string) => { patch(c); setError(''); onSaved(c, what) }

  const status = contact?.commercial_status
  // Cotización sin resultado: la misma regla que Oportunidades y Desempeño (lib/openQuote)
  const quote = useMemo(() => (status ? openQuoteOf(status, history ?? []) : null), [status, history])
  const openQuote = !!quote?.open
  const mine = !!uid && contact?.owner_id === uid
  // Cerrar el seguimiento o cambiarle la fecha: la misma regla que revisa el servidor
  const canClose = !readonly && mayEditFollowup({ uid, isAdmin }, contact?.owner_id ?? null)
  const latestId = history?.[0]?.id
  // «Cotización enviada» del historial lleva a su cotización
  const quoteOf = useMemo(() => new Map((quotes ?? []).filter(q => q.activity_id).map(q => [q.activity_id as string, q.id])), [quotes])

  // El total de una hecha en Matices sale de sus renglones: su monto se corrige en ella
  const folioOf = useMemo(() => new Map((quotes ?? []).filter(q => q.activity_id && q.folio).map(q => [q.activity_id as string, q.folio as number])), [quotes])

  const pickKind = (k: Kind) => { if (!readonly) setFormKind(k) }
  const openForm = (as?: ResultChoice, value?: number | null) => {
    setForm(f => ({ n: f.n + 1, result: as, amount: value ?? undefined }))
    onShowForm?.()
  }

  const askHow = () => { setCloseChoice('venta'); setCloseAsk(true) }
  /** Solo quita la fecha. Si tiene una cotización abierta, la ficha ofrece decir cómo terminó (sin obligar). */
  async function closeFollowUp() {
    setClosing(true); setError('')
    try {
      const r = await apiFetch('/api/data/commercial/close-followup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contact_id: contactId }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok || !d.contact) { setError(d.error || 'No se pudo cerrar el seguimiento'); return }
      saved(d.contact, 'seguimiento cerrado')
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    } finally {
      setClosing(false)
    }
  }

  function chooseClose() {
    setCloseAsk(false)
    openForm(closeChoice, closeChoice === 'venta' ? quote?.amount : undefined)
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
      saved(d.contact, 'actividad borrada')
    } catch {
      setDlgError('Sin conexión. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const registerForm: ReactNode = contact && !readonly && (
    <RegisterForm key={`${contact.id}-${form.n}`} contact={contact} today={today} kind={formKind} onKind={setFormKind}
      history={history?.map(a => ({ ...a, sent: quoteOf.has(a.id) }))} quotes={quotes} openQuote={openQuote}
      initialResult={form.result} initialAmount={form.amount} nextName={onNext ? nextName : undefined}
      onSaved={(c, what) => {
        saved(c, what); onRegistered?.(c)
        if (onNext) { onNext(); return }
        // Se queda en este cliente: el registro empieza en blanco
        setForm(f => ({ n: f.n + 1 }))
      }} />
  )

  const dialogs: ReactNode = contact && !readonly && (
    <>
      {quoteOpen && (
        <QuoteStartDialog client={{ id: contact.id, name: bizName(contact) }} onClose={() => setQuoteOpen(false)}
          onUploaded={async () => {
            const d: Detail | null = await apiFetch(detailPath).then(r => r.json()).catch(() => null)
            if (d?.contact) saved(d.contact, 'cotización subida')
          }} />
      )}
      <FollowupDateDialog open={dateOpen} contact={{ id: contact.id, name: bizName(contact), next_action: contact.next_action, next_action_at: contact.next_action_at }}
        today={today} onClose={() => setDateOpen(false)} onSaved={c => saved(c, 'fecha cambiada')} />
      <ConfirmDialog open={closeAsk} tone="warn" title="¿Cómo terminó la cotización?" confirmLabel="Continuar"
        onConfirm={chooseClose} onCancel={() => setCloseAsk(false)}
        field={
          <div className={s.closePick} role="radiogroup" aria-label="Cómo terminó">
            {([['venta', 'Se vendió', 'Registras la venta'], ['cotizacion_perdida', 'No se vendió, pero sigue interesado', 'Se cierra la cotización y el cliente sigue contigo'], ['no_interesado', 'Ya no le interesa', 'Pasa a No interesado y sale de tu lista']] as const).map(([k, label, sub]) => (
              <button key={k} type="button" role="radio" aria-checked={closeChoice === k} onClick={() => setCloseChoice(k)}>
                <b>{label}</b><small>{sub}</small>
              </button>
            ))}
          </div>
        }>
        <p>{bizName(contact)} tiene una cotización{quote?.amount ? ` de ${money(quote.amount)}` : ''} sin resultado.</p>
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
        {removing && <p>«{activityLabel(removing)}» del {fmtDay(localDay(removing.created_at))}. {quoteOf.has(removing.id)
          ? `${bizName(contact)} vuelve a como estaba antes de registrarla; la cotización se queda en Cotizaciones.`
          : `${bizName(contact)} y sus cotizaciones vuelven a como estaban antes de registrarla.`} Queda anotado en el historial.</p>}
      </ConfirmDialog>
    </>
  )

  return {
    contact, today, isAdmin, error: error || failed, patch,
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
    /** Folio de la cotización en la que se corrige ese monto (undefined: se corrige aquí). */
    amountFolio: (a: Activity) => (a.sale_amount == null ? folioOf.get(a.id) : undefined),
    /** El administrador corrige: el monto de una actividad o borra la última. */
    fix: (a: Activity) => { setFixing(a); setFixValue(String(a.sale_amount ?? a.quote_amount)); setDlgError('') },
    remove: (a: Activity) => { setRemoving(a); setDlgError('') },
    dialogs,
  }
}
export type ClientWork = ReturnType<typeof useClientWork>
