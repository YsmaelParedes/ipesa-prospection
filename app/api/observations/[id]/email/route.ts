import { NextRequest, NextResponse } from 'next/server'
import { emailConfigured, sendEmail } from '@/lib/email'
import { requireOperator } from '@/lib/operators'
import { MAX_REPLY } from '@/lib/observations'
import { claimNotice, getObservation, observationDoneEmail, releaseNotice } from '@/lib/observationsServer'
import { siteOrigin } from '@/lib/siteOrigin'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'

type Ctx = { params: Promise<{ id: string }> }

/** POST /api/observations/[id]/email — { text? }: le avisa a quien la mandó que ya quedó. Una sola vez y solo si está Lista. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await requireOperator()
  if (user instanceof Response) return user
  const { id } = await params
  if (!isUUID(id)) return jsonError('Esta observación ya no existe', 404)
  const body = await readJson(req)
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (text.length > MAX_REPLY) return jsonError(`Tu línea es muy larga: el máximo son ${MAX_REPLY} letras`)
  if (!emailConfigured()) return jsonError('El correo no está configurado en este ambiente', 503)
  try {
    const observation = await getObservation(id)
    if (!observation) return jsonError('Esta observación ya no existe', 404)
    if (!observation.author) return jsonError('Quien la mandó ya no tiene cuenta en Matices', 409)
    if (observation.status !== 'lista') return jsonError('Primero márcala como Lista', 409)
    if (!(await claimNotice(id))) return jsonError('Ya se le había avisado', 409)
    try {
      const { author } = observation
      await sendEmail({
        to: [author.email],
        ...observationDoneEmail({ ...observation, name: author.name }, text, siteOrigin(req.nextUrl.origin)),
        idempotencyKey: `observation-${id}-${Date.now()}`,
      })
    } catch (error) {
      await releaseNotice(id)
      throw error
    }
    return NextResponse.json({ observation: await getObservation(id) })
  } catch (error) {
    return serverError('POST /api/observations/[id]/email', error, 'No se pudo enviar el correo. Intenta de nuevo.')
  }
}
