import type { Metadata } from 'next'
import { APP_NAME, APP_TAGLINE } from './brand'
import { IPESA_CASE } from './cases'
import type { PublicPrices } from './billing'
import { EMAILS } from './legal'
import { GUIDES, GUIDES_BASE, guideHref } from './guides'
import { HELP_DOCS, helpHref } from './helpDocs'
import { MAIL_OPEN_TO_ALL } from './mailAccess'
import { PAID_PLAN, PLANS } from './stores'

/**
 * Datos del sitio público para buscadores (Google, redes al compartir un enlace).
 * Solo lo usan metadatos, robots, sitemap y datos estructurados; nada de esto
 * cambia lo que ve quien usa el CRM.
 */

/** Dirección pública, sin diagonal final. NEXT_PUBLIC_SITE_URL permite probar en otro dominio. */
const REAL_SITE = 'https://www.matices.app'
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || REAL_SITE).replace(/\/+$/, '')
/** Una copia en otra dirección (la vista previa de AWS) no debe salir en buscadores. */
export const IS_REAL_SITE = SITE_URL === REAL_SITE

export const SITE_DESCRIPTION =
  'El CRM para tiendas de pintura: a quién llamar hoy, cotizaciones con seguimiento, metas por vendedor y tu base de clientes por zonas. Empieza gratis.'

/** Perfiles oficiales de la marca: le dicen a Google que son del mismo Matices (hay otros negocios con ese nombre). */
export const PROFILES = ['https://www.instagram.com/matices.app/', 'https://www.facebook.com/profile.php?id=61596895567427']

/**
 * Páginas que sí deben aparecer en Google. "/" es la portada (/inicio es la misma página, sin duplicarla).
 * `updated` (AAAA-MM-DD) es la fecha del último cambio de su texto. Solo lo
 * llevan las que la tienen al día: Google deja de creer en las fechas del
 * sitemap si cambian todas juntas sin que cambie la página.
 */
export const PUBLIC_PAGES: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' | 'yearly'; updated?: string }[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/inicio/sistema-comercial', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/inicio/cotizaciones', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/contactos', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/para-tu-tienda/tiendas-de-pintura', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/para-tu-tienda/ferreterias', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/para-tu-tienda/distribuidores', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/precios', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/inicio/whatsapp', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/inicio/campanas', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/correo', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/inicio/equipo-y-permisos', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/inicio/contacto', priority: 0.6, changeFrequency: 'yearly' },
  { path: IPESA_CASE.path, priority: 0.7, changeFrequency: 'yearly', updated: IPESA_CASE.updated },
  // Guías (lib/guides.ts): la portada lleva la fecha de la más reciente
  { path: GUIDES_BASE, priority: 0.7, changeFrequency: 'weekly', updated: GUIDES.map(g => g.updated).sort().at(-1) },
  ...GUIDES.map(g => ({ path: guideHref(g.slug), priority: 0.8, changeFrequency: 'monthly' as const, updated: g.updated })),
  // Centro de ayuda: la portada y cada página (lib/helpDocs.ts)
  ...HELP_DOCS.map(d => ({ path: helpHref(d.slug), priority: d.slug ? 0.5 : 0.7, changeFrequency: 'monthly' as const })),
  { path: '/registro', priority: 0.6, changeFrequency: 'yearly' },
  { path: '/privacidad', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/terminos', priority: 0.3, changeFrequency: 'yearly' },
]

/** Lo que nunca debe indexarse: la app, la API y las pantallas de acceso con datos de una persona. */
export const PRIVATE_PATHS = [
  '/api/', '/auth/', '/login', '/recuperar', '/restablecer', '/invitacion/', '/bienvenida',
  '/contactos', '/comercial', '/whatsapp', '/campanas', '/plantillas', '/recordatorios', '/formulas', '/configuracion', '/observaciones',
]

export const absoluteUrl = (path: string) => `${SITE_URL}${path === '/' ? '' : path}`

/**
 * Metadatos de una página pública: título, descripción, dirección canónica
 * (la que Google debe guardar) y la ficha que se ve al compartir el enlace.
 * `path` es la dirección real de la página ("/" para la portada).
 */
export const OG_SIZE = { width: 1200, height: 630 }
/** Imagen para compartir el enlace (app/og/route.tsx), con la misma ficha en todas las páginas. */
// ?v=: WhatsApp y las redes guardan la imagen; subir el número al cambiarla
const OG_IMAGE = { url: '/og?v=2', ...OG_SIZE, alt: `${APP_NAME} · ${APP_TAGLINE}` }

export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: APP_NAME, locale: 'es_MX', title, description, url: path, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [OG_IMAGE.url] },
  }
}

/** Páginas que Google no debe mostrar (la app y las pantallas de acceso). */
export const SHARE_IMAGE = OG_IMAGE

export const NO_INDEX: Metadata = { robots: { index: false, follow: false } }

/**
 * Los planes como ofertas (schema.org): Litro gratis y los de paga con su
 * precio mensual de Stripe. Sin precios (Stripe falló) solo va Litro.
 */
function planOffers(prices: PublicPrices | null) {
  const url = absoluteUrl('/inicio/precios')
  const offers: object[] = [
    { '@type': 'Offer', name: `Plan ${PLANS.litro.label}`, description: 'Gratis para siempre, sin tarjeta', price: 0, priceCurrency: 'MXN', url },
  ]
  for (const id of [PAID_PLAN] as const) {
    const p = prices?.[id]
    if (!p) continue
    const currency = p.currency.toUpperCase()
    offers.push({
      '@type': 'Offer', name: `Plan ${PLANS[id].label}`, price: p.amount, priceCurrency: currency, url,
      // Cobro mensual por tienda, impuestos incluidos (así se anuncia en Precios)
      priceSpecification: {
        '@type': 'UnitPriceSpecification', price: p.amount, priceCurrency: currency,
        billingDuration: 'P1M', unitCode: 'MON', valueAddedTaxIncluded: true,
      },
    })
  }
  return offers
}

/** El producto (SoftwareApplication) con sus planes; va en la portada y en Precios. */
export function softwareAppJsonLd(prices: PublicPrices | null) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${SITE_URL}/#software`,
    name: APP_NAME,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS',
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    inLanguage: 'es-MX',
    publisher: { '@id': `${SITE_URL}/#organization` },
    offers: planOffers(prices),
    featureList: [
      'Sistema Comercial: lista de llamadas del día, oportunidades y metas por vendedor',
      'Contactos por zonas, con WhatsApp o teléfono fijo',
      'Agenda y resumen diario en el celular',
      'Bandeja de WhatsApp para todo el equipo, con cada chat ligado a su cliente (plan Cubeta)',
      'Campañas de WhatsApp a grupos de clientes, con plantillas propias y quién leyó y respondió (plan Cubeta)',
      // Solo cuando cualquier tienda con Cubeta ya lo puede usar
      ...(MAIL_OPEN_TO_ALL ? ['Correo: la bandeja de cada persona junto a sus clientes (plan Cubeta)'] : []),
    ],
  }
}

/** Datos estructurados (JSON-LD) de la marca; van en la portada. */
export function organizationJsonLd(prices: PublicPrices | null = null) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: APP_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512.png`,
      description: SITE_DESCRIPTION,
      email: EMAILS.hola,
      areaServed: 'MX',
      sameAs: PROFILES,
      contactPoint: {
        '@type': 'ContactPoint', contactType: 'customer support', email: EMAILS.soporte,
        areaServed: 'MX', availableLanguage: 'es',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: APP_NAME,
      alternateName: `${APP_NAME} · ${APP_TAGLINE}`,
      url: SITE_URL,
      inLanguage: 'es-MX',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    softwareAppJsonLd(prices),
  ]
}

/** El video «Un día con Matices» (Google lo muestra en resultados de video): va donde el video está a la vista, en la portada de Ayuda. */
export function videoJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: `Así se usa ${APP_NAME}`,
    description: 'Un día con Matices: el resumen de pendientes en el celular, la lista de a quién llamar, una llamada registrada en tres toques, un WhatsApp contestado, una venta ganada y el avance del equipo.',
    thumbnailUrl: `${SITE_URL}/video/matices-demo.jpg`,
    contentUrl: `${SITE_URL}/video/matices-demo.mp4`,
    uploadDate: '2026-12-23',
    duration: 'PT32S',
    inLanguage: 'es-MX',
  }
}

/** Un artículo de Guías, con sus fechas (las mismas que se ven en la página y en el sitemap). */
export function articleJsonLd({ headline, description, path, published, updated }: { headline: string; description: string; path: string; published: string; updated: string }) {
  const publisher = { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: APP_NAME, url: SITE_URL }
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline, description, inLanguage: 'es-MX',
    datePublished: published, dateModified: updated,
    mainEntityOfPage: absoluteUrl(path),
    image: `${SITE_URL}${OG_IMAGE.url}`,
    author: publisher, publisher,
  }
}

/** FAQPage: solo con preguntas que están a la vista en la misma página. */
export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(i => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
  }
}

/** Migas de pan de una página interna (Inicio › Sección, o Inicio › Sección › Página con `parent`). */
export function breadcrumbJsonLd(name: string, path: string, parent?: { name: string; path: string }) {
  const trail = [{ name: APP_NAME, item: SITE_URL }, ...(parent ? [{ name: parent.name, item: absoluteUrl(parent.path) }] : []), { name, item: absoluteUrl(path) }]
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, ...t })),
  }
}
