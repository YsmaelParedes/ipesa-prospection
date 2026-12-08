import { NextResponse } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { matchContacts, mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'

/**
 * GET /api/email/threads/:id — la conversación sin los cuerpos (esos los da
 * /api/email/frame/:id), quiénes de ella están en Contactos y si está pospuesta.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMail()
  if (m instanceof Response) return m
  const { id } = await params
  if (!isProviderId(id)) return NextResponse.json({ error: 'Correo inválido' }, { status: 400 })
  try {
    const [thread, snoozed] = await Promise.all([
      m.client.thread(id),
      getServerSupabase().from('mail_snoozed').select('until').eq('user_id', m.ctx.uid).eq('item_id', id).maybeSingle(),
    ])
    const emails = thread.messages.flatMap(x => [x.from.email, ...x.replyTo.map(a => a.email), ...x.to.map(a => a.email), ...x.cc.map(a => a.email)])
      .filter(e => e && e !== m.account.email)
    const contacts = await matchContacts(m.ctx.storeId, emails).catch(() => ({}))
    return NextResponse.json({ ...thread, contacts, snoozedUntil: snoozed.data?.until ?? null })
  } catch (error) {
    return mailFailure('GET /api/email/threads', error, 'No se pudo abrir el correo')
  }
}
