import { NextResponse, type NextRequest } from 'next/server'
import { getServerSupabase } from '@/lib/supabase-server'
import { withContactSearch } from '@/lib/contactSearch'
import { requireMailStore } from '@/lib/mail/server'
import { serverError } from '@/lib/validation'

/** GET /api/email/suggest?q= — contactos de la tienda con correo, para el campo «Para». */
export async function GET(req: NextRequest) {
  const ctx = await requireMailStore()
  if (ctx instanceof Response) return ctx
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80)
  if (q.length < 2) return NextResponse.json({ contacts: [] })
  try {
    let query = getServerSupabase().from('contacts').select('id, name, email, company')
      .eq('store_id', ctx.storeId).neq('email', '').not('email', 'is', null)
    query = q.includes('@') ? query.ilike('email', `%${q.replace(/[%_\\]/g, '\\$&')}%`) : withContactSearch(query, q)
    const { data, error } = await query.order('name').limit(8)
    if (error) throw error
    return NextResponse.json({ contacts: (data ?? []).map(c => ({ id: c.id, name: c.name, email: String(c.email).trim().toLowerCase(), company: c.company ?? null })) })
  } catch (error) {
    return serverError('GET /api/email/suggest', error, 'No se pudieron buscar contactos')
  }
}
