/**
 * El menú de la app: qué grupos y pantallas hay, qué ve cada quien y en cuál
 * está según la dirección. Lo dibujan components/SideMenu.tsx (menú lateral) y
 * AppShell (barra de abajo del celular y título de la pantalla).
 *
 * Arriba va lo que se consulta todo el día (Contactos, Oportunidades,
 * Cotizaciones y Productos) y después los grupos, por tipo de trabajo. Los
 * grupos salen abiertos; cada quien puede cerrar los que no usa.
 *
 * Hoy y Oportunidades comparten ruta y se distinguen con ?tab=; la
 * principal no lleva ?tab=. En la computadora el menú las cambia; en el
 * celular, donde el menú está escondido, siguen las pestañas en la página.
 *
 * Quién ve cada pantalla (y si va con candado) sale de lib/screenAccess.ts;
 * aquí solo el orden, los nombres y los grupos. En Litro salen todas las
 * secciones de Cubeta con candado, para que se vea lo que se gana al cambiar.
 */
import type { StoreModules } from './stores'
import { SCREENS, inMenu, screenAccess, type Need, type ScreenId, type Viewer } from './screenAccess'

/** Pantallas del menú (Equipo hoy se abre dentro de Reportes). */
export type MenuPageId = Exclude<ScreenId, 'equipoHoy'>

export type MenuPage = {
  id: MenuPageId
  /** Nombre en el menú y título de la pantalla. */
  label: string
  path: string
  /** Valor de ?tab= (sin él, es la principal de su ruta). */
  tab?: string
  /** Se ve con candado (viene en Cubeta). */
  locked?: boolean
  /** Una aclaración debajo del nombre. */
  note?: string
}

export type MenuGroupId = 'comercial' | 'mensajes' | 'marketing' | 'tienda'

export type MenuEntry =
  | { kind: 'page'; page: MenuPage }
  | { kind: 'group'; id: MenuGroupId; label: string; pages: MenuPage[] }
  /** Línea entre Inicio y lo demás, y antes de lo que solo ve el operador. */
  | { kind: 'divider'; id: string }

export type MenuAccess = {
  isAdmin: boolean
  /** null: todavía no se sabe (sin tienda); se ve todo lo que no es de administradores. */
  modules: StoreModules | null
  /** Reportes incluidos en su plan. */
  reports: boolean
  /** Sección Correo (Cubeta). */
  mail?: boolean
  /** Lo que su plan no trae y Cubeta sí: se ve con candado. */
  locks?: readonly Need[]
  /** Opera la plataforma: al final ve las Observaciones de las tiendas. */
  operator?: boolean
}

/** Una pantalla con su dirección, de la tabla de lib/screenAccess.ts. */
const screen = (id: MenuPageId, label: string): MenuPage => {
  const s: { path: string; tab?: string } = SCREENS[id]
  return { id, label, path: s.path, ...(s.tab ? { tab: s.tab } : {}) }
}

export const CONFIG_PAGE = screen('configuracion', 'Configuración')

/** El menú de alguien cuya tienda aún no se sabe: modules null; Reportes y Correo como digan. */
const menuViewer = ({ isAdmin, modules, reports, mail = false, locks = [], operator }: MenuAccess): Viewer =>
  ({ isAdmin, operator, modules, features: { reports, mail }, locks })

/** Lo que ve esta persona, en orden. Un grupo sin nada que mostrar no sale. */
export function menuFor(access: MenuAccess): MenuEntry[] {
  const viewer = menuViewer(access)
  const visible = (pages: MenuPage[]) => pages.flatMap(p => {
    const v = screenAccess(p.id, viewer)
    return inMenu(v) ? [v.verdict === 'locked' ? { ...p, locked: true } : p] : []
  })
  const loose = (...pages: MenuPage[]): MenuEntry[] => visible(pages).map(page => ({ kind: 'page', page }))
  const group = (id: MenuGroupId, label: string, ...all: MenuPage[]): MenuEntry[] => {
    const pages = visible(all)
    return pages.length ? [{ kind: 'group', id, label, pages }] : []
  }

  const ofOperator = loose({ ...screen('observaciones', 'Observaciones'), note: 'Solo tú ves esta pantalla' })

  return [
    ...loose(screen('inicio', 'Inicio')),
    { kind: 'divider', id: 'registros' },
    ...loose(
      screen('contactos', 'Contactos'),
      screen('oportunidades', 'Oportunidades'),
      screen('cotizaciones', 'Cotizaciones'),
      screen('productos', 'Productos'),
    ),
    ...group('comercial', 'Sistema Comercial',
      screen('hoy', 'Hoy'),
      screen('agenda', 'Agenda'),
    ),
    ...group('mensajes', 'Mensajes',
      screen('conversaciones', 'WhatsApp'),
      // El Gmail o el Outlook de cada persona
      screen('correo', 'Correo'),
    ),
    ...group('marketing', 'Marketing',
      // Los resultados de cada campaña se abren desde Campañas
      screen('campanas', 'Campañas'),
      screen('plantillas', 'Plantillas'),
    ),
    ...group('tienda', 'Tienda',
      // Una sola entrada: la portada junta los reportes por tema y cada uno se abre desde su tarjeta
      screen('reportes', 'Reportes'),
      screen('formulas', 'Fórmulas'),
    ),
    ...(ofOperator.length ? [{ kind: 'divider', id: 'operador' } satisfies MenuEntry, ...ofOperator] : []),
  ]
}

export const menuPages = (entries: MenuEntry[]): MenuPage[] => entries.flatMap(e => e.kind === 'page' ? [e.page] : e.kind === 'group' ? e.pages : [])

/** En qué pantalla está según la dirección (la ficha de un producto cuenta como Productos). null: ninguna del menú. */
export function pageAt(entries: MenuEntry[], pathname: string, tab: string | null): MenuPage | null {
  const here = [...menuPages(entries), CONFIG_PAGE].filter(p => p.path === '/' ? pathname === '/' : pathname === p.path || pathname.startsWith(`${p.path}/`))
  return here.find(p => p.tab && p.tab === tab) ?? here.find(p => !p.tab) ?? here[0] ?? null
}

export function groupOf(entries: MenuEntry[], page: MenuPage | null): MenuGroupId | null {
  const e = page && entries.find(x => x.kind === 'group' && x.pages.some(p => p.id === page.id))
  return e && e.kind === 'group' ? e.id : null
}

/**
 * A dónde lleva una pantalla. Dentro de Reportes los filtros viven en la
 * dirección: al volver a la portada desde un reporte se conserva el periodo.
 */
export function pageHref(page: MenuPage, at?: { pathname: string; search: URLSearchParams }): string {
  const qs = new URLSearchParams(at && page.path === '/reportes' && at.pathname === '/reportes' ? at.search : undefined)
  qs.delete('tab')
  if (page.tab) qs.set('tab', page.tab)
  const s = qs.toString()
  return s ? `${page.path}?${s}` : page.path
}
