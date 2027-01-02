/**
 * Quién opera la plataforma (solo servidor): las cuentas de la tabla
 * platform_admins. Ven las observaciones de todas las tiendas y reciben los
 * avisos de errores. Para agregar a alguien basta con su renglón en la tabla.
 */
import { getDb, requireUser, type SessionUser } from './storeContext'
import { configureWebPush, sendPushToSubscriptions, type PushOptions, type PushPayload } from './push'
import { jsonError } from './validation'

const TTL = 60_000
let cache: { at: number; ids: string[] } | null = null

/** Lanza si la base no contesta: quien llama decide si eso cierra la puerta. */
export async function operatorIds(): Promise<string[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.ids
  const { data, error } = await getDb().from('platform_admins').select('user_id')
  if (error) throw error
  const ids = (data ?? []).map(a => a.user_id as string)
  cache = { at: Date.now(), ids }
  return ids
}

export const isOperator = async (userId: string) => (await operatorIds()).includes(userId)

/** Solo el operador. A los demás se les contesta como si la ruta no existiera. */
export async function requireOperator(): Promise<SessionUser | Response> {
  const user = await requireUser()
  if (user instanceof Response) return user
  try {
    return await isOperator(user.id) ? user : jsonError('No encontrado', 404)
  } catch (error) {
    console.error('[requireOperator]', (error as Error)?.message ?? error)
    return jsonError('No se pudo comprobar tu acceso', 500)
  }
}

/** Aviso a todos los dispositivos de los operadores. Devuelve a cuántos llegó. */
export async function pushToOperators(payload: PushPayload, opts: PushOptions): Promise<number> {
  const ids = await operatorIds()
  if (!ids.length || !configureWebPush()) return 0
  const { data: subs, error } = await getDb().from('push_subscriptions').select('endpoint, p256dh, auth').in('user_id', ids)
  if (error) throw error
  return subs?.length ? (await sendPushToSubscriptions(subs, payload, opts)).sent : 0
}
