/**
 * Reglas de la plataforma multi-tienda compartidas por cliente y servidor
 * (sin dependencias de Node): estados, planes, módulos y catálogos
 * iniciales de cada tienda nueva.
 */

/** Días de gracia de un plan de paga asignado a mano (cortesía) antes de bajar a Litro. */
export const PAYMENT_GRACE_DAYS = 3
const DAY = 24 * 60 * 60 * 1000

/**
 * Prueba gratis de una tienda nueva: Cubeta por estos días, sin tarjeta. Se
 * guarda como una cortesía que vence (plan cubeta + paid_until) y en
 * trial_ends_at, el día en que termina para quien la ve. paid_until queda los
 * días de gracia antes, así baja a Litro justo en trial_ends_at.
 */
export const TRIAL_DAYS = 14
export const TRIAL_PLAN = 'cubeta' as const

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

/**
 * Planes. El precio vive en Stripe (precios con lookup_key, lib/stripe.ts);
 * aquí solo lo que incluye cada uno.
 *  · maxUsers: usuarios activos de la tienda, contando a los administradores (Litro: solo uno).
 *  · allowAdmins: si puede haber más de un administrador (sin él, solo quien abrió la tienda).
 *  · maxContacts / maxProducts: null = sin límite. Los mismos números están
 *    en la función plan_quota() de la base, que los hace cumplir: cambia los dos.
 *  · whatsapp: incluye la bandeja de WhatsApp y sus plantillas.
 *  · campaigns: incluye Campañas (siempre encima de WhatsApp conectado).
 *  · paid: se cobra con Stripe.
 *  · reports: sección Reportes (Equipo hoy, Desempeño, Mi avance) y su Excel.
 *  · mail: sección Correo (Gmail u Outlook de cada persona).
 * Dos planes a la venta: Litro (gratis, para trabajar solo) y Cubeta (de
 * paga, con equipo y WhatsApp). Oportunidades viene en los dos.
 * Interno = la tienda propia (IPESA): cortesía con todo, se asigna a mano en la base.
 */
export type PlanId = 'litro' | 'cubeta' | 'interno'
export type PlanDef = {
  label: string; maxUsers: number; allowAdmins: boolean
  maxContacts: number | null
  maxProducts: number | null
  whatsapp: boolean; paid: boolean
  campaigns: boolean
  /** Sistema comercial en equipo: reparto, Equipo hoy y la meta del equipo. */
  salesTeam: boolean
  /** Metas propias para cada vendedor (si no, todos usan la meta de la tienda). */
  sellerGoals: boolean
  reports: boolean
  /** Sección Correo: cada persona conecta su Gmail u Outlook (lib/mailAccess.ts). */
  mail: boolean
}
/** Funciones del plan que una ruta puede exigir con requireStore({ feature }). */
export type PlanFeature = 'salesTeam' | 'sellerGoals' | 'reports' | 'mail'
/** Lo que se le dice a quien intenta usarlas sin tenerlas en su plan. */
export const PLAN_FEATURE_REQUIRED: Record<PlanFeature, string> = {
  salesTeam: 'El reparto de clientes y las metas del equipo vienen en el plan Cubeta.',
  sellerGoals: 'Las metas propias para cada vendedor vienen en el plan Cubeta.',
  reports: 'Reportes viene en el plan Cubeta.',
  mail: 'Correo viene en el plan Cubeta.',
}

export const PLANS: Record<PlanId, PlanDef> = {
  litro:   { label: 'Litro',   maxUsers: 1,  allowAdmins: false, maxContacts: 200,  maxProducts: 200,  whatsapp: false, campaigns: false, paid: false, salesTeam: false, sellerGoals: false, reports: false, mail: false },
  cubeta:  { label: 'Cubeta',  maxUsers: 10, allowAdmins: true,  maxContacts: null, maxProducts: null, whatsapp: true,  campaigns: true,  paid: true,  salesTeam: true,  sellerGoals: true,  reports: true,  mail: true },
  interno: { label: 'Interno', maxUsers: 50, allowAdmins: true,  maxContacts: null, maxProducts: null, whatsapp: true,  campaigns: true,  paid: false, salesTeam: true,  sellerGoals: true,  reports: true,  mail: true },
}
/** Planes que se venden (en orden), sin la cortesía interna. */
export const PUBLIC_PLANS = ['litro', 'cubeta'] as const satisfies readonly PlanId[]
/** El único plan de paga. */
export const PAID_PLAN = 'cubeta' as const
export type PaidPlanId = typeof PAID_PLAN
export const DEFAULT_PLAN: PlanId = 'litro'
export const isPlanId = (v: unknown): v is PlanId => typeof v === 'string' && Object.hasOwn(PLANS, v)
export const planOf = (plan: string) => PLANS[isPlanId(plan) ? plan : DEFAULT_PLAN]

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
 * la tienda fuera de la app (avisos push): todos, salvo en Litro, donde solo
 * entra el administrador principal.
 */
export function audienceUsers(
  store: PlanFields & { created_by?: string | null },
  activeMembers: { user_id: string; role: string }[],
  now = Date.now(),
): string[] {
  if (effectivePlan(store, now) !== 'litro') return activeMembers.map(m => m.user_id)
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

/** Estados de Stripe con los que la suscripción sigue dando el plan pagado. */
export const PAID_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'] as const
/** Estados de Stripe con los que la suscripción terminó (la tienda baja a Litro). */
export const ENDED_SUBSCRIPTION_STATUSES = ['canceled', 'unpaid', 'incomplete_expired'] as const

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
