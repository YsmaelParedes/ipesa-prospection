/**
 * Reglas de la plataforma multi-tienda compartidas por cliente y servidor
 * (sin dependencias de Node): estados, módulos, el plan que aplica hoy y
 * catálogos iniciales de cada tienda nueva. Lo que incluye cada plan está en
 * lib/planCatalog.ts (aquí se reexporta para no cambiar a quien ya lo importa).
 */
import {
  DEFAULT_PLAN, PAID_PLAN, PAYMENT_GRACE_DAYS, PLANS, TRIAL_DAYS, TRIAL_PLAN, isPlanId, type PlanId,
} from './planCatalog'

export {
  ANNUAL_FREE_MONTHS, DEFAULT_PLAN, PAID_PLAN, PAID_SUBSCRIPTION_STATUSES, PAYMENT_GRACE_DAYS, PLANS, PLAN_FEATURE_REQUIRED, PUBLIC_PLANS,
  TRIAL_DAYS, TRIAL_PLAN, isPlanId, planOf,
} from './planCatalog'
export type { PaidPlanId, PlanDef, PlanFeature, PlanId } from './planCatalog'

const DAY = 24 * 60 * 60 * 1000

/**
 * Prueba gratis de una tienda nueva: Cubeta por TRIAL_DAYS, sin tarjeta. Se
 * guarda como una cortesía que vence (plan cubeta + paid_until) y en
 * trial_ends_at, el día en que termina para quien la ve. paid_until queda los
 * días de gracia antes, así baja a Litro justo en trial_ends_at.
 */
export function newStoreTrial(now = Date.now()) {
  const ends = now + TRIAL_DAYS * DAY
  return {
    plan: TRIAL_PLAN,
    trial_ends_at: new Date(ends).toISOString(),
    paid_until: new Date(ends - PAYMENT_GRACE_DAYS * DAY).toISOString(),
  }
}

/** Fin de la prueba si sigue corriendo (sin suscripción de Stripe que la reemplace); si no, null. */
export function activeTrialEnd(
  s: { plan: string; paid_until: string | null; trial_ends_at: string | null; stripe_subscription_id?: string | null },
  now = Date.now(),
): string | null {
  if (s.plan !== TRIAL_PLAN || !s.trial_ends_at || !s.paid_until || s.stripe_subscription_id) return null
  return new Date(s.trial_ends_at).getTime() > now ? s.trial_ends_at : null
}

/**
 * pending / trial: estados de antes de los planes con Stripe (ya no se usan;
 * la base los acepta por compatibilidad). Solo suspended y cancelled dejan a
 * la tienda en solo lectura.
 */
export type StoreStatus = 'pending' | 'trial' | 'active' | 'suspended' | 'cancelled'
export type StoreRole = 'admin' | 'employee'
export type StoreAccess = 'full' | 'readonly'

export const STORE_MODULES = ['whatsapp', 'campaigns', 'formulas'] as const
export type StoreModule = typeof STORE_MODULES[number]
export type StoreModules = Record<StoreModule, boolean>
/**
 * Módulos de una tienda nueva:
 *  · whatsapp: la bandeja de chats. Viene en el plan Cubeta y se enciende al
 *    conectar el número (o a mano en la base).
 *  · campaigns: Campañas. Vienen en el plan Cubeta (PlanDef.campaigns) en
 *    cuanto la tienda tiene WhatsApp; el interruptor de la base solo sirve para
 *    darlas a mano a un plan que no las incluye.
 *  · formulas: extra que NO se ofrece en la plataforma (las fórmulas son de
 *    IPESA). Las tiendas nuevas nacen sin él y solo se enciende a mano en la base.
 * Lo que la tienda puede usar es la combinación con su plan: effectiveModules().
 */
/**
 * Cómo se marca WhatsApp cuando la tienda aún no lo tiene conectado: 'Por
 * activar' si su plan lo incluye (Cubeta), o null si su plan no lo incluye.
 * El administrador lo conecta él mismo en unos clics (Embedded Signup).
 */
export function whatsappPendingTag(store: { planIncludesWhatsApp: boolean }): 'Por activar' | null {
  return store.planIncludesWhatsApp ? 'Por activar' : null
}

export const DEFAULT_MODULES: StoreModules = { whatsapp: false, campaigns: false, formulas: false }

export const STATUS_LABELS: Record<StoreStatus, string> = {
  pending: 'Por activar', trial: 'Prueba gratis', active: 'Activa', suspended: 'Suspendida', cancelled: 'Cancelada',
}

export const ROLE_LABELS: Record<StoreRole, string> = {
  admin: 'Administrador', employee: 'Vendedor',
}

type PlanFields = { plan: string; paid_until: string | null }

/**
 * Plan que aplica hoy. Un plan de paga asignado a mano cuyo paid_until venció
 * (más los días de gracia) cuenta como Litro. Stripe deja paid_until en null
 * mientras está al corriente; en past_due guarda el inicio de la mora para
 * limitarla a los mismos días de gracia. Gemela de la función
 * store_effective_plan() de la base: si cambias una, cambia la otra.
 */
export function effectivePlan(s: PlanFields, now = Date.now()): PlanId {
  const plan = isPlanId(s.plan) ? s.plan : DEFAULT_PLAN
  if (plan === PAID_PLAN && s.paid_until
      && new Date(s.paid_until).getTime() + PAYMENT_GRACE_DAYS * DAY <= now) return 'litro'
  return plan
}

/**
 * Administrador principal: quien abrió la tienda si sigue como administrador
 * activo; si no, el más antiguo (adminIds ya ordenados por antigüedad).
 */
export function mainAdminOf(creator: string | null | undefined, adminIds: string[]): string | null {
  return creator && adminIds.includes(creator) ? creator : (adminIds[0] ?? null)
}

/**
 * Quién de los miembros activos (ordenados por antigüedad) puede ver datos de
 * la tienda fuera de la app (avisos push): todos, salvo en un plan donde solo
 * entra el administrador principal (Litro).
 */
export function audienceUsers(
  store: PlanFields & { created_by?: string | null },
  activeMembers: { user_id: string; role: string }[],
  now = Date.now(),
): string[] {
  if (!PLANS[effectivePlan(store, now)].soloAdmin) return activeMembers.map(m => m.user_id)
  const main = mainAdminOf(store.created_by, activeMembers.filter(m => m.role === 'admin').map(m => m.user_id))
  return main ? [main] : []
}

/**
 * Módulos que la tienda puede usar: WhatsApp si su plan lo incluye y está
 * conectado; Campañas solo encima de WhatsApp, si su plan las incluye o se
 * encendieron a mano; Fórmulas tal como estén en la base.
 */
export function effectiveModules(s: PlanFields & { modules: unknown }, now = Date.now()): StoreModules {
  const m = normalizeModules(s.modules)
  const p = PLANS[effectivePlan(s, now)]
  const whatsapp = m.whatsapp && p.whatsapp
  return { whatsapp, campaigns: whatsapp && (p.campaigns || m.campaigns), formulas: m.formulas }
}

export const DEFAULT_SEGMENTS = ['Hogar', 'Constructor', 'Arquitecto', 'Pintor', 'Empresa']
export const DEFAULT_CANALES = ['WhatsApp', 'Visita en tienda', 'Recomendación', 'Facebook', 'Instagram', 'Google', 'Otro']

/**
 * Qué puede hacer una tienda: 'full' o 'readonly'. Solo una tienda suspendida
 * o cancelada a mano en la base queda en solo lectura (puede
 * consultar y exportar, pero no registrar ni enviar nada). Dejar de pagar ya no
 * bloquea: la tienda baja al plan Litro.
 */
export function storeAccess(s: { status: StoreStatus | string }): StoreAccess {
  return s.status === 'suspended' || s.status === 'cancelled' ? 'readonly' : 'full'
}

/** "Pinturas La Paleta" → "pinturas-la-paleta" */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '')
}

export function normalizeModules(value: unknown): StoreModules {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<Record<StoreModule, unknown>>
  return Object.fromEntries(STORE_MODULES.map(m => [m, v[m] === undefined ? DEFAULT_MODULES[m] : v[m] === true])) as StoreModules
}

export const isStoreAdminRole = (role: StoreRole) => role === 'admin'
