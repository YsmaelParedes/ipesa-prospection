import { NextRequest, NextResponse } from 'next/server'
import { pageSession } from '@/lib/accounts/pageSession'
import { sessionFingerprint } from '@/lib/sessionCookie'
import { TWO_STEP_PAGE } from '@/lib/twoStepPage'
import { safeNext } from '@/lib/safeNext'
import { clientIp } from '@/lib/clientIp'
import { pausedResponse } from '@/lib/pause'

/**
 * Proxy (antes "middleware", renombrado en Next.js 16).
 *  - /api/*: bloqueo de escrituras desde otros sitios (CSRF) y límite de
 *    peticiones por IP. Cada route valida su propia sesión con
 *    getSessionUser() (validación real contra el servicio de cuentas).
 *  - Páginas: sin sesión, "/" muestra la página pública (/inicio) y el resto
 *    de la app manda a /login (con ?next= para volver). pageSession() basta
 *    para decidir redirect vs render; los datos los protege la API, que
 *    valida sesión, tienda y rol en cada petición.
 */

// Páginas que no requieren sesión
const PUBLIC_PATHS    = ['/inicio', '/login', '/registro', '/recuperar', '/restablecer', '/terminos', '/privacidad', '/robots.txt', '/sitemap.xml', '/og']  // /og: imagen al compartir un enlace
// /inicio/*: páginas del sitio de presentación · /cotizacion/*: la cotización que recibe un cliente (por su enlace)
const PUBLIC_PREFIXES = ['/invitacion/', '/auth/', '/inicio/', '/cotizacion/']
// Con sesión no tiene sentido verlas: se manda al panel
const GUEST_ONLY      = ['/login', '/registro', '/recuperar']
// Con la verificación activada pero sin el código solo se ve el sitio público
// y los enlaces de los correos (/auth/confirm); lo demás manda a verificarse
const MFA_FREE_PATHS    = ['/inicio', '/terminos', '/privacidad', '/robots.txt', '/sitemap.xml', '/og']
const MFA_FREE_PREFIXES = ['/auth/', '/inicio/', '/cotizacion/']

// ── Límite de peticiones en memoria para /api/* ─────────────────────────────
// Por instancia (se reutilizan entre peticiones, así que frena ráfagas). Lo
// sensible (iniciar sesión, cuentas, correos) además tiene límites
// compartidos en la base: ver lib/rateLimit.ts.
//  · Con sesión: 240 por minuto por sesión. Un equipo en el mismo wifi
//    comparte la IP, así que no se le limita por IP sino por persona.
//  · Por IP: 600 por minuto en total (tope aunque se inventen cookies).
//  · Sin sesión: 60 por minuto por IP.
//  · Acceso (/api/auth, invitaciones, errores del navegador): 20 por minuto por IP.
const apiRateLimit = new Map<string, { count: number; windowStart: number }>()
const API_RATE_LIMIT_WINDOW = 60 * 1000
const LIMIT_SESSION = 240
const LIMIT_IP      = 600
const LIMIT_GUEST   = 60
const LIMIT_ACCESS  = 20
const ACCESS_PATHS  = ['/api/auth/', '/api/invitations/', '/api/client-errors']
// Estadísticas (Umami): su propio tope por IP, sin gastar el de la app. Los
// envíos van sin cookies, así que de otro modo contarían como "sin sesión".
const STATS_PATH    = '/api/send'
const LIMIT_STATS   = 120

// Webhooks/cron: los mandan Meta, Stripe o el Worker de avisos (pocas IPs, ráfagas legítimas) y
// se autentican por firma/secreto, así que no pasan por el límite por IP.
const RATE_LIMIT_EXEMPT = ['/api/webhooks/', '/api/cron/']

// ── CSRF ─────────────────────────────────────────────────────────────────────
// Las cookies de sesión ya son SameSite=Lax; además se rechaza cualquier
// escritura que el navegador marque como enviada desde otro sitio. Las
// peticiones servidor-a-servidor (Meta, Stripe) no mandan Origin.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function isCrossSiteWrite(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method)) return false
  const origin = request.headers.get('origin')
  if (!origin) return false
  let originHost: string
  try { originHost = new URL(origin).host } catch { return true } // "null", basura
  const hosts = [request.headers.get('x-forwarded-host'), request.headers.get('host'), request.nextUrl.host]
  return !hosts.some(h => h?.split(',')[0].trim() === originHost)
}

function checkApiRateLimit(key: string, max: number): boolean {
  const now = Date.now()
  if (apiRateLimit.size > 5000) {
    for (const [k, value] of apiRateLimit) if (now - value.windowStart > API_RATE_LIMIT_WINDOW) apiRateLimit.delete(k)
    // Ataque desde muchísimas direcciones: no dejar crecer la memoria sin límite
    if (apiRateLimit.size > 20_000) apiRateLimit.clear()
  }
  const record = apiRateLimit.get(key)
  if (!record || now - record.windowStart > API_RATE_LIMIT_WINDOW) {
    apiRateLimit.set(key, { count: 1, windowStart: now })
    return true
  }
  if (record.count >= max) return false
  record.count++
  return true
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const paused = pausedResponse(request)
  if (paused) return paused

  if (pathname.startsWith('/api/')) {
    if (RATE_LIMIT_EXEMPT.some(p => pathname.startsWith(p))) return NextResponse.next()
    if (isCrossSiteWrite(request)) {
      return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 })
    }
    const ip = clientIp(request)
    const session = sessionFingerprint(request.cookies.getAll())
    const allowed = pathname === STATS_PATH
      ? checkApiRateLimit(`stats:${ip}`, LIMIT_STATS)
      : ACCESS_PATHS.some(p => pathname.startsWith(p))
      ? checkApiRateLimit(`access:${ip}`, LIMIT_ACCESS)
      : checkApiRateLimit(`ip:${ip}`, session ? LIMIT_IP : LIMIT_GUEST) && (!session || checkApiRateLimit(`s:${session}`, LIMIT_SESSION))
    if (!allowed) {
      return NextResponse.json(
        { error: 'Demasiadas peticiones. Intenta de nuevo en un momento.' },
        { status: 429, headers: { 'Retry-After': '60' } },
      )
    }
    return NextResponse.next()
  }

  const { session, response } = await pageSession(request)
  const isPublic = PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some(p => pathname.startsWith(p))

  if (!session) {
    // La raíz es la página de presentación para quien no ha iniciado sesión
    if (pathname === '/') return NextResponse.rewrite(new URL('/inicio', request.url))
    if (isPublic) return response
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', pathname + request.nextUrl.search)
    return NextResponse.redirect(url)
  }
  // Verificación en dos pasos (lib/twoStepPage.ts): quien la activó y aún no escribe
  // el código solo puede ir a verificarse, salir o ver el sitio público. Quien
  // no la tiene ve en TWO_STEP_PAGE la invitación a activarla.
  if (pathname === TWO_STEP_PAGE) {
    // Ya verificada (con su app activada): sigue a donde iba
    if (!session.twoStepDone) return response
    return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get('next')), request.url))
  }
  if (session.needsCode && !MFA_FREE_PATHS.includes(pathname) && !MFA_FREE_PREFIXES.some(p => pathname.startsWith(p))) {
    const url = request.nextUrl.clone()
    url.pathname = TWO_STEP_PAGE
    url.search = ''
    // Desde /login (p. ej. una petición rechazada) se conserva a dónde iba
    const target = GUEST_ONLY.includes(pathname) ? safeNext(request.nextUrl.searchParams.get('next')) : pathname + request.nextUrl.search
    if (target !== '/') url.searchParams.set('next', target)
    return NextResponse.redirect(url)
  }
  if (GUEST_ONLY.includes(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }
  return response
}

export const config = {
  // /api/* SIEMPRE (aunque la ruta termine en ".png": CSRF y límite de
  // peticiones no se pueden saltar con una extensión) + todas las páginas
  // excepto internos de Next y archivos estáticos de /public
  matcher: [
    '/api/:path*',
    '/((?!api/|_next/static|_next/image|favicon\\.ico|sw\\.js|manifest\\.json|.*\\.(?:png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|css|js|txt|xml|mp4|webm)$).*)',
  ],
}
