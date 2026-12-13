/**
 * El paso del seguimiento (docs/SISTEMA_COMERCIAL.md): qué le pasa a un
 * cliente al registrar un resultado, al borrar una actividad vieja (se repite
 * su historial) y al corregirle el teléfono, y quién puede cambiar su
 * seguimiento. Navegador y servidor usan lo mismo: el formulario para decir qué
 * va a pasar, el servidor para decidirlo.
 *
 * Sin dependencias de Node ni de la base. Las funciones send_quote y
 * decide_quote de la base repiten estas reglas al enviar o decidir una
 * cotización; tests/followup-db.test.cjs revisa que coincidan.
 */
import { LOST_STATUSES, RESULT_RULES, addDays, isCallResult, isEffective, resultChoicesFor, type CallResult, type CommercialStatus } from './commercial'

/** Cómo está el seguimiento de un cliente (sus columnas en contacts). */
export type FollowupState = {
  commercial_status: string
  next_action: string | null
  next_action_at: string | null
  last_activity_at: string | null
  last_result: string | null
  last_note: string | null
  no_answer_streak: number
}
type Current = Pick<FollowupState, 'commercial_status' | 'next_action' | 'next_action_at'>

/** Una actividad ya registrada, como queda en commercial_activities. */
export type HistoryActivity = {
  kind: string; result: string | null; note: string | null
  next_action: string | null; next_action_at: string | null; created_at: string
}

/** Qué tan lejos va el avance; No interesado y Número incorrecto quedan fuera del camino. */
const RANK: Record<string, number> = { nuevo: 0, contactado: 1, interes: 1, cotizacion: 2, cliente: 3 }

/**
 * Avance al que llega el cliente con ese resultado (null = se queda en el que
 * tiene). El avance solo sube: una plática no baja de Cotización (la cotización
 * sigue abierta hasta que se vende o se pierde) y ni una plática ni otra
 * cotización le quitan lo de Cliente. Solo No interesado y Número incorrecto
 * lo bajan.
 */
function statusAfter(result: CallResult, current: string | null | undefined): CommercialStatus | null {
  const next = RESULT_RULES[result].status
  if (!next || LOST_STATUSES.has(next)) return next
  return RANK[next] > (RANK[current ?? ''] ?? -1) ? next : null
}

/** Lo que se dice cuando el resultado ya no lo sube (sigue en el avance que tenía). */
function staysText(result: CallResult, current: string): string | null {
  if (current === 'cotizacion' && result !== 'cotizacion') return 'Su cotización sigue abierta: se queda en Cotización · 75 % y en tus Oportunidades'
  if (current === 'cliente') return result === 'venta' ? 'Sigue como Cliente. Te recordamos ofrecer recompra' : 'Sigue como Cliente'
  return null
}

function outcomeText(result: CallResult): string {
  switch (result) {
    case 'no_contesta':       return 'Vuelve a aparecer en tu lista en la fecha que elijas'
    case 'contactado':        return 'Pasa a Contactado · 50 %'
    case 'interes':           return 'Pasa a Contactado · 50 %'
    case 'cotizacion':        return 'Pasa a Cotización · 75 % y aparece en tus Oportunidades'
    case 'venta':             return 'Pasa a Cliente. Te recordamos ofrecer recompra'
    case 'reprogramar':       return 'Vuelve en la fecha que elijas'
    case 'no_interesado':     return 'Sale de tu lista y vuelve en 90 días'
    case 'numero_equivocado': return 'Sale de la lista para corregir el número'
    case 'enviado':           return 'Vuelve a tu lista para ver si respondió'
    case 'respondio':         return 'Pasa a Contactado · 50 %'
    case 'correo_incorrecto': return 'Corrige el correo en Contactos. Su próxima acción no cambia'
  }
}

export type StepPreview = {
  /** Estado al que pasa; null = se queda en el que tiene. */
  status: CommercialStatus | null
  /** Hay que elegir cuándo volver a contactar. */
  needsDate: boolean
  /** Fecha que se sugiere para volver a contactar (null = sin fecha). */
  suggestedAt: string | null
  /** Qué va a pasar con el cliente, en palabras del vendedor. */
  outcome: string
}

/** Qué pasa con el cliente si se registra ese resultado hoy (antes de elegir la fecha). */
export function previewStep(current: Current, result: CallResult, today: string): StepPreview {
  const rule = RESULT_RULES[result]
  // Un correo incorrecto no cambia el seguimiento (el teléfono puede servir).
  // Si no tenía fecha, se pide una: si no, el cliente se quedaría sin seguimiento
  const keepsNext = result === 'correo_incorrecto' && !!current.next_action_at
  const status = statusAfter(result, current.commercial_status)
  const stays = rule.status && !status ? staysText(result, current.commercial_status) : null
  return {
    status,
    needsDate: result !== 'numero_equivocado' && !keepsNext,
    suggestedAt: rule.days === null ? (rule.pickDate ? addDays(today, 1) : null) : addDays(today, rule.days),
    outcome: result === 'correo_incorrecto' && !keepsNext
      ? 'Corrige el correo en Contactos. Elige cuándo llamarle para que no se quede sin seguimiento'
      : stays ?? outcomeText(result),
  }
}

/** Lo que el vendedor eligió al registrar. */
export type Registration = { kind: string; result?: string | null; note?: string | null; nextAt?: string | null }
/** Lo que se guarda: estado (null = se queda), próxima acción y su fecha. */
export type Step = { status: CommercialStatus | null; nextAction: string | null; nextAt: string | null }

/** El paso al registrar: revisa lo que eligió el vendedor y decide cómo queda el cliente. */
export function followupStep(current: Current, reg: Registration, today: string): { ok: true; step: Step } | { ok: false; error: string } {
  if (reg.kind === 'nota') {
    if (!reg.note?.trim()) return { ok: false, error: 'Escribe la nota' }
    // Una nota no mueve el seguimiento
    return { ok: true, step: { status: null, nextAction: null, nextAt: null } }
  }
  const result = reg.result
  if (!result || !isCallResult(result)) return { ok: false, error: 'Elige el resultado' }
  // Solo los que se ofrecen para ese tipo («Interés» y «Reprogramar» quedan en el historial)
  if (!(resultChoicesFor(reg.kind) as readonly string[]).includes(result)) return { ok: false, error: 'Ese resultado no corresponde al tipo de actividad' }

  const preview = previewStep(current, result, today)
  if (preview.needsDate && !reg.nextAt) return { ok: false, error: 'Elige cuándo volver a contactar' }
  if (preview.needsDate && reg.nextAt && reg.nextAt < today) return { ok: false, error: 'Elige hoy o una fecha posterior' }
  const keepsNext = !preview.needsDate && result === 'correo_incorrecto'
  return {
    ok: true,
    step: {
      status: preview.status,
      nextAction: preview.needsDate ? RESULT_RULES[result].action ?? 'Dar seguimiento' : keepsNext ? current.next_action : null,
      nextAt: preview.needsDate ? reg.nextAt ?? null : keepsNext ? current.next_action_at : null,
    },
  }
}

const NEW_CONTACT: FollowupState = {
  commercial_status: 'nuevo', next_action: null, next_action_at: null,
  last_activity_at: null, last_result: null, last_note: null, no_answer_streak: 0,
}

/** Una actividad ya registrada aplicada al cliente: el mismo paso que al registrarla. */
function applyActivity(state: FollowupState, a: HistoryActivity): FollowupState {
  const s = { ...state }
  if (a.note?.trim()) s.last_note = a.note.trim()
  if (a.kind === 'nota') return s
  s.next_action = a.next_action
  s.next_action_at = a.next_action_at
  s.last_activity_at = a.created_at
  if (a.result) s.last_result = a.result
  const status = isCallResult(a.result) ? statusAfter(a.result, s.commercial_status) : null
  if (status) s.commercial_status = status
  s.no_answer_streak = a.result === 'no_contesta' ? s.no_answer_streak + 1
    : a.result === null || a.result === 'enviado' || a.result === 'correo_incorrecto' ? s.no_answer_streak : 0
  return s
}

/**
 * Cómo quedaría el cliente con solo estas actividades (de la más vieja a la
 * más nueva). Sirve para borrar una actividad registrada antes de que se
 * guardara cómo estaba el cliente (prev_state): sin actividades vuelve a Prospecto.
 */
export const replayHistory = (activities: HistoryActivity[]): FollowupState => activities.reduce(applyActivity, NEW_CONTACT)

/**
 * Le corrigieron el teléfono a un contacto con «Número incorrecto»: vuelve a la
 * lista de hoy, como Contactado si alguna vez se habló con él o como Prospecto.
 * `results`: los resultados de sus actividades.
 */
export function afterPhoneFix(results: (string | null)[], today: string) {
  return {
    commercial_status: results.some(r => isEffective(r)) ? 'contactado' : 'nuevo',
    next_action: 'Llamar al número corregido',
    next_action_at: today,
    no_answer_streak: 0,
  }
}

/** Quién puede cambiar o cerrar el seguimiento: su responsable o un administrador; si no tiene responsable, cualquiera. */
export const mayEditFollowup = (who: { uid: string | null | undefined; isAdmin: boolean }, ownerId: string | null | undefined) =>
  who.isAdmin || !ownerId || ownerId === who.uid

/** Días en los que otra cotización con el mismo monto se toma como la misma. */
export const REPEATED_QUOTE_DAYS = 7

type QuoteLike = { quote_amount: number | string | null; created_at: string }
const cents = (n: number | string | null) => Math.round((Number(n) || 0) * 100)

/**
 * La cotización con ese mismo monto que el cliente ya tiene registrada en los
 * últimos días (la más reciente), o null. Al enviar una cotización desde
 * Cotizaciones se registra sola: si el vendedor la vuelve a registrar al
 * llamar, Reportes la cuenta dos veces. Sirve para avisarle antes de guardar.
 */
export function repeatedQuote<T extends QuoteLike>(history: readonly T[], amount: number, now = Date.now(), days = REPEATED_QUOTE_DAYS): T | null {
  const target = cents(amount)
  if (target <= 0) return null
  const since = now - days * 86_400_000
  let found: T | null = null
  for (const a of history) {
    if (cents(a.quote_amount) !== target || Date.parse(a.created_at) < since) continue
    if (!found || Date.parse(a.created_at) > Date.parse(found.created_at)) found = a
  }
  return found
}

/** El resultado para registrar solo el contacto, sin volver a contar la cotización. */
export const contactOnlyResult = (kind: string): 'contactado' | 'enviado' => kind === 'correo' ? 'enviado' : 'contactado'
