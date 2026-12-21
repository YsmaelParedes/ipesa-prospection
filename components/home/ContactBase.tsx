'use client'

import { useState } from 'react'
import Link from '@/components/CachedLink'
import type { DashboardData } from '@/lib/dashboard'
import { count, monthName, plural } from '@/lib/monthlyNumbers'
import s from './home.module.css'

/** Los segmentos que se ven sin tocar «Ver todos». */
const FEW = 7

/** La base de contactos de toda la tienda, por segmento. Cada renglón abre Contactos con ese filtro. */
export function ContactBase({ base, today }: { base: DashboardData['base']; today: string }) {
  const [all, setAll] = useState(false)
  const { total, newThisMonth, segments } = base
  const month = monthName(today)
  const none = Math.max(0, total - segments.reduce((sum, x) => sum + x.count, 0))
  const top = Math.max(1, none, ...segments.map(x => x.count))
  // Esconder uno solo no ahorra nada: ocuparía lo mismo que el botón
  const shown = all || segments.length <= FEW + 1 ? segments : segments.slice(0, FEW)
  const row = (name: string, n: number) => (
    <>
      <span title={name}>{name}</span>
      <span aria-hidden="true"><i style={{ width: `${(n / top) * 100}%` }} /></span>
      <b>{count(n)}<span className="sr-only"> {n === 1 ? 'contacto' : 'contactos'}</span></b>
      <small>{n / total < 0.01 ? '<1' : Math.round((n / total) * 100)} %</small>
    </>
  )

  return (
    <section className={`${s.card} ${s.base}`} aria-label="Base de contactos por segmento">
      <div className={s.baseGrid}>
        <div className={s.total}>
          <h3>Base de contactos</h3>
          <span className={s.note}>por segmento, toda la tienda</span>
          <strong>{count(total)}</strong>
          {newThisMonth > 0 ? <em>{plural(newThisMonth, 'nuevo', 'nuevos')} en {month}</em> : <em className={s.none}>Sin altas en {month}</em>}
          <Link href="/contactos" className={s.link}>{total ? 'Ver contactos' : 'Agregar contactos'} →</Link>
        </div>
        {total === 0 ? (
          <p className="empty-state small">Aquí verás cuántos contactos tienes de cada segmento.</p>
        ) : (
          <ul className={s.segments}>
            {shown.map(x => (
              <li key={x.name}><Link href={`/contactos?segment=${encodeURIComponent(x.name)}`} className={s.segment}>{row(x.name, x.count)}</Link></li>
            ))}
            {none > 0 && <li><div className={`${s.segment} ${s.none}`}>{row('Sin segmento', none)}</div></li>}
            {(all || shown.length < segments.length) && (
              <li><button type="button" className={s.link} aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Ver menos' : `Ver los ${count(segments.length)} segmentos`}</button></li>
            )}
          </ul>
        )}
      </div>
    </section>
  )
}
