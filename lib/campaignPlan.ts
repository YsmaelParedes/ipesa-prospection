/**
 * Plan de un envío de campaña: de las personas elegidas, a quién se le manda
 * ahora, a quién después y por qué; y, al terminar, qué queda pendiente para
 * otro día. Reglas puras que comparten el asistente de Campañas, el modal de
 * Contactos y el servidor (tests/campaign-plan.test.cjs).
 *
 * El límite de Meta lo hace cumplir la base (reserve_whatsapp_template); el
 * plan solo reparte para que la pantalla diga lo mismo que después pasa.
 */
import { MARKETING_RETRY_HOURS } from './whatsappSafety'

/** Las plantillas de servicio no tienen la pausa de 24 h de marketing (si no se sabe la categoría, se aplica). */
export const isMarketing = (category?: string | null) => category !== 'UTILITY' && category !== 'AUTHENTICATION'

const HOLD_MS = MARKETING_RETRY_HOURS * 3_600_000

/** Cuándo termina la pausa que pidió Meta (131049) a partir del rechazo. */
export const holdEndsAt = (failedAt: string | number | Date) => new Date(failedAt).getTime() + HOLD_MS

/** Desde cuándo un rechazo 131049 sigue en pausa (lo anterior ya pasó). */
export const holdSince = (now = Date.now()) => new Date(now - HOLD_MS).toISOString()

/** El primer nombre con que se personaliza {{1}} («cliente» si no tiene). */
export const firstNameOf = (name: string | null | undefined) => (name || '').trim().split(/\s+/)[0] || 'cliente'

/** Cuántos valores lleva el cuerpo de una plantilla: hasta su {{n}} más alto. */
export function templateVariableCount(body: string): number {
  let max = 0
  for (const m of body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)) max = Math.max(max, Number(m[1]))
  return max
}

/**
 * ¿Este mensaje de las últimas 24 h hace que a ese número no se le cuente en
 * el límite de Meta? Sí si escribió (ventana de 24 h abierta) o si ya se le
 * contó hoy una plantilla. La misma regla que reserve_whatsapp_template.
 */
export function freesLimit(m: { direction: string; template_name?: string | null; status?: string | null; outside_window?: boolean | null }): boolean {
  if (m.direction === 'inbound') return true
  return m.direction === 'outbound' && !!m.template_name && m.status !== 'failed' && m.outside_window !== false
}

/** Una persona elegida, con lo que el plan necesita saber de ella. */
export type PlanPerson = {
  id: string
  /** No se le puede mandar (baja, fijo, sin WhatsApp…). */
  block?: string | null
  /** Meta pidió esperar antes de reenviarle marketing. */
  hold?: boolean
  /** No cuenta en el límite de Meta (escribió en las últimas 24 h o ya se le contó hoy). */
  free?: boolean
}

export type SendPlan<P extends PlanPerson> = {
  /** Salen ahora. */
  now: P[]
  /** No caben hoy en el límite de Meta: quedan pendientes. */
  later: P[]
  /** En pausa de Meta (solo marketing): quedan pendientes. */
  held: P[]
  /** No se les puede mandar. */
  blocked: P[]
}

/**
 * Reparte a las personas en el orden en que llegan. `remaining`: cuántas
 * personas más deja Meta hoy (null = sin límite o aún no se sabe). Quien no
 * cuenta en el límite sale hoy aunque ya no quede lugar.
 */
export function planSend<P extends PlanPerson>(people: P[], o: { category?: string | null; remaining: number | null }): SendPlan<P> {
  const marketing = isMarketing(o.category)
  let room = o.remaining ?? Infinity
  const plan: SendPlan<P> = { now: [], later: [], held: [], blocked: [] }
  for (const p of people) {
    if (p.block) plan.blocked.push(p)
    else if (marketing && p.hold) plan.held.push(p)
    else if (p.free) plan.now.push(p)
    else if (room > 0) { plan.now.push(p); room-- }
    else plan.later.push(p)
  }
  return plan
}

/** Cómo le fue a cada persona (lo que contesta el servidor por lote). */
export type SendResult = {
  contactId: string; ok: boolean; skipped?: boolean
  /** El servidor no la mandó por el límite de Meta o la pausa de marketing: va a pendientes. */
  requeue?: boolean
}

/**
 * Al terminar: cuántas salieron, cuántas se omitieron (ya no pueden recibirla),
 * cuántas fallaron y a quiénes mandarles otro día: las que no cupieron, las
 * que estaban en pausa, las que el servidor regresó y las que no se alcanzaron
 * porque el envío se detuvo solo. Si lo detuviste tú, no queda nada pendiente.
 */
export function afterSend(
  plan: Pick<SendPlan<PlanPerson>, 'now' | 'later' | 'held'>,
  results: SendResult[],
  o: { stoppedByUser: boolean },
): { pending: string[]; sent: number; failed: number; skipped: number } {
  const tried = new Set(results.map(r => r.contactId))
  const requeued = new Set(results.filter(r => !r.ok && r.requeue).map(r => r.contactId))
  const kept = (r: SendResult) => !r.ok && !r.requeue
  const pending = o.stoppedByUser ? [] : [...new Set([
    ...plan.now.filter(p => requeued.has(p.id) || !tried.has(p.id)).map(p => p.id),
    ...plan.later.map(p => p.id),
    ...plan.held.map(p => p.id),
  ])]
  return {
    pending,
    sent: results.filter(r => r.ok).length,
    skipped: results.filter(r => kept(r) && r.skipped).length,
    failed: results.filter(r => kept(r) && !r.skipped).length,
  }
}
