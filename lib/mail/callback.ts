/**
 * Regreso de Google o Microsoft después de autorizar (solo servidor). Revisa
 * el «state» contra la cookie, cambia el código por el acceso, confirma que
 * dio permiso al correo y guarda la cuenta. Siempre termina en /correo, con
 * ?conectado=1 o con ?error=<motivo> para que la pantalla lo explique.
 */
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'
import { siteOrigin } from '../invitations'
import { mailAccess, type MailProvider } from '../mailAccess'
import { reportError } from '../errorReport'
import { saveMailAccount } from './account'
import { OAUTH_COOKIE, OAuthError, accountIdentity, checkState, exchangeCode, hasMailScope } from './oauth'
import { requireMailStore } from './server'

export async function oauthCallback(req: NextRequest, provider: MailProvider): Promise<Response> {
  const origin = siteOrigin(req.nextUrl.origin)
  const done = (query: string) => {
    const res = NextResponse.redirect(`${origin}/correo?${query}`, 303)
    res.cookies.set(OAUTH_COOKIE, '', { path: '/api/email', maxAge: 0 })
    return res
  }
  const ctx = await requireMailStore({ write: true })
  if (ctx instanceof Response) {
    // Sin sesión: que entre y vuelva a intentarlo desde Correo
    return ctx.status === 401 ? NextResponse.redirect(`${origin}/login?next=/correo`, 303) : done('error=no_disponible')
  }
  if (!mailAccess({ plan: ctx.plan, mail_pilot: ctx.store.mail_pilot })[provider]) return done('error=no_disponible')

  const params = req.nextUrl.searchParams
  // Canceló en la ventana de Google o Microsoft
  if (params.get('error')) return done(params.get('error') === 'access_denied' ? 'error=cancelado' : 'error=proveedor')
  const verifier = checkState((await cookies()).get(OAUTH_COOKIE)?.value, ctx.uid, provider, params.get('state'))
  const code = params.get('code')
  if (!verifier || !code) return done('error=vencido')

  try {
    const tokens = await exchangeCode(provider, code, verifier, origin)
    if (!hasMailScope(provider, tokens.scope)) return done('error=permiso')
    const identity = await accountIdentity(provider, tokens)
    await saveMailAccount(ctx.uid, provider, identity, tokens)
    return done('conectado=1')
  } catch (error) {
    if (error instanceof OAuthError && error.code === 'no_refresh_token') return done('error=permiso')
    reportError({ source: 'server', context: `email/${provider}/callback`, error })
    return done('error=proveedor')
  }
}
