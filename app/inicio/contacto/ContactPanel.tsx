'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronLeft, Copy, MailCheck, MessageCircle, Send } from 'lucide-react'
import { CONTACT_MAX, CONTACT_MIN_MESSAGE, CONTACT_TOPICS, type ContactTopicId } from '@/lib/contactTopics'
import { EMAILS, salesWhatsAppLabel, type EmailKind } from '@/lib/legal'
import { EVENTS, track, trackAttrs } from '@/lib/analytics'
import { Turnstile, type TurnstileHandle } from '@/components/Turnstile'
import c from './contacto.module.css'

/**
 * Formulario de contacto en 2 pasos (correo y tema; tu mensaje) y, al lado,
 * quién responde con los correos directos. El tema elegido marca a qué buzón
 * llega. Lo manda app/api/public/contact; nada se guarda en la base.
 */

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const INBOXES: { kind: EmailKind; label: string }[] = [
  { kind: 'hola', label: 'Ventas y dudas' },
  { kind: 'soporte', label: 'Soporte' },
  { kind: 'facturacion', label: 'Facturación' },
]

type Step = 1 | 2 | 'done'

export function ContactPanel({ whatsapp }: { whatsapp: string | null }) {
  const [step, setStep] = useState<Step>(1)
  const [email, setEmail] = useState('')
  const [topic, setTopic] = useState<ContactTopicId | null>(null)
  const [name, setName] = useState('')
  const [store, setStore] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState<EmailKind | null>(null)
  const turnstile = useRef<TurnstileHandle>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const inbox = CONTACT_TOPICS.find(t => t.id === topic)?.inbox ?? null

  const next = (e: React.FormEvent) => {
    e.preventDefault()
    if (!EMAIL_OK.test(email.trim())) return setError('Escribe un correo válido para poder responderte.')
    if (!topic) return setError('Elige de qué se trata.')
    setError('')
    setStep(2)
    requestAnimationFrame(() => nameRef.current?.focus())
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return setError('Escribe tu nombre.')
    if (message.trim().length < CONTACT_MIN_MESSAGE) return setError('Cuéntanos un poco más en tu mensaje.')
    setError('')
    setBusy(true)
    try {
      const r = await fetch('/api/public/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), topic, name, store, phone, message, website, captcha }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(d.error ?? 'No pudimos enviar tu mensaje. Intenta de nuevo.')
        turnstile.current?.reset()
        return
      }
      track(EVENTS.contactSent, { tema: topic ?? 'otro' })
      setStep('done')
    } catch {
      setError('No pudimos enviar tu mensaje. Revisa tu conexión e intenta de nuevo.')
      turnstile.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  const restart = () => {
    setStep(1); setTopic(null); setName(''); setStore(''); setPhone(''); setMessage(''); setError('')
  }

  const copy = async (kind: EmailKind) => {
    try { await navigator.clipboard.writeText(EMAILS[kind]); setCopied(kind); setTimeout(() => setCopied(k => (k === kind ? null : k)), 1800) } catch {}
  }

  return (
    <div className={c.layout}>
      <div className={c.formCard}>
        {step !== 'done' && (
          <div className={c.stepHead}>
            <span>Paso {step} de 2 · <b>{step === 1 ? 'Correo y tema' : 'Tu mensaje'}</b></span>
            <span className={c.bars} aria-hidden="true"><i className={c.barOn} /><i className={step === 2 ? c.barOn : undefined} /></span>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={next} noValidate>
            <div className={c.body}>
              <label className={c.label} htmlFor="ct-email">Correo</label>
              <input id="ct-email" className={c.input} type="email" inputMode="email" autoComplete="email" maxLength={254}
                placeholder="tu@correo.com" value={email} onChange={e => { setEmail(e.target.value); setError('') }} />

              <fieldset className={c.topics}>
                <legend className={c.label}>¿En qué te podemos ayudar?</legend>
                <div className={c.topicGrid}>
                  {CONTACT_TOPICS.map(t => (
                    <label key={t.id} className={`${c.topic} ${topic === t.id ? c.topicOn : ''}`}>
                      <input type="radio" name="topic" value={t.id} checked={topic === t.id} onChange={() => { setTopic(t.id); setError('') }} />
                      <strong>{t.label}</strong>
                      <small>{t.desc}</small>
                    </label>
                  ))}
                </div>
              </fieldset>
              {error && <p className={c.error} role="alert">{error}</p>}
            </div>
            <div className={c.foot}>
              <small>Usamos tu correo solo para responderte. Sin listas ni terceros.</small>
              <button type="submit" className={c.primary}>Continuar<ArrowRight aria-hidden="true" /></button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submit} noValidate>
            <div className={c.body}>
              <p className={c.summary}>
                <span>{CONTACT_TOPICS.find(t => t.id === topic)?.label}</span> · {email.trim()}
                <button type="button" onClick={() => { setStep(1); setError('') }}>Cambiar</button>
              </p>
              <div className={c.row2}>
                <div>
                  <label className={c.label} htmlFor="ct-name">Tu nombre</label>
                  <input ref={nameRef} id="ct-name" className={c.input} autoComplete="name" maxLength={CONTACT_MAX.name}
                    value={name} onChange={e => { setName(e.target.value); setError('') }} />
                </div>
                <div>
                  <label className={c.label} htmlFor="ct-store">Tu tienda <small>(opcional)</small></label>
                  <input id="ct-store" className={c.input} autoComplete="organization" maxLength={CONTACT_MAX.store}
                    value={store} onChange={e => setStore(e.target.value)} />
                </div>
              </div>
              <label className={c.label} htmlFor="ct-phone">Teléfono o WhatsApp <small>(opcional)</small></label>
              <input id="ct-phone" className={c.input} type="tel" inputMode="tel" autoComplete="tel" maxLength={CONTACT_MAX.phone}
                value={phone} onChange={e => setPhone(e.target.value.replace(/[^\d\s()+-]/g, ''))} />
              <label className={c.label} htmlFor="ct-message">Tu mensaje</label>
              <textarea id="ct-message" className={c.textarea} rows={6} maxLength={CONTACT_MAX.message}
                placeholder="Cuéntanos qué necesitas. Si algo no funciona, dinos en qué pantalla y qué pasó."
                value={message} onChange={e => { setMessage(e.target.value); setError('') }} />
              {/* Campo escondido: solo un robot lo llena */}
              <div className={c.trap} aria-hidden="true">
                <label htmlFor="ct-website">Sitio web</label>
                <input id="ct-website" tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
              </div>
              <Turnstile ref={turnstile} action="contact" onToken={setCaptcha} />
              {error && <p className={c.error} role="alert">{error}</p>}
            </div>
            <div className={c.foot}>
              <button type="button" className={c.back} onClick={() => { setStep(1); setError('') }}><ChevronLeft aria-hidden="true" />Atrás</button>
              <button type="submit" className={c.primary} disabled={busy}><Send aria-hidden="true" />{busy ? 'Enviando…' : 'Enviar mensaje'}</button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className={c.done} role="status">
            <span className={c.doneIcon}><MailCheck aria-hidden="true" /></span>
            <h2>Recibimos tu mensaje</h2>
            <p>Te respondemos a <b>{email.trim()}</b>. Mientras, quizá encuentres la respuesta en el Centro de ayuda.</p>
            <div className={c.doneActions}>
              <button type="button" className={c.back} onClick={restart}>Enviar otro mensaje</button>
              <Link href="/inicio/ayuda" className={c.primary}>Ir al Centro de ayuda<ArrowRight aria-hidden="true" /></Link>
            </div>
          </div>
        )}
      </div>

      <aside className={c.who}>
        <h2>Quién responde</h2>
        <p>Una persona del equipo de Matices, en español. ¿Prefieres correo? Escribe directo:</p>
        <ul>
          {INBOXES.map(i => (
            <li key={i.kind} className={inbox === i.kind ? c.inboxOn : undefined}>
              <span><small>{i.label}</small><a href={`mailto:${EMAILS[i.kind]}`}>{EMAILS[i.kind]}</a></span>
              <button type="button" onClick={() => copy(i.kind)} aria-label={`Copiar ${EMAILS[i.kind]}`} title="Copiar">
                {copied === i.kind ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              </button>
            </li>
          ))}
          {whatsapp && (
            <li>
              <span><small>WhatsApp</small><a href={whatsapp} target="_blank" rel="noopener noreferrer" {...trackAttrs(EVENTS.salesWhatsApp, { donde: 'contacto' })}>{salesWhatsAppLabel ?? 'Escríbenos por WhatsApp'}</a></span>
              <MessageCircle aria-hidden="true" className={c.waIcon} />
            </li>
          )}
        </ul>
        <p className={c.whoFoot}>Para tus datos personales o borrar tu cuenta: <a href={`mailto:${EMAILS.privacidad}`}>{EMAILS.privacidad}</a>.</p>
      </aside>
    </div>
  )
}
