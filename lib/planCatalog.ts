/**
 * Catálogo de planes: todo lo que se sabe de cada plan en un solo lugar
 * (cliente y servidor, sin dependencias). El precio vive en Stripe (precios
 * con lookup_key, lib/stripe.ts); aquí solo lo que incluye cada plan.
 *
 * Dos planes a la venta: Litro (gratis, para trabajar solo) y Cubeta (de
 * paga, con equipo y WhatsApp). Interno = la tienda propia (IPESA): cortesía
 * con todo, se asigna a mano en la base. «Galón» ya no existe (ver
 * normalizePlanParam).
 *
 * Gemelas en la base (si cambias una, cambia la otra; tests/plan-catalog-db):
 *  · plan_quota(): los límites de contactos y productos de Litro.
 *  · store_effective_plan(): el plan de paga, los días de gracia y Litro al vencer.
 * Los usuarios por plan no tienen gemela: la base los recibe en p_plans (PLANS).
 */

export type PlanId = 'litro' | 'cubeta' | 'interno'

/** Funciones del plan que una ruta puede exigir con requireStore({ feature }). */
export type PlanFeature = 'salesTeam' | 'sellerGoals' | 'reports' | 'mail'

/**
 *  · maxUsers: usuarios activos de la tienda, contando a los administradores.
 *  · allowAdmins: si puede haber más de un administrador (sin él, solo quien abrió la tienda).
 *  · soloAdmin: solo entra el administrador principal; el resto del equipo queda en espera (Litro).
 *  · maxContacts / maxProducts: null = sin límite. Los mismos números están
 *    en la función plan_quota() de la base, que los hace cumplir.
 *  · whatsapp: incluye la bandeja de WhatsApp y sus plantillas.
 *  · campaigns: incluye Campañas (siempre encima de WhatsApp conectado).
 *  · paid: se cobra con Stripe.
 *  · reports: sección Reportes (Desempeño, Mi avance) y su Excel.
 *  · mail: sección Correo (Gmail u Outlook de cada persona, lib/mailAccess.ts).
 *  · dailyQuotes: cotizaciones por tienda al día que salen por correo y archivos que se suben.
 */
export type PlanDef = {
  label: string; maxUsers: number; allowAdmins: boolean
  soloAdmin: boolean
  maxContacts: number | null
  maxProducts: number | null
  whatsapp: boolean; paid: boolean
  campaigns: boolean
  /** Sistema comercial en equipo: reparto, Equipo hoy y la meta del equipo. */
  salesTeam: boolean
  /** Metas propias para cada vendedor (si no, todos usan la meta de la tienda). */
  sellerGoals: boolean
  reports: boolean
  mail: boolean
  dailyQuotes: { emails: number; uploads: number }
}

const FREE_QUOTES = { emails: 20, uploads: 30 }
const PAID_QUOTES = { emails: 200, uploads: 300 }

export const PLANS: Record<PlanId, PlanDef> = {
  litro:   { label: 'Litro',   maxUsers: 1,  allowAdmins: false, soloAdmin: true,  maxContacts: 200,  maxProducts: 200,  whatsapp: false, campaigns: false, paid: false, salesTeam: false, sellerGoals: false, reports: false, mail: false, dailyQuotes: FREE_QUOTES },
  cubeta:  { label: 'Cubeta',  maxUsers: 10, allowAdmins: true,  soloAdmin: false, maxContacts: null, maxProducts: null, whatsapp: true,  campaigns: true,  paid: true,  salesTeam: true,  sellerGoals: true,  reports: true,  mail: true,  dailyQuotes: PAID_QUOTES },
  interno: { label: 'Interno', maxUsers: 50, allowAdmins: true,  soloAdmin: false, maxContacts: null, maxProducts: null, whatsapp: true,  campaigns: true,  paid: false, salesTeam: true,  sellerGoals: true,  reports: true,  mail: true,  dailyQuotes: PAID_QUOTES },
}

/** Lo que se le dice a quien intenta usar una función que su plan no incluye. */
export const PLAN_FEATURE_REQUIRED: Record<PlanFeature, string> = {
  salesTeam: 'El reparto de clientes y las metas del equipo vienen en el plan Cubeta.',
  sellerGoals: 'Las metas propias para cada vendedor vienen en el plan Cubeta.',
  reports: 'Reportes viene en el plan Cubeta.',
  mail: 'Correo viene en el plan Cubeta.',
}

/** Planes que se venden (en orden), sin la cortesía interna. */
export const PUBLIC_PLANS = ['litro', 'cubeta'] as const satisfies readonly PlanId[]
/** El único plan de paga. */
export const PAID_PLAN = 'cubeta' as const
export type PaidPlanId = typeof PAID_PLAN
export const DEFAULT_PLAN: PlanId = 'litro'

/** Días de gracia de un plan de paga asignado a mano (cortesía) antes de bajar a Litro. */
export const PAYMENT_GRACE_DAYS = 3

/** Prueba gratis de una tienda nueva: Cubeta por estos días, sin tarjeta (lib/stores.ts → newStoreTrial). */
export const TRIAL_DAYS = 14
export const TRIAL_PLAN = 'cubeta' as const

/** El pago anual cuesta 10 mensualidades: estos meses salen gratis. */
export const ANNUAL_FREE_MONTHS = 2

/**
 * Precios de Stripe de cada plan de paga, por lookup key: el monto se cambia
 * allá (transfiriendo el lookup key a un precio nuevo) sin publicar código.
 */
export const STRIPE_LOOKUP_KEYS: Record<PaidPlanId, { month: string; year: string }> = {
  cubeta: { month: 'cubeta_mensual', year: 'cubeta_anual' },
}

/** Estados de Stripe con los que la suscripción sigue dando el plan pagado. */
export const PAID_SUBSCRIPTION_STATUSES = ['active', 'trialing', 'past_due'] as const

export const isPlanId = (v: unknown): v is PlanId => typeof v === 'string' && Object.hasOwn(PLANS, v)
/** Lo que incluye un plan (uno desconocido cuenta como Litro). */
export const planOf = (plan: string): PlanDef => PLANS[isPlanId(plan) ? plan : DEFAULT_PLAN]
export const planIncludes = (plan: string, feature: PlanFeature): boolean => planOf(plan)[feature]
export const featureRequiredMessage = (feature: PlanFeature) => PLAN_FEATURE_REQUIRED[feature]

/**
 * El plan de paga que pide un enlace o lo que se guardó en el navegador
 * (?plan=, ?elegir=). «galon» queda de cuando había tres planes: hoy es Cubeta.
 */
export const normalizePlanParam = (raw: unknown): PaidPlanId | null =>
  raw === 'cubeta' || raw === 'galon' ? PAID_PLAN : null

/** «1 usuario», «10 usuarios». */
export const usersLabel = (n: number) => `${n} ${n === 1 ? 'usuario' : 'usuarios'}`
