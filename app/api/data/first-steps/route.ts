import { withServerTiming } from '@/lib/serverTiming'
import { NextResponse } from 'next/server'
import { getServerSupabase, requireStore } from '@/lib/supabase-server'
import { planOf } from '@/lib/stores'
import { firstStepIds, firstSteps, type FirstStepId } from '@/lib/firstSteps'
import { serverError } from '@/lib/validation'

/**
 * GET /api/data/first-steps — los primeros pasos de quien entra, con lo que ya
 * hizo. Cada paso pregunta solo si existe un renglón (limit 1), nunca cuenta todo.
 */
async function GETImpl() {
  const ctx = await requireStore()
  if (ctx instanceof Response) return ctx

  const plan = planOf(ctx.plan)
  const ids = firstStepIds({
    isAdmin: ctx.isAdmin, planWhatsApp: plan.whatsapp, whatsappOn: ctx.modules.whatsapp, team: plan.maxUsers > 1,
  })
  const db = getServerSupabase()
  const sid = ctx.storeId
  const exists = async (q: PromiseLike<{ data: unknown[] | null; error: unknown }>) => {
    const { data, error } = await q
    if (error) throw error
    return (data?.length ?? 0) > 0
  }

  const checks: Record<FirstStepId, () => Promise<boolean>> = {
    // Conectado y encendido: es lo que abre la bandeja de WhatsApp
    whatsapp:     async () => ctx.modules.whatsapp,
    clientes:     () => exists(db.from('contacts').select('id').eq('store_id', sid).limit(1)),
    chat:         () => exists(db.from('whatsapp_messages').select('id').eq('store_id', sid).eq('user_id', ctx.uid).eq('direction', 'outbound').limit(1)),
    llamada:      () => exists(db.from('commercial_activities').select('id').eq('store_id', sid).eq('user_id', ctx.uid).limit(1)),
    recordatorio: () => exists(db.from('reminders').select('id').eq('store_id', sid).eq('user_id', ctx.uid).limit(1)),
    cotizacion:   () => exists(db.from('quotes').select('id').eq('store_id', sid).eq('created_by', ctx.uid).limit(1)),
    // Alguien más en la tienda, o una invitación que no se canceló
    equipo:       async () => {
      const [members, invites] = await Promise.all([
        db.from('store_members').select('user_id').eq('store_id', sid).eq('status', 'active').neq('user_id', ctx.uid).limit(1),
        db.from('store_invitations').select('id').eq('store_id', sid).is('revoked_at', null).limit(1),
      ])
      if (members.error) throw members.error
      if (invites.error) throw invites.error
      return (members.data?.length ?? 0) + (invites.data?.length ?? 0) > 0
    },
  }

  try {
    const results = await Promise.all(ids.map(id => checks[id]()))
    const done = Object.fromEntries(ids.map((id, i) => [id, results[i]]))
    return NextResponse.json({ steps: firstSteps(ids, done) })
  } catch (error) {
    return serverError('GET /api/data/first-steps', error, 'No se pudieron cargar tus primeros pasos')
  }
}

export const GET = withServerTiming(GETImpl)
