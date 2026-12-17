import { NextResponse, type NextRequest } from 'next/server'
import { uploadUrl } from '@/lib/mail/files'
import { requireMail } from '@/lib/mail/server'
import { MAX_ATTACHMENTS_BYTES } from '@/lib/mail/types'
import { HOUR, limitShared } from '@/lib/rateLimit'
import { jsonError, readJson, serverError } from '@/lib/validation'

/**
 * POST /api/email/uploads — { size } → { path, signedUrl, headers }: dónde subir un
 * adjunto antes de enviarlo (directo al almacenamiento, sin pasar por el servidor).
 */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  const size = Number(body?.size)
  if (!(size > 0)) return jsonError('Archivo vacío')
  if (size > MAX_ATTACHMENTS_BYTES[m.account.provider]) {
    return jsonError(`El archivo pasa de ${Math.round(MAX_ATTACHMENTS_BYTES[m.account.provider] / 1024 / 1024)} MB`)
  }
  if (!(await limitShared([{ key: `mail-upload:${m.ctx.uid}`, max: 200, windowMs: HOUR }]))) {
    return jsonError('Subiste muchos archivos seguidos. Espera un momento.', 429)
  }
  try {
    return NextResponse.json(await uploadUrl(m.ctx.uid, size))
  } catch (error) {
    return serverError('POST /api/email/uploads', error, 'No se pudo preparar la subida')
  }
}
