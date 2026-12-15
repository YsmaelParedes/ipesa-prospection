'use client'

import { useEffect, useState } from 'react'
import { findContacts, type IndexContact } from '@/lib/searchIndex'

/**
 * Buscar un cliente por nombre o teléfono y elegirlo (formulario del
 * recordatorio y captura de la Agenda). Busca en el servidor un momento después
 * de dejar de escribir.
 */
export function ClientPicker({ onPick, autoFocus, onEscape }: {
  onPick: (c: IndexContact) => void
  autoFocus?: boolean
  onEscape?: () => void
}) {
  const [q, setQ] = useState('')
  const [matches, setMatches] = useState<IndexContact[]>([])
  useEffect(() => {
    const text = q.trim()
    if (!text) { setMatches([]); return }
    let alive = true
    const t = setTimeout(() => { findContacts(text, 6).then(list => { if (alive) setMatches(list) }).catch(() => {}) }, 180)
    return () => { alive = false; clearTimeout(t) }
  }, [q])

  return (
    <div className="picker-search">
      <input value={q} onChange={e => setQ(e.target.value)} autoFocus={autoFocus} placeholder="Buscar un cliente por nombre o teléfono…" aria-label="Buscar cliente"
        onKeyDown={e => { if (e.key === 'Escape' && onEscape) { e.stopPropagation(); onEscape() } }} />
      {matches.length > 0 && (
        <div className="picker-results" role="listbox">
          {matches.map(c => (
            <button key={c.id} type="button" role="option" aria-selected="false" onClick={() => { setQ(''); onPick(c) }}>
              <strong>{c.name}</strong><small>{c.company && c.company !== c.name ? c.company : c.segment ?? ''}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
