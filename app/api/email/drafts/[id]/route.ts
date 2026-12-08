import { NextResponse } from 'next/server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'

/** GET /api/email/drafts/:id — el borrador, para seguir escribiéndolo. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMail()
  if (m instanceof Response) return m
  const { id } = await params
  if (!isProviderId(id)) return NextResponse.json({ error: 'Borrador inválido' }, { status: 400 })
  try {
    return NextResponse.json(await m.client.draft(id))
  } catch (error) {
    return mailFailure('GET /api/email/drafts', error, 'No se pudo abrir el borrador')
  }
}

/** DELETE /api/email/drafts/:id — descartar el borrador. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const { id } = await params
  if (!isProviderId(id)) return NextResponse.json({ error: 'Borrador inválido' }, { status: 400 })
  try {
    await m.client.deleteDraft(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('DELETE /api/email/drafts', error, 'No se pudo descartar el borrador')
  }
}
