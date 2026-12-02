import { NextRequest, NextResponse } from 'next/server'
import { getMainAdmin, getServerSupabase, requireStore } from '@/lib/supabase-server'
import { isUUID, jsonError, readJson, serverError } from '@/lib/validation'

/**
 * POST /api/store/members/mfa { userId } — restablecer la verificación en dos
 * pasos de alguien que perdió o cambió su celular: se borra su app de
 * autenticación y, al entrar con su contraseña, vuelve a escanear un QR.
 * Igual que el resto del equipo: un administrador, a cualquiera menos a sí
 * mismo y al administrador principal (a ese lo restablece soporte).
 */
export async function POST(req: NextRequest) {
  const ctx = await requireStore({ admin: true })
  if (ctx instanceof Response) return ctx
  const body = await readJson(req)
  const userId = body?.userId
  if (!isUUID(userId)) return jsonError('Persona no válida')
  if (userId === ctx.uid) return jsonError('No puedes restablecer tu propia verificación.', 403)

  try {
    const db = getServerSupabase()
    const [main, member] = await Promise.all([
      getMainAdmin(ctx.storeId),
      db.from('store_members').select('user_id').eq('store_id', ctx.storeId).eq('user_id', userId).maybeSingle(),
    ])
    if (member.error) throw member.error
    if (!member.data) return jsonError('Esa persona no está en tu equipo', 404)
    if (userId === main) return jsonError('Al administrador principal solo lo restablece soporte de Matices: escríbenos a soporte@matices.app.', 403)

    const { data, error } = await db.auth.admin.mfa.listFactors({ userId })
    if (error) throw error
    for (const f of data.factors) {
      const { error: delError } = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId })
      if (delError) throw delError
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    return serverError('POST /api/store/members/mfa', error, 'No se pudo restablecer la verificación')
  }
}
