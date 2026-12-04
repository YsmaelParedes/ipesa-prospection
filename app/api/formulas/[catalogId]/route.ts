import { withServerTiming } from '@/lib/serverTiming'
import { NextRequest, NextResponse } from 'next/server'
import { requireStore } from '@/lib/supabase-server'
import { loadCatalog, searchFamilies } from '@/lib/formulas'
import { jsonError, serverError } from '@/lib/validation'

async function GETImpl(req: NextRequest, { params }: { params: Promise<{ catalogId: string }> }) {
  const ctx = await requireStore({ module: 'formulas' })
  if (ctx instanceof Response) return ctx

  try {
    const { catalogId } = await params
    const catalog = loadCatalog(catalogId)
    if (!catalog) return jsonError('Catálogo no encontrado', 404)

    const q = (req.nextUrl.searchParams.get('q') ?? '').slice(0, 80)
    // Tarjetas del abanico por página: 12 de inicio, «Ver más tarjetas» pide más (tope 60).
    const limitParam = Number(req.nextUrl.searchParams.get('limit'))
    const limit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 60) : 12
    const { total, families } = searchFamilies(catalog, q, limit)

    // Solo lo que la UI usa: se omite `raw` (valores originales del PDF) para
    // aligerar la respuesta.
    const body = families.map(f => ({
      code: f.code,
      colors: f.colors.map(c => ({
        code: c.code,
        name: c.name,
        base: c.base,
        swatch: c.swatch,
        match: c.match,
        colourants: c.colourants.map(({ code, shotsPerLiter, mlPerLiter, needsReview }) => ({ code, shotsPerLiter, mlPerLiter, needsReview })),
      })),
    }))

    return NextResponse.json(
      { id: catalog.id, productLine: catalog.productLine, fandeck: catalog.fandeck, colorCount: catalog.colorCount, familyCount: total, families: body },
      // La caché en memoria del cliente identifica al usuario y la tienda.
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error) {
    return serverError('GET /api/formulas/:catalogId', error, 'Error al obtener el catálogo')
  }
}

export const GET = withServerTiming(GETImpl)
