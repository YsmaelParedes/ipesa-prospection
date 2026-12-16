/** URL pública del sitio para armar enlaces (o el origen de la petición). Solo servidor. */
export function siteOrigin(reqOrigin: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
  return configured || reqOrigin
}
