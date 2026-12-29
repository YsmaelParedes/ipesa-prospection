'use client'

import Link from 'next/link'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { STATUS_INFO, fmtMoney, folioLabel, type QuoteDisplayStatus } from '@/lib/quotes'
import { Loading, SkText, skRows } from '@/components/Skeleton'
import s from './ClientQuotes.module.css'

export type ClientQuote = { id: string; folio: number | null; total: number; issued_on: string; display_status: QuoteDisplayStatus; activity_id: string | null }

const SHORT = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
const day = (iso: string) => SHORT.format(new Date(`${iso.slice(0, 10)}T12:00:00`)).replace(/ de |\./g, m => (m === '.' ? '' : ' '))

/** Las cotizaciones de un contacto (las que puede ver quien usa la app). */
export function useClientQuotes(contactId: string | null) {
  const { data } = useCachedQuery<{ quotes: ClientQuote[] }>(contactId && `/api/data/quotes?contact=${contactId}`, { keep: true })
  return data?.quotes
}

/** Las que se le mandaron y siguen sin respuesta (también si ya vencieron). */
export const unansweredQuotes = (quotes: readonly ClientQuote[] | undefined): ClientQuote[] =>
  (quotes ?? []).filter(q => q.display_status === 'sent' || q.display_status === 'expired')

/** La casilla para cerrar las que ya no van. `others`: ya se eligió con cuál se quedó. */
export const rejectLabel = (n: number, others: boolean) =>
  others ? (n === 1 ? 'Marcar la otra como rechazada' : `Marcar las otras ${n} como rechazadas`)
    : n === 1 ? 'Marcar su cotización como rechazada' : `Marcar sus ${n} cotizaciones como rechazadas`

export const newQuoteHref = (contactId: string) => `/cotizaciones/nueva?contact=${contactId}`

/** Lista corta para la ficha del cliente (Hoy y Contactos). */
export function ClientQuotesList({ quotes, limit = 5 }: { quotes: ClientQuote[] | undefined; limit?: number }) {
  if (!quotes) {
    return <Loading label="Cargando cotizaciones…" className={s.list}>{skRows(2, i => <div key={i} className={s.quote}><b><SkText w={60} /></b><small><SkText w={130} /></small></div>)}</Loading>
  }
  if (!quotes.length) return <p className={s.empty}>Sin cotizaciones todavía.</p>
  return (
    <div className={s.list}>
      {quotes.slice(0, limit).map(q => {
        const info = STATUS_INFO[q.display_status]
        return (
          <Link key={q.id} href={`/cotizaciones/${q.id}`} className={s.quote}>
            <span><b>{q.folio ? folioLabel(q.folio) : 'Subida'}</b><span className={`${s.status} ${s[info.tone]}`}>{info.label}</span></span>
            <small>{fmtMoney(q.total)} · {day(q.issued_on)}</small>
          </Link>
        )
      })}
      {quotes.length > limit && <Link href="/cotizaciones" className={s.more}>Ver todas en Cotizaciones</Link>}
    </div>
  )
}
