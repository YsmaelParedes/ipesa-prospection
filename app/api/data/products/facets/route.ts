import { NextResponse } from 'next/server'
import { getDb, requireStore } from '@/lib/storeContext'
import { serverError } from '@/lib/validation'
import type { ProductFacets } from '@/lib/products'

/** GET /api/data/products/facets — categorías (y cuántos productos tiene cada una), marcas y unidades que ya usa la tienda (vistas, filtros y formulario). */
export async function GET() {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  try {
    const { data, error } = await getDb().rpc('product_facets', { p_store: ctx.storeId })
    if (error) throw error
    return NextResponse.json(data as ProductFacets)
  } catch (error) {
    return serverError('GET /api/data/products/facets', error, 'No se pudieron cargar las categorías')
  }
}
