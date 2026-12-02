import { NextRequest, NextResponse } from 'next/server'
import { getAuthClient, getSessionUser, unauthorizedResponse } from '@/lib/supabase-server'
import { MIN, limitShared, tooMany } from '@/lib/rateLimit'
import { jsonError, readJson } from '@/lib/validation'

/**
 * Verificación en dos pasos (obligatoria, ver lib/aal.ts) con una app de
 * autenticación (TOTP). Son las únicas rutas que aceptan una sesión con solo
 * la contraseña (aal1): sirven para darse de alta y para verificarse.
 *  · GET                              → { enrolled, aal, email }
 *  · POST { action: 'enroll' }        → QR y clave para la app (solo si aún no tiene)
 *  · POST { action: 'verify', code, factorId? } → con el código la sesión pasa a aal2
 */
const NO_STORE = { 'Cache-Control': 'no-store' }

async function session() {
  const user = await getSessionUser({ anyLevel: true })
  if (!user) return null
  const client = await getAuthClient()
  const { data, error } = await client.auth.mfa.listFactors()
  if (error) throw error
  return { user, client, all: data.all, verified: data.all.filter(f => f.factor_type === 'totp' && f.status === 'verified') }
}

export async function GET() {
  try {
    const s = await session()
    if (!s) return unauthorizedResponse()
    const { data } = await s.client.auth.mfa.getAuthenticatorAssuranceLevel()
    return NextResponse.json({ enrolled: s.verified.length > 0, aal: data?.currentLevel ?? 'aal1', email: s.user.email }, { headers: NO_STORE })
  } catch (error) {
    console.error('[GET /api/auth/mfa]', error)
    return jsonError('No se pudo revisar la verificación. Intenta de nuevo.', 500)
  }
}

export async function POST(req: NextRequest) {
  const body = await readJson(req)
  if (!body) return jsonError('Cuerpo de solicitud inválido')
  try {
    const s = await session()
    if (!s) return unauthorizedResponse()
    if (!(await limitShared([{ key: `mfa:${s.user.id}`, max: 20, windowMs: 15 * MIN }]))) {
      return tooMany('Demasiados intentos. Espera 15 minutos.', 15 * 60)
    }

    if (body.action === 'enroll') {
      if (s.verified.length) return jsonError('Tu cuenta ya tiene la verificación activada.', 409)
      // Un alta que no se terminó (se cerró la página antes del código) se reemplaza
      for (const f of s.all.filter(f => f.status === 'unverified')) await s.client.auth.mfa.unenroll({ factorId: f.id })
      const { data, error } = await s.client.auth.mfa.enroll({ factorType: 'totp', issuer: 'Matices', friendlyName: 'App de autenticación' })
      if (error) throw error
      return NextResponse.json({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }, { headers: NO_STORE })
    }

    if (body.action === 'verify') {
      const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : ''
      if (!/^\d{6}$/.test(code)) return jsonError('Escribe los 6 números que muestra tu app.')
      // Al darse de alta llega el factor nuevo (sin verificar); al entrar, se usa el que ya tiene
      const factorId = typeof body.factorId === 'string' && s.all.some(f => f.id === body.factorId) ? body.factorId : s.verified[0]?.id
      if (!factorId) return jsonError('Primero activa la verificación con tu app.', 409)
      const { error } = await s.client.auth.mfa.challengeAndVerify({ factorId, code })
      if (error) return jsonError('El código no es correcto o ya cambió. Escribe el que aparece ahora en tu app.', 400)
      return NextResponse.json({ ok: true }, { headers: NO_STORE })
    }

    return jsonError('Acción no válida')
  } catch (error) {
    console.error('[POST /api/auth/mfa]', error)
    return jsonError('No se pudo completar la verificación. Intenta de nuevo.', 500)
  }
}
