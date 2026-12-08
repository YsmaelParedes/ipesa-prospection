'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { parseTyped, initials, toneOf } from '@/lib/mail/client'
import type { MailAddress } from '@/lib/mail/types'
import s from './compose.module.css'

type Suggestion = { id: string; name: string; email: string; company: string | null }

/**
 * Campo de destinatarios (Para, Cc, Cco): cada correo es una ficha; al
 * escribir aparecen los Contactos de la tienda que tienen correo. Enter, coma
 * o salir del campo agregan lo escrito.
 */
export function RecipientInput({ value, onChange, label, autoFocus, after, outlook }: {
  value: MailAddress[]
  onChange: (next: MailAddress[]) => void
  label: string
  autoFocus?: boolean
  /** Lo de la derecha del primer renglón (Cc / Cco). */
  after?: React.ReactNode
  outlook?: boolean
}) {
  const [text, setText] = useState('')
  const [list, setList] = useState<Suggestion[]>([])
  const [hi, setHi] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => { if (autoFocus) input.current?.focus() }, [autoFocus])

  // Sugerencias de Contactos mientras escribe
  useEffect(() => {
    const q = text.trim()
    if (q.length < 2) { setList([]); return }
    let alive = true
    const t = setTimeout(() => {
      apiFetch(`/api/email/suggest?q=${encodeURIComponent(q)}`).then(r => r.ok ? r.json() : { contacts: [] })
        .then(d => { if (alive) { setList((d.contacts ?? []).filter((c: Suggestion) => !value.some(v => v.email === c.email))); setHi(0) } })
        .catch(() => {})
    }, 180)
    return () => { alive = false; clearTimeout(t) }
  }, [text, value])

  const add = (items: MailAddress[]) => {
    const next = [...value]
    for (const a of items) if (!next.some(x => x.email === a.email)) next.push(a)
    onChange(next)
    setText('')
    setList([])
  }

  const commit = () => {
    const parsed = parseTyped(text)
    if (parsed.length) add(parsed)
  }

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (list.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setHi(h => (h + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length)
      return
    }
    if (e.key === 'Enter' || e.key === ',' || e.key === ';' || (e.key === 'Tab' && text.trim())) {
      if (list.length && e.key !== ',' && e.key !== ';') { e.preventDefault(); add([{ name: list[hi].name, email: list[hi].email }]); return }
      if (text.trim()) { e.preventDefault(); commit() }
      return
    }
    if (e.key === 'Escape') { setList([]); return }
    if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
  }

  return (
    <div className={s.field} onClick={() => input.current?.focus()}>
      {outlook ? <span className={s.toTag}>{label}</span> : <span className={s.fieldLabel}>{label}</span>}
      <div className={s.chips}>
        {value.map(a => (
          <span key={a.email} className={s.chip} title={a.email}>
            <span className={s.chipAvatar} style={{ background: toneOf(a.email)[0], color: toneOf(a.email)[1] }}>{initials(a.name || a.email)}</span>
            {a.name && a.name !== a.email ? <>{a.name}<span className={s.chipMail}>{a.email}</span></> : a.email}
            <button type="button" className={s.chipX} aria-label={`Quitar ${a.email}`} onClick={e => { e.stopPropagation(); onChange(value.filter(x => x.email !== a.email)) }}>
              <X size={13} strokeWidth={2.4} />
            </button>
          </span>
        ))}
        <input
          ref={input}
          className={s.chipInput}
          value={text}
          onChange={e => {
            const v = e.target.value
            // Pegar una lista: se separa sola
            if (/[,;\n]/.test(v) && parseTyped(v).length > 1) { add(parseTyped(v)); return }
            setText(v)
          }}
          onKeyDown={onKey}
          onBlur={() => setTimeout(() => { commit(); setList([]) }, 120)}
          aria-label={label}
          role="combobox"
          aria-expanded={list.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      {after}
      {list.length > 0 && (
        <ul className={s.suggest} id={listId} role="listbox" aria-label="Contactos">
          {list.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === hi} className={i === hi ? s.suggestOn : undefined}
              onMouseDown={e => { e.preventDefault(); add([{ name: c.name, email: c.email }]) }} onMouseEnter={() => setHi(i)}>
              <span className={s.chipAvatar} style={{ background: toneOf(c.email)[0], color: toneOf(c.email)[1] }}>{initials(c.name)}</span>
              <span className={s.suggestText}><strong>{c.name}</strong><small>{c.email}{c.company ? ` · ${c.company}` : ''}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
