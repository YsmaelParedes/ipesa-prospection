'use client'

/* Piezas de la ficha de un cliente que se usan en Hoy, Reportes y Contactos. */

import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '@/lib/apiClient'
import type { CommercialContact } from '@/lib/commercial'
import { normalizePhone } from '@/lib/phone'
import type { ListContact } from './ui'
import s from './comercial.module.css'

/**
 * «Número incorrecto»: se corrige aquí mismo. Al guardar, el servidor lo saca
 * de ese estado y lo deja para llamarle hoy (ver PUT /api/data/contacts/[id]).
 */
export function FixPhone({ contact, onFixed }: { contact: ListContact; onFixed: (c: CommercialContact) => void }) {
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

/** Panel que se abre encima (a la derecha en computadora, pantalla completa en el celular). */
export function Overlay({ children, onClose, label }: { children: React.ReactNode; onClose?: () => void; label?: string }) {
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
