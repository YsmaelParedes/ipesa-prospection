/**
 * Guías del sitio público (/inicio/guias): artículos útiles para dueños de
 * tiendas, escritos para lo que sí se busca en Google. De aquí salen la
 * portada de Guías, los metadatos, los datos estructurados y el sitemap. El
 * texto de cada una vive en app/inicio/guias/content/.
 *
 * No confundir con las «Guías paso a paso» del Centro de ayuda
 * (lib/helpDocs.ts), que explican cómo usar Matices.
 */
export type Guide = {
  slug: string
  /** Título de la página (H1). */
  title: string
  /** Título en Google, sin el nombre de la marca. */
  seoTitle: string
  /** Descripción en Google (hasta 160 caracteres) y en la tarjeta. */
  desc: string
  /** AAAA-MM-DD. Cambia `updated` solo cuando cambie el texto: va en el sitemap. */
  published: string
  updated: string
  /** Plantilla para descargar, en public/inicio/descargas/ (scripts/guide-templates.py). */
  file?: { name: string; label: string; note: string }
}

export const GUIDES_BASE = '/inicio/guias'
/** Bajo /inicio/ para que el proxy la deje pasar sin sesión. */
export const DOWNLOADS_BASE = '/inicio/descargas'

export const GUIDES: Guide[] = [
  {
    slug: 'seguimiento-de-cotizaciones',
    title: 'Formato de seguimiento de cotizaciones en Excel',
    seoTitle: 'Formato de seguimiento de cotizaciones en Excel',
    desc: 'Descarga gratis el formato en Excel, con resumen automático, y frases para dar seguimiento a una cotización por WhatsApp sin sonar insistente.',
    published: '2026-12-28',
    updated: '2026-12-28',
    file: { name: 'formato-seguimiento-de-cotizaciones.xlsx', label: 'Descargar el formato en Excel', note: 'Gratis y sin registro. También abre en Google Sheets.' },
  },
  {
    slug: 'base-de-datos-de-clientes-excel',
    title: 'Base de datos de clientes en Excel para tu tienda',
    seoTitle: 'Base de datos de clientes en Excel, gratis',
    desc: 'Descarga gratis una base de datos de clientes en Excel para tu tienda: marca teléfonos repetidos o incompletos y te dice qué datos vale la pena pedir.',
    published: '2026-12-28',
    updated: '2026-12-28',
    file: { name: 'base-de-datos-de-clientes.xlsx', label: 'Descargar la base en Excel', note: 'Gratis y sin registro. También abre en Google Sheets.' },
  },
  {
    slug: 'whatsapp-business-varios-usuarios',
    title: 'WhatsApp Business con varios usuarios: cómo hacerlo en tu tienda',
    seoTitle: 'WhatsApp Business con varios usuarios: cómo hacerlo',
    desc: 'Cuántas personas pueden usar el mismo WhatsApp Business, cómo vincular dispositivos y cuándo te conviene una bandeja para todo tu equipo.',
    published: '2026-12-28',
    updated: '2026-12-28',
  },
]

export const guideBySlug = (slug: string) => GUIDES.find(g => g.slug === slug) ?? null
export const guideHref = (slug: string) => `${GUIDES_BASE}/${slug}`

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** "2026-12-28" → "28 de diciembre de 2026" (sin pasar por Date: no cambia con el huso horario). */
export function guideDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTHS[m - 1]} de ${y}`
}
