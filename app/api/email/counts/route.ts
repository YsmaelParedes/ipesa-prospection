import { NextResponse } from 'next/server'
import { scheduledOf } from '@/lib/mail/later'
import { mailFailure, requireMail } from '@/lib/mail/server'

/** GET /api/email/counts — sin leer en Recibidos (y por pestaña) y en Spam, borradores y programados. */
export async function GET() {
  const m = await requireMail()
  if (m instanceof Response) return m
  try {
    const [counts, scheduled] = await Promise.all([m.client.counts(), scheduledOf(m.ctx.uid).catch(() => [])])
    return NextResponse.json({ ...counts, drafts: Math.max(0, counts.drafts - scheduled.length), scheduled: scheduled.length })
  } catch (error) {
    return mailFailure('GET /api/email/counts', error)
  }
}
