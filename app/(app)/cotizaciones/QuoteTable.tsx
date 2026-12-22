'use client'

/* La lista de Cotizaciones: de quién es, cuándo se hizo y vence, cuánto suma,
   en qué quedó y quién la hizo. En el celular, dos renglones por cotización. */

import Link from 'next/link'
import { fmtDayShort } from '@/lib/agenda'
import { fmtMoney } from '@/lib/quotes'
import { StatusBadge, viewedAt, type Quote } from './ui'
import l from '@/components/list/list.module.css'

const productCount = (q: Quote) => {
  if (q.file) return q.file.mime === 'application/pdf' ? 'PDF subido' : 'Foto subida'
  const n = q.items.filter(i => i.description.trim()).length
  return n ? `${n} producto${n === 1 ? '' : 's'}` : 'Sin productos'
}
/** Lo que hizo el cliente con la que se le mandó. */
const opened = (q: Quote) => (q.viewed_at ? `Vista el ${viewedAt(q.viewed_at)}` : q.status === 'sent' ? 'Sin abrir' : null)

/** Encabezados (también los usa el skeleton). */
export function QuoteHead({ owner }: { owner: boolean }) {
  return (
    <thead>
      <tr>
        <th scope="col">Folio</th>
        <th scope="col">Cliente</th>
        <th scope="col" className={l.hide820}>Fecha</th>
        <th scope="col">Vence</th>
        <th scope="col" className={l.right}>Total</th>
        <th scope="col">Estado</th>
        {owner && <th scope="col" className={l.hide940}>Responsable</th>}
      </tr>
    </thead>
  )
}

export function QuoteTable({ list, today, owner, onOpen }: { list: readonly Quote[]; today: string; owner: boolean; onOpen: (id: string) => void }) {
  return (
    <table className={`${l.t} ${l.two}`}>
      <QuoteHead owner={owner} />
      <tbody>
        {list.map(q => {
          const status = q.display_status
          const seen = opened(q)
          const day = fmtDayShort(q.issued_on, today)
          return (
            <tr key={q.id} onClick={() => onOpen(q.id)}>
              <td className={`${l.nowrap} ${l.cMeta}`}>
                <b className={l.strong}>{q.folio ?? 'Subida'}</b>
                <span className={l.onlyNarrow}> · {day}{seen && ` · ${seen}`}</span>
              </td>
              <td className={l.cMain}>
                <Link href={`/cotizaciones/${q.id}`} className={l.name} onClick={e => e.stopPropagation()}>{q.client_name.trim() || 'Sin cliente'}</Link>
                <span className={l.sub}>{[productCount(q), seen].filter(Boolean).join(' · ')}</span>
              </td>
              <td className={`${l.nowrap} ${l.hide820}`}>{day}</td>
              <td className={`${l.nowrap} ${status === 'expired' ? l.lateText : ''}`}>
                {status === 'draft' ? <span className={l.muted}>Sin enviar</span> : status === 'accepted' || status === 'rejected' ? <span className={l.muted}>—</span> : fmtDayShort(q.valid_until, today)}
              </td>
              <td className={`${l.right} ${l.money} ${l.cSide}`}><b>{fmtMoney(q.total)}</b></td>
              <td className={l.cTag}><StatusBadge status={status} /></td>
              {owner && <td className={l.hide940}>{q.seller_name || <span className={l.muted}>—</span>}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
