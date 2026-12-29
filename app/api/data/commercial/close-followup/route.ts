import { NextRequest, NextResponse } from 'next/server'
import { getDb, requireStore } from '@/lib/storeContext'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'
import { COMMERCIAL_COLUMNS, getVisibleContact } from '@/lib/commercialServer'
import { mayEditFollowup } from '@/lib/followup'

/**
 * POST /api/data/commercial/close-followup { contact_id }
 * Cierra el seguimiento pendiente de un contacto: ya no aparece en Hoy ni en
 * la Agenda. Conserva su estado, su responsable y su historial; vuelve al
 * flujo cuando alguien registra una actividad nueva. Si tiene una cotización
 * abierta, sigue en Oportunidades (arriba, entre las que no tienen seguimiento).
 */
export async function POST(req: NextRequest) {
  const ctx = await requireStore({ write: true })
  if (ctx instanceof Response) return ctx

  const body = await readJson(req)
  const contactId = body?.contact_id
  if (!isUUID(contactId)) return jsonError('Contacto inválido')
  const contact = await getVisibleContact(ctx, contactId)
  if (!contact) return jsonError('Contacto no encontrado', 404)
  if (!mayEditFollowup(ctx, contact.owner_id)) {
    return jsonError('Este contacto lo trabaja otra persona del equipo', 403)
  }
  const { data, error } = await getDb().from('contacts')
    .update({ next_action: null, next_action_at: null, updated_at: new Date().toISOString() })
    .eq('id', contactId).eq('store_id', ctx.storeId).select(COMMERCIAL_COLUMNS).maybeSingle()
  if (error) return serverError('POST /api/data/commercial/close-followup', error, 'No se pudo cerrar el seguimiento')
  return NextResponse.json({ contact: data })
}
