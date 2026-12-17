import { withServerTiming } from '@/lib/serverTiming'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSupabase, requireUser } from '@/lib/supabase-server'
import { jsonError, readJson, serverError } from '@/lib/validation'
import { validPushEndpoint as validEndpoint, validPushKeys } from '@/lib/pushEndpoint'
import { clockChanged } from '@/lib/clock'

// GET /api/push/subscribe?endpoint=… — preferencias de este dispositivo
async function GETImpl(req: NextRequest) {
  const user = await requireUser()
  if (user instanceof Response) return user

  const endpoint = req.nextUrl.searchParams.get('endpoint')
  if (!validEndpoint(endpoint)) return jsonError('Endpoint inválido')

  const { data } = await getServerSupabase()
    .from('push_subscriptions')
    .select('notify_whatsapp')
    .eq('endpoint', endpoint)
    .eq('user_id', user.id)
    .maybeSingle()
  return NextResponse.json({ subscribed: !!data, notifyWhatsapp: data?.notify_whatsapp ?? true })
}

// POST — guarda (o re-vincula) la suscripción push del usuario autenticado
export async function POST(req: NextRequest) {
  const user = await requireUser()
  if (user instanceof Response) return user

  const body = await readJson(req)
  const keys = body?.keys as { p256dh?: unknown; auth?: unknown } | undefined
  if (!body || !validEndpoint(body.endpoint)) return jsonError('Suscripción inválida')
  if (!keys || !validPushKeys(keys.p256dh, keys.auth)) return jsonError('Claves de suscripción inválidas')

  const supabase = getServerSupabase()
  const row: Record<string, unknown> = { endpoint: body.endpoint, p256dh: keys.p256dh, auth: keys.auth, user_id: user.id }
  if (typeof body.notifyWhatsapp === 'boolean') row.notify_whatsapp = body.notifyWhatsapp

  // El navegador renovó la suscripción (public/sw.js → pushsubscriptionchange):
  // la nueva conserva la preferencia de WhatsApp y la vieja se retira.
  const oldEndpoint = validEndpoint(body.oldEndpoint) && body.oldEndpoint !== body.endpoint ? body.oldEndpoint : null
  if (oldEndpoint && row.notify_whatsapp === undefined) {
    const { data: prev } = await supabase.from('push_subscriptions').select('notify_whatsapp')
      .eq('endpoint', oldEndpoint).eq('user_id', user.id).maybeSingle()
    if (prev) row.notify_whatsapp = prev.notify_whatsapp
  }

  // La app lo re-guarda cada vez que abre: si ya está igual, no se escribe nada.
  if (!oldEndpoint) {
    const { data: same } = await supabase.from('push_subscriptions').select('user_id, p256dh, auth, notify_whatsapp')
      .eq('endpoint', body.endpoint).maybeSingle()
    if (same && same.user_id === user.id && same.p256dh === keys.p256dh && same.auth === keys.auth
      && (row.notify_whatsapp === undefined || row.notify_whatsapp === same.notify_whatsapp)) {
      return NextResponse.json({ ok: true })
    }
  }

  const { error } = await supabase.from('push_subscriptions').upsert(row, { onConflict: 'endpoint' })
  if (error) return serverError('POST /api/push/subscribe', error, 'Error al registrar suscripción')
  if (oldEndpoint) await supabase.from('push_subscriptions').delete().eq('endpoint', oldEndpoint).eq('user_id', user.id)
  clockChanged()  // con un dispositivo nuevo, su correo ya se revisa
  return NextResponse.json({ ok: true })
}

// PATCH — cambia preferencias del dispositivo (avisos de WhatsApp)
export async function PATCH(req: NextRequest) {
  const user = await requireUser()
  if (user instanceof Response) return user

  const body = await readJson(req)
  if (!body || !validEndpoint(body.endpoint) || typeof body.notifyWhatsapp !== 'boolean') return jsonError('Datos inválidos')

  const { error } = await getServerSupabase()
    .from('push_subscriptions')
    .update({ notify_whatsapp: body.notifyWhatsapp })
    .eq('endpoint', body.endpoint)
    .eq('user_id', user.id)
  if (error) return serverError('PATCH /api/push/subscribe', error, 'Error al guardar la preferencia')
  return NextResponse.json({ ok: true })
}

// DELETE — elimina la suscripción (solo si pertenece al usuario autenticado)
export async function DELETE(req: NextRequest) {
  const user = await requireUser()
  if (user instanceof Response) return user

  const body = await readJson(req)
  if (!body || !validEndpoint(body.endpoint)) return jsonError('Endpoint requerido')

  const { error } = await getServerSupabase()
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', body.endpoint)
    .eq('user_id', user.id)
  if (error) return serverError('DELETE /api/push/subscribe', error, 'Error al eliminar suscripción')
  return NextResponse.json({ ok: true })
}

export const GET = withServerTiming(GETImpl)
