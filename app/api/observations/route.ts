import { NextRequest, NextResponse, after } from 'next/server'
import { requireStore } from '@/lib/storeContext'
import { pushToOperators, requireOperator } from '@/lib/operators'
import { isUUID, jsonError, serverError } from '@/lib/validation'
import { DAY, limitShared, tooMany } from '@/lib/rateLimit'
import { listLimit } from '@/lib/paged'
import { MAX_PER_DAY, MAX_PHOTOS, MAX_PHOTO_BYTES, OBSERVATION_KINDS, OBSERVATION_STATUSES, type ObservationKind, type ObservationStatus } from '@/lib/observations'
import { listObservations, observationOwner, observationPush, readObservation, saveObservation } from '@/lib/observationsServer'

const MAX_REQUEST = MAX_PHOTOS * MAX_PHOTO_BYTES + 64 * 1024

/**
 * POST /api/observations — multipart { id, kind, body, screen, device, version, photo… }
 * La manda cualquiera del equipo, también con la tienda en solo lectura (por
 * eso no lleva `write`). El id lo pone el navegador: si se le va la conexión y
 * reintenta, no se guarda dos veces.
 */
export async function POST(req: NextRequest) {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx
  if (Number(req.headers.get('content-length')) > MAX_REQUEST) return jsonError('Las fotos pesan demasiado. Quita una e intenta de nuevo.', 413)
  let form: FormData
  try { form = await req.formData() } catch { return jsonError('No pudimos leer tu observación. Intenta de nuevo.') }
  const read = await readObservation(form)
  if (!read.ok) return jsonError(read.error)
  const { input } = read

  const failed = (error: unknown) => serverError('POST /api/observations', error, 'No pudimos guardar tu observación. Intenta de nuevo.')
  try {
    const owner = await observationOwner(input.id)
    if (owner) return owner.userId === ctx.uid ? NextResponse.json({ ok: true }) : jsonError('No pudimos leer tu observación. Recarga la página e intenta de nuevo.', 409)
    if (!(await limitShared([{ key: `observation:${ctx.uid}`, max: MAX_PER_DAY, windowMs: DAY }]))) {
      return tooMany(`Ya recibimos ${MAX_PER_DAY} observaciones tuyas hoy. Mañana puedes mandar más; si es urgente, escríbenos desde Ayuda.`, 3600)
    }
    await saveObservation(ctx, input)
  } catch (error) {
    return failed(error)
  }
  // Guardada: el aviso al celular va después de responder y, si falla, no le toca a quien escribió
  after(async () => {
    try {
      await pushToOperators(observationPush(input, ctx.user.name, ctx.store.name), { urgency: 'high', ttl: 24 * 60 * 60 })
    } catch (error) {
      console.error('[POST /api/observations] aviso', (error as Error)?.message ?? error)
    }
  })
  return NextResponse.json({ ok: true })
}

/** GET /api/observations[?status=&store=&kind=&limit=] — las de todas las tiendas, para el operador. */
export async function GET(req: NextRequest) {
  const user = await requireOperator()
  if (user instanceof Response) return user
  const sp = req.nextUrl.searchParams
  const status = sp.get('status'), store = sp.get('store'), kind = sp.get('kind')
  if (status && !OBSERVATION_STATUSES.includes(status as ObservationStatus)) return jsonError('Estado inválido')
  if (kind && !OBSERVATION_KINDS.includes(kind as ObservationKind)) return jsonError('Tipo inválido')
  if (store && !isUUID(store)) return jsonError('Tienda inválida')
  try {
    return NextResponse.json(await listObservations({
      status: (status as ObservationStatus) || undefined, store: store || undefined, kind: (kind as ObservationKind) || undefined, limit: listLimit(sp, 50),
    }))
  } catch (error) {
    return serverError('GET /api/observations', error, 'No se pudieron cargar las observaciones')
  }
}
