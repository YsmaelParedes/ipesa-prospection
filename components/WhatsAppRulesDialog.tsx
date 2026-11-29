'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { WhatsAppIcon } from '@/components/icons'
import { BEFORE_GROUPS, BEFORE_RISK } from '@/components/WhatsAppMetaRules'
import { APP_NAME } from '@/lib/brand'
import { EMAILS } from '@/lib/legal'
import s from './WhatsAppRulesDialog.module.css'

/**
 * «Antes de conectar tu WhatsApp»: las reglas de Meta en una ventana que sale
 * al entrar a WhatsApp sin conectar. «Continuar» se habilita al marcar «Leí y
 * entiendo estos avisos»; «Ahora no», la X o Esc la cierran sin aceptar.
 */
export function WhatsAppRulesDialog({ accepted, onAccept, onClose }: {
  /** Ya los aceptó antes en esta visita: la casilla sale marcada */
  accepted: boolean
  onAccept: () => void
  onClose: () => void
}) {
  const [checked, setChecked] = useState(accepted)
  const [mounted, setMounted] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  const leadId = useId()
  const Risk = BEFORE_RISK.icon

  useEffect(() => { setMounted(true) }, [])

  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  // Foco en cerrar al abrir, regreso a donde estaba, Esc cierra y Tab no sale de la ventana
  useEffect(() => {
    if (!mounted) return
    const before = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current(); return }
      if (e.key !== 'Tab' || !cardRef.current) return
      const items = Array.from(cardRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), a[href]'))
        .filter(el => el.offsetParent !== null)
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('keydown', onKey, true); before?.focus?.() }
  }, [mounted])

  if (!mounted) return null

  return createPortal(
    <div className={s.backdrop} onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={cardRef} className={s.card} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={leadId}>
        <div className={s.head}>
          <span className={s.headIcon} aria-hidden="true"><WhatsAppIcon size={22} /></span>
          <div className={s.headCopy}>
            <h2 id={titleId} className={s.title}>Antes de conectar tu WhatsApp</h2>
            <p id={leadId} className={s.lead}>Son reglas de Meta, la empresa de WhatsApp. Léelas antes de elegir cómo conectar.</p>
          </div>
          <button ref={closeRef} type="button" className={s.close} aria-label="Cerrar" onClick={onClose}><X size={18} /></button>
        </div>

        <div className={s.body}>
          <p className={s.risk}>
            <Risk aria-hidden="true" />
            <span><strong>{BEFORE_RISK.title}</strong>{BEFORE_RISK.text}</span>
          </p>

          <div className={s.groups}>
            {BEFORE_GROUPS.map((g, i) => (
              <section key={g.title} className={s.group}>
                <h3>{g.title}</h3>
                <ul>
                  {g.rules.map(r => (
                    <li key={r.title}>
                      <span className={s.ico}><r.icon aria-hidden="true" /></span>
                      <span><strong>{r.title}</strong>{r.text}</span>
                    </li>
                  ))}
                </ul>
                {i === BEFORE_GROUPS.length - 1 && (
                  <p className={s.who}>{APP_NAME} no puede cambiar estas reglas ni pedir excepciones. Si algo no te queda claro, <a href={`mailto:${EMAILS.soporte}`}>escríbenos</a> y lo revisamos contigo.</p>
                )}
              </section>
            ))}
          </div>
        </div>

        <div className={s.foot}>
          <label className={s.ack}>
            <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
            Leí y entiendo estos avisos
          </label>
          <div className={s.actions}>
            <button type="button" className={`btn btn-ghost ${s.later}`} onClick={onClose}>Ahora no</button>
            <button type="button" className="btn btn-primary" onClick={onAccept} disabled={!checked}>Continuar</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
