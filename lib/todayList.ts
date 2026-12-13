/**
 * La lista de Hoy (Comercial › Hoy, su número en el menú, el Inicio y la
 * Agenda): en qué parte va cada contacto. Funciones puras (navegador y
 * servidor); las consultas a la base que siguen esta misma regla están en
 * lib/todayListServer.ts y la función dashboard_queue de la base la repite
 * para el Inicio (tests/dashboard-queue-db.test.cjs).
 *
 *  · Pendientes: con seguimiento de hoy o vencido, sin «Número incorrecto».
 *  · Nuevos: prospectos con teléfono que nadie ha trabajado y sin fecha.
 *  · Para visita: sin teléfono y sin trabajar. Si ya tiene seguimiento para
 *    hoy o antes va en Pendientes, no en las dos.
 * Todas son de quien consulta o sin responsable.
 */

export type TodayPart = 'pend' | 'fresh' | 'visit'

export type TodayContact = {
  owner_id: string | null
  phone: string | null
  commercial_status: string
  next_action_at: string | null
  last_activity_at: string | null
}

/** Cuándo toca un seguimiento (día AAAA-MM-DD) respecto a hoy. */
export type DueWhen = 'late' | 'today' | 'later'
export const dueWhen = (day: string, today: string): DueWhen => (day < today ? 'late' : day === today ? 'today' : 'later')

/** Es de quien consulta o no tiene responsable (el primero que registra se lo queda). */
export const mineOrFree = (c: Pick<TodayContact, 'owner_id'>, uid: string) => !c.owner_id || c.owner_id === uid

/** Su seguimiento es de hoy o está vencido (sin importar de quién es). */
export const isDue = (c: Pick<TodayContact, 'next_action_at' | 'commercial_status'>, today: string) =>
  !!c.next_action_at && c.next_action_at <= today && c.commercial_status !== 'depurar'

/** En qué parte de la lista de Hoy de `uid` va el contacto (null: en ninguna). */
export function todayPart(c: TodayContact, uid: string, today: string): TodayPart | null {
  if (!mineOrFree(c, uid)) return null
  if (isDue(c, today)) return 'pend'
  if (c.last_activity_at) return null
  if (!c.phone) return 'visit'
  return !c.next_action_at && c.commercial_status === 'nuevo' ? 'fresh' : null
}
