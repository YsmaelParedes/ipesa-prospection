import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase, requireStore } from '@/lib/supabase-server'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'
import { COMMERCIAL_COLUMNS, getVisibleContact } from '@/lib/commercialServer'
import { mayEditFollowup } from '@/lib/followup'
import { OPEN_QUOTE_CLOSE_ERROR } from '@/lib/openQuote'
import { openQuotesOf } from '@/lib/openQuoteServer'

/**
 * POST /api/data/commercial/close-followup { contact_id }
 * Cierra el seguimiento pendiente de un contacto: ya no aparece en Hoy ni en
 * la Agenda. Conserva su estado, su responsable y su historial; vuelve al
 * flujo cuando alguien registra una actividad nueva. Con una cotización
 * abierta no se puede: primero se dice cómo terminó (409).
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
  const supabase = getServerSupabase()
  // Una cotización abierta no se cierra sin decir cómo terminó (la ficha lo pregunta antes)
  try {
    const { data: row, error } = await supabase.from('contacts').select('id, commercial_status')
      .eq('id', contactId).eq('store_id', ctx.storeId).maybeSingle()
    if (error) throw error
    if (row && (await openQuotesOf(ctx, [row])).get(row.id)?.open) return jsonError(OPEN_QUOTE_CLOSE_ERROR, 409)
  } catch (error) {
    return serverError('POST /api/data/commercial/close-followup', error, 'No se pudo cerrar el seguimiento')
  }

  const { data, error } = await supabase.from('contacts')
    .update({ next_action: null, next_action_at: null, updated_at: new Date().toISOString() })
    .eq('id', contactId).eq('store_id', ctx.storeId).select(COMMERCIAL_COLUMNS).maybeSingle()
  if (error) return serverError('POST /api/data/commercial/close-followup', error, 'No se pudo cerrar el seguimiento')
  return NextResponse.json({ contact: data })
}
