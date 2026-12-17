import { NextResponse, type NextRequest } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { readUploads, removeUploads } from '@/lib/mail/files'
import { LATER_LIMIT, parseLater } from '@/lib/mail/later'
import { buildOutgoing } from '@/lib/mail/provider'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { parseCompose } from '@/lib/mail/validate'
import { DAY, HOUR, limitShared } from '@/lib/rateLimit'
import { jsonError, readJson } from '@/lib/validation'
import { clockChanged } from '@/lib/clock'

export const maxDuration = 120

/**
 * POST /api/email/schedule — { …correo, sendAt }: «Programar envío». El
 * correo completo (con adjuntos) queda como borrador en Gmail u Outlook y la
 * base guarda solo su id y la hora; el reloj de cada minuto lo envía.
 */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const sendAt = parseLater(body.sendAt)
  if (!sendAt) return jsonError('Elige una hora de al menos un minuto adelante y dentro del próximo año')
  const parsed = parseCompose(body, m.account.provider, { sending: true })
  if (!parsed.ok) return jsonError(parsed.error)
  if (!(await limitShared([
    { key: `mail-send:${m.ctx.uid}`, max: 60, windowMs: HOUR },
    { key: `mail-send-day:${m.ctx.uid}`, max: 400, windowMs: DAY },
  ]))) return jsonError('Enviaste muchos correos seguidos. Espera un rato antes de mandar más.', 429)
  const db = getServerSupabase()
  const { count } = await db.from('mail_scheduled').select('id', { count: 'exact', head: true }).eq('user_id', m.ctx.uid)
  if ((count ?? 0) >= LATER_LIMIT) return jsonError(`Puedes tener hasta ${LATER_LIMIT} correos programados`)
  try {
    const files = await readUploads(m.ctx.uid, parsed.value.attachments)
    const out = await buildOutgoing(m.client, parsed.value, m.ctx.store.timezone)
    const draftId = await m.client.prepareScheduled(parsed.value, out, files)
    const { error } = await db.from('mail_scheduled')
      .upsert({ user_id: m.ctx.uid, draft_id: draftId, send_at: sendAt.toISOString(), status: 'pending', error: null }, { onConflict: 'user_id,draft_id' })
    if (error) throw error
    clockChanged()
    await removeUploads(m.ctx.uid, parsed.value.attachments.map(a => a.path))
    return NextResponse.json({ ok: true, draftId, sendAt: sendAt.toISOString() })
  } catch (error) {
    if (error instanceof Error && /Adjunto inválido|No encontramos un adjunto/.test(error.message)) return jsonError(error.message)
    return mailFailure('POST /api/email/schedule', error, 'No se pudo programar el correo')
  }
}
