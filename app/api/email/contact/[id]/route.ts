import { NextResponse, type NextRequest } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { EMAIL_RE } from '@/lib/mail/mime'
import { mailFailure, requireMail } from '@/lib/mail/server'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * GET /api/email/contact/:id?page= — los correos de esta persona con un
 * contacto de su tienda (en la ficha). Se buscan en vivo en su Gmail u Outlook.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const m = await requireMail()
  if (m instanceof Response) return m
  const { id } = await params
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Contacto inválido' }, { status: 400 })
  const page = req.nextUrl.searchParams.get('page')
  if (page && page.length > 4000) return NextResponse.json({ error: 'Página inválida' }, { status: 400 })
  const { data: contact } = await getServerSupabase().from('contacts').select('email').eq('store_id', m.ctx.storeId).eq('id', id).maybeSingle()
  const email = (contact?.email ?? '').trim().toLowerCase()
  if (!email || !EMAIL_RE.test(email)) return NextResponse.json({ items: [], next: null, total: 0 })
  try {
    return NextResponse.json(await m.client.withPerson(email, page))
  } catch (error) {
    return mailFailure('GET /api/email/contact', error, 'No se pudieron cargar los correos')
  }
}
