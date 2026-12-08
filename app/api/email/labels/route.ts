import { NextResponse, type NextRequest } from 'next/server'
import { mailFailure, requireMail } from '@/lib/mail/server'
import { jsonError, readJson } from '@/lib/validation'

/** GET /api/email/labels — etiquetas de Gmail, o categorías y carpetas propias de Outlook. */
export async function GET() {
  const m = await requireMail()
  if (m instanceof Response) return m
  try {
    return NextResponse.json({ labels: await m.client.labels() })
  } catch (error) {
    return mailFailure('GET /api/email/labels', error, 'No se pudieron cargar tus etiquetas')
  }
}

/** POST /api/email/labels — { name, kind }: crea una etiqueta (Gmail), categoría o carpeta (Outlook). */
export async function POST(req: NextRequest) {
  const m = await requireMail({ write: true })
  if (m instanceof Response) return m
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  const name = typeof body.name === 'string' ? body.name.replace(/[\r\n\t]+/g, ' ').trim() : ''
  if (!name || name.length > 100) return jsonError('Escribe un nombre de hasta 100 caracteres')
  const kind = m.account.provider === 'google' ? 'label' : body.kind === 'folder' ? 'folder' : 'category'
  try {
    return NextResponse.json({ label: await m.client.createLabel(name, kind) })
  } catch (error) {
    return mailFailure('POST /api/email/labels', error, 'No se pudo crear')
  }
}
