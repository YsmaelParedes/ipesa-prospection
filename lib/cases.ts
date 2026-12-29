/**
 * Casos de clientes del sitio público, con permiso de cada tienda. Solo
 * totales de sus Reportes: nada de montos ni datos de sus clientes. Cambia
 * `updated` y `cutoff` cuando cambien las cifras: van en la página y en el sitemap.
 */
export const IPESA_CASE = {
  path: '/inicio/casos/ipesa',
  store: 'IPESA Lomas de Angelópolis',
  published: '2026-12-28',
  updated: '2026-12-28',
  cutoff: '28 de diciembre de 2026',
  quote: 'Me ayudó a automatizar y ver la información más fácil que con Excel',
} as const
