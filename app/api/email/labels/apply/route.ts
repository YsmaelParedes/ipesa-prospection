import { NextResponse, type NextRequest } from 'next/server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { isProviderId } from '@/lib/mail/validate'
import { jsonError, readJson } from '@/lib/validation'

/** Etiquetas de Gmail (ids) o categorías de Outlook (nombres). */
const isLabelList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= 50 && v.every(x => typeof x === 'string' && x.length > 0 && x.length <= 255 && !/[\r\n]/.test(x))

/** POST /api/email/labels/apply — { ids, add, remove }: poner y quitar etiquetas o categorías. */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 100 || !body.ids.every(isProviderId)) return jsonError('Elige hasta 100 correos')
  const add = body.add ?? [], remove = body.remove ?? []
  if (!isLabelList(add) || !isLabelList(remove)) return jsonError('Etiquetas inválidas')
  try {
    await m.client.applyLabels([...new Set(body.ids as string[])], add, remove)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return mailFailure('POST /api/email/labels/apply', error, 'No se pudieron cambiar las etiquetas')
  }
}
