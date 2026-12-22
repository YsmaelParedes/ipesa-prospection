import { NextRequest, NextResponse } from 'next/server'
import { storeDays } from '@/lib/storeActivity'
import { requireStore } from '@/lib/storeContext'
import { serverError } from '@/lib/validation'
import { hasReports, hasSalesTeam } from '@/lib/commercialServer'
import { loadOpportunities } from '@/lib/opportunitiesServer'
import { isOppPeriod, type OpportunitiesData } from '@/lib/opportunities'

/**
 * GET /api/data/commercial/opportunities[?period=month|last_month|year] — los
 * clientes por etapa: contactados sin cotizar, cotizaciones abiertas y, del
 * periodo, las ganadas y las perdidas (lib/opportunities.ts).
 * Vendedor: lo suyo. Administrador: lo de todo el equipo (en pantalla puede
 * quedarse con lo suyo). En Litro trabaja una sola persona: ve todo lo de la
 * tienda, también lo de vendedores que quedaron en espera al bajar de Cubeta.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  const asked = req.nextUrl.searchParams.get('period')
  const period = isOppPeriod(asked) ? asked : 'month'
  const days = storeDays(ctx)
  const salesTeam = hasSalesTeam(ctx)

  try {
    const body: OpportunitiesData = {
      today: days.today,
      team: ctx.isAdmin && salesTeam,
      salesTeam,
      reports: hasReports(ctx),
      period,
      opportunities: await loadOpportunities(ctx, { owner: ctx.isAdmin ? null : ctx.uid, days, period }),
    }
    return NextResponse.json(body)
  } catch (error) {
    return serverError('GET /api/data/commercial/opportunities', error, 'Error al obtener las oportunidades')
  }
}
