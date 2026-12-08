import { NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'
import { DAY, HOUR, limitShared } from '@/lib/rateLimit'
import { jsonError, serverError } from '@/lib/validation'

type Params = { params: Promise<{ id: string }> }

/** POST /api/email/scheduled/:draftId — «Enviar ahora» un programado (también para reintentar uno que falló). */
export async function POST(_req: Request, { params }: Params) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const { id } = await params
  if (!isProviderId(id)) return jsonError('Borrador inválido')
  if (!(await limitShared([
    { key: `mail-send:${m.ctx.uid}`, max: 60, windowMs: HOUR },
    { key: `mail-send-day:${m.ctx.uid}`, max: 400, windowMs: DAY },
  ]))) return jsonError('Enviaste muchos correos seguidos. Espera un rato antes de mandar más.', 429)
  const db = getServerSupabase()
  const { data: claimed, error } = await db.from('mail_scheduled').update({ status: 'sending', error: null })
    .eq('user_id', m.ctx.uid).eq('draft_id', id).neq('status', 'sending').select('id')
  if (error) return serverError('POST /api/email/scheduled', error, 'No se pudo enviar')
  if (!claimed?.length) return jsonError('Ese correo ya se está enviando o ya no está programado', 409)
  try {
    await m.client.sendDraft(id)
    await db.from('mail_scheduled').delete().eq('id', claimed[0].id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    await db.from('mail_scheduled').update({ status: 'failed', error: 'provider' }).eq('id', claimed[0].id)
    return mailFailure('POST /api/email/scheduled', error, 'No se pudo enviar el correo')
  }
}

/** DELETE /api/email/scheduled/:draftId — «Cancelar envío»: ya no sale; queda en Borradores. */
export async function DELETE(_req: Request, { params }: Params) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const { id } = await params
  if (!isProviderId(id)) return jsonError('Borrador inválido')
  // Solo se cancela si todavía no empezó a enviarse
  const { data, error } = await getServerSupabase().from('mail_scheduled').delete()
    .eq('user_id', m.ctx.uid).eq('draft_id', id).neq('status', 'sending').select('id')
  if (error) return serverError('DELETE /api/email/scheduled', error, 'No se pudo cancelar el envío')
  if (!data?.length) return jsonError('Ese correo ya se está enviando o ya no está programado', 409)
  return NextResponse.json({ ok: true })
}
