import { NextResponse, type NextRequest } from 'next/server'
import { siteOrigin } from '@/lib/invitations'
import { mailAccess } from '@/lib/mailAccess'
import { OAUTH_COOKIE, isConfigured, startAuthorization } from '@/lib/mail/oauth'
import { requireMailStore } from '@/lib/mail/server'

/**
 * GET /api/email/connect?provider=google|microsoft — lleva a la página de
 * Google o Microsoft para autorizar el correo. La cookie (cifrada, 10 minutos,
 * solo para /api/email) guarda lo que se revisa al volver.
 */
export async function GET(req: NextRequest) {
  const origin = siteOrigin(req.nextUrl.origin)
  const provider = req.nextUrl.searchParams.get('provider')
  if (provider !== 'google' && provider !== 'microsoft') return NextResponse.redirect(`${origin}/correo`, 303)
  const ctx = await requireMailStore({ write: true })
  if (ctx instanceof Response) {
    return NextResponse.redirect(ctx.status === 401 ? `${origin}/login?next=/correo` : `${origin}/correo?error=no_disponible`, 303)
  }
  if (!mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })[provider] || !isConfigured(provider)) {
    return NextResponse.redirect(`${origin}/correo?error=no_disponible`, 303)
  }
  const start = startAuthorization(provider, ctx.uid, origin)
  const res = NextResponse.redirect(start.url, 303)
  res.cookies.set(OAUTH_COOKIE, start.cookie, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/email', maxAge: 600,
  })
  return res
}
