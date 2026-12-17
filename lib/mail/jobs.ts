/**
 * Lo que Correo hace solo, con el reloj de cada minuto (workers/avisos llama a
 * /api/cron/reminders cuando public.reminders_due() dice que toca algo; el
 * criterio de aquí y el de esa función van juntos):
 *  · Enviar los correos programados que ya llegaron a su hora.
 *  · Regresar a Recibidos los pospuestos.
 *  · Revisar cada 2 minutos si llegó correo nuevo y avisar con push a quien
 *    tiene avisos en algún dispositivo (en Amplify, cada hora de 8 a 20 h:
 *    cada revisión despierta a la base, ver lib/clock.ts).
 * Solo servidor. Nunca guarda los correos: el aviso se arma y se manda.
 */
import { getServerSupabase, getMemberships } from '../supabase-server'
import { effectivePlan } from '../stores'
import { mailAccess } from '../mailAccess'
import { sendPushToSubscriptions, type PushSub } from '../push'
import { getMailAccount, type MailAccountRow } from './account'
import { GmailClient } from './gmail'
import { MailApiError } from './http'
import { OutlookClient } from './outlook'
import type { MailClient } from './provider'
import { byList } from '../paged'
import { nextMailCheck } from '../clock'
import { usesAmplifyDb } from '../databaseKind'

const NOTIFY_EVERY_MS = 2 * 60_000
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

const clientFor = (row: MailAccountRow): MailClient => row.provider === 'google' ? new GmailClient(row) : new OutlookClient(row)

/** ¿Su tienda todavía tiene Correo con este proveedor? (plan Cubeta, tienda vigente). */
async function stillAllowed(row: MailAccountRow): Promise<boolean> {
  const memberships = await getMemberships(row.user_id)
  return memberships.some(m => (m.store.status === 'trial' || m.store.status === 'active')
    && mailAccess({ plan: effectivePlan(m.store), mail_pilot: m.store.mail_pilot })[row.provider])
}

async function devicesOf(uids: string[]): Promise<Map<string, PushSub[]>> {
  const out = new Map<string, PushSub[]>()
  if (!uids.length) return out
  const subs = await byList<PushSub & { user_id: string }>(uids, part =>
    getServerSupabase().from('push_subscriptions').select('user_id, endpoint, p256dh, auth').in('user_id', part)).catch(() => [])
  for (const { user_id, ...sub } of subs) out.set(user_id, [...(out.get(user_id) ?? []), sub])
  return out
}

/** Cuentas (y si siguen permitidas) de cada persona, una vez por vuelta. */
function accountCache() {
  const cache = new Map<string, Promise<MailAccountRow | null>>()
  return (uid: string) => {
    let hit = cache.get(uid)
    if (!hit) {
      hit = getMailAccount(uid).then(async row => row && await stillAllowed(row) ? row : null).catch(() => null)
      cache.set(uid, hit)
    }
    return hit
  }
}

type Result = { sent: number; failed: number; woke: number; checked: number; notified: number }

export async function runMailJobs(now = new Date()): Promise<Result> {
  const result: Result = { sent: 0, failed: 0, woke: 0, checked: 0, notified: 0 }
  const db = getServerSupabase()
  const accountOf = accountCache()
  const failedFor: { uid: string; text: string }[] = []

  // ── Programados ──
  // Uno que se quedó «enviándose» (la vuelta se cortó a la mitad) pasa a fallido para poder reintentarlo
  await db.from('mail_scheduled').update({ status: 'failed', error: 'provider' })
    .eq('status', 'sending').lt('send_at', new Date(now.getTime() - 15 * 60_000).toISOString())
  const { data: due } = await db.from('mail_scheduled').select('id, user_id, draft_id')
    .eq('status', 'pending').lte('send_at', now.toISOString()).order('send_at').limit(25)
  for (const job of due ?? []) {
    // Se aparta primero: si otra vuelta llega al mismo tiempo, no lo manda dos veces
    const { data: claimed } = await db.from('mail_scheduled').update({ status: 'sending' }).eq('id', job.id).eq('status', 'pending').select('id')
    if (!claimed?.length) continue
    const row = await accountOf(job.user_id)
    if (!row) {
      await db.from('mail_scheduled').update({ status: 'failed', error: 'Correo no disponible' }).eq('id', job.id)
      result.failed++
      continue
    }
    try {
      await clientFor(row).sendDraft(job.draft_id)
      await db.from('mail_scheduled').delete().eq('id', job.id)
      result.sent++
    } catch (error) {
      const code = error instanceof MailApiError ? error.code : 'provider'
      // Lo borraron desde Gmail u Outlook: ya no hay nada que enviar
      if (code === 'not_found') { await db.from('mail_scheduled').delete().eq('id', job.id); continue }
      await db.from('mail_scheduled').update({ status: 'failed', error: code }).eq('id', job.id)
      failedFor.push({ uid: job.user_id, text: code === 'reconnect' ? 'Tu correo se desconectó. Vuelve a conectarlo y envíalo desde Programados.' : 'Ábrelo en Programados para intentarlo otra vez.' })
      result.failed++
    }
  }

  // ── Pospuestos ──
  const { data: woken } = await db.from('mail_snoozed').select('id, user_id, item_id')
    .lte('until', now.toISOString()).order('until').limit(50)
  const byUser = new Map<string, { id: string; item_id: string }[]>()
  for (const r of woken ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r])
  for (const [uid, rows] of byUser) {
    const row = await accountOf(uid)
    const ids = rows.map(r => r.item_id)
    try {
      if (row) {
        const client = clientFor(row)
        await client.act(ids, 'inbox')
        await client.act(ids, 'unread')
      }
    } catch (error) {
      // Si Gmail u Outlook fallan, se reintenta en la siguiente vuelta (salvo que ya no exista)
      if (!(error instanceof MailApiError && error.code === 'not_found')) { console.error('[mail/jobs] pospuestos', error instanceof Error ? error.message : error); continue }
    }
    await byList(rows.map(r => r.id), part => db.from('mail_snoozed').delete().in('id', part)).catch(error => console.error('[mail/jobs] pospuestos', error.message))
    result.woke += rows.length
  }

  // ── Correo nuevo ──
  const { data: watch } = await db.from('mail_accounts').select('user_id')
    .eq('notify', true).or(`notify_check_at.is.null,notify_check_at.lte.${now.toISOString()}`).limit(40)
  const devices = await devicesOf([...new Set([...(watch ?? []).map(w => w.user_id), ...failedFor.map(f => f.uid)])])
  for (const { user_id: uid } of watch ?? []) {
    const subs = devices.get(uid)
    // Sin dispositivos con avisos no hay a quién avisar: se revisa más tarde
    const again = usesAmplifyDb() ? nextMailCheck(now.getTime()) : now.getTime() + (subs?.length ? NOTIFY_EVERY_MS : 30 * 60_000)
    await db.from('mail_accounts').update({ notify_check_at: new Date(again).toISOString() }).eq('user_id', uid)
    if (!subs?.length) continue
    const row = await accountOf(uid)
    if (!row) continue
    try {
      const news = await clientFor(row).newMail(row.notify_cursor)
      result.checked++
      if (news.cursor !== row.notify_cursor) await db.from('mail_accounts').update({ notify_cursor: news.cursor }).eq('user_id', uid)
      for (const item of news.items) {
        await sendPushToSubscriptions(subs, {
          title: clip(item.from.name || item.from.email || 'Correo nuevo', 70),
          body: clip(item.subject || '(sin asunto)', 160),
          url: `/correo?t=${encodeURIComponent(item.id)}`,
          tag: `mail-${uid.slice(0, 8)}`,
          renotify: true,
        }, { ttl: 6 * 3600 })
        result.notified++
      }
    } catch (error) {
      if (!(error instanceof MailApiError)) console.error('[mail/jobs] correo nuevo', error instanceof Error ? error.message : error)
    }
  }

  // Programados que no salieron: se avisa a su dueño
  for (const f of failedFor) {
    const subs = devices.get(f.uid)
    if (subs?.length) await sendPushToSubscriptions(subs, { title: 'No se pudo enviar un correo programado', body: f.text, url: '/correo?f=scheduled', tag: 'mail-scheduled' }).catch(() => {})
  }
  return result
}

/** Cron diario: los programados que fallaron hace más de 30 días ya no se van a reintentar. */
export async function cleanupMailJobs(now = Date.now()): Promise<number> {
  const { data } = await getServerSupabase().from('mail_scheduled').delete()
    .eq('status', 'failed').lt('send_at', new Date(now - 30 * 86_400_000).toISOString()).select('id')
  return data?.length ?? 0
}
