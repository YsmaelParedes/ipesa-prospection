/**
 * IP de quien visita, para los límites de intentos. Solo sirve si el visitante
 * no la puede inventar, y eso depende de dónde corre la app:
 *
 *  · Amplify (AWS): cloudfront-viewer-address ("IP:puerto") la escribe
 *    CloudFront y descarta la que mande el visitante. x-forwarded-for NO:
 *    CloudFront agrega la real al final y deja al principio lo inventado.
 *    Si faltara, 'unknown': nunca se cae a una cabecera falsificable.
 *  · Vercel: sobrescribe x-forwarded-for con la IP real. Ahí
 *    cloudfront-viewer-address sí se podría inventar, así que no se lee.
 *
 * Sin dependencias: también lo usa proxy.ts.
 */
export function clientIp(req: { headers: Headers }): string {
  // La pone Amplify en cada publicación
  if (process.env.AMPLIFY_DEPLOYMENT_ID) return viewerIp(req.headers.get('cloudfront-viewer-address')) ?? 'unknown'
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

/** "203.0.113.7:4711" o "2001:db8::1:4711" (IPv6 sin corchetes) → la IP. */
function viewerIp(address: string | null): string | null {
  const at = address?.lastIndexOf(':') ?? -1
  return at > 0 ? address!.slice(0, at).trim() || null : null
}
