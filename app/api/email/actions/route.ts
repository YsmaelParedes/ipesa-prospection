import { NextResponse, type NextRequest } from 'next/server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { parseAction } from '@/lib/mail/validate'
import { jsonError, readJson } from '@/lib/validation'

/** POST /api/email/actions — { ids, action }: leído, destacar, archivar, papelera, spam… en uno o varios. */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const parsed = parseAction(body)
  if (!parsed.ok) return jsonError(parsed.error)
  try {
    await m.client.act(parsed.value.ids, parsed.value.action)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('POST /api/email/actions', error, 'No se pudo hacer el cambio')
  }
}
