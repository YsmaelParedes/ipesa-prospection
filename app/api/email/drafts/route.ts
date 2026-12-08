import { NextResponse, type NextRequest } from 'next/server'
import { buildOutgoing } from '@/lib/mail/provider'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { parseCompose } from '@/lib/mail/validate'
import { jsonError, readJson } from '@/lib/validation'

/**
 * POST /api/email/drafts — guarda (o actualiza) el borrador en Gmail u
 * Outlook mientras la persona escribe. Los adjuntos se suben al enviar.
 */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const parsed = parseCompose(body, m.account.provider, { sending: false })
  if (!parsed.ok) return jsonError(parsed.error)
  try {
    const out = await buildOutgoing(m.client, parsed.value, m.ctx.store.timezone)
    const draftId = await m.client.saveDraft(parsed.value, out)
    return NextResponse.json({ draftId, savedAt: new Date().toISOString() })
  } catch (error) {
    return mailFailure('POST /api/email/drafts', error, 'No se pudo guardar el borrador')
  }
}
