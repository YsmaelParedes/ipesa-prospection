/**
 * El reloj de las tareas automáticas sin despertar a la base.
 *
 * La base de Amplify se duerme a los 5 minutos sin uso y el plan incluye unas
 * horas al mes: preguntarle cada minuto si ya toca algo la tendría despierta
 * siempre y las acabaría antes de tiempo. Por eso se publica en
 * /reloj.txt cuándo toca lo siguiente, guardado en la red de Amplify: el
 * Worker (workers/avisos) lo lee cada minuto sin tocar ni el servidor ni la
 * base, y solo llama a /api/cron/reminders cuando llega esa hora.
 *
 * Quien programa algo con hora (recordatorio, correo programado o pospuesto,
 * avisos de correo) llama a clockChanged() para que se vuelva a calcular.
 */
import { revalidateTag } from 'next/cache'
import { getDb } from './database'
import { DEFAULT_TZ, naiveIso, zonedIso } from './datetime'
import { byList } from './paged'
import { reportErrorNow } from './errorReport'

export const CLOCK_TAG = 'reloj'
/** No hay nada con hora. */
export const CLOCK_IDLE = 'nada'
/** No se sabe: que el Worker llame a la app, que lo hace y lo vuelve a calcular. */
export const CLOCK_NOW = 'ahora'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** Lo que sigue pendiente tanto después de su hora está fallando: se reintenta cada hora, no cada minuto. */
const STUCK_AFTER = 10 * MINUTE

/** La siguiente hora en punto (todo lo que se revisa cada hora cae junto y despierta a la base una sola vez). */
export const nextHour = (now: number) => (Math.floor(now / HOUR) + 1) * HOUR

/** Cuándo revisar otra vez el correo nuevo: cada hora en punto de 8 a 20 h, hora de México. */
export function nextMailCheck(now: number): number {
  let at = nextHour(now)
  for (let i = 0; i < 24; i++, at += HOUR) {
    const hour = Number(zonedIso(new Date(at)).slice(11, 13))
    if (hour >= 8 && hour <= 20) return at
  }
  return at
}

type DueRows = {
  reminders: { reminder_date: string; stores: { timezone: string | null } | null }[]
  /** Horas con zona: correos programados, pospuestos y la siguiente revisión de correo (null = nunca revisado). */
  moments: (string | null)[]
}

/** La hora de lo siguiente que toca, o null si no hay nada. */
export function nextDue({ reminders, moments }: DueRows, now: number): number | null {
  const times = moments.map(m => m === null ? now : Date.parse(m))
  for (const r of reminders) {
    // reminder_date es la hora local de su tienda: se mide contra el "ahora" de esa misma zona
    const local = zonedIso(new Date(now), r.stores?.timezone || DEFAULT_TZ)
    times.push(now - now % 1000 + Date.parse(`${naiveIso(r.reminder_date)}Z`) - Date.parse(`${local}Z`))
  }
  const next = times.filter(Number.isFinite).map(at => at < now - STUCK_AFTER ? nextHour(now) : at)
  return next.length ? Math.min(...next) : null
}

/** Lo pendiente con hora, con el mismo criterio que sendDueReminders y runMailJobs. */
async function pendingRows(): Promise<DueRows> {
  const db = getDb()
  const [reminders, scheduled, snoozed, accounts] = await Promise.all([
    // La hora local depende de la tienda: se traen varios y nextDue los compara con la suya
    db.from('reminders').select('reminder_date, stores(timezone)').eq('completado', false).eq('push_sent', false)
      .not('user_id', 'is', null).order('reminder_date', { ascending: true }).limit(200),
    db.from('mail_scheduled').select('send_at').eq('status', 'pending').order('send_at').limit(1),
    db.from('mail_snoozed').select('until').order('until').limit(1),
    db.from('mail_accounts').select('user_id, notify_check_at').eq('notify', true).limit(1000),
  ])
  for (const { error } of [reminders, scheduled, snoozed, accounts]) if (error) throw error
  const watched = accounts.data ?? []
  // Sin un dispositivo con avisos no hay a quién avisar: su correo no se revisa
  const devices = watched.length
    ? await byList<{ user_id: string }>(watched.map(a => a.user_id), part => db.from('push_subscriptions').select('user_id').in('user_id', part))
    : []
  const reachable = new Set(devices.map(d => d.user_id))
  return {
    reminders: (reminders.data ?? []) as unknown as DueRows['reminders'],
    moments: [
      ...(scheduled.data ?? []).map(r => r.send_at as string),
      ...(snoozed.data ?? []).map(r => r.until as string),
      ...watched.filter(a => reachable.has(a.user_id)).map(a => a.notify_check_at as string | null),
    ],
  }
}

/** Lo que se publica en /reloj.txt. */
export async function clockText(now = Date.now()): Promise<string> {
  try {
    const at = nextDue(await pendingRows(), now)
    return at === null ? CLOCK_IDLE : new Date(at).toISOString()
  } catch (error) {
    console.error('[reloj]', error instanceof Error ? error.message : error)
    return CLOCK_NOW
  }
}

/** Cambió algo con hora: /reloj.txt se calcula otra vez. Nunca hace fallar a quien lo guardó. */
export function clockChanged(): void {
  try {
    revalidateTag(CLOCK_TAG, { expire: 0 })
  } catch (error) {
    console.error('[reloj]', error instanceof Error ? error.message : error)
  }
}

/* ── ¿Sigue corriendo el Worker? ────────────────────────────────────────────
 * Si se detiene por completo no sale nada, ni el resumen de las 8:00 que notaría
 * los recordatorios sin avisar. Por eso también lo revisa la app, sin depender
 * de él, mientras alguien la tiene abierta (GET /api/data/reminders).
 */

/** Llama al menos dos veces al día (14:00 y 15:00 UTC): más de esto sin llamar es que se detuvo. */
const SILENT_AFTER = 26 * HOUR
/** Cada cuánto lo revisa cada instancia del servidor. */
const WATCH_EVERY = 10 * MINUTE

/** Ya debió avisarse, y es de las últimas 24 h: el reloj de cada minuto no está corriendo. */
export const isStalled = (lateMs: number) => lateMs > 15 * MINUTE && lateMs <= 24 * HOUR
export const stalledMessage = (n: number) =>
  `${n} recordatorio(s) de las últimas 24 h no se avisaron a su hora: revisa el Worker de Cloudflare (workers/avisos)`

type Pending = { reminder_date: string; completado: boolean; push_sent: boolean }

/** Qué anda mal con el Worker, o null. `localNow`: la hora de la tienda, como se guarda reminder_date. */
export function workerProblem(reminders: Pending[], localNow: string, lastUsed: string, now: number): string | null {
  if (now - Date.parse(lastUsed) > SILENT_AFTER) return 'El Worker de Cloudflare (workers/avisos) lleva más de un día sin llamar: no salen recordatorios ni resúmenes'
  const stalled = reminders.filter(r => !r.completado && !r.push_sent
    && isStalled(Date.parse(`${localNow}Z`) - Date.parse(`${naiveIso(r.reminder_date)}Z`))).length
  return stalled ? stalledMessage(stalled) : null
}

let watchedAt = 0

/** Avisa al operador de la plataforma si el Worker se detuvo. Nunca lanza error. */
export async function watchWorker(reminders: Pending[], localNow: string, now = Date.now()): Promise<void> {
  if (now - watchedAt < WATCH_EVERY) return
  watchedAt = now
  try {
    const { data, error } = await getDb().from('cron_keys').select('last_used_at').order('last_used_at', { ascending: false }).limit(1)
    if (error) throw error
    if (!data?.length) return  // un ambiente sin Worker (la vista previa)
    const problem = workerProblem(reminders, localNow, data[0].last_used_at, now)
    if (problem) await reportErrorNow({ source: 'cron', context: 'cron/reminders', error: new Error(problem) })
  } catch (error) {
    console.error('[reloj] Worker', error instanceof Error ? error.message : error)
  }
}
