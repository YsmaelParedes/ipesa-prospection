'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, Minus, Plus } from 'lucide-react'
import { fmtMoney, formatPlanPrice, monthlyEquivalent, monthsSaved, type PriceTable } from '@/lib/billing'
import { PAID_PLAN, PLANS, TRIAL_DAYS } from '@/lib/planCatalog'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { usePrices } from '../usePrices'
import h from './home.module.css'

const MAX = PLANS[PAID_PLAN].maxUsers

/** Los dos planes, elegidos por cuántas personas trabajan en la tienda. El precio sale de Stripe. */
export function HomePlans({ initial }: { initial: PriceTable | null }) {
  const table = usePrices(initial)
  const [people, setPeople] = useState(4)
  const [year, setYear] = useState(false)

  const monthly = table?.monthly[PAID_PLAN]
  const annual = table?.annual[PAID_PLAN]
  const yearly = year && !!annual
  const price = yearly && annual ? monthlyEquivalent(annual) : monthly
  const saved = monthsSaved(monthly, annual)
  const alone = people <= PLANS.litro.maxUsers
  const each = price ? `${formatPlanPrice({ ...price, amount: Math.round(price.amount / people) })} por persona` : 'Para tu equipo'

  return (
    <>
      <div className={h.plansHead}>
        <h2 className={h.h2}>¿Cuántos son en tu tienda?</h2>
        <div className={h.people} role="group" aria-label="Personas en tu tienda">
          <button type="button" aria-label="Una persona menos" disabled={people === 1} onClick={() => setPeople(n => Math.max(1, n - 1))}><Minus aria-hidden="true" /></button>
          <b aria-live="polite">{people}</b>
          <button type="button" aria-label="Una persona más" disabled={people === MAX} onClick={() => setPeople(n => Math.min(MAX, n + 1))}><Plus aria-hidden="true" /></button>
        </div>
      </div>
      <div className={h.plans}>
        <article className={`${h.plan} ${alone ? h.planOn : ''}`}>
          <div className={h.planHead}>
            <h3>{PLANS.litro.label}</h3>
            {alone && <span className={`${h.planTag} ${h.in}`}>Te alcanza con este</span>}
          </div>
          <p className={h.price}><b>Gratis</b> para siempre</p>
          <p className={h.planNote}>Para trabajar tú solo.</p>
          <ul>
            {[
              `${PLANS.litro.maxUsers} usuario y hasta ${PLANS.litro.maxContacts} contactos`, 'A quién llamar hoy y oportunidades',
              'Cotizaciones en PDF por WhatsApp y correo', 'Agenda con avisos en tu celular',
            ].map(t => <li key={t}><Check aria-hidden="true" />{t}</li>)}
          </ul>
          <Link href="/registro" className={`${h.btn} ${h.btnLine}`} {...trackAttrs(EVENTS.signupClick, { donde: 'plan-litro' })}>Crear cuenta gratis</Link>
        </article>
        <article className={`${h.plan} ${h.planPaid} ${alone ? '' : h.planOn}`}>
          <div className={h.planHead}>
            <h3>{PLANS[PAID_PLAN].label}</h3>
            {!alone && <span className={`${h.planTag} ${h.in}`} aria-live="polite">{each}</span>}
          </div>
          <div className={h.priceRow}>
            <p className={h.price}><b>{price ? formatPlanPrice(price) : table === null ? '…' : 'Muy pronto'}</b>{price && ' al mes'}</p>
            {annual && (
              <button type="button" role="switch" aria-checked={year} className={h.yearly} onClick={() => setYear(y => !y)}>
                <span aria-hidden="true"><i /></span>Anual{saved > 0 && `, ${saved} meses gratis`}
              </button>
            )}
          </div>
          <p className={h.planNote}>{yearly && annual ? `Pagas ${fmtMoney(annual.amount, annual.currency)} al año. Impuestos incluidos, con factura.` : 'Por tienda. Impuestos incluidos, con factura.'}</p>
          <ul>
            {[
              `Hasta ${MAX} usuarios y contactos sin límite`, 'El WhatsApp de tu tienda, con todo tu equipo',
              'Campañas a tus grupos de clientes', 'Metas por vendedor y reportes en Excel',
            ].map(t => <li key={t}><Check aria-hidden="true" />{t}</li>)}
          </ul>
          <Link href={`/registro?plan=${PAID_PLAN}${yearly ? '&periodo=anual' : ''}`} className={`${h.btn} ${h.btnRed}`} {...trackAttrs(EVENTS.signupClick, { donde: `plan-${PAID_PLAN}` })}>Probar {TRIAL_DAYS} días, sin tarjeta</Link>
        </article>
      </div>
      <p className={h.plansFoot}>
        <Link href="/inicio/precios">Comparar los planes completos<ArrowRight aria-hidden="true" /></Link>
        {people === MAX && <span className={h.in}>¿Son más de {MAX}? <Link href="/inicio/contacto">Escríbenos</Link></span>}
      </p>
    </>
  )
}
