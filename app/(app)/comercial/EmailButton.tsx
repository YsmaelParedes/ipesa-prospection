'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Mail } from 'lucide-react'
import { useMailAccount } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import s from './comercial.module.css'

// Sin espacios ni caracteres que rompan la dirección (?, &, #, comas): uno solo
const EMAIL_RE = /^[^\s@?&#,;<>"]+@[^\s@?&#,;<>"]+\.[^\s@?&#,;<>"]+$/

/** Asunto del correo nuevo: «Tienda · Cliente». */
const mailSubject = (store: string | null | undefined, client: string) => [store?.trim(), client].filter(Boolean).join(' · ')

/** El correo del contacto si sirve como destinatario; si no, ''. */
function emailOf(raw: string | null | undefined): string {
  const e = (raw ?? '').trim()
  return EMAIL_RE.test(e) ? e : ''
}

/**
 * Botón «Correo», el único para todo el Sistema Comercial: abre la ventana de
 * redactar de la sección Correo con el asunto puesto y, si el contacto tiene
 * un correo válido, también el destinatario. Al abrir, onOpen() deja la ficha
 * lista para registrar el correo (Matices no lo registra solo al enviar).
 *  · Solo existe donde la tienda tiene la sección Correo; sin ella no se muestra.
 *  · Quien todavía no conecta su Gmail u Outlook ve un aviso que lo lleva a
 *    conectarlo.
 */
export function EmailButton({ email: raw, store, client, className, label, children, onOpen }: {
  /** El correo del contacto tal como está guardado (puede faltar o venir mal). */
  email: string | null | undefined
  /** Nombre de la tienda y del cliente, para el asunto. */
  store: string | null | undefined
  client: string
  className: string
  /** Para lectores de pantalla, ej. "Correo a Ferretería 33". */
  label?: string
  children: ReactNode
  onOpen: () => void
}) {
  const email = emailOf(raw)
  const q = useMailAccount()
  const account = q.data?.account ?? null
  const access = q.data?.access
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  // Tocó el botón antes de saber si tiene cuenta conectada: se decide al llegar
  const [waiting, setWaiting] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const close = (focus = false) => {
    setOpen(false); setShown(false)
    if (focus) btnRef.current?.focus({ preventScroll: true })
  }

  const write = () => {
    openCompose({ to: email ? [{ name: client, email }] : [], subject: mailSubject(store, client), focus: email ? 'text' : 'to' })
    onOpen()
  }

  function press() {
    if (open) { close(); return }
    if (account) { write(); return }
    if (q.loading) { setWaiting(true); return }
    setOpen(true)
  }

  useEffect(() => {
    if (!waiting || q.loading) return
    setWaiting(false)
    if (q.data?.account) write()
    else setOpen(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, q.loading])

  // Se mide el aviso ya dibujado: abre abajo del botón o arriba si no cabe
  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const r = btnRef.current?.getBoundingClientRect()
    const m = popRef.current
    if (!r || !m) return
    const W = m.offsetWidth, H = m.offsetHeight, M = 8
    const left = Math.min(Math.max(M, r.left + r.width / 2 - W / 2), window.innerWidth - W - M)
    const below = r.bottom + 6
    setPos({ top: below + H > window.innerHeight ? Math.max(M, r.top - 6 - H) : below, left })
  }, [open])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => { setShown(true); popRef.current?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true }) }, 0)
    const outside = (e: PointerEvent) => {
      const n = e.target as Node
      if (!popRef.current?.contains(n) && !btnRef.current?.contains(n)) close()
    }
    const away = () => close()
    document.addEventListener('pointerdown', outside)
    window.addEventListener('resize', away)
    window.addEventListener('scroll', away, true)
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('resize', away)
      window.removeEventListener('scroll', away, true)
    }
  }, [open])

  if (!q.enabled) return null

  const onPopKey = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); close(true) }
    else if (e.key === 'Tab') close()
  }

  // Con qué cuenta se puede conectar (Gmail solo en algunas tiendas mientras Google lo aprueba)
  const which = access?.google === false ? 'tu Outlook' : 'tu Gmail u Outlook'

  return (
    <>
      <button ref={btnRef} type="button" className={className} aria-label={label} aria-busy={waiting || undefined}
        aria-haspopup={account ? undefined : 'dialog'} aria-expanded={account ? undefined : open}
        onClick={e => { e.stopPropagation(); press() }}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation() }}>
        {children}
      </button>
      {open && createPortal(
        <div ref={popRef} role="dialog" aria-labelledby={titleId} className={`${s.mailPop} ${shown && pos ? s.mailPopShown : ''}`}
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: 'hidden' }}
          onKeyDown={onPopKey} onClick={e => e.stopPropagation()}>
          <div className={s.mailPopHead}>
            <span className={s.mailBadge} aria-hidden="true"><Mail /></span>
            <b id={titleId}>{q.error && !q.data ? 'No se pudo revisar tu correo' : 'Escribe desde Matices'}</b>
          </div>
          <p className={s.mailPopText}>
            {q.error && !q.data
              ? 'Ábrelo en Correo para intentarlo otra vez.'
              : `Conecta ${which} una vez y el correo se abre aquí mismo, con el cliente y el asunto puestos.${access?.google === false ? ' Gmail, muy pronto.' : ''}`}
          </p>
          <Link href="/correo" className="btn btn-primary btn-block" onClick={() => close()}>
            {q.error && !q.data ? 'Ir a Correo' : 'Conectar mi correo'}
          </Link>
        </div>,
        document.body,
      )}
    </>
  )
}
