import { NextRequest, NextResponse } from 'next/server'
import { storeDays } from '@/lib/storeActivity'
import { getServerSupabase, getStoreMembers, requireStore } from '@/lib/supabase-server'
import { isUUID, jsonError, serverError } from '@/lib/validation'
import { COMMERCIAL_COLUMNS, getVisibleContact } from '@/lib/commercialServer'

type Ctx = { params: Promise<{ id: string }> }

/**
 * GET /api/data/commercial/contacts/[id] — ficha comercial de un contacto:
 * datos y responsable. Cualquiera del equipo registra; al hacerlo se queda con él.
 */
export async function GET(_req: NextRequest, { params }: Ctx) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  const { id } = await params
  if (!isUUID(id) || !(await getVisibleContact(ctx, id))) return jsonError('Contacto no encontrado', 404)

  try {
    const [{ data, error }, members] = await Promise.all([
      getServerSupabase().from('contacts').select(COMMERCIAL_COLUMNS).eq('id', id).eq('store_id', ctx.storeId).maybeSingle(),
      getStoreMembers(ctx.storeId).catch(() => []),
    ])
    if (error) throw error
    if (!data) return jsonError('Contacto no encontrado', 404)
    const contact = data as unknown as { owner_id: string | null }
    const active = members.filter(m => m.status === 'active')
    return NextResponse.json({
      today: storeDays(ctx).today,
      contact: { ...contact, owner_name: contact.owner_id ? (members.find(m => m.user_id === contact.owner_id)?.display_name ?? 'Usuario') : null },
      canWork: true,
      team: ctx.isAdmin ? active.map(m => ({ user_id: m.user_id, name: m.display_name, role: m.role })) : [],
    })
  } catch (error) {
    return serverError('GET /api/data/commercial/contacts/[id]', error, 'No se pudo abrir el contacto')
  }
}
