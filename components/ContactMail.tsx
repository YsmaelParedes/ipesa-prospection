'use client'

/**
 * «Correos» en la ficha del contacto: los últimos correos con esta persona en
 * el Gmail u Outlook de quien la ve (se buscan en vivo; Matices no los
 * guarda). Solo con Correo en la tienda y la cuenta conectada.
 */
import Link from 'next/link'
import { Mail, Paperclip, Plus } from 'lucide-react'
import { Loading, SkText, skRows } from '@/components/Skeleton'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { listDate, useMailAccount } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import type { MailListPage } from '@/lib/mail/types'
import s from './ClientQuotes.module.css'

const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/
const LIMIT = 3

export function ContactMail({ contact, className, headClass, addClass }: {
  contact: { id: string; name: string; email: string | null }
  /** Clases de la tarjeta, de su renglón de título y del botón «Escribir» (las de la ficha). */
  className: string; headClass: string; addClass: string
}) {
  const { data, enabled } = useMailAccount()
  const email = (contact.email ?? '').trim().toLowerCase()
  const account = data?.account ?? null
  const q = useCachedQuery<MailListPage>(account && EMAIL_RE.test(email) ? `/api/email/contact/${contact.id}` : null)
  if (!enabled || !EMAIL_RE.test(email) || !data) return null

  const search = account?.provider === 'google' ? `from:${email} OR to:${email}` : `participants:${email}`
  return (
    <section className={className} aria-label="Correos">
      <div className={headClass}>
        <h3>Correos</h3>
        {account && <button type="button" className={addClass} onClick={() => openCompose({ to: [{ name: contact.name, email }], focus: 'text' })}><Plus size={14} aria-hidden="true" />Escribir</button>}
      </div>
      {!account ? (
        <p className={s.empty}>Conecta tu Gmail u Outlook en <Link href="/correo" className="link-btn">Correo</Link> para ver aquí lo que se han escrito.</p>
      ) : q.error && !q.data ? (
        <p className={s.empty}>No se pudieron cargar los correos. <button type="button" className="link-btn" onClick={() => void q.reload()}>Reintentar</button></p>
      ) : !q.data ? (
        <Loading label="Cargando correos…" className={s.list}>{skRows(2, i => <div key={i} className={s.mail}><i /><span><b><SkText w={150} /></b><small><SkText w={60} /></small></span></div>)}</Loading>
      ) : !q.data.items.length ? (
        <p className={s.empty}>Todavía no hay correos con esta persona.</p>
      ) : (
        <div className={s.list}>
          {q.data.items.slice(0, LIMIT).map(item => (
            <Link key={item.id} href={`/correo?t=${encodeURIComponent(item.id)}`} className={`${s.mail} ${item.unread ? s.unread : ''}`}>
              <i><Mail size={14} aria-hidden="true" /></i>
              <span>
                <b>{item.subject || '(sin asunto)'}</b>
                <small>{listDate(item.date, account.provider)}{item.hasAttachments && <Paperclip size={12} aria-label="Con adjuntos" />}</small>
              </span>
            </Link>
          ))}
          <Link href={`/correo?q=${encodeURIComponent(search)}`} className={s.more}>Ver todos en Correo</Link>
        </div>
      )}
    </section>
  )
}
