import { NextRequest, NextResponse } from 'next/server'
import { configureWebPush } from '@/lib/push'
import { authorizeCron, sendMorningAgenda } from '@/lib/reminderPush'
import { reportError } from '@/lib/errorReport'

export const dynamic = 'force-dynamic'

/**
 * Resumen de la mañana: un aviso por persona con lo que tiene hoy en la Agenda
 * y cuántos pendientes se le vencieron. Sale a las 14:00 UTC (8:00 en el centro
 * de México): lo llama vercel.json o, en Amplify, el Worker de workers/avisos.
 */
export async function GET(req: NextRequest) {
  if (!(await authorizeCron(req))) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (!configureWebPush()) {
    console.error('[cron/agenda] VAPID keys no configuradas')
    reportError({ source: 'cron', context: 'cron/agenda', error: new Error('VAPID keys no configuradas') })
    return NextResponse.json({ error: 'VAPID keys no configuradas.' }, { status: 500 })
  }

  try {
    const result = await sendMorningAgenda()
    console.log('[cron/agenda]', JSON.stringify(result))
    if (result.stalled) {
      reportError({ source: 'cron', context: 'cron/reminders', error: new Error(`${result.stalled} recordatorio(s) de las últimas 24 h no se avisaron a su hora: revisa el Worker de Cloudflare (workers/avisos)`) })
    }
    return NextResponse.json(result)
  } catch (error: any) {
    console.error('[cron/agenda]', error?.message ?? error)
    reportError({ source: 'cron', context: 'cron/agenda', error })
    return NextResponse.json({ error: 'Error al enviar el resumen' }, { status: 500 })
  }
}
