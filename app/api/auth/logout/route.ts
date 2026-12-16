import { NextResponse } from 'next/server'
import { accounts } from '@/lib/accounts'
import { ACTIVE_STORE_COOKIE, forgetSessionUser } from '@/lib/supabase-server'

export async function POST() {
  const res = NextResponse.json({ ok: true })

  await forgetSessionUser()
  await accounts().signOut()
  // La tienda activa es una preferencia del navegador: se olvida al salir
  res.cookies.delete(ACTIVE_STORE_COOKIE)
  res.cookies.delete('crm_pw_reset')
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Clear-Site-Data', '"cache"')
  return res
}
