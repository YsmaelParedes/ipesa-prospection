import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { aalOf, needsMfa } from '../aal'
import { usesAmplifyDb } from '../databaseKind'
import { CODE_COOKIE, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from '../sessionCookie'
import { accountOfSession } from './amplifyHttp'

/**
 * La sesión de una página, solo para que el proxy decida a dónde mandar. Los
 * datos los protege la API, que valida sesión, tienda y rol en cada petición.
 */
export type PageSession = {
  /** Activó la verificación en dos pasos y le falta el código. */
  needsCode: boolean
  /** La tiene activada y esta sesión ya puso el código. */
  twoStepDone: boolean
}

export function pageSession(request: NextRequest): Promise<{ session: PageSession | null; response: NextResponse }> {
  return usesAmplifyDb() ? amplifyPage(request) : supabasePage(request)
}

/** getSession() solo lee el JWT de la cookie: sin llamada de red mientras no expire. */
async function supabasePage(request: NextRequest) {
  // Respuesta que transporta las cookies de sesión renovadas
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: SESSION_COOKIE_OPTIONS,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )
  const { data: { session } } = await supabase.auth.getSession()
  return {
    session: session && {
      needsCode: needsMfa(session.user?.factors, session.access_token),
      twoStepDone: aalOf(session.access_token) === 'aal2' && !!session.user?.factors?.some(f => f.status === 'verified'),
    },
    response,
  }
}

// El token de Amplify no dice nada por sí solo: hay que preguntar. La respuesta
// buena se recuerda 30 s para no preguntar en cada página que se precarga.
const TTL = 30_000
const recent = new Map<string, { until: number; session: PageSession }>()

async function amplifyPage(request: NextRequest) {
  const response = NextResponse.next({ request })
  const token = request.cookies.get(SESSION_COOKIE)?.value
  const hit = token ? recent.get(token) : undefined
  if (hit && hit.until > Date.now()) return { session: hit.session, response }
  if (token) {
    try {
      const account = await accountOfSession(token)
      if (account) {
        const session = { needsCode: false, twoStepDone: !!account.twoFactorEnabled }
        if (recent.size > 5000) recent.clear()
        recent.set(token, { until: Date.now() + TTL, session })
        return { session, response }
      }
      recent.delete(token)
    } catch {
      // El servicio no contesta: no se saca a nadie por eso (la API dirá)
      return { session: { needsCode: false, twoStepDone: false }, response }
    }
  }
  return { session: request.cookies.has(CODE_COOKIE) ? { needsCode: true, twoStepDone: false } : null, response }
}
