import { IPESA_CASE } from '@/lib/cases'
import { GMAIL_SOON, MAIL_SOON } from './correo/availability'

/**
 * Menú del sitio de presentación: cuatro entradas. "Producto" y "Para tu
 * tienda" abren un panel con sus páginas (una franja de color, nombre y una
 * línea de qué es). El pie usa las mismas páginas.
 */
export type MenuItem = { href: string; label: string; desc: string; color: string }
export type NavEntry = { label: string; href: string } | { label: string; items: MenuItem[] }

const PRODUCT: MenuItem[] = [
  { href: '/inicio/sistema-comercial', label: 'Sistema Comercial', desc: 'A quién llamar hoy', color: 'var(--brand)' },
  { href: '/inicio/cotizaciones', label: 'Cotizaciones', desc: 'En PDF por WhatsApp y correo', color: 'var(--c-cyan)' },
  { href: '/inicio/whatsapp', label: 'WhatsApp', desc: 'Los chats, con tu equipo', color: 'var(--c-green)' },
  { href: '/inicio/campanas', label: 'Campañas', desc: 'Promociones por grupo', color: 'var(--c-magenta)' },
  { href: '/inicio/contactos', label: 'Contactos', desc: 'Tu base por zonas', color: 'var(--c-yellow)' },
  { href: '/inicio/correo', label: 'Correo', desc: MAIL_SOON ? 'Muy pronto: tu Gmail u Outlook' : GMAIL_SOON ? 'Tu Outlook junto a tus clientes' : 'Tu Gmail u Outlook aquí', color: 'var(--c-blue)' },
  { href: '/inicio/equipo-y-permisos', label: 'Equipo y permisos', desc: 'Metas y quién puede hacer qué', color: 'var(--ink)' },
]

const STORES: MenuItem[] = [
  { href: '/inicio/para-tu-tienda/tiendas-de-pintura', label: 'Tiendas de pintura', desc: 'Pintores, obra y hogar', color: 'var(--brand)' },
  { href: '/inicio/para-tu-tienda/ferreterias', label: 'Ferreterías', desc: 'Mostrador y rutas por zona', color: 'var(--c-yellow)' },
  { href: '/inicio/para-tu-tienda/distribuidores', label: 'Distribuidores', desc: 'Cotizaciones grandes, por zona', color: 'var(--c-cyan)' },
]

export const NAV: NavEntry[] = [
  { label: 'Producto', items: PRODUCT },
  { label: 'Para tu tienda', items: STORES },
  { label: 'Precios', href: '/inicio/precios' },
  { label: 'Ayuda', href: '/inicio/ayuda' },
]

type FooterLink = { href: string; label: string }
const names = (items: MenuItem[]): FooterLink[] => items.map(({ href, label }) => ({ href, label }))

/** Pie de página: las mismas páginas, más ayuda, contacto y legales. */
export const FOOTER_GROUPS: { title: string; links: FooterLink[] }[] = [
  { title: 'Producto', links: names(PRODUCT) },
  { title: 'Para tu tienda', links: [...names(STORES), { href: IPESA_CASE.path, label: 'Caso IPESA' }, { href: '/inicio/precios', label: 'Precios' }] },
  {
    title: 'Ayuda',
    links: [
      { href: '/inicio/ayuda', label: 'Centro de ayuda' },
      { href: '/inicio/ayuda/inicio-rapido', label: 'Cómo empezar' },
      { href: '/inicio/ayuda/preguntas-frecuentes', label: 'Preguntas frecuentes' },
      { href: '/inicio/guias', label: 'Guías y plantillas' },
      { href: '/inicio/contacto', label: 'Escríbenos' },
    ],
  },
  { title: 'Legal', links: [{ href: '/terminos', label: 'Términos' }, { href: '/privacidad', label: 'Aviso de privacidad' }] },
]
