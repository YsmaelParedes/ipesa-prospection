import { NextResponse, type NextRequest } from 'next/server'
import { DAY_RE } from '@/lib/mail/dates'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { jsonError, readJson } from '@/lib/validation'

/** GET /api/email/autoreply — la respuesta automática (vacaciones) de su Gmail u Outlook. */
export async function GET() {
  const m = await requireMail()
  if (m instanceof Response) return m
  try {
    return NextResponse.json({ autoReply: await m.client.autoReply(m.ctx.store.timezone) })
  } catch (error) {
    return mailFailure('GET /api/email/autoreply', error, 'No se pudo cargar la respuesta automática')
  }
}

/** PUT /api/email/autoreply — { enabled, start, end, subject, message, contactsOnly } */
export async function PUT(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const b = await readJson(req)
  if (!b) return jsonError('Cuerpo de solicitud inválido')
  const day = (v: unknown) => v === null || v === undefined || v === '' ? null : typeof v === 'string' && DAY_RE.test(v) ? v : undefined
  const start = day(b.start), end = day(b.end)
  if (start === undefined || end === undefined) return jsonError('Revisa las fechas')
  if (start && end && end < start) return jsonError('El último día no puede ser antes del primero')
  const subject = typeof b.subject === 'string' ? b.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : ''
  const message = typeof b.message === 'string' ? b.message.replace(/\r\n/g, '\n').slice(0, 4000) : ''
  const enabled = b.enabled === true
  if (enabled && !message.trim()) return jsonError('Escribe el mensaje de la respuesta automática')
  // Outlook programa con primer y último día juntos
  if (enabled && m.account.provider === 'microsoft' && !!start !== !!end) return jsonError('En Outlook elige el primer y el último día, o ninguno')
  try {
    await m.client.setAutoReply({ enabled, start, end, subject, message, contactsOnly: b.contactsOnly === true }, m.ctx.store.timezone)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('PUT /api/email/autoreply', error, 'No se pudo guardar la respuesta automática')
  }
}
