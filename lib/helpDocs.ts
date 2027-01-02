/**
 * Índice del Centro de ayuda (/inicio/ayuda): los grupos del menú lateral y
 * cada página con su título y una línea de qué trae. De aquí salen el menú,
 * los enlaces Anterior / Siguiente, las tarjetas de la portada y el sitemap.
 * El texto de cada página vive en app/inicio/ayuda/content/.
 *
 * slug '' es la portada (Bienvenida).
 */
import { TRIAL_DAYS } from './planCatalog'

export type HelpDoc = { slug: string; title: string; desc: string }
export type HelpGroup = { title: string; docs: HelpDoc[] }

export const HELP_BASE = '/inicio/ayuda'

export const HELP_GROUPS: HelpGroup[] = [
  {
    title: 'Primeros pasos',
    docs: [
      { slug: '', title: 'Bienvenida', desc: 'Qué es Matices y por dónde empezar.' },
      { slug: 'inicio-rapido', title: 'Inicio rápido', desc: 'Crea tu cuenta, configura tu tienda y deja todo listo en minutos.' },
      { slug: 'conoce-la-app', title: 'Conoce la app', desc: 'El menú, la barra de arriba, el Inicio, el buscador y el botón Agregar.' },
      { slug: 'equipo', title: 'Tu equipo y sus permisos', desc: 'Invita a tus vendedores y decide qué puede hacer cada uno.' },
    ],
  },
  {
    title: 'Guías paso a paso',
    docs: [
      { slug: 'guia-primer-dia', title: 'Tu primer día de llamadas', desc: 'De la lista de Hoy a tu Agenda, en 5 pasos.' },
      { slug: 'guia-primera-cotizacion', title: 'Tu primera cotización', desc: 'Ármala, mándala por WhatsApp y dale seguimiento.' },
      { slug: 'guia-primera-campana', title: 'Tu primera campaña', desc: 'Una promoción por WhatsApp a un grupo de clientes.' },
    ],
  },
  {
    title: 'Ventas',
    docs: [
      { slug: 'sistema-comercial', title: 'Sistema Comercial', desc: 'Hoy y Oportunidades: a quién llamar y cómo te fue.' },
      { slug: 'cotizaciones', title: 'Cotizaciones', desc: 'Hazlas en Matices o sube las que ya tienes, y síguelas.' },
      { slug: 'productos', title: 'Productos y listas de precios', desc: 'Tu catálogo, importado del Excel de tu punto de venta.' },
    ],
  },
  {
    title: 'Clientes',
    docs: [
      { slug: 'contactos', title: 'Contactos', desc: 'Tu base de clientes: alta, vistas, filtros y la ficha de cada uno.' },
      { slug: 'importar-contactos', title: 'Importar desde Excel', desc: 'Pasa tu lista de clientes a Matices en un paso.' },
      { slug: 'agenda-y-avisos', title: 'Agenda y avisos', desc: 'Recordatorios, seguimientos y avisos en tu celular.' },
    ],
  },
  {
    title: 'WhatsApp',
    docs: [
      { slug: 'conectar-whatsapp', title: 'Conecta tu WhatsApp', desc: 'El número de tu tienda en Matices, en unos clics.' },
      { slug: 'conversaciones', title: 'Conversaciones', desc: 'Los chats de tu tienda, atendidos por todo tu equipo.' },
      { slug: 'campanas', title: 'Campañas', desc: 'Promociones a tus grupos de clientes, en 3 pasos.' },
      { slug: 'plantillas', title: 'Plantillas', desc: 'Créalas, mándalas a revisión y ve si WhatsApp las aprobó.' },
    ],
  },
  {
    title: 'Reportes',
    docs: [
      { slug: 'reportes', title: 'Reportes y metas', desc: 'Cómo va tu equipo hoy y en cualquier periodo.' },
    ],
  },
  {
    title: 'Tu cuenta',
    docs: [
      { slug: 'planes-y-pagos', title: 'Planes y pagos', desc: `Litro, Cubeta, la prueba de ${TRIAL_DAYS} días y tu factura.` },
      { slug: 'configuracion', title: 'Configuración', desc: 'Qué hay en cada sección de Configuración.' },
      { slug: 'tu-informacion', title: 'Tu información', desc: 'Quién ve qué, cómo se protege y cómo descargarla.' },
      { slug: 'observaciones', title: 'Observaciones', desc: 'Cuéntanos qué falla o qué te gustaría, con una foto de tu pantalla.' },
      { slug: 'preguntas-frecuentes', title: 'Preguntas frecuentes', desc: 'Lo que más nos preguntan, en corto.' },
    ],
  },
]

export const HELP_DOCS: (HelpDoc & { group: string })[] = HELP_GROUPS.flatMap(g => g.docs.map(d => ({ ...d, group: g.title })))

export const helpHref = (slug: string) => (slug ? `${HELP_BASE}/${slug}` : HELP_BASE)

export const helpDoc = (slug: string) => HELP_DOCS.find(d => d.slug === slug) ?? null

/** La página de antes y la de después, en el orden del menú. */
export function helpNeighbors(slug: string) {
  const i = HELP_DOCS.findIndex(d => d.slug === slug)
  return { prev: i > 0 ? HELP_DOCS[i - 1] : null, next: i >= 0 && i < HELP_DOCS.length - 1 ? HELP_DOCS[i + 1] : null }
}
