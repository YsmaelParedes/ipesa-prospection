import { NextResponse, type NextRequest } from 'next/server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'
import { jsonError, readJson } from '@/lib/validation'

/** POST /api/email/move — { ids, to }: «Mover a» una etiqueta de Gmail o a una carpeta propia de Outlook. */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 100 || !body.ids.every(isProviderId)) return jsonError('Elige hasta 100 correos')
  if (!isProviderId(body.to)) return jsonError('Elige a dónde moverlos')
  try {
    await m.client.moveTo([...new Set(body.ids as string[])], body.to)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('POST /api/email/move', error, 'No se pudieron mover')
  }
}
