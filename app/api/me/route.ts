import { withServerTiming } from '@/lib/serverTiming'
import { NextRequest, NextResponse, after } from 'next/server'
import {
  forgetSessionUser, getDb, getSessionUser, invalidateStoreMembers,
  resolveStoreContext, unauthorizedResponse,
} from '@/lib/storeContext'
import { accounts } from '@/lib/accounts'
import { isOperator } from '@/lib/operators'
import { sessionPayload } from '@/lib/storeServer'
import { jsonError, readJson, serverError } from '@/lib/validation'

/**
 * GET /api/me — quién soy, en qué tienda estoy y qué puedo hacer.
 * Sin tienda todavía → { store: null } y el cliente manda al alta de tienda.
 * Anota que la tienda se usó (y cancela su eliminación por inactividad).
 */
async function GETImpl() {
  const user = await getSessionUser()
  if (!user) return unauthorizedResponse()
  try {
    const ctx = await resolveStoreContext(user)
    const me = { id: user.id, email: user.email, name: user.name }
    if (!ctx) return NextResponse.json({ user: me, store: null, stores: [] }, { headers: { 'Cache-Control': 'no-store' } })
    const storeId = ctx.storeId
    // Solo para mostrarle su pantalla de Observaciones: cada ruta lo vuelve a revisar
    const operator = await isOperator(user.id).catch(() => false)
    after(async () => {
      const { error } = await getDb().rpc('touch_store_seen', { p_store: storeId })
      if (error) console.error('[GET /api/me] touch_store_seen', error.message)
    })
    return NextResponse.json({ user: me, ...sessionPayload(ctx), ...(operator ? { operator } : {}) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return serverError('GET /api/me', error, 'Error al cargar tu sesión')
  }
}

// PATCH /api/me — cambiar mi nombre visible
export async function PATCH(req: NextRequest) {
  const user = await getSessionUser({ fresh: true })
  if (!user) return unauthorizedResponse()
  const body = await readJson(req)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (name.length < 2 || name.length > 60) return jsonError('El nombre debe tener entre 2 y 60 caracteres')

  try { await accounts().rename(user.id, name) } catch (error) { return serverError('PATCH /api/me', error, 'No se pudo actualizar tu nombre') }
  invalidateStoreMembers()
  await forgetSessionUser()  // el nombre vive en la sesión validada en caché
  return NextResponse.json({ ok: true, name })
}

export const GET = withServerTiming(GETImpl)
