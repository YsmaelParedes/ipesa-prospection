import { NextResponse, type NextRequest } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { LATER_LIMIT, parseLater } from '@/lib/mail/later'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { byList } from '@/lib/paged'
import { isProviderId } from '@/lib/mail/validate'
import { jsonError, readJson } from '@/lib/validation'
import { clockChanged } from '@/lib/clock'

const idsOf = (body: Record<string, unknown>) =>
  Array.isArray(body.ids) && body.ids.length > 0 && body.ids.length <= 50 && body.ids.every(isProviderId) ? [...new Set(body.ids as string[])] : null

/**
 * POST /api/email/snooze — { ids, until }: «Posponer». Sale de Recibidos
 * (se archiva en Gmail u Outlook) y vuelve sola a la hora elegida.
 */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const ids = idsOf(body)
  if (!ids) return jsonError('Elige hasta 50 correos')
  const until = parseLater(body.until)
  if (!until) return jsonError('Elige una hora de al menos un minuto adelante y dentro del próximo año')
  const db = getServerSupabase()
  const { count } = await db.from('mail_snoozed').select('id', { count: 'exact', head: true }).eq('user_id', m.ctx.uid)
  if ((count ?? 0) + ids.length > LATER_LIMIT) return jsonError(`Puedes tener hasta ${LATER_LIMIT} correos pospuestos`)
  try {
    await m.client.act(ids, 'archive')
    const { error } = await db.from('mail_snoozed')
      .upsert(ids.map(id => ({ user_id: m.ctx.uid, item_id: id, until: until.toISOString() })), { onConflict: 'user_id,item_id' })
    if (error) throw error
    clockChanged()
    return NextResponse.json({ ok: true, until: until.toISOString() })
  } catch (error) {
    return mailFailure('POST /api/email/snooze', error, 'No se pudo posponer')
  }
}

/** DELETE /api/email/snooze — { ids }: «Dejar de posponer»: vuelve a Recibidos ahora. */
export async function DELETE(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const ids = idsOf(body)
  if (!ids) return jsonError('Elige hasta 50 correos')
  try {
    await byList(ids, part => getServerSupabase().from('mail_snoozed').delete().eq('user_id', m.ctx.uid).in('item_id', part))
    await m.client.act(ids, 'inbox')
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('DELETE /api/email/snooze', error, 'No se pudo regresar a Recibidos')
  }
}
