/**
 * Quién puede abrir cada pantalla: una sola tabla para el menú (lib/menu.ts),
 * la guardia de cada página y la precarga (lib/apiClient.ts). El servidor
 * hace cumplir lo mismo con requireStore({ admin, module, feature }) en cada
 * ruta; tests/screen-access.test.cjs revisa que las dos cosas coincidan.
 * Cliente y servidor, sin dependencias.
 */
import type { PlanFeature } from './planCatalog'
import type { StoreModule, StoreModules } from './stores'

/** Lo que pide una pantalla: ser administrador, operar la plataforma, un módulo de la tienda o una función del plan. */
export type Need = 'admin' | 'operator' | StoreModule | PlanFeature

/**
 * Qué pasa si le falta algo. Si es porque su plan no lo trae y Cubeta sí
 * (Viewer.locks), siempre va con candado: en Litro se ve todo lo que se gana
 * al cambiar. Si no:
 *  · locked: se ve en el menú con candado y la página explica lo que trae el plan.
 *  · offer: el administrador la ve para que se le ofrezca; los demás no (WhatsApp sin conectar).
 *  · hidden: no aparece en el menú; si alguien llega por la dirección, la página dice por qué.
 */
export type WhenMissing = 'locked' | 'offer' | 'hidden'

export type Screen = {
  path: string
  /** Valor de ?tab= (sin él, es la principal de su ruta). */
  tab?: string
  /** En orden: el primero que falta decide qué se le explica a la persona. */
  needs: readonly Need[]
  whenMissing: WhenMissing
}

const free = (path: string, tab?: string): Screen => ({ path, ...(tab ? { tab } : {}), needs: [], whenMissing: 'hidden' })

export const SCREENS = {
  inicio: free('/'),
  agenda: free('/recordatorios'),
  contactos: free('/contactos'),
  // El Gmail o el Outlook de cada persona (Cubeta; mientras se prueba, solo algunas tiendas)
  correo: { path: '/correo', needs: ['mail'], whenMissing: 'hidden' },
  // Apagado se le muestra al administrador, para ofrecérselo
  conversaciones: { path: '/whatsapp', needs: ['whatsapp'], whenMissing: 'offer' },
  // Las campañas salen por el WhatsApp de la tienda y las maneja un administrador
  campanas: { path: '/campanas', needs: ['whatsapp', 'campaigns', 'admin'], whenMissing: 'hidden' },
  // Las plantillas (crearlas y ver si WhatsApp las aprobó) también son del administrador
  plantillas: { path: '/plantillas', needs: ['whatsapp', 'admin'], whenMissing: 'hidden' },
  hoy: free('/comercial'),
  oportunidades: free('/comercial', 'oportunidades'),
  cotizaciones: free('/cotizaciones'),
  productos: free('/productos'),
  // En Litro, con candado
  reportes: { path: '/reportes', needs: ['reports'], whenMissing: 'locked' },
  // Reportes › Equipo hoy: el equipo contra sus metas (sistema comercial en equipo)
  equipoHoy: { path: '/reportes', tab: 'equipo', needs: ['reports', 'admin', 'salesTeam'], whenMissing: 'hidden' },
  // Extra que no se ofrece en la plataforma (las fórmulas son de IPESA)
  formulas: { path: '/formulas', needs: ['formulas'], whenMissing: 'hidden' },
  // Lo que mandan las tiendas desde el botón «Observaciones»; solo la ve quien opera Matices (lib/operators.ts)
  observaciones: { path: '/observaciones', needs: ['operator'], whenMissing: 'hidden' },
  configuracion: free('/configuracion'),
} as const satisfies Record<string, Screen>

export type ScreenId = keyof typeof SCREENS

/** Secciones de Configuración y lo que pide cada una (las de la tienda son del administrador). */
export const SETTINGS_TABS = {
  perfil: [], avisos: [], seguridad: [], catalogos: [],
  tienda: ['admin'], equipo: ['admin'], cotizaciones: ['admin'], whatsapp: ['admin'], plan: ['admin'],
} as const satisfies Record<string, readonly Need[]>

export type SettingsTabId = keyof typeof SETTINGS_TABS

/**
 * Quién mira. `modules` null: todavía no se sabe la tienda (cuenta como que
 * los tiene); una función que no viene en `features` también.
 */
export type Viewer = {
  isAdmin: boolean
  /** Opera la plataforma (platform_admins). */
  operator?: boolean
  modules: StoreModules | null
  features: Partial<Record<PlanFeature, boolean>> | null
  /** Lo que su plan no trae y Cubeta sí (lib/upgrade.ts → planLocks): se ve con candado. */
  locks?: readonly Need[]
}

const MODULE_NEEDS: readonly string[] = ['whatsapp', 'campaigns', 'formulas'] satisfies StoreModule[]

function has(viewer: Viewer, need: Need): boolean {
  if (need === 'admin') return viewer.isAdmin
  if (need === 'operator') return !!viewer.operator
  if (MODULE_NEEDS.includes(need)) return viewer.modules ? viewer.modules[need as StoreModule] : true
  return viewer.features?.[need as PlanFeature] ?? true
}

export type ScreenVerdict = 'open' | 'locked' | 'offer' | 'hidden'
export type ScreenAccess = { verdict: ScreenVerdict; missing: Need | null }

/** Qué ve esta persona en una pantalla y, si no la puede usar, lo primero que le falta. */
export function screenAccess(id: ScreenId, viewer: Viewer): ScreenAccess {
  const screen: Screen = SCREENS[id]
  const missing = screen.needs.find(n => !has(viewer, n)) ?? null
  if (!missing) return { verdict: 'open', missing: null }
  if (viewer.locks?.includes(missing)) return { verdict: 'locked', missing }
  const verdict = screen.whenMissing === 'offer' ? (viewer.isAdmin ? 'offer' : 'hidden') : screen.whenMissing
  return { verdict, missing }
}

/** Aparece en el menú (abierta, con candado o para ofrecerla). */
export const inMenu = (a: ScreenAccess) => a.verdict !== 'hidden'

export const settingsTabOpen = (id: SettingsTabId, viewer: Viewer) =>
  (SETTINGS_TABS[id] as readonly Need[]).every(n => has(viewer, n))

/** La pantalla principal de una ruta (sin ?tab=), si es del menú. */
export function screenAt(path: string): ScreenId | null {
  const hit = (Object.entries(SCREENS) as [ScreenId, Screen][]).find(([, s]) => s.path === path && !s.tab)
  return hit ? hit[0] : null
}

/** Lo que el navegador sabe de la tienda activa (la sesión, lib/profile.ts). */
type SessionLike = {
  isAdmin?: boolean
  operator?: boolean
  store: { modules: StoreModules; reports: boolean; salesTeam: boolean; mail?: { section: boolean } | null; locks?: readonly Need[] } | null
}

/** Quién mira, según su sesión. Sin tienda todavía, todo cuenta como incluido. */
export function viewerOf(session: SessionLike): Viewer {
  const store = session.store
  return {
    isAdmin: !!session.isAdmin,
    ...(session.operator ? { operator: true } : {}),
    modules: store?.modules ?? null,
    features: store ? { reports: store.reports, salesTeam: store.salesTeam, mail: !!store.mail?.section } : null,
    locks: store?.locks ?? [],
  }
}
