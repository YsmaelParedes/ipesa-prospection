import { NextResponse } from 'next/server'
import { getPriceTable, stripeConfigured } from '@/lib/stripe'
import type { PriceResponse } from '@/lib/billing'

/**
 * GET /api/billing/prices — precio de Cubeta leído de Stripe, mensual
 * (`monthly`) y anual (`annual`), con la forma de PriceTable. Público: lo usan la página de precios y
 * Configuración → Plan. Sin Stripe configurado o si Stripe falla, responde
 * sin precios y la pantalla muestra "Disponible pronto".
 */
export async function GET() {
  const empty: PriceResponse = { available: false, monthly: {}, annual: {} }
  if (!stripeConfigured()) return NextResponse.json(empty)
  try {
    const { monthly, annual } = await getPriceTable()
    const body: PriceResponse = { available: Object.keys(monthly).length > 0, monthly, annual }
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' },
    })
  } catch (error) {
    console.error('[GET /api/billing/prices]', error instanceof Error ? error.message : error)
    return NextResponse.json(empty)
  }
}
