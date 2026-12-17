import { NextRequest, NextResponse } from 'next/server'
import { getDb, requireStore } from '@/lib/storeContext'
import { isUUID, jsonError, serverError } from '@/lib/validation'

// DELETE /api/store/invitations/[id] — revoca una invitación pendiente (administradores)
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStore({ admin: true })
  if (ctx instanceof Response) return ctx

  const { id } = await params
  if (!isUUID(id)) return jsonError('Invitación no encontrada', 404)
  const { data, error } = await getDb().from('store_invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id).eq('store_id', ctx.storeId).is('accepted_at', null).is('revoked_at', null)
    .select('id')
  if (error) return serverError('DELETE /api/store/invitations/[id]', error, 'No se pudo revocar la invitación')
  if (!data?.length) return jsonError('Invitación no encontrada', 404)
  return NextResponse.json({ ok: true })
}
