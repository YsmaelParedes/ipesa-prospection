import { NextRequest, NextResponse } from 'next/server'
import { accounts } from '@/lib/accounts'
import { EMAIL_RE } from '@/lib/invitations'
import { siteOrigin } from '@/lib/siteOrigin'
import { clientIp, DAY, hashKey, HOUR, limitShared, tooMany } from '@/lib/rateLimit'
import { jsonError, readJson } from '@/lib/validation'
import { reportError } from '@/lib/errorReport'
import { TURNSTILE_ERROR, verifyTurnstile } from '@/lib/turnstile'

// POST /api/auth/recover { email } — envía el enlace para restablecer la contraseña
export async function POST(req: NextRequest) {
  const body = await readJson(req)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!EMAIL_RE.test(email) || email.length > 254) return jsonError('Escribe un correo válido')
  const ip = clientIp(req)
  const tooManyLinks = () => tooMany('Ya enviamos varios enlaces. Revisa tu correo o intenta en una hora.', 60 * 60)
  if (!(await limitShared([
    { key: `recover:ip:${ip}`, max: 5, windowMs: HOUR },
    { key: `recover:ipday:${ip}`, max: 15, windowMs: DAY },
  ]))) return tooManyLinks()
  if (!(await verifyTurnstile(body?.captcha, req, 'recover'))) return jsonError(TURNSTILE_ERROR, 403)
  // El cupo por cuenta se cuenta después del captcha: si no, cualquiera podría
  // gastarlo con el correo de otra persona y dejarla sin poder recuperar su acceso
  if (!(await limitShared([
    { key: `recover:acct:${hashKey(email)}`, max: 3, windowMs: HOUR },
  ]))) return tooManyLinks()

  const error = await accounts().sendPasswordReset(email, `${siteOrigin(req.nextUrl.origin)}/auth/confirm?next=/restablecer`)
  if (error) {
    console.error('[POST /api/auth/recover]', error.message)
    reportError({ source: 'server', context: 'POST /api/auth/recover', error })
  }
  // Misma respuesta exista o no la cuenta (no revelar qué correos están registrados)
  return NextResponse.json({ ok: true })
}
