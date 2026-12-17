import { NextRequest, NextResponse } from 'next/server'
import { configureWebPush } from '@/lib/push'
import { authorizeCron, sendDueReminders } from '@/lib/reminderPush'
import { reportError } from '@/lib/errorReport'
import { runMailJobs } from '@/lib/mail/jobs'
import { clockChanged } from '@/lib/clock'

export const dynamic = 'force-dynamic'

/**
 * Avisos a la hora de cada recordatorio. Lo llama el Worker de Cloudflare de
 * workers/avisos con su llave (tabla cron_keys), solo en los minutos en que
 * public.reminders_due() dice que ya toca alguno (así Vercel no corre cada
 * minuto para nada). En Amplify esa hora sale de /reloj.txt (lib/clock.ts).
 * También acepta CRON_SECRET para probarlo a mano.
 */
export async function GET(req: NextRequest) {
  if (!(await authorizeCron(req))) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (!configureWebPush()) {
    console.error('[cron/reminders] VAPID keys no configuradas')
    reportError({ source: 'cron', context: 'cron/reminders', error: new Error('VAPID keys no configuradas') })
    return NextResponse.json({ error: 'VAPID keys no configuradas.' }, { status: 500 })
  }

  try {
    // Correo (programados, pospuestos y avisos de correo nuevo) no depende de los recordatorios: si uno falla, el otro sigue
    const [reminders, mail] = await Promise.allSettled([sendDueReminders(), runMailJobs()])
    if (mail.status === 'rejected') {
      console.error('[cron/reminders] correo', mail.reason instanceof Error ? mail.reason.message : mail.reason)
      reportError({ source: 'cron', context: 'cron/reminders:mail', error: mail.reason })
    } else if (mail.value.sent || mail.value.failed || mail.value.woke || mail.value.notified) {
      console.log('[cron/reminders] correo', JSON.stringify(mail.value))
    }
    if (reminders.status === 'rejected') throw reminders.reason
    const result = reminders.value
    if (result.due) console.log('[cron/reminders]', JSON.stringify(result))
    return NextResponse.json(result)
  } catch (error: any) {
    console.error('[cron/reminders]', error?.message ?? error)
    reportError({ source: 'cron', context: 'cron/reminders', error })
    return NextResponse.json({ error: 'Error al enviar los avisos' }, { status: 500 })
  } finally {
    clockChanged()
  }
}
