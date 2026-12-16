import { NextResponse, type NextRequest } from 'next/server'
import { sessionFingerprint } from './sessionCookie'

/**
 * Sitio en pausa (MATICES_PAUSA=1 y volver a publicar): nadie lee ni escribe
 * datos mientras se copian a otro lado (docs/cambio-a-aws.md). Todo /api
 * contesta 503 con Retry-After, así que Meta y Stripe guardan sus avisos y los
 * reintentan solos hasta que el sitio vuelve. El sitio de presentación sigue.
 */
const OPEN_PATHS = ['/inicio', '/terminos', '/privacidad', '/robots.txt', '/sitemap.xml', '/og']
const MINUTES = 5

export function pausedResponse(request: NextRequest): NextResponse | null {
  if (process.env.MATICES_PAUSA !== '1') return null
  const { pathname } = request.nextUrl
  const headers = { 'Retry-After': String(MINUTES * 60), 'Cache-Control': 'no-store' }
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Estamos mejorando Matices. Vuelve en unos minutos.' }, { status: 503, headers })
  }
  if (OPEN_PATHS.includes(pathname) || pathname.startsWith('/inicio/')) return null
  // Sin sesión, la raíz es la página de presentación
  if (pathname === '/' && !sessionFingerprint(request.cookies.getAll())) return null
  return new NextResponse(PAGE, { status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } })
}

const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark"><meta http-equiv="refresh" content="${MINUTES * 60}"><title>Volvemos en unos minutos · Matices</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;line-height:1.5}main{max-width:26rem;padding:2rem;text-align:center}img{width:56px;height:56px}h1{font-size:1.5rem;margin:1rem 0 .5rem}p{margin:0;opacity:.8}</style></head><body><main><img src="/brand-mark.svg" alt="Matices"><h1>Volvemos en unos minutos</h1><p>Estamos mejorando Matices. Tu información está segura, y los mensajes de WhatsApp que lleguen mientras tanto aparecerán al volver.</p></main></body></html>`
