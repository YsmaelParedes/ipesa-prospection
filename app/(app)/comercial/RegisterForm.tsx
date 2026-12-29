'use client'

import { useRef, useState } from 'react'
import { apiFetch } from '@/lib/apiClient'
import { QUOTE_FILE_ACCEPT, quoteFileProblem } from '@/lib/quoteFiles'
import { uploadQuoteFile } from '@/lib/quoteUpload'
import { RESULT_RULES, addDays, resultChoicesFor, type CommercialContact, type ResultChoice } from '@/lib/commercial'
import { contactOnlyResult, followupStep, previewStep } from '@/lib/followup'
import { repeatedQuote } from '@/lib/openQuote'
import { fmtDayShort } from '@/lib/agenda'
import { folioLabel } from '@/lib/quotes'
import { rejectLabel, unansweredQuotes, type ClientQuote } from '@/components/ClientQuotes'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { bizName, fmtDay, localDay, money } from './ui'
import s from './comercial.module.css'
import {
  Phone, MessageCircle, MapPin, Mail, PhoneMissed, Smile, FileText, CircleDollarSign, Hand, TriangleAlert, Send, MailX, Paperclip, X, ArrowRight, FileX,
  type LucideIcon,
} from 'lucide-react'

export type Kind = 'llamada' | 'whatsapp' | 'visita' | 'correo'

/** Una actividad del historial del cliente, para ver si la cotización ya está registrada. */
export type RecordedActivity = {
  quote_amount: number | null; note: string | null; created_at: string
  /** Se registró al enviar una cotización. */
  sent?: boolean
}

const KINDS: [Kind, LucideIcon, string][] = [['llamada', Phone, 'Llamada'], ['whatsapp', MessageCircle, 'WhatsApp'], ['visita', MapPin, 'Visita'], ['correo', Mail, 'Correo']]
const KIND_THE: Record<Kind, string> = { llamada: 'la llamada', whatsapp: 'el WhatsApp', visita: 'la visita', correo: 'el correo' }
/** hint: lo que pasa al guardar, en corto (debajo de cada resultado). */
const RESULT_LOOK: Record<ResultChoice, { icon: LucideIcon; bg: string; ink: string; hint: string }> = {
  no_contesta:       { icon: PhoneMissed,      bg: 'var(--paper-2)',      ink: 'var(--muted)',       hint: 'Vuelve mañana' },
  contactado:        { icon: Smile,            bg: 'var(--c-teal-soft)',  ink: 'var(--c-teal-ink)',  hint: 'Pasa a Contactado' },
  cotizacion:        { icon: FileText,         bg: 'var(--warning-soft)', ink: 'var(--warning)',     hint: 'Va a Oportunidades' },
  venta:             { icon: CircleDollarSign, bg: 'var(--success-soft)', ink: 'var(--success)',     hint: 'Pasa a Cliente' },
  cotizacion_perdida: { icon: FileX,           bg: 'var(--paper-2)',      ink: 'var(--muted)',       hint: 'Sigue contigo' },
  no_interesado:     { icon: Hand,             bg: 'var(--paper-2)',      ink: 'var(--muted)',       hint: 'Sale de tu lista' },
  numero_equivocado: { icon: TriangleAlert,    bg: 'var(--danger-soft)',  ink: 'var(--danger)',      hint: 'Sale para corregirlo' },
  enviado:           { icon: Send,             bg: 'var(--c-cyan-soft)',  ink: 'var(--c-cyan-ink)',   hint: 'Ves si respondió en 3 días' },
  respondio:         { icon: MessageCircle,    bg: 'var(--c-teal-soft)',  ink: 'var(--c-teal-ink)',  hint: 'Pasa a Contactado' },
  correo_incorrecto: { icon: MailX,            bg: 'var(--danger-soft)',  ink: 'var(--danger)',      hint: 'Corrige el correo' },
}

/** Los que cierran lo cotizado: vender, o perder la cotización o al cliente. */
const CLOSES_QUOTES: ReadonlySet<ResultChoice> = new Set(['venta', 'cotizacion_perdida', 'no_interesado'])
/** Cotizaciones que se ofrecen al vender (las más recientes). */
const QUOTES_SHOWN = 5

function ResultIcon({ result }: { result: ResultChoice }) {
  const { icon: Icon, bg, ink } = RESULT_LOOK[result]
  return <span className={s.chipIco} style={{ background: bg, color: ink }} aria-hidden="true"><Icon size={14} /></span>
}

/** Fecha sugerida y atajos: "En 2 días · sáb 25", "Mañana", "En 1 semana". */
function dateChoices(suggested: string | null, result: ResultChoice, today: string): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = []
  const add = (value: string, label: string) => { if (!out.some(o => o.value === value)) out.push({ value, label }) }
  if (suggested) {
    const days = RESULT_RULES[result].days ?? 1
    add(suggested, days === 1 ? `Mañana · ${fmtDay(suggested)}` : `En ${days} días · ${fmtDay(suggested)}`)
  }
  if (result !== 'no_interesado') {
    add(addDays(today, 1), 'Mañana')
    add(addDays(today, 7), 'En 1 semana')
  }
  return out
}

/**
 * Registrar una actividad en 3 pasos: tipo → resultado (con monto si es
 * cotización o venta) → nota y fecha sugerida. Al guardar, el contacto pasa
 * al avance que corresponde y quien lo registra se queda con él.
 * El tipo solo se elige aquí: no llama ni abre nada (eso lo hacen los botones
 * de la ficha, que de paso lo dejan elegido).
 *
 * Si le cotizaron varias veces, al vender se elige con cuál se quedó; esa queda
 * aceptada y las demás, rechazadas.
 */
export function RegisterForm({ contact, history, quotes, openQuote = false, today, kind, onKind, initialResult, initialAmount, nextName, onSaved }: {
  contact: CommercialContact
  /** Sus actividades: si ya tiene esta cotización registrada, se avisa antes de contarla dos veces. */
  history?: readonly RecordedActivity[]
  /** Sus cotizaciones hechas en Matices o subidas. */
  quotes?: readonly ClientQuote[]
  /** Tiene una cotización sin resultado: se puede registrar que se perdió. */
  openQuote?: boolean
  today: string
  kind: Kind
  onKind: (k: Kind) => void
  initialResult?: ResultChoice
  /** Monto ya escrito (la venta de una cotización ganada trae su monto). */
  initialAmount?: number
  /** Al guardar se abre este cliente (el siguiente de la lista). */
  nextName?: string
  /** what: qué pasó, para el aviso (por omisión, «guardado»). */
  onSaved: (contact: CommercialContact, what?: string) => void
}) {
  const [picked, setPicked] = useState<ResultChoice | null>(initialResult ?? null)
  const choicesForKind = resultChoicesFor(kind).filter(r => r !== 'cotizacion_perdida' || openQuote || picked === r)
  // Si el tipo cambia (aquí o desde los botones de la ficha) y el resultado no existe para él, se vuelve a elegir
  const result = picked && choicesForKind.includes(picked) ? picked : null
  const [amount, setAmount] = useState(initialAmount && initialAmount > 0 ? String(initialAmount) : '')
  const [note, setNote] = useState('')
  const [nextAt, setNextAt] = useState(initialResult ? previewStep(contact, initialResult, today).suggestedAt ?? '' : '')
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // «Cotización enviada» puede llevar el PDF o la foto: queda como cotización subida
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  // La misma cotización (mismo monto, hace poco) ya está registrada: se pregunta antes de guardar
  const [repeat, setRepeat] = useState<{ found: RecordedActivity; value: number } | null>(null)
  const [repeatChoice, setRepeatChoice] = useState<'contacto' | 'otra'>('contacto')
  // Las que siguen sin respuesta. Con cuál se quedó: la que elija, ninguna (null) o, si no ha dicho, la del mismo monto
  const unanswered = unansweredQuotes(quotes)
  const [chosen, setChosen] = useState<string | null | undefined>()
  const [closeRest, setCloseRest] = useState<boolean | undefined>()
  const amountRef = useRef<HTMLInputElement>(null)
  const value = amount.trim() ? Number(amount.replace(/[,$\s]/g, '')) : null
  const wonQuote = result !== 'venta' ? null
    : unanswered.find(q => (chosen === undefined ? !!value && Math.round(q.total * 100) === Math.round(value * 100) : q.id === chosen)) ?? null
  // Las demás se cierran. Si vendió otro monto no se da por hecho: pudo ser la misma cotización con descuento
  const rest = result && CLOSES_QUOTES.has(result) ? unanswered.filter(q => q !== wonQuote) : []
  const closing = closeRest ?? (result !== 'venta' || !!wonQuote)
  const offered = unanswered.filter((q, i) => i < QUOTES_SHOWN || q === wonQuote)
  const asksAmount = result === 'cotizacion' || result === 'venta'
  // Qué le pasa al cliente con ese resultado: lo mismo que decide el servidor
  const preview = result ? previewStep(contact, result, today) : null
  const needsDate = !!preview?.needsDate
  const choices = result && preview ? dateChoices(preview.suggestedAt, result, today) : []

  function chooseKind(k: Kind) {
    onKind(k)
    if (picked && !resultChoicesFor(k).includes(picked)) { setPicked(null); setNextAt(''); setAmount('') }
  }

  function pick(r: ResultChoice) {
    setPicked(r)
    setNextAt(previewStep(contact, r, today).suggestedAt ?? '')
    setPicking(false)
    setError('')
    if (r !== 'cotizacion' && r !== 'venta') setAmount('')
    else if (r === 'venta' && !amount && initialAmount) setAmount(String(initialAmount))
    if (r !== 'cotizacion') setFile(null)
    setChosen(undefined); setCloseRest(undefined)
  }

  /** Con qué cotización se quedó (null: con otra cosa); su total pasa a ser el monto de la venta. */
  function pickQuote(q: ClientQuote | null) {
    setChosen(q?.id ?? null)
    setAmount(q ? String(q.total) : '')
    setError('')
    if (!q) amountRef.current?.focus()
  }

  async function save() {
    if (!result) { setError('Elige cómo te fue'); return }
    if (value !== null && (!Number.isFinite(value) || value < 0)) { setError('El monto no es válido'); return }
    if (asksAmount && !value) { setError(result === 'venta' ? (unanswered.length && chosen === undefined ? 'Elige con qué cotización se quedó o escribe el monto' : 'Escribe el monto de la venta') : 'Escribe el monto de la cotización'); return }
    if (needsDate && picking && !nextAt) { setError('Elige la fecha'); return }
    // Las mismas revisiones que hace el servidor, para avisar sin esperar
    const checked = followupStep(contact, { kind, result, note, nextAt: nextAt || null }, today)
    if (!checked.ok) { setError(checked.error); return }
    // Ya registrada (al enviarla desde Cotizaciones o a mano): en Reportes se contaría dos veces
    const found = result === 'cotizacion' && value ? repeatedQuote(history ?? [], value) : null
    if (found && value) { setRepeatChoice('contacto'); setRepeat({ found, value }); return }
    await submit(result, value)
  }

  /** Guarda con ese resultado; true si se guardó. */
  async function submit(as: ResultChoice, value: number | null): Promise<boolean> {
    setSaving(true); setError('')
    try {
      const attach = as === 'cotizacion' ? file : null
      // El archivo va directo al almacenamiento; la actividad solo lleva su ruta
      const quoteFile = attach ? { path: await uploadQuoteFile(attach), name: attach.name } : null
      const r = await apiFetch('/api/data/commercial/activities', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(quoteFile ? { quote_file: quoteFile } : {}),
          contact_id: contact.id, kind, result: as,
          note: note.trim() || null,
          quote_amount: as === 'cotizacion' ? value : null,
          sale_amount: as === 'venta' ? value : null,
          // El avance y la próxima acción los decide el servidor con el mismo paso
          next_action_at: previewStep(contact, as, today).needsDate ? nextAt || null : null,
          // Las cotizaciones que se cierran con este resultado
          ...(as === 'venta' && wonQuote ? { won_quote: wonQuote.id } : {}),
          ...(CLOSES_QUOTES.has(as) && closing && rest.length ? { lost_quotes: rest.map(q => q.id) } : {}),
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo guardar'); return false }
      setPicked(null); setAmount(''); setNote(''); setNextAt(''); setFile(null)
      onSaved(d.contact ?? contact, d.quoteError ? 'guardado, pero el archivo no se adjuntó' : quoteFile ? 'cotización guardada con su archivo' : undefined)
      return true
    } catch (e) {
      const msg = (e as Error).message
      setError(!msg || msg === 'Failed to fetch' ? 'Sin conexión. Intenta de nuevo.' : msg)
      return false
    } finally {
      setSaving(false)
    }
  }

  async function saveRepeat() {
    if (!repeat) return
    const ok = repeatChoice === 'contacto' ? await submit(contactOnlyResult(kind), null) : await submit('cotizacion', repeat.value)
    if (ok) setRepeat(null)
  }

  return (
    <div data-tour="form">
      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>1</span>¿Qué hiciste?</div>
        <div className={s.typeSeg} role="group" aria-label="Qué hiciste">
          {KINDS.map(([k, KindIcon, label]) => (
            <button key={k} type="button" className={s.press} aria-pressed={kind === k} onClick={() => chooseKind(k)}>
              <KindIcon size={16} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>2</span>¿Cómo te fue?</div>
        <div className={s.results} role="group" aria-label="Cómo te fue" data-tour="results">
          {choicesForKind.map(r => (
            <button key={r} type="button" className={`${s.chipPick} ${s.press}`} aria-pressed={result === r} onClick={() => pick(r)}>
              <ResultIcon result={r} />
              <span className={s.chipText}>
                {RESULT_RULES[r].label}
                <small>{RESULT_LOOK[r].hint}</small>
              </span>
            </button>
          ))}
        </div>
        {result === 'venta' && unanswered.length > 0 && (
          <div className={s.field}>
            <span className={s.fieldLabel} id={`won-${contact.id}`}>{unanswered.length === 1 ? '¿Se quedó con su cotización?' : '¿Con cuál se quedó?'}</span>
            <div className={s.wonPick} role="group" aria-labelledby={`won-${contact.id}`}>
              {offered.map(q => (
                <button key={q.id} type="button" className={`${s.chipPick} ${s.press}`} aria-pressed={q === wonQuote} onClick={() => pickQuote(q)}>
                  <span className={s.chipText}><span className={s.num}>{money(q.total)}</span><small>{q.folio ? folioLabel(q.folio) : 'Subida'} · {fmtDayShort(q.issued_on, today)}</small></span>
                </button>
              ))}
              <button type="button" className={`${s.chipPick} ${s.press}`} aria-pressed={!wonQuote && (chosen === null || !!value)} onClick={() => pickQuote(null)}>
                <span className={s.chipText}>Otro monto<small>Lo escribes abajo</small></span>
              </button>
            </div>
          </div>
        )}
        {asksAmount && (
          <div className={s.field}>
            <label htmlFor={`amount-${contact.id}`}>{result === 'venta' ? 'Monto de la venta' : 'Monto de la cotización'}</label>
            <div className={s.money}>
              <span aria-hidden="true">$</span>
              <input ref={amountRef} id={`amount-${contact.id}`} inputMode="decimal" className={s.num} value={amount} placeholder="0"
                onChange={e => setAmount(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') noteRef.current?.focus() }} />
            </div>
          </div>
        )}
        {result === 'cotizacion' && (
          <div className={s.attach}>
            <input ref={fileRef} type="file" accept={QUOTE_FILE_ACCEPT} hidden
              onChange={e => {
                const f = e.target.files?.[0]; e.target.value = ''
                if (!f) return
                const problem = quoteFileProblem(f)
                setError(problem ?? ''); setFile(problem ? null : f)
              }} />
            {file ? (
              <span className={s.attached}>
                <Paperclip size={14} aria-hidden="true" /><span>{file.name}</span>
                <button type="button" onClick={() => setFile(null)} aria-label="Quitar el archivo"><X size={14} /></button>
              </span>
            ) : (
              <button type="button" className="link-btn" onClick={() => fileRef.current?.click()}>
                <Paperclip size={14} aria-hidden="true" /> Adjuntar la cotización <span className="label-muted">(PDF o foto, opcional)</span>
              </button>
            )}
          </div>
        )}
        {rest.length > 0 && (
          <label className={s.closeRest}>
            <input type="checkbox" checked={closing} onChange={e => setCloseRest(e.target.checked)} />
            {rejectLabel(rest.length, !!wonQuote)}
          </label>
        )}
      </div>

      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>3</span>Nota y siguiente paso</div>
        {/* En la ficha de Contactos, la nota y la fecha van lado a lado */}
        <div className={s.noteRow}>
          <div className={s.field} style={{ marginTop: 0 }}>
            <textarea ref={noteRef} rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)}
              placeholder={kind === 'correo' ? '¿Qué le mandaste?' : '¿Qué quedó?'} aria-label="Nota" />
          </div>
          {needsDate && (
            <div className={s.field}>
              <label>Volver a contactar</label>
              <div className={s.suggest} role="group" aria-label="Cuándo volver a contactar">
                {choices.map(c => (
                  <button key={c.value} type="button" className={s.press} aria-pressed={!picking && nextAt === c.value}
                    onClick={() => { setNextAt(c.value); setPicking(false) }}>{c.label}</button>
                ))}
                {preview?.undated && (
                  <button type="button" className={s.press} aria-pressed={!picking && !nextAt} onClick={() => { setNextAt(''); setPicking(false) }}>Sin fecha</button>
                )}
                <button type="button" className={s.press} aria-pressed={picking} onClick={() => setPicking(true)}>Elegir fecha</button>
              </div>
              {picking && (
                <input type="date" min={today} value={nextAt} onChange={e => setNextAt(e.target.value)} aria-label="Fecha para volver a contactar" />
              )}
            </div>
          )}
        </div>
      </div>

      {error && <p className={s.error} role="alert">{error}</p>}
      {/* En la ficha de Contactos: lo que va a pasar a la izquierda y Guardar a la derecha */}
      <div className={s.saveRow}>
        <button type="button" className={`${s.save} ${s.press}`} onClick={save} disabled={saving}>
          {saving ? 'Guardando…' : nextName ? <>Guardar y seguir con {nextName}<ArrowRight size={16} aria-hidden="true" /></> : 'Guardar'}
        </button>
        <div className={s.saveSub} aria-live="polite">
          {preview ? (!nextAt && !picking && preview.undated) || preview.outcome : 'Elige el resultado para ver qué pasa con este cliente'}
        </div>
      </div>

      <ConfirmDialog open={!!repeat} tone="warn" title="Esta cotización ya está registrada"
        confirmLabel="Guardar" busyLabel="Guardando…" busy={saving} error={repeat ? error : undefined}
        onConfirm={saveRepeat} onCancel={() => { if (!saving) { setRepeat(null); setError('') } }}
        field={
          <div className={s.closePick} role="radiogroup" aria-label="Cómo registrarla">
            {([
              ['contacto', `Registrar solo ${KIND_THE[kind]}`,
                `Queda como ${RESULT_RULES[contactOnlyResult(kind)].label}, sin monto${file ? ' ni archivo' : ''}.${contact.commercial_status === 'cotizacion' ? ' La cotización sigue abierta.' : ''}`],
              ['otra', 'Registrarla otra vez', 'Es otra cotización con el mismo monto.'],
            ] as const).map(([k, label, sub]) => (
              <button key={k} type="button" role="radio" aria-checked={repeatChoice === k} disabled={saving} onClick={() => setRepeatChoice(k)}>
                <b>{label}</b><small>{sub}</small>
              </button>
            ))}
          </div>
        }>
        {repeat && (
          <p>
            {bizName(contact)} ya tiene una cotización de {money(repeat.found.quote_amount)} registrada
            el {fmtDay(localDay(repeat.found.created_at))}{repeat.found.sent ? ' al enviarla' : ''}
            {repeat.found.note?.trim() ? ` («${repeat.found.note.trim()}»)` : ''}. Si la registras otra vez, en Reportes se cuenta dos veces.
          </p>
        )}
      </ConfirmDialog>
    </div>
  )
}
