import { NextRequest, NextResponse } from 'next/server'
import { accounts, type RegisterResult } from '@/lib/accounts'
import { EMAIL_RE, passwordProblem } from '@/lib/invitations'
import { siteOrigin } from '@/lib/siteOrigin'
import { clientIp, DAY, HOUR, limitShared, tooMany } from '@/lib/rateLimit'
import { jsonError, readJson, serverError } from '@/lib/validation'
import { TURNSTILE_ERROR, verifyTurnstile } from '@/lib/turnstile'

/**
 * POST /api/auth/register — registro abierto: crea la cuenta (con confirmación
 * de correo) y, al confirmarla, /bienvenida da de alta su tienda en el plan
 * Litro (gratis). REGISTRATION_OPEN = false lo vuelve a cerrar.
 */
const REGISTRATION_OPEN = true

export async function POST(req: NextRequest) {
  if (!REGISTRATION_OPEN) {
    return jsonError('Por ahora el registro está cerrado.', 403)
  }
  const body = await readJson(req)
  const name     = typeof body?.name === 'string' ? body.name.trim() : ''
  const email    = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = body?.password
  if (name.length < 2 || name.length > 60) return jsonError('Escribe tu nombre')
  if (!EMAIL_RE.test(email) || email.length > 254) return jsonError('Escribe un correo válido')
  const problem = passwordProblem(password)
  if (problem) return jsonError(problem)
  if (body?.acceptTerms !== true) return jsonError('Debes aceptar los términos y el aviso de privacidad')
  if (!(await verifyTurnstile(body?.captcha, req, 'register'))) return jsonError(TURNSTILE_ERROR, 403)
  // Cuentas nuevas: pocas por conexión y un tope general por hora y por día
  // (frena que alguien llene la base de cuentas o se acabe los correos del
  // día; cada cuenta manda un correo de confirmación). Subirlo si la tienda crece.
  const ip = clientIp(req)
  if (!(await limitShared([
    { key: `register:ip:${ip}`, max: 3, windowMs: HOUR },
    { key: `register:ipday:${ip}`, max: 6, windowMs: DAY },
    { key: 'register:all', max: 20, windowMs: HOUR },
    { key: 'register:allday', max: 60, windowMs: DAY },
  ]))) return tooMany('Demasiados registros desde esta conexión. Intenta más tarde.', 60 * 60)

  let result: RegisterResult
  try {
    result = await accounts().register({
      name, email, password: password as string,
      confirmUrl: `${siteOrigin(req.nextUrl.origin)}/auth/confirm?next=/bienvenida`,
    })
  } catch (error) {
    return serverError('POST /api/auth/register', error, 'No se pudo crear la cuenta. Intenta de nuevo.')
  }
  switch (result) {
    case 'taken': return jsonError('Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña.', 409)
    case 'busy': return jsonError('Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.', 429)
    case 'mail-failed': return jsonError('No pudimos enviar el correo de confirmación. Intenta más tarde.', 502)
    case 'weak': return jsonError('Esa contraseña no cumple los requisitos de seguridad (prueba una más larga, sin palabras comunes).')
  }
  return NextResponse.json({ ok: true, needsConfirmation: result === 'confirm-email' })
}
