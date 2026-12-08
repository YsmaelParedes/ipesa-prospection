/**
 * Programados y pospuestos (solo servidor). En la base va solo el id del
 * borrador o de la conversación y la hora; el correo sigue en Gmail u Outlook.
 */
import { getServerSupabase } from '../supabase-server'

export type ScheduledRow = { id: string; draft_id: string; send_at: string; status: 'pending' | 'sending' | 'failed'; error: string | null }
export type SnoozedRow = { id: string; item_id: string; until: string }

/** Lo que puede tener programado o pospuesto una persona. */
export const LATER_LIMIT = 100

export async function scheduledOf(uid: string): Promise<ScheduledRow[]> {
  const { data, error } = await getServerSupabase().from('mail_scheduled').select('id, draft_id, send_at, status, error')
    .eq('user_id', uid).order('send_at', { ascending: true }).limit(LATER_LIMIT)
  if (error) throw error
  return (data ?? []) as ScheduledRow[]
}

export async function snoozedOf(uid: string): Promise<SnoozedRow[]> {
  const { data, error } = await getServerSupabase().from('mail_snoozed').select('id, item_id, until')
    .eq('user_id', uid).order('until', { ascending: true }).limit(LATER_LIMIT)
  if (error) throw error
  return (data ?? []) as SnoozedRow[]
}

/** Una hora válida para programar o posponer: al menos un minuto adelante y a lo más un año. */
export function parseLater(v: unknown, now = Date.now()): Date | null {
  if (typeof v !== 'string' || v.length > 40) return null
  const t = Date.parse(v)
  if (!Number.isFinite(t) || t < now + 50_000 || t > now + 366 * 86_400_000) return null
  return new Date(t)
}
