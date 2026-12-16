import { NextRequest, NextResponse } from 'next/server'
import { accounts } from '@/lib/accounts'
import { unauthorizedResponse } from '@/lib/supabase-server'
import { MIN, limitShared, tooMany } from '@/lib/rateLimit'
import { jsonError, readJson } from '@/lib/validation'

/**
 * Verificación en dos pasos (ver lib/aal.ts) con una app de autenticación
 * (TOTP). Son las únicas rutas que aceptan a quien solo ha puesto su
 * contraseña (aal1): sirven para darse de alta y para verificarse.
 *  · GET                                → { enrolled, aal, email, asksPassword }
 *  · POST { action: 'enroll', password? } → QR y clave para la app (solo si aún no tiene)
 *  · POST { action: 'verify', code, factorId? } → con el código la sesión pasa a aal2
 */
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET() {
  try {
    const step = await accounts().twoStep()
    if (!step) return unauthorizedResponse()
    return NextResponse.json({
      enrolled: step.enrolled, aal: step.verified ? 'aal2' : 'aal1', email: step.email, asksPassword: step.asksPassword,
    }, { headers: NO_STORE })
  } catch (error) {
    console.error('[GET /api/auth/mfa]', error)
    return jsonError('No se pudo revisar la verificación. Intenta de nuevo.', 500)
  }
}

export async function POST(req: NextRequest) {
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  try {
    const step = await accounts().twoStep()
    if (!step) return unauthorizedResponse()
    if (!(await limitShared([{ key: `mfa:${step.key}`, max: 20, windowMs: 15 * MIN }]))) {
      return tooMany('Demasiados intentos. Espera 15 minutos.', 15 * 60)
    }

    if (body.action === 'enroll') {
      const password = typeof body.password === 'string' ? body.password : ''
      if (step.asksPassword && !step.enrolled && (!password || password.length > 128)) return jsonError('Escribe tu contraseña para continuar.')
      const setup = await step.start(password)
      if (setup === 'already') return jsonError('Tu cuenta ya tiene la verificación activada.', 409)
      if (setup === 'wrong-password') return jsonError('Tu contraseña no es correcta.')
      return NextResponse.json(setup, { headers: NO_STORE })
    }

    if (body.action === 'verify') {
      const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : ''
      if (!/^\d{6}$/.test(code)) return jsonError('Escribe los 6 números que muestra tu app.')
      const result = await step.verify(code, typeof body.factorId === 'string' ? body.factorId : undefined)
      if (result === 'not-enrolled') return jsonError('Primero activa la verificación con tu app.', 409)
      if (result === 'wrong') return jsonError('El código no es correcto o ya cambió. Escribe el que aparece ahora en tu app.', 400)
      if (result === 'locked') return tooMany('Demasiados intentos. Espera 15 minutos.', 15 * 60)
      if (result === 'expired') return jsonError('Pasó mucho tiempo. Inicia sesión otra vez.', 401)
      return NextResponse.json({ ok: true }, { headers: NO_STORE })
    }

    return jsonError('Acción no válida')
  } catch (error) {
    console.error('[POST /api/auth/mfa]', error)
    return jsonError('No se pudo completar la verificación. Intenta de nuevo.', 500)
  }
}
