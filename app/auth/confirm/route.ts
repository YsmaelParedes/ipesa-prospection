import { type NextRequest } from 'next/server'
import { redirect } from 'next/navigation'
import { accounts } from '@/lib/accounts'
import { safeNext } from '@/lib/safeNext'

/**
 * GET /auth/confirm — destino de los enlaces de los correos (confirmar cuenta,
 * restablecer contraseña). Qué trae cada enlace lo sabe quien guarda las
 * cuentas: ver openEmailLink en lib/accounts.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = safeNext(params.get('next'))
  const result = await accounts().openEmailLink(params)
  if (result === 'invalid') redirect('/login?error=enlace')
  if (result === 'reset') redirect('/restablecer')
  if (result === 'confirmed') redirect(`/login?confirmado=1&next=${encodeURIComponent(next)}`)
  redirect(next)
}
