'use client'

/**
 * «Correos» en la ficha del contacto: los últimos correos con esta persona en
 * el Gmail u Outlook de quien la ve (se buscan en vivo; Matices no los
 * guarda). Solo con Correo en la tienda y la cuenta conectada.
 */
import Link from 'next/link'
import { Paperclip } from 'lucide-react'
import { Loading, SkText, skRows } from '@/components/Skeleton'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { listDate, useMailAccount } from '@/lib/mail/client'
import { openCompose } from '@/lib/mail/composeStore'
import type { MailListPage } from '@/lib/mail/types'
import s from './ClientQuotes.module.css'

const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/
const LIMIT = 5

export function ContactMail({ contact, className = 'detail-section' }: { contact: { id: string; name: string; email: string | null }; className?: string }) {
  const { data, enabled } = useMailAccount()
  const email = (contact.email ?? '').trim().toLowerCase()
  const account = data?.account ?? null
  const q = useCachedQuery<MailListPage>(account && EMAIL_RE.test(email) ? `/api/email/contact/${contact.id}` : null)
  if (!enabled || !EMAIL_RE.test(email) || !data) return null

  const search = account?.provider === 'google' ? `from:${email} OR to:${email}` : `participants:${email}`
  return (
    <div className={className}>
      <div className="detail-section-head">
        <h4>Correos</h4>
        {account && <button type="button" className="link-btn" onClick={() => openCompose({ to: [{ name: contact.name, email }], focus: 'text' })}>Escribir →</button>}
      </div>
      {!account ? (
        <p className={s.empty}>Conecta tu Gmail u Outlook en <Link href="/correo" className="link-btn">Correo</Link> para ver aquí lo que se han escrito.</p>
      ) : q.error && !q.data ? (
        <p className={s.empty}>No se pudieron cargar los correos. <button type="button" className="link-btn" onClick={() => void q.reload()}>Reintentar</button></p>
      ) : !q.data ? (
        <Loading label="Cargando correos…" className={s.list}>{skRows(2, i => <div key={i} className={s.row}><SkText w={160} /><SkText w={50} /></div>)}</Loading>
      ) : !q.data.items.length ? (
        <p className={s.empty}>Todavía no hay correos con esta persona.</p>
      ) : (
        <div className={s.list}>
          {q.data.items.slice(0, LIMIT).map(item => (
            <Link key={item.id} href={`/correo?t=${encodeURIComponent(item.id)}`} className={s.row}>
              <span className={s.main} style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <b>{item.subject || '(sin asunto)'}</b>{item.snippet ? ` · ${item.snippet}` : ''}
              </span>
              <span className={s.side}>
                {item.hasAttachments && <Paperclip size={13} aria-label="Con adjuntos" />}
                <span style={item.unread ? { fontWeight: 800, color: 'var(--ink)' } : undefined}>{listDate(item.date, account.provider)}</span>
              </span>
            </Link>
          ))}
          <Link href={`/correo?q=${encodeURIComponent(search)}`} className={s.more}>Ver todos en Correo</Link>
        </div>
      )}
    </div>
  )
}
