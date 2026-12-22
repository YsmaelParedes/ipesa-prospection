'use client'

/* WhatsApp en la ficha: los últimos mensajes y si la ventana de 24 h sigue abierta. */

import { useState } from 'react'
import Link from 'next/link'
import { apiFetch } from '@/lib/apiClient'
import { useQueryEffect } from '@/lib/useCachedQuery'
import { MessageText, StatusTicks, WindowBadge, fmtTime, mediaCaption } from '@/components/WhatsAppUI'
import { WhatsAppIcon } from '@/components/icons'
import { MiniThreadSkeleton } from '@/components/skeletons/WhatsAppSkeleton'
import s from './ContactPage.module.css'

type Message = { id: string; direction: string; status: string; body: string | null; media_id?: string | null; created_at: string }

export function ContactChat({ phone, className }: { phone: string; className: string }) {
  const [data, setData] = useState<{ messages: Message[]; lastInboundAt: string | null } | null>(null)
  useQueryEffect(() => {
    apiFetch(`/api/whatsapp/conversations/${phone}?preview=1&limit=8`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => setData({ messages: d?.messages ?? [], lastInboundAt: d?.lastInboundAt ?? null }))
      .catch(() => setData({ messages: [], lastInboundAt: null }))
  }, [phone])

  return (
    <section className={className} aria-label="WhatsApp">
      <div className={s.chatHead}>
        <WhatsAppIcon size={17} />
        <h3>WhatsApp</h3>
        {!!data?.messages.length && <WindowBadge lastInboundAt={data.lastInboundAt} />}
        <Link href={`/whatsapp?phone=${phone}`} className={s.add}>Abrir chat</Link>
      </div>
      {data === null ? <MiniThreadSkeleton /> : data.messages.length === 0 ? (
        <p className={s.none}>Aún no hay conversación de WhatsApp con este cliente.</p>
      ) : (
        <div className="wa-mini-msgs">
          {data.messages.map(m => (
            <div key={m.id} className={`wa-msg ${m.direction === 'outbound' ? 'out' : 'in'} ${m.status === 'failed' ? 'failed' : ''}`}>
              <div className="wa-bubble">
                <div className="wa-text"><MessageText text={(m.media_id ? mediaCaption(m.body) || m.body : m.body) || '—'} /></div>
                <div className="wa-meta"><span>{fmtTime(m.created_at)}</span>{m.direction === 'outbound' && <StatusTicks status={m.status} />}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
