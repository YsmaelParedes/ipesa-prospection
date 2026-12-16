import { NextRequest, NextResponse } from 'next/server'
import { accounts, type PasswordOwner, type PasswordResult } from '@/lib/accounts'
import { unauthorizedResponse } from '@/lib/supabase-server'
import { passwordProblem } from '@/lib/invitations'
import { limitShared, MIN, tooMany } from '@/lib/rateLimit'
import { jsonError, readJson, serverError } from '@/lib/validation'

/**
 * POST /api/auth/password { password, currentPassword? } — nueva contraseña.
 *  · Desde un enlace de recuperación reciente (/restablecer): basta la nueva.
 *  · Desde la app (Mi cuenta): hay que escribir la actual.
 */
export async function POST(req: NextRequest) {
  const body = await readJson(req)
  const current = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  let owner: PasswordOwner | null
  try { owner = await accounts().passwordOwner(current) } catch (error) {
    return serverError('POST /api/auth/password', error, 'No se pudo cambiar la contraseña')
  }
  if (!owner) return unauthorizedResponse()
  if (!(await limitShared([{ key: `password:${owner.key}`, max: 6, windowMs: 15 * MIN }]))) {
    return tooMany('Demasiados intentos. Espera unos minutos.', 15 * 60)
  }

  const problem = passwordProblem(body?.password)
  if (problem) return jsonError(problem)
  const expired = () => jsonError('El enlace para restablecer venció. Solicita uno nuevo.', 401)
  // Sin contraseña actual: el enlace de recuperación ya no sirve (o nunca hubo)
  if (!owner.fromLink && !current) return expired()

  let result: PasswordResult
  try { result = await owner.change(body!.password as string, current) } catch (error) {
    return serverError('POST /api/auth/password', error, 'No se pudo cambiar la contraseña')
  }
  switch (result) {
    case 'expired': return expired()
    case 'wrong-current': return jsonError('Tu contraseña actual no es correcta')
    case 'same': return jsonError('La nueva contraseña debe ser distinta a la anterior')
    case 'weak': return jsonError('Esa contraseña no cumple los requisitos de seguridad. Prueba con otra.')
  }
  return NextResponse.json({ ok: true, signIn: result === 'ok-sign-in' })
}
