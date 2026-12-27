'use client'

import { useEffect, useState } from 'react'
import type { PriceResponse, PriceTable } from '@/lib/billing'

/** Una sola petición aunque varias piezas de la página pidan los precios. */
let asked: Promise<PriceTable> | null = null
const askPrices = () => (asked ??= fetch('/api/billing/prices')
  .then(r => r.json())
  .then((d: Partial<PriceResponse>) => ({ monthly: d.monthly ?? {}, annual: d.annual ?? {} }))
  .catch(() => ({ monthly: {}, annual: {} })))

/**
 * Precios de Cubeta, mensual y anual (null = aún no carga). La página
 * los trae de Stripe al generarse (`initial`, así Google los ve en el HTML);
 * si no pudo, se piden aquí al abrirla.
 */
export function usePrices(initial: PriceTable | null): PriceTable | null {
  const [table, setTable] = useState<PriceTable | null>(initial)
  useEffect(() => {
    if (initial) return
    let alive = true
    askPrices().then(t => { if (alive) setTable(t) })
    return () => { alive = false }
  }, [initial])
  return table
}
