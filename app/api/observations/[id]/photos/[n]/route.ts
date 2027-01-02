import { NextRequest, NextResponse } from 'next/server'
import { requireOperator } from '@/lib/operators'
import { readPhoto } from '@/lib/observationsServer'
import { isUUID, jsonError, serverError } from '@/lib/validation'

type Ctx = { params: Promise<{ id: string; n: string }> }

/**
 * GET /api/observations/[id]/photos/[n] — la foto, solo para el operador. Pasa
 * por aquí y no con una dirección firmada: la política de contenido del sitio
 * no deja mostrar imágenes del almacén.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await requireOperator()
  if (user instanceof Response) return user
  const { id, n } = await params
  if (!isUUID(id) || !/^[0-2]$/.test(n)) return jsonError('Esta foto ya no existe', 404)
  try {
    const photo = await readPhoto(id, Number(n))
    if (!photo) return jsonError('Esta foto ya no existe', 404)
    return new NextResponse(photo, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' },
    })
  } catch (error) {
    return serverError('GET /api/observations/[id]/photos/[n]', error, 'No se pudo abrir la foto')
  }
}
