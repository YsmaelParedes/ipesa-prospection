/**
 * El reloj de las tareas automáticas sin despertar a la base (Amplify).
 *
 * La base de Amplify se duerme a los 5 minutos sin uso y el plan gratis trae
 * 100 horas al mes: preguntarle cada minuto si ya toca algo la tendría
 * despierta siempre y las acabaría en unos 8 días. Por eso se publica en
 * /reloj.txt cuándo toca lo siguiente, guardado en la red de Amplify: el
 * Worker (workers/avisos) lo lee cada minuto sin tocar ni el servidor ni la
 * base, y solo llama a /api/cron/reminders cuando llega esa hora.
 *
 * Quien programa algo con hora (recordatorio, correo programado o pospuesto,
 * avisos de correo) llama a clockChanged() para que se vuelva a calcular.
 * Con Supabase no se usa: ahí el Worker pregunta a public.reminders_due().
 */
import { revalidateTag } from 'next/cache'
import { usesAmplifyDb } from './databaseKind'
import { getServerSupabase } from './database'
import { DEFAULT_TZ, naiveIso, zonedIso } from './datetime'
import { byList } from './paged'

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
  const db = getServerSupabase()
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
  if (!usesAmplifyDb()) return
  try {
    revalidateTag(CLOCK_TAG, { expire: 0 })
  } catch (error) {
    console.error('[reloj]', error instanceof Error ? error.message : error)
  }
}
