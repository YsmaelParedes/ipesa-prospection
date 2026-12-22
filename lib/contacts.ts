import { getDb } from './storeContext'
import { parseFields, type ParseResult } from './validation'
import { CONTACT_SCHEMA } from './contactSchema'
import { normalizePhone } from './phone'
import { isOptOutMessage } from './whatsappSafety'
import { markOptOut } from './whatsappQuota'
import { byList, fetchPaged, fewAtATime } from './paged'
import { reportError } from './errorReport'

/** Columnas que se devuelven al cliente (sin columnas heredadas sin uso). */
export const CONTACT_COLUMNS = 'id, name, phone, email, company, address, postal_code, colonia, zone, segment, acquisition_channel, wa_opt_out, line_type, owner_id, commercial_status, next_action, next_action_at, last_activity_at, last_result, last_note, no_answer_streak, priority, potential_monthly, origin, created_at, updated_at'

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
 * registrado después. El contacto ya quedó guardado: si esto falla se reporta
 * y no se le muestra un error a la persona.
 */
export async function linkWhatsAppMessages(storeId: string, contacts: { id: string; phone: string | null }[]) {
  try { await linkMessages(storeId, contacts) } catch (error) {
    console.error('[linkWhatsAppMessages]', (error as { message?: string })?.message ?? error)
    reportError({ source: 'server', context: 'linkWhatsAppMessages', error, storeId })
  }
}

async function linkMessages(storeId: string, contacts: { id: string; phone: string | null }[]) {
  const phoneOf = (c: { phone: string | null }) => normalizePhone(c.phone)
  const unlinked = (phones: string[]) => byList<{ phone: string }>(phones, part => fetchPaged((from, to) =>
    getDb().from('whatsapp_messages').select('phone')
      .eq('store_id', storeId).is('contact_id', null).in('phone', part)
      .order('id', { ascending: true }).range(from, to), 200000))
  const withPhone = contacts.filter(c => c.phone)
  // Casi ninguno tiene mensajes sueltos: se pregunta por todos juntos y solo se tocan esos
  const pending = new Set((await unlinked(withPhone.map(phoneOf))).map(m => m.phone))
  await fewAtATime(withPhone.filter(c => pending.has(phoneOf(c))), async c => {
    const { data, error } = await getDb()
      .from('whatsapp_messages')
      .update({ contact_id: c.id })
      .eq('store_id', storeId)
      .eq('phone', phoneOf(c))
      .is('contact_id', null)
      .select('direction, body')
    if (error) throw error
    const askedOut = (data ?? []).some(m => m.direction === 'inbound' && typeof m.body === 'string' && isOptOutMessage(m.body))
    if (askedOut) await markOptOut(storeId, c.id)
  })
}
