import type { MetadataRoute } from 'next'
import { PUBLIC_PAGES, absoluteUrl } from '@/lib/site'

/**
 * sitemap.xml: una entrada por cada página pública real. La fecha solo va en
 * las páginas que la tienen (`updated` en lib/site.ts); una fecha que no
 * corresponde al cambio de la página hace que Google las ignore todas.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGES.map(p => ({
    url: absoluteUrl(p.path),
    ...(p.updated ? { lastModified: p.updated } : {}),
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }))
}
