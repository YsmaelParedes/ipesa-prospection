import { NextResponse, type NextRequest } from 'next/server'
import { readUploads, removeUploads } from '@/lib/mail/files'
import { buildOutgoing } from '@/lib/mail/provider'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { parseCompose } from '@/lib/mail/validate'
import { DAY, HOUR, limitShared } from '@/lib/rateLimit'
import { jsonError, readJson } from '@/lib/validation'

export const maxDuration = 120

/**
 * POST /api/email/send — envía desde la cuenta de la persona: el texto, la
 * cita (si responde o reenvía) y los adjuntos que subió. «Deshacer» ya pasó
 * en el navegador: cuando esto llega, se envía.
 */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const parsed = parseCompose(body, m.account.provider, { sending: true })
  if (!parsed.ok) return jsonError(parsed.error)
  // Freno contra envíos masivos desde una cuenta (Gmail y Outlook también tienen los suyos)
  if (!(await limitShared([
    { key: `mail-send:${m.ctx.uid}`, max: 60, windowMs: HOUR },
    { key: `mail-send-day:${m.ctx.uid}`, max: 400, windowMs: DAY },
  ]))) return jsonError('Enviaste muchos correos seguidos. Espera un rato antes de mandar más.', 429)
  try {
    const files = await readUploads(m.ctx.uid, parsed.value.attachments)
    const out = await buildOutgoing(m.client, parsed.value, m.ctx.store.timezone)
    await m.client.send(parsed.value, out, files)
    await removeUploads(m.ctx.uid, parsed.value.attachments.map(a => a.path))
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof Error && /Adjunto inválido|No encontramos un adjunto/.test(error.message)) return jsonError(error.message)
    return mailFailure('POST /api/email/send', error, 'No se pudo enviar el correo')
  }
}
