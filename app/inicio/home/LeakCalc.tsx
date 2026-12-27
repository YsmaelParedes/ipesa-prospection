'use client'

import { useState } from 'react'
import type { PriceTable } from '@/lib/billing'
import { PAID_PLAN, PLANS } from '@/lib/planCatalog'
import { demoUsed, money } from '../demos/shared'
import { usePrices } from '../usePrices'
import h from './home.module.css'

/** Lo que se cotiza al mes y nadie vuelve a tocar, con los números de la persona. */
export function LeakCalc({ initial }: { initial: PriceTable | null }) {
  const monthly = usePrices(initial)?.monthly[PAID_PLAN]
  const [quotes, setQuotes] = useState(20)
  const [average, setAverage] = useState(8000)
  const [lost, setLost] = useState(4)

  const plan = PLANS[PAID_PLAN].label
  const months = monthly ? Math.floor(average / monthly.amount) : 0
  const line = !monthly ? `Con una sola que recuperes ya son ${money(average)}.`
    : months >= 1 ? `Una sola de esas, de ${money(average)}, equivale a ${months} ${months === 1 ? 'mes' : 'meses'} de ${plan}.`
    : `Con ${Math.ceil(monthly.amount / average)} de esas juntas el monto de un mes de ${plan}.`

  const slider = (label: string, value: number, shown: string, set: (n: number) => void, min: number, max: number, step: number) => (
    <label className={h.slider}>
      <span>{label}<b>{shown}</b></span>
      <input
        type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={e => { set(Number(e.target.value)); demoUsed('calc') }}
      />
    </label>
  )

  return (
    <div className={h.side} data-demo="calc">
      <div>
        <h2 className={h.h2}>¿Cuánto cotizas y nadie le vuelve a llamar?</h2>
        <p className={h.sub}>Mueve los tres y sale tu número.</p>
        {slider('Cotizaciones al mes', quotes, String(quotes), setQuotes, 5, 150, 5)}
        {slider('Monto promedio', average, money(average), setAverage, 1000, 40000, 500)}
        {slider('Se quedan sin seguimiento', lost, `${lost} de cada 10`, setLost, 1, 9, 1)}
      </div>
      <div className={h.leak}>
        <div className={h.leakTop}>
          <output className={h.leakSum}>{money((quotes * average * lost) / 10)}</output>
          <p>al mes en cotizaciones que nadie volvió a tocar</p>
        </div>
        <div className={h.leakFoot}>
          <p>{line}</p>
          <a href="#dia" className={`${h.btn} ${h.btnInk}`}>Ver cómo se evita</a>
        </div>
      </div>
    </div>
  )
}
