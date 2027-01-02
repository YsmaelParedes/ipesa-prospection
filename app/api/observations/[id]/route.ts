import { NextRequest, NextResponse } from 'next/server'
import { requireOperator } from '@/lib/operators'
import { MAX_NOTE, OBSERVATION_STATUSES, type ObservationStatus } from '@/lib/observations'
import { getObservation, updateObservation } from '@/lib/observationsServer'
import { isUUID, jsonError, parseFields, readJson, serverError, type Schema } from '@/lib/validation'

type Ctx = { params: Promise<{ id: string }> }

const SCHEMA: Schema = {
  status: { type: 'enum', values: OBSERVATION_STATUSES, label: 'El estado' },
  note: { type: 'text', max: MAX_NOTE, label: 'La nota' },
}
const NOT_FOUND = 'Esta observación ya no existe'

/** GET /api/observations/[id] — una sola, para abrirla desde el aviso del celular. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await requireOperator()
  if (user instanceof Response) return user
  const { id } = await params
  if (!isUUID(id)) return jsonError(NOT_FOUND, 404)
  try {
    const observation = await getObservation(id)
    return observation ? NextResponse.json({ observation }) : jsonError(NOT_FOUND, 404)
  } catch (error) {
    return serverError('GET /api/observations/[id]', error, 'No se pudo cargar la observación')
  }
}

/** PATCH /api/observations/[id] — { status?, note? } */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requireOperator()
  if (user instanceof Response) return user
  const { id } = await params
  if (!isUUID(id)) return jsonError(NOT_FOUND, 404)
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const parsed = parseFields(body, SCHEMA, { partial: true })
  if (!parsed.ok) return jsonError(parsed.error)
  const change = parsed.data as { status?: ObservationStatus; note?: string }
  if (!Object.keys(change).length) return jsonError('No hay nada que cambiar')
  try {
    const observation = await updateObservation(id, change)
    return observation ? NextResponse.json({ observation }) : jsonError(NOT_FOUND, 404)
  } catch (error) {
    return serverError('PATCH /api/observations/[id]', error, 'No se pudo guardar el cambio')
  }
}
