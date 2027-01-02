import { NextRequest, NextResponse } from 'next/server'
import { authorizeCron } from '@/lib/reminderPush'
import { reportError } from '@/lib/errorReport'
import { siteOrigin } from '@/lib/siteOrigin'
import { runRetention } from '@/lib/storeRetention'
import { runTrialNotices } from '@/lib/trialNotices'
import { cleanupMailFiles } from '@/lib/mail/files'
import { cleanupMailJobs } from '@/lib/mail/jobs'
import { cleanupObservationPhotos } from '@/lib/observationsServer'

export const dynamic = 'force-dynamic'
const RUN_MS = 40_000

/**
 * Eliminación de tiendas inactivas (lib/storeRetention.ts): avisos a 30 y 7
 * días y eliminación al vencer. Además, los correos del fin de la prueba de
 * Cubeta (lib/trialNotices.ts) y los adjuntos de Correo que quedaron sueltos
 * (lib/mail/files.ts) y las fotos de observaciones atendidas hace 90 días
 * (lib/observationsServer.ts). Sale a las 15:00 UTC (9:00 en el centro de México): lo
 * llama el Worker de workers/avisos. Una petición dura como máximo 60 s: lo que no quepa en RUN_MS sigue al día siguiente y se reporta.
 * ?dry=1 responde qué haría sin enviar correos ni cambiar nada.
 */
export async function GET(req: NextRequest) {
  if (!(await authorizeCron(req))) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  const dryRun = req.nextUrl.searchParams.get('dry') === '1'
  try {
    const origin = siteOrigin(req.nextUrl.origin)
    const deadline = Date.now() + RUN_MS
    // Los avisos de la prueba no dependen de la limpieza: si uno falla, el otro sigue
    const [retention, trial] = await Promise.allSettled([runRetention({ origin, dryRun, deadline }), runTrialNotices({ origin, dryRun, deadline })])
    const mailFiles = dryRun ? 0 : await cleanupMailFiles().catch(error => { console.error('[cron/retention] correo', error?.message ?? error); return 0 })
    if (!dryRun) await cleanupMailJobs().catch(error => console.error('[cron/retention] programados', error?.message ?? error))
    const photos = dryRun ? 0 : await cleanupObservationPhotos().catch(error => { console.error('[cron/retention] observaciones', error?.message ?? error); return 0 })
    const result = retention.status === 'fulfilled' ? retention.value : null
    const trialResult = trial.status === 'fulfilled' ? trial.value : null
    console.log('[cron/retention]', JSON.stringify({ ...result, trial: trialResult, mailFiles, photos }))
    const errors = [
      ...(retention.status === 'rejected' ? [`retención: ${retention.reason instanceof Error ? retention.reason.message : String(retention.reason)}`] : result?.errors ?? []),
      ...(trial.status === 'rejected' ? [`prueba: ${trial.reason instanceof Error ? trial.reason.message : String(trial.reason)}`] : trialResult?.errors ?? []),
    ]
    if (errors.length) reportError({ source: 'cron', context: 'cron/retention', error: new Error(errors.join(' | ')) })
    if (retention.status === 'rejected' && trial.status === 'rejected') throw retention.reason
    return NextResponse.json({ ...result, trial: trialResult })
  } catch (error: any) {
    console.error('[cron/retention]', error?.message ?? error)
    reportError({ source: 'cron', context: 'cron/retention', error })
    return NextResponse.json({ error: 'Error al revisar las tiendas inactivas' }, { status: 500 })
  }
}
