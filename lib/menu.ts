/**
 * El menú de la app: qué grupos y pantallas hay, qué ve cada quien y en cuál
 * está según la dirección. Lo dibujan components/SideMenu.tsx (menú lateral) y
 * AppShell (barra de abajo del celular y título de la pantalla).
 *
 * Un grupo se despliega y muestra sus pantallas. Las de una misma sección
 * (Hoy, Cartera y Oportunidades) comparten ruta y se distinguen con ?tab=; la
 * principal no lleva ?tab=. En la computadora el menú las cambia; en el
 * celular, donde el menú está escondido, siguen las pestañas en la página.
 *
 * Quién ve cada pantalla (y si va con candado) sale de lib/screenAccess.ts;
 * aquí solo el orden, los nombres y los grupos. En Litro salen todas las
 * secciones de Cubeta con candado, para que se vea lo que se gana al cambiar.
 */
import type { StoreModules } from './stores'
import { SCREENS, inMenu, screenAccess, type Need, type ScreenId, type Viewer } from './screenAccess'

export type MenuIcon = 'home' | 'whatsapp' | 'mail' | 'contacts' | 'commercial' | 'sales' | 'chart' | 'calendar' | 'formulas' | 'settings'

/** Pantallas del menú (Equipo hoy se abre dentro de Reportes). */
export type MenuPageId = Exclude<ScreenId, 'equipoHoy'>

export type MenuPage = {
  id: MenuPageId
  label: string
  path: string
  /** Valor de ?tab= (sin él, es la principal de su ruta). */
  tab?: string
  /** Título de la barra superior. */
  title: string
  subtitle: string
  /** Se ve con candado (viene en Cubeta). */
  locked?: boolean
}

export type MenuGroupId = 'whatsapp' | 'comercial' | 'ventas'

export type MenuEntry =
  | { kind: 'page'; icon: MenuIcon; page: MenuPage }
  | { kind: 'group'; id: MenuGroupId; label: string; icon: MenuIcon; pages: MenuPage[] }
  /** Línea entre lo suelto y los grupos. */
  | { kind: 'divider'; id: string }

export type MenuAccess = {
  isAdmin: boolean
  /** null: todavía no se sabe (sin tienda); se ve todo lo que no es de administradores. */
  modules: StoreModules | null
  /** Reportes incluidos en su plan. */
  reports: boolean
  /** Sección Correo (Cubeta; mientras se prueba, solo algunas tiendas). */
  mail?: boolean
  /** Lo que su plan no trae y Cubeta sí: se ve con candado. */
  locks?: readonly Need[]
}

/** Dirección de una pantalla, de la tabla de lib/screenAccess.ts. */
const at = (id: MenuPageId) => {
  const s: { path: string; tab?: string } = SCREENS[id]
  return s.tab ? { path: s.path, tab: s.tab } : { path: s.path }
}
const single = (id: MenuPageId, label: string, subtitle: string): MenuPage => ({ id, label, ...at(id), title: label, subtitle })

export const CONFIG_PAGE = single('configuracion', 'Configuración', 'Tu tienda, equipo e integraciones')

/** El menú de alguien cuya tienda aún no se sabe: modules null; Reportes y Correo como digan. */
const menuViewer = ({ isAdmin, modules, reports, mail = false, locks = [] }: MenuAccess): Viewer =>
  ({ isAdmin, modules, features: { reports, mail }, locks })

/**
 * Lo que ve esta persona, en orden: arriba lo suelto de todos los días, luego
 * los grupos y al final las herramientas. Así lo suelto no se mueve al abrir
 * un grupo.
 */
export function menuFor(access: MenuAccess): MenuEntry[] {
  const viewer = menuViewer(access)
  const verdict = (id: MenuPageId) => screenAccess(id, viewer)
  const shown = (id: MenuPageId) => inMenu(verdict(id))
  const lock = (id: MenuPageId) => verdict(id).verdict === 'locked' ? { locked: true } : {}
  const sub = (id: MenuPageId, label: string): Omit<MenuPage, 'title' | 'subtitle'> => ({ id, label, ...at(id), ...lock(id) })
  const group = (id: MenuGroupId, label: string, icon: MenuIcon, pages: Omit<MenuPage, 'title' | 'subtitle'>[]): MenuEntry =>
    ({ kind: 'group', id, label, icon, pages: pages.map(p => ({ ...p, title: p.label, subtitle: label })) })
  const page = (icon: MenuIcon, p: MenuPage): MenuEntry => ({ kind: 'page', icon, page: { ...p, ...lock(p.id) } })
  const divider = (id: string): MenuEntry => ({ kind: 'divider', id })

  const campaigns = shown('campanas')
  const templates = shown('plantillas')

  return [
    page('home', single('inicio', 'Inicio', 'Lo que hay que atender hoy')),
    page('calendar', single('agenda', 'Agenda', 'Recordatorios y seguimientos')),
    page('contacts', single('contactos', 'Contactos', 'Tu base de clientes')),
    divider('grupos'),
    // El Gmail o el Outlook de cada persona (arriba de WhatsApp)
    ...(shown('correo') ? [page('mail', single('correo', 'Correo', 'Tu Gmail u Outlook'))] : []),
    ...(campaigns || templates
      ? [group('whatsapp', 'WhatsApp', 'whatsapp', [
        sub('conversaciones', 'Conversaciones'),
        // Los resultados de cada campaña se abren desde Campañas
        ...(campaigns ? [sub('campanas', 'Campañas')] : []),
        ...(templates ? [sub('plantillas', 'Plantillas')] : []),
      ])]
      // Con una sola pantalla no hay nada que desplegar
      : shown('conversaciones')
        ? [page('whatsapp', single('conversaciones', 'WhatsApp', 'Conversaciones con tus clientes'))]
        : []),
    group('comercial', 'Sistema Comercial', 'commercial', [
      sub('hoy', 'Hoy'),
      sub('cartera', 'Cartera'),
      sub('oportunidades', 'Oportunidades'),
    ]),
    group('ventas', 'Ventas', 'sales', [
      sub('cotizaciones', 'Cotizaciones'),
      sub('productos', 'Productos'),
    ]),
    // Una sola entrada, como en Pulpos: la portada junta los reportes por tema y cada
    // uno se abre desde su tarjeta. Cada quien ve lo suyo; en Litro, con candado
    page('chart', single('reportes', 'Reportes', 'Todos tus números, por tema')),
    ...(shown('formulas')
      ? [divider('herramientas'), page('formulas', single('formulas', 'Fórmulas', 'Igualación de colores'))]
      : []),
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
