import { getServerSupabase } from './supabase-server'
import { normalizePhone, phoneVariants } from './phone'
import { byList } from './paged'

export type ContactSummary = {
  id: string
  name: string
  phone: string
  email: string | null
  company: string | null
  segment: string | null
  acquisition_channel: string | null
  wa_opt_out: boolean
}

const CONTACT_FIELDS = 'id, name, phone, email, company, segment, acquisition_channel, wa_opt_out'

/**
 * Busca los contactos de un conjunto de números (por id ya vinculado o por
 * teléfono, incluyendo formatos heredados 52…/521…) y los indexa por
 * teléfono normalizado de 10 dígitos.
 */
export async function contactsForPhones(storeId: string, phones: string[], contactIds: string[] = []): Promise<Map<string, ContactSummary>> {
  const supabase = getServerSupabase()
  const variants = [...new Set([...new Set(phones)].flatMap(phoneVariants))]
  const ids = [...new Set(contactIds)]
  // Si la consulta falla, la bandeja sale sin nombres en vez de no salir
  const find = (column: 'id' | 'phone', values: string[]) => byList<ContactSummary>(values, part =>
    supabase.from('contacts').select(CONTACT_FIELDS).eq('store_id', storeId).in(column, part))
    .catch(error => { console.error('[contactsForPhones]', error.message); return [] as ContactSummary[] })
  const [linked, found] = await Promise.all([find('id', ids), find('phone', variants)])
  const map = new Map<string, ContactSummary>()
  for (const c of [...linked, ...found]) {
    const key = normalizePhone(c.phone)
    if (!map.has(key)) map.set(key, c)
  }
  return map
}

export async function contactForPhone(storeId: string, phone: string, contactId?: string | null): Promise<ContactSummary | null> {
  const map = await contactsForPhones(storeId, [phone], contactId ? [contactId] : [])
  return map.get(phone) ?? (contactId ? [...map.values()].find(c => c.id === contactId) ?? null : null)
}
