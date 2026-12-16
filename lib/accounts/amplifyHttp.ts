/**
 * Llamadas al servicio de cuentas de Amplify desde el servidor. Su cookie no
 * llega al navegador (vive en otro dominio): Matices guarda el valor en las
 * suyas (lib/sessionCookie.ts) y aquí se vuelve a poner en cada llamada.
 *
 * Sin el SDK de AWS a propósito: esto también lo usa proxy.ts.
 */
export type AmplifyAccount = { id: string; email: string; name?: string; emailVerified: boolean; twoFactorEnabled?: boolean | null }

export type AuthAnswer = {
  ok: boolean
  status: number
  /** Código del error (INVALID_PASSWORD…); vacío si no lo dio. */
  code: string
  body: any
  /** Cookies que puso el servicio, tal como deben devolvérsele. */
  session?: string
  twoFactor?: string
}

type Call = { body?: object; session?: string; twoFactor?: string }

export async function authCall(method: 'GET' | 'POST', path: string, { body, session, twoFactor }: Call = {}): Promise<AuthAnswer> {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Faltan AMPLIFY_BACKEND_URL y AMPLIFY_BACKEND_PUBLISHABLE_KEY (Amplify las pone en cada publicación)')
  const prefix = url.startsWith('https:') ? '__Host-amplifygen3.' : 'amplifygen3.'
  const cookie = [session && `${prefix}session_token=${session}`, twoFactor && `${prefix}two_factor=${twoFactor}`].filter(Boolean).join('; ')
  const res = await fetch(`${url.replace(/\/+$/, '')}/auth${path}`, {
    method,
    headers: {
      apikey: key,
      origin: new URL(url).origin,
      'content-type': 'application/json',
      'x-amplifygen3-locale': 'es',  // el idioma de sus correos
      ...(cookie ? { cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  })
  const answer = await res.json().catch(() => null)
  // Primero borra variantes viejas de la cookie (vacías): sirve la que trae valor
  const given = (name: string) => res.headers.getSetCookie()
    .map(line => line.split(';', 1)[0])
    .find(pair => pair.slice(0, pair.indexOf('=')).trim().endsWith(`amplifygen3.${name}`) && pair.indexOf('=') < pair.length - 1)
    ?.split('=').slice(1).join('=')
  return {
    ok: res.ok, status: res.status, code: res.ok ? '' : String(answer?.code ?? ''), body: answer,
    session: given('session_token'), twoFactor: given('two_factor'),
  }
}

/** La cuenta de una sesión; null si ya no sirve. Si el servicio no contesta, lanza (no es lo mismo que «sin sesión»). */
export async function accountOfSession(session: string): Promise<AmplifyAccount | null> {
  for (let attempt = 1; ; attempt++) {
    const answer = await authCall('GET', '/get-session', { session }).catch((error: Error) => error)
    if (!(answer instanceof Error)) {
      if (answer.ok) return answer.body?.user ?? null
      if (answer.status === 401) return null
    }
    if (attempt === 2) throw answer instanceof Error ? answer : new Error(`Cuentas de Amplify: ${answer.status} ${answer.code}`)
    await new Promise(resolve => setTimeout(resolve, 250))
  }
}
