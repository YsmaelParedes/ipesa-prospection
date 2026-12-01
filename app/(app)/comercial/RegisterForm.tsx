'use client'

import { useRef, useState } from 'react'
import { apiFetch } from '@/lib/apiClient'
import { QUOTE_FILE_ACCEPT, quoteFileProblem } from '@/lib/quoteFiles'
import { uploadQuoteFile } from '@/lib/quoteUpload'
import {
  RESULT_RULES, addDays, outcomeText, resultChoicesFor, statusAfter, suggestNext,
  type CommercialContact, type ResultChoice,
} from '@/lib/commercial'
import { fmtDay } from './ui'
import s from './comercial.module.css'
import {
  Phone, MessageCircle, MapPin, Mail, PhoneMissed, Smile, FileText, CircleDollarSign, Hand, TriangleAlert, Send, MailX, Paperclip, X, ArrowRight,
  type LucideIcon,
} from 'lucide-react'

export type Kind = 'llamada' | 'whatsapp' | 'visita' | 'correo'

const KINDS: [Kind, LucideIcon, string][] = [['llamada', Phone, 'Llamada'], ['whatsapp', MessageCircle, 'WhatsApp'], ['visita', MapPin, 'Visita'], ['correo', Mail, 'Correo']]
/** hint: lo que pasa al guardar, en corto (debajo de cada resultado). */
const RESULT_LOOK: Record<ResultChoice, { icon: LucideIcon; bg: string; ink: string; hint: string }> = {
  no_contesta:       { icon: PhoneMissed,      bg: 'var(--paper-2)',      ink: 'var(--muted)',       hint: 'Vuelve mañana' },
  contactado:        { icon: Smile,            bg: 'var(--c-teal-soft)',  ink: 'var(--c-teal-ink)',  hint: 'Pasa a Contactado' },
  cotizacion:        { icon: FileText,         bg: 'var(--warning-soft)', ink: 'var(--warning)',     hint: 'Va a Oportunidades' },
  venta:             { icon: CircleDollarSign, bg: 'var(--success-soft)', ink: 'var(--success)',     hint: 'Pasa a Cliente' },
  no_interesado:     { icon: Hand,             bg: 'var(--paper-2)',      ink: 'var(--muted)',       hint: 'Vuelve en 90 días' },
  numero_equivocado: { icon: TriangleAlert,    bg: 'var(--danger-soft)',  ink: 'var(--danger)',      hint: 'Sale para corregirlo' },
  enviado:           { icon: Send,             bg: '#E0F4F8',             ink: '#00708A',            hint: 'Ves si respondió en 3 días' },
  respondio:         { icon: MessageCircle,    bg: 'var(--c-teal-soft)',  ink: 'var(--c-teal-ink)',  hint: 'Pasa a Contactado' },
  correo_incorrecto: { icon: MailX,            bg: 'var(--danger-soft)',  ink: 'var(--danger)',      hint: 'Corrige el correo' },
}

function ResultIcon({ result }: { result: ResultChoice }) {
  const { icon: Icon, bg, ink } = RESULT_LOOK[result]
  return <span className={s.chipIco} style={{ background: bg, color: ink }} aria-hidden="true"><Icon size={14} /></span>
}

/** Fecha sugerida y atajos: "En 2 días · sáb 25", "Mañana", "En 1 semana". */
function dateChoices(result: ResultChoice, today: string): { value: string; label: string }[] {
  const suggested = suggestNext(result, today).nextAt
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
 */
export function RegisterForm({ contact, today, kind, onKind, initialResult, initialAmount, nextName, onSaved }: {
  contact: CommercialContact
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
  const choicesForKind = resultChoicesFor(kind)
  // Si el tipo cambia (aquí o desde los botones de la ficha) y el resultado no existe para él, se vuelve a elegir
  const result = picked && choicesForKind.includes(picked) ? picked : null
  const [amount, setAmount] = useState(initialAmount && initialAmount > 0 ? String(initialAmount) : '')
  const [note, setNote] = useState('')
  const [nextAt, setNextAt] = useState(initialResult ? suggestNext(initialResult, today).nextAt ?? '' : '')
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // «Cotización enviada» puede llevar el PDF o la foto: queda como cotización subida
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const rule = result ? RESULT_RULES[result] : null
  const asksAmount = result === 'cotizacion' || result === 'venta'
  const choices = result ? dateChoices(result, today) : []
  // Un correo incorrecto no cambia el seguimiento (el teléfono puede servir).
  // Si no tenía fecha, se pide una: si no, el cliente se quedaría sin seguimiento
  const keepsNext = result === 'correo_incorrecto' && !!contact.next_action_at
  const needsDate = !!result && result !== 'numero_equivocado' && !keepsNext
  // Con una cotización abierta, «Contactado» no la baja: sigue en Oportunidades
  const status = result ? statusAfter(result, contact.commercial_status) : null
  const keepsQuote = !!rule && rule.status !== status && contact.commercial_status === 'cotizacion'

  function chooseKind(k: Kind) {
    onKind(k)
    if (picked && !resultChoicesFor(k).includes(picked)) { setPicked(null); setNextAt(''); setAmount('') }
  }

  function pick(r: ResultChoice) {
    setPicked(r)
    setNextAt(suggestNext(r, today).nextAt ?? '')
    setPicking(false)
    setError('')
    if (r !== 'cotizacion' && r !== 'venta') setAmount('')
    if (r !== 'cotizacion') setFile(null)
  }

  async function save() {
    if (!result) { setError('Elige cómo te fue'); return }
    const value = amount.trim() ? Number(amount.replace(/[,$\s]/g, '')) : null
    if (value !== null && (!Number.isFinite(value) || value < 0)) { setError('El monto no es válido'); return }
    if (asksAmount && !value) { setError(result === 'venta' ? 'Escribe el monto de la venta' : 'Escribe el monto de la cotización'); return }
    if (needsDate && !nextAt) { setError('Elige cuándo volver a contactar'); return }
    setSaving(true); setError('')
    try {
      const attach = result === 'cotizacion' ? file : null
      // El archivo va directo al almacenamiento; la actividad solo lleva su ruta
      const quoteFile = attach ? { path: await uploadQuoteFile(attach), name: attach.name } : null
      const r = await apiFetch('/api/data/commercial/activities', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(quoteFile ? { quote_file: quoteFile } : {}),
          contact_id: contact.id, kind, result,
          note: note.trim() || null,
          quote_amount: result === 'cotizacion' ? value : null,
          sale_amount: result === 'venta' ? value : null,
          next_action: needsDate ? rule?.action ?? 'Dar seguimiento' : keepsNext ? contact.next_action : null,
          next_action_at: needsDate ? nextAt : keepsNext ? contact.next_action_at : null,
          status,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo guardar'); return }
      setPicked(null); setAmount(''); setNote(''); setNextAt(''); setFile(null)
      onSaved(d.contact ?? contact, d.quoteError ? 'guardado, pero el archivo no se adjuntó' : quoteFile ? 'cotización guardada con su archivo' : undefined)
    } catch (e) {
      const msg = (e as Error).message
      setError(!msg || msg === 'Failed to fetch' ? 'Sin conexión. Intenta de nuevo.' : msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div data-tour="form">
      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>1</span>Tipo de actividad</div>
        <div className={s.typeSeg} role="group" aria-label="Tipo de actividad">
          {KINDS.map(([k, KindIcon, label]) => (
            <button key={k} type="button" className={s.press} aria-pressed={kind === k} onClick={() => chooseKind(k)}>
              <KindIcon size={16} aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>

      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>2</span>Resultado</div>
        <div className={s.results} role="group" aria-label="Resultado" data-tour="results">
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
        {asksAmount && (
          <div className={s.field}>
            <label htmlFor={`amount-${contact.id}`}>{result === 'venta' ? 'Monto de la venta' : 'Monto de la cotización'}</label>
            <div className={s.money}>
              <span aria-hidden="true">$</span>
              <input id={`amount-${contact.id}`} inputMode="decimal" className={s.num} value={amount} placeholder="0"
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
      </div>

      <div className={s.step}>
        <div className={s.stepHead}><span className={s.stepN}>3</span>Nota y siguiente paso</div>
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
              <button type="button" className={s.press} aria-pressed={picking} onClick={() => setPicking(true)}>Elegir fecha</button>
            </div>
            {picking && (
              <input type="date" min={today} value={nextAt} onChange={e => setNextAt(e.target.value)} aria-label="Fecha para volver a contactar" />
            )}
          </div>
        )}
      </div>

      {error && <p className={s.error} role="alert">{error}</p>}
      <button type="button" className={`${s.save} ${s.press}`} onClick={save} disabled={saving}>
        {saving ? 'Guardando…' : nextName ? <>Guardar y seguir con {nextName}<ArrowRight size={16} aria-hidden="true" /></> : 'Guardar'}
      </button>
      <div className={s.saveSub} aria-live="polite">
        {!result ? 'Elige el resultado para ver qué pasa con este cliente'
          : result === 'correo_incorrecto' && !keepsNext ? 'Corrige el correo en Contactos. Elige cuándo llamarle para que no se quede sin seguimiento'
          : keepsQuote ? 'Su cotización sigue abierta: se queda en Cotización · 75 % y en tus Oportunidades'
          : outcomeText(result)}
      </div>
    </div>
  )
}
