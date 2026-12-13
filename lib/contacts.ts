import { getServerSupabase } from './supabase-server'
import { parseFields, type ParseResult } from './validation'
import { CONTACT_SCHEMA } from './contactSchema'
import { normalizePhone } from './phone'
import { isOptOutMessage } from './whatsappSafety'
import { markOptOut } from './whatsappQuota'

/** Columnas que se devuelven al cliente (sin columnas heredadas sin uso). */
export const CONTACT_COLUMNS = 'id, name, phone, email, company, address, postal_code, colonia, zone, segment, acquisition_channel, wa_opt_out, line_type, owner_id, commercial_status, next_action, next_action_at, last_note, priority, potential_monthly, origin, created_at, updated_at'

/** Columnas editables de `contacts` (lista blanca + validación); viven en lib/contactSchema para que el navegador use los mismos límites. */
export { CONTACT_SCHEMA }

/**
 * Valida un contacto y normaliza el teléfono al formato canónico de 10
 * dígitos. Sin teléfono el contacto queda "Para visita" y necesita dirección
 * (al importar listas el teléfono sigue siendo obligatorio: es la llave para
 * no duplicar).
 */
export function parseContact(body: Record<string, unknown>, partial = false, opts: { requirePhone?: boolean } = {}): ParseResult {
  const parsed = parseFields(body, CONTACT_SCHEMA, { partial })
  if (!parsed.ok) return parsed
  if ('phone' in parsed.data) {
    const raw = parsed.data.phone as string | null
    if (raw === null || !raw.trim()) {
      parsed.data.phone = null
    } else {
      const phone = normalizePhone(raw)
      if (phone.length !== 10) return { ok: false, error: 'El teléfono debe tener 10 dígitos' }
      parsed.data.phone = phone
    }
  }
  if (!partial && !parsed.data.phone) {
    if (opts.requirePhone) return { ok: false, error: 'El teléfono es obligatorio' }
    if (!String(parsed.data.address ?? '').trim()) return { ok: false, error: 'Escribe el teléfono o, si no tiene, la dirección para visitarlo' }
  }
  return parsed
}

export function duplicateContactMessage(dbMessage = ''): string {
  const field = dbMessage.includes('phone') ? 'número de teléfono' : dbMessage.includes('email') ? 'correo' : 'dato'
  return `Ya existe un contacto con este ${field}`
}

/**
 * Vincula a los contactos recién creados/editados los mensajes de WhatsApp
 * de su número que llegaron cuando aún no estaban registrados. Si en esos
 * mensajes pidió la baja («BAJA», «STOP», botón «Detener promociones»), el
 * contacto nace dado de baja: así no le llegan campañas por haberlo
 * registrado después.
 */
export async function linkWhatsAppMessages(storeId: string, contacts: { id: string; phone: string | null }[]) {
  await Promise.all(contacts.filter(c => c.phone).map(async c => {
    const { data } = await getServerSupabase()
      .from('whatsapp_messages')
      .update({ contact_id: c.id })
      .eq('store_id', storeId)
      .eq('phone', normalizePhone(c.phone))
      .is('contact_id', null)
      .select('direction, body')
    const askedOut = (data ?? []).some(m => m.direction === 'inbound' && typeof m.body === 'string' && isOptOutMessage(m.body))
    if (askedOut) await markOptOut(storeId, c.id)
  }))
}
